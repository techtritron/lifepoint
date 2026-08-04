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

        // Handle Take-Home Medications if provided by doctor
        const takeHomeMeds = Array.isArray(body.takeHomeMedications) ? body.takeHomeMedications : [];
        let createdPrescription = null;

        if (takeHomeMeds.length > 0) {
          const Prescription = (await import('@/models/Prescription')).default;
          const count = await Prescription.countDocuments();
          const rxNumber = `RX-TH${String(count + 1).padStart(6, '0')}`;

          createdPrescription = await Prescription.create({
            prescriptionNumber: rxNumber,
            patient: admission.patientId,
            doctor: session.user.id,
            visit: visit ? visit._id : admission.visitId,
            branchId: admission.branchId,
            medications: takeHomeMeds.map((m: any) => ({
              name: m.name || m.productName || 'Medication',
              dosage: m.dosage || 'As directed',
              frequency: m.frequency || 'Daily',
              duration: m.duration || '5 days',
              quantity: Number(m.quantity) || 1,
              instructions: m.instructions || 'Discharge Take-Home Medication'
            })),
            diagnosis: body.dischargeSummary || 'Admission Discharge Take-Home Prescription',
            notes: 'Discharge Take-Home Prescription',
            status: 'active'
          });
        }

        // Route patient to pharmacy (if take-home drugs added) or billing for payment when discharged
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
        
        // Route to pharmacy or billing if visit exists and is not already completed
        if (visit && visit.status !== 'completed') {
          const targetStage = takeHomeMeds.length > 0 ? 'pharmacy' : 'billing';
          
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
          const targetStageField = getStageFieldName(targetStage);

          const stageNoteMessage = targetStage === 'pharmacy'
            ? 'Patient discharged - take-home prescription sent to pharmacy queue for dispensing'
            : 'Patient discharged - routed to billing for payment';
          
          // Only route if not already at target stage
          if (currentStage !== targetStage && currentStage !== 'completed') {
              const visitId = visit._id.toString();
              
              const updateResult = await PatientVisit.updateOne(
                { _id: visitId },
                { 
                  $set: {
                    currentStage: targetStage,
                    status: 'in_progress',
                    [`stages.${currentStageField}.clockedOutBy`]: session.user.id,
                    [`stages.${currentStageField}.clockedOutAt`]: new Date(),
                    [`stages.${currentStageField}.notes`]: stageNoteMessage,
                    [`stages.${targetStageField}.clockedInAt`]: null,
                    [`stages.${targetStageField}.clockedInBy`]: null,
                    [`stages.${targetStageField}.clockedOutAt`]: null,
                    [`stages.${targetStageField}.clockedOutBy`]: null,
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
