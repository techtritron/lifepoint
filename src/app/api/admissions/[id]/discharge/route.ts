import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Admission, { AdmissionStatus } from '@/models/Admission';
import PatientVisit from '@/models/PatientVisit';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.DOCTOR, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid admission ID' },
            { status: 400 }
          );
        }

        const admission = await Admission.findById(id);

        if (!admission) {
          return NextResponse.json(
            { error: 'Admission not found' },
            { status: 404 }
          );
        }

        if (!canAccessResource(session.user, admission.branchId)) {
          return NextResponse.json(
            { error: 'Forbidden. You do not have access to discharge this admission.' },
            { status: 403 }
          );
        }

        if (admission.status === AdmissionStatus.DISCHARGED) {
          return NextResponse.json(
            { error: 'Patient has already been discharged' },
            { status: 400 }
          );
        }

        const body = await req.json();

        const dischargeData = {
          status: AdmissionStatus.DISCHARGED,
          dischargeDate: body.dischargeDate ? new Date(body.dischargeDate) : new Date(),
          dischargedBy: session.user.id,
          dischargeNotes: body.dischargeNotes || '',
          dischargeSummary: body.dischargeSummary || admission.dischargeSummary
        };

        const updatedAdmission = await Admission.findByIdAndUpdate(
          id,
          { $set: dischargeData },
          { new: true }
        )
          .populate('patientId', 'patientId firstName lastName phoneNumber email')
          .populate('admittingDoctorId', 'firstName lastName email role')
          .populate('primaryDoctorId', 'firstName lastName email role')
          .populate('dischargedBy', 'firstName lastName email role')
          .populate('branchId', 'name address city state');

        // Route patient to billing for payment when discharged
        let visit = null;
        
        // Try to find the visit linked to the admission
        if (admission.visitId) {
          visit = await PatientVisit.findById(admission.visitId);
        }
        
        // If no visit linked, try to find the most recent visit for this patient
        if (!visit && admission.patientId) {
          visit = await PatientVisit.findOne({
            patient: admission.patientId,
            branchId: admission.branchId,
            status: { $ne: 'completed' }
          })
            .sort({ createdAt: -1 })
            .limit(1);
        }
        
        // Route to billing if visit exists and is not already completed
        if (visit && visit.status !== 'completed') {
          // Get current stage field name
          const getStageFieldName = (stage: string): string => {
            const stageMap: Record<string, string> = {
              'front_desk': 'frontDesk',
              'nurse': 'nurse',
              'doctor': 'doctor',
              'lab': 'lab',
              'pharmacy': 'pharmacy',
              'billing': 'billing',
              'returned_to_front_desk': 'returnedToFrontDesk'
            };
            return stageMap[stage] || stage;
          };

          const currentStage = visit.currentStage;
          const currentStageField = getStageFieldName(currentStage);
          
          // Only route to billing if not already at billing or completed
          if (currentStage !== 'billing' && currentStage !== 'completed') {
              // Update visit to route to billing
              const updateData: any = {
                currentStage: 'billing',
                status: 'in_progress', // Keep in progress so billing can process
                // Clock out from current stage
                [`stages.${currentStageField}.clockedOutBy`]: session.user.id,
                [`stages.${currentStageField}.clockedOutAt`]: new Date(),
                [`stages.${currentStageField}.notes`]: `Patient discharged - routed to billing for payment`,
                // Clear billing stage data to allow fresh clock-in
                'stages.billing.clockedInAt': null,
                'stages.billing.clockedInBy': null,
                'stages.billing.clockedOutAt': null,
                'stages.billing.clockedOutBy': null,
              };

              // Update the visit to route to billing
              const visitId = visit._id.toString();
              
              // Direct update using updateOne for reliability
              const updateResult = await PatientVisit.updateOne(
                { _id: visitId },
                { 
                  $set: {
                    currentStage: 'billing',
                    status: 'in_progress',
                    [`stages.${currentStageField}.clockedOutBy`]: session.user.id,
                    [`stages.${currentStageField}.clockedOutAt`]: new Date(),
                    [`stages.${currentStageField}.notes`]: `Patient discharged - routed to billing for payment`,
                    'stages.billing.clockedInAt': null,
                    'stages.billing.clockedInBy': null,
                    'stages.billing.clockedOutAt': null,
                    'stages.billing.clockedOutBy': null,
                  }
                }
              );

              console.log('Visit update result:', {
                visitId: visitId,
                matched: updateResult.matchedCount,
                modified: updateResult.modifiedCount,
                acknowledged: updateResult.acknowledged
              });

              // Reload the visit to verify and use for notifications
              const updatedVisit = await PatientVisit.findById(visitId);
              
              if (!updatedVisit) {
                console.error('Failed to reload visit after update:', visitId);
              }

              console.log('Discharged patient routed to billing:', {
                visitId: visitId,
                admissionId: admission._id,
                currentStage: updatedVisit?.currentStage,
                status: updatedVisit?.status,
                branchId: updatedVisit?.branchId,
                admissionBranchId: admission.branchId,
                patientId: admission.patientId
              });

              // Verify the update was successful
              if (updatedVisit && updatedVisit.currentStage !== 'billing') {
                console.error('Failed to update visit stage to billing:', {
                  visitId: visitId,
                  expectedStage: 'billing',
                  actualStage: updatedVisit.currentStage,
                  status: updatedVisit.status
                });
              } else if (updatedVisit) {
                console.log('Successfully routed visit to billing:', {
                  visitId: visitId,
                  currentStage: updatedVisit.currentStage,
                  status: updatedVisit.status
                });
              }
              
              // Send notification to billing staff
              try {
                const User = (await import('@/models/User')).default;
                const { sendBulkNotifications, createInAppNotification } = await import('@/lib/services/notification');
                
                const visitBranchId = typeof updatedVisit?.branchId === 'object' && updatedVisit.branchId?._id 
                  ? updatedVisit.branchId._id.toString() 
                  : updatedVisit?.branchId?.toString();
                
                const billingStaff = await User.find({
                  $or: [
                    { role: UserRole.BILLING },
                    { additionalModules: 'QUEUE_BILLING' }
                  ],
                  branchId: visitBranchId,
                  isActive: true
                });

                if (billingStaff.length > 0 && updatedVisit) {
                  const patient = typeof updatedVisit.patient === 'object' ? updatedVisit.patient : null;
                  const patientName = patient ? `${patient.firstName} ${patient.lastName}` : 'Patient';
                  const dischargeDateStr = dischargeData.dischargeDate ? new Date(dischargeData.dischargeDate).toLocaleDateString() : new Date().toLocaleDateString();
                  
                  const notifications = billingStaff.map(staff => ({
                    recipient: staff.email,
                    subject: `Discharged Patient Ready for Billing - ${patientName}`,
                    message: `A discharged patient has been routed to billing for payment.\n\nVisit Number: ${updatedVisit.visitNumber}\nPatient: ${patientName}\nDischarge Date: ${dischargeDateStr}\n\nPlease process payment.`,
                    type: 'email' as const
                  }));

                  await sendBulkNotifications(notifications);

                  for (const staff of billingStaff) {
                    await createInAppNotification({
                      recipientId: staff._id.toString(),
                      branchId: visitBranchId,
                      title: `Discharged Patient in Billing Queue`,
                      message: `${patientName} (${updatedVisit.visitNumber}) has been discharged and routed to billing for payment.`,
                      type: 'info',
                      relatedModel: 'PatientVisit',
                      relatedId: updatedVisit._id.toString(),
                      actionUrl: `/visits/${updatedVisit._id}`,
                      senderId: session.user.id
                    });
                  }
                }
              } catch (notificationError: any) {
                console.warn('Failed to send billing notifications (non-blocking):', notificationError);
              }
          } else if (currentStage === 'billing') {
            // Patient already at billing - just add a note
            const visitId = visit._id.toString();
            await PatientVisit.findByIdAndUpdate(
              visitId,
              {
                'stages.billing.notes': `Patient discharged - awaiting payment processing`
              }
            );
          }
        } else {
          console.warn('No visit found or visit already completed for discharged admission:', {
            admissionId: admission._id,
            visitId: admission.visitId,
            patientId: admission.patientId
          });
        }

        return NextResponse.json({
          message: 'Patient discharged successfully',
          admission: updatedAdmission,
          totalBilling: updatedAdmission.totalBillingAmount
        });

      } catch (error: any) {
        console.error('Discharge admission error:', error);
        return NextResponse.json(
          { error: 'Failed to discharge patient', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
