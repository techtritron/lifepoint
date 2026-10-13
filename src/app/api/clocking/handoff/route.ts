import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import Appointment from '@/models/Appointment';
import User from '@/models/User';
import LabTest from '@/models/LabTest';
import XrayTest from '@/models/XrayTest';
import ServiceCharge from '@/models/ServiceCharge';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { sendBulkNotifications, createInAppNotification } from '@/lib/services/notification';
import { generateInvoiceFromVisit, checkExistingInvoice } from '@/lib/services/invoiceService';
import { ModulePermission } from '@/types/emr';
import {
  ALLOWED_TRANSITIONS,
  canUserPerformTransition,
  isDoctorCallback,
  type TransitionType,
} from '@/lib/workflow/visitTransitions';

const DEFAULT_STAGE_WORKFLOW: Record<string, string> = {
  'front_desk': 'nurse',
  'nurse': 'returned_to_front_desk',
  'doctor': 'lab',
  'gynae': 'lab',
  'lab': 'pharmacy',
  'xray': 'doctor',
  'pharmacy': 'billing',
  'billing': 'returned_to_front_desk',
  'returned_to_front_desk': 'doctor'
};

const ROLE_TO_STAGE: Record<string, string> = {
  [UserRole.FRONT_DESK]: 'front_desk',
  [UserRole.NURSE]: 'nurse',
  [UserRole.DOCTOR]: 'doctor',
  [UserRole.LAB]: 'lab',
  [UserRole.XRAY]: 'xray',
  [UserRole.PHARMACY]: 'pharmacy',
  [UserRole.BILLING]: 'billing'
};

const STAGE_TO_ROLE: Record<string, UserRole> = {
  'front_desk': UserRole.FRONT_DESK,
  'nurse': UserRole.NURSE,
  'doctor': UserRole.DOCTOR,
  'gynae': UserRole.ADMIN,
  'lab': UserRole.LAB,
  'xray': UserRole.XRAY,
  'pharmacy': UserRole.PHARMACY,
  'billing': UserRole.BILLING,
  'returned_to_front_desk': UserRole.FRONT_DESK
};

const STAGE_TO_QUEUE_MODULE: Record<string, ModulePermission[]> = {
  'front_desk': [ModulePermission.QUEUE_FRONT_DESK],
  'nurse': [ModulePermission.QUEUE_NURSE],
  'doctor': [ModulePermission.QUEUE_DOCTOR],
  'gynae': [ModulePermission.QUEUE_GYNAE],
  'lab': [ModulePermission.QUEUE_LAB],
  'xray': [ModulePermission.QUEUE_XRAY],
  'pharmacy': [ModulePermission.QUEUE_PHARMACY],
  'billing': [ModulePermission.QUEUE_BILLING],
  'returned_to_front_desk': [ModulePermission.QUEUE_FRONT_DESK]
};

async function ensureXrayTestsForVisit(visit: any, requestedBy: string): Promise<void> {
  const xrayOrders = visit.stages?.doctor?.xrayOrders || visit.stages?.doctor?.xrayTests;
  if (!xrayOrders || !Array.isArray(xrayOrders) || xrayOrders.length === 0) return;

  const existing = await XrayTest.find({
    visit: visit._id,
    status: { $in: ['pending', 'in_progress'] },
  }).select('testName');
  const existingNames = new Set(
    existing.map((t) => t.testName.toLowerCase().trim())
  );

  const xrayTestCount = await XrayTest.countDocuments();
  let createdCount = 0;

  for (const xrayOrder of xrayOrders) {
    const testName =
      typeof xrayOrder === 'string'
        ? xrayOrder
        : xrayOrder?.testName || xrayOrder?.name;
    if (!testName || typeof testName !== 'string') continue;

    const testNameLower = testName.toLowerCase().trim();
    if (existingNames.has(testNameLower)) continue;

    const testNumber = `XR${String(xrayTestCount + createdCount + 1).padStart(6, '0')}`;
    let serviceChargeId = null;
    let testCategory =
      typeof xrayOrder === 'object' ? xrayOrder.category || 'imaging' : 'imaging';
    let description = '';

    if (typeof xrayOrder === 'object' && xrayOrder.serviceChargeId) {
      try {
        const serviceCharge = await ServiceCharge.findById(xrayOrder.serviceChargeId);
        if (serviceCharge) {
          serviceChargeId = serviceCharge._id;
          testCategory = serviceCharge.category || testCategory;
          description = serviceCharge.description || '';
        }
      } catch {
        // non-blocking
      }
    }

    const doctorId =
      visit.assignedDoctor?.toString?.() ||
      visit.stages?.doctor?.clockedInBy?.toString?.() ||
      requestedBy;

    await XrayTest.create({
      testNumber,
      patient: visit.patient,
      doctor: doctorId,
      visit: visit._id,
      branchId: visit.branchId,
      testName,
      testCategory,
      description,
      serviceCharge: serviceChargeId,
      status: 'pending',
      priority: 'routine',
      requestedBy,
      requestedAt: new Date(),
    });

    existingNames.add(testNameLower);
    createdCount++;
  }
}

async function ensureLabTestsForVisit(visit: any, requestedBy: string): Promise<void> {
  const labOrders = visit.stages?.doctor?.labOrders;
  if (!labOrders || !Array.isArray(labOrders) || labOrders.length === 0) return;

  const existing = await LabTest.find({
    visit: visit._id,
    status: { $in: ['pending', 'in_progress'] },
  }).select('testName');
  const existingNames = new Set(
    existing.map((t) => t.testName.toLowerCase().trim())
  );

  const labTestCount = await LabTest.countDocuments();
  let createdCount = 0;

  for (const labOrder of labOrders) {
    const testName =
      typeof labOrder === 'string'
        ? labOrder
        : labOrder?.testName || labOrder?.name;
    if (!testName || typeof testName !== 'string') continue;

    const testNameLower = testName.toLowerCase().trim();
    if (existingNames.has(testNameLower)) continue;

    const testNumber = `LAB${String(labTestCount + createdCount + 1).padStart(6, '0')}`;
    let serviceChargeId = null;
    let testCategory =
      typeof labOrder === 'object' ? labOrder.category || 'laboratory' : 'laboratory';
    let description = '';

    if (typeof labOrder === 'object' && labOrder.serviceChargeId) {
      try {
        const serviceCharge = await ServiceCharge.findById(labOrder.serviceChargeId);
        if (serviceCharge) {
          serviceChargeId = serviceCharge._id;
          testCategory = serviceCharge.category || testCategory;
          description = serviceCharge.description || '';
        }
      } catch {
        // non-blocking
      }
    }

    const doctorId =
      visit.assignedDoctor?.toString?.() ||
      visit.stages?.doctor?.clockedInBy?.toString?.() ||
      requestedBy;

    await LabTest.create({
      testNumber,
      patient: visit.patient,
      doctor: doctorId,
      visit: visit._id,
      branchId: visit.branchId,
      testName,
      testCategory,
      description,
      serviceCharge: serviceChargeId,
      status: 'pending',
      priority: 'routine',
      requestedBy,
      requestedAt: new Date(),
    });

    existingNames.add(testNameLower);
    createdCount++;
  }
}

function getStageFieldName(stage: string): string {
  const stageMap: Record<string, string> = {
    'front_desk': 'frontDesk',
    'nurse': 'nurse',
    'doctor': 'doctor',
    'lab': 'lab',
    'xray': 'xray',
    'pharmacy': 'pharmacy',
    'billing': 'billing',
    'returned_to_front_desk': 'returnedToFrontDesk'
  };
  return stageMap[stage] || stage;
}

export async function POST(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const body = await req.json();

      if (!body.visitId) {
        return NextResponse.json(
          { error: 'Visit ID is required' },
          { status: 400 }
        );
      }

      const visit = await PatientVisit.findById(body.visitId)
        .populate('patient', 'patientId firstName lastName phoneNumber email');

      if (!visit) {
        return NextResponse.json(
          { error: 'Visit not found' },
          { status: 404 }
        );
      }

      if (visit.status !== 'in_progress') {
        return NextResponse.json(
          { error: 'Visit is not in progress' },
          { status: 400 }
        );
      }

      const userRole = session.user.role as UserRole;

      const currentStage = visit.currentStage;
      let nextStage = body.targetStage || DEFAULT_STAGE_WORKFLOW[currentStage as keyof typeof DEFAULT_STAGE_WORKFLOW];
      
      if (visit.labOnly && currentStage === 'lab' && !body.targetStage) {
        nextStage = 'billing';
      }
      
      if (!nextStage) {
        return NextResponse.json(
          { error: 'Invalid current stage or workflow' },
          { status: 400 }
        );
      }

      const transitionType = (body.transitionType as TransitionType) || undefined;
      const auth = canUserPerformTransition(userRole, currentStage, nextStage, {
        labClockedIn: Boolean(visit.stages?.lab?.clockedInAt),
        effectiveModules: (session.user.effectiveModules || []) as ModulePermission[],
      });

      if (!auth.allowed) {
        return NextResponse.json(
          { error: auth.reason || `Cannot transition from ${currentStage} to ${nextStage}` },
          { status: 403 }
        );
      }

      const callbackToDoctor =
        isDoctorCallback(currentStage, nextStage) ||
        transitionType === 'callback';

      const currentStageField = getStageFieldName(visit.currentStage);
      const updateData: any = {
        [`stages.${currentStageField}.clockedOutBy`]: session.user.id,
        [`stages.${currentStageField}.clockedOutAt`]: new Date()
      };

      if (nextStage === 'completed') {
        updateData.currentStage = 'completed';
        updateData.status = 'completed';
        updateData.encounterStatus = 'completed_locked';
      } else {
        updateData.currentStage = nextStage;
        // Ensure status remains 'in_progress' when transferring to billing or other stages
        // This is critical for the visit to appear in the queue
        if (visit.status !== 'in_progress') {
          updateData.status = 'in_progress';
        }
        
        // Clear clock-in/out data for destination stage to allow staff to clock in again
        // when patient is sent back to a stage they've already visited
        const nextStageField = getStageFieldName(nextStage);
        updateData[`stages.${nextStageField}.clockedInAt`] = null;
        updateData[`stages.${nextStageField}.clockedInBy`] = null;
        updateData[`stages.${nextStageField}.clockedOutAt`] = null;
        updateData[`stages.${nextStageField}.clockedOutBy`] = null;
      }

      if (callbackToDoctor) {
        updateData.encounterStatus = 'open';
      } else if (currentStage === 'doctor' && nextStage !== 'doctor' && nextStage !== 'completed') {
        updateData.encounterStatus = 'submitted';
      }

      if (body.notes) {
        updateData[`stages.${currentStageField}.notes`] = body.notes;
      }

      if (body.nextAction) {
        updateData[`stages.${currentStageField}.nextAction`] = body.nextAction;
      }

      if (body.vitalSigns && currentStageField === 'nurse') {
        updateData[`stages.nurse.vitalSigns`] = body.vitalSigns;
      }

      if (body.diagnosis && currentStageField === 'doctor') {
        updateData[`stages.doctor.diagnosis`] = body.diagnosis;
      }

      if (nextStage !== 'completed') {
        const nextRole = STAGE_TO_ROLE[nextStage];
        const nextQueueModules = STAGE_TO_QUEUE_MODULE[nextStage] || [];
        if (nextRole) {
          const visitBranchId = typeof visit.branchId === 'object' && visit.branchId?._id 
            ? visit.branchId._id.toString() 
            : visit.branchId?.toString();
          
          const nextStaffMembers = await User.find({
            $or: [
              { role: nextRole },
              { additionalModules: { $in: nextQueueModules } }
            ],
            branchId: visitBranchId,
            isActive: true
          });

          let targetStaffMembers = nextStaffMembers;
          if (nextStage === 'doctor') {
            const assignedDoctorId = visit.assignedDoctor?.toString();
            if (assignedDoctorId) {
              targetStaffMembers = nextStaffMembers.filter(
                (staff) => staff._id.toString() === assignedDoctorId
              );
            }
          }

          if (targetStaffMembers.length > 0) {
            const notifications = targetStaffMembers.map(staff => ({
              recipient: staff.email,
              subject: `New Patient Handoff - ${(visit.patient as any).firstName} ${(visit.patient as any).lastName}`,
              message: `A patient has been handed off to ${nextRole}.\n\nVisit Number: ${visit.visitNumber}\nPatient: ${(visit.patient as any).firstName} ${(visit.patient as any).lastName}\nStage: ${nextStage}\n\nPlease attend to the patient.`,
              type: 'email' as const
            }));

            await sendBulkNotifications(notifications);

            for (const staff of targetStaffMembers) {
              await createInAppNotification({
                recipientId: staff._id.toString(),
                branchId: visitBranchId,
                title: `New Patient in ${nextStage.replace('_', ' ').toUpperCase()} Queue`,
                message: `${(visit.patient as any).firstName} ${(visit.patient as any).lastName} (${visit.visitNumber}) has been handed off to your department.`,
                type: 'info',
                relatedModel: 'PatientVisit',
                relatedId: visit._id.toString(),
                actionUrl: `/visits/${visit._id}`,
                senderId: session.user.id
              });
            }
          }
        }
      }

      // Update appointment status to COMPLETED when visit is completed via handoff
      if (nextStage === 'completed' && visit.appointment) {
        await Appointment.findByIdAndUpdate(
          visit.appointment,
          { status: 'COMPLETED' },
          { new: true }
        );
      }

      if (nextStage === 'lab') {
        await ensureLabTestsForVisit(visit, session.user.id);
      }

      if (nextStage === 'xray') {
        await ensureXrayTestsForVisit(visit, session.user.id);
      }

      console.log('Handoff update data:', {
        visitId: body.visitId,
        currentStage: visit.currentStage,
        nextStage: nextStage,
        currentStatus: visit.status,
        updateData: updateData
      });

      const updatedVisit = await PatientVisit.findByIdAndUpdate(
        body.visitId,
        updateData,
        { new: true }
      )
        .populate('patient', 'patientId firstName lastName phoneNumber email dateOfBirth gender')
        .populate('appointment')
        .populate('branchId', 'name address city state')
        .populate('stages.frontDesk.clockedInBy', 'firstName lastName email role')
        .populate('stages.frontDesk.clockedOutBy', 'firstName lastName email role')
        .populate('stages.nurse.clockedInBy', 'firstName lastName email role')
        .populate('stages.nurse.clockedOutBy', 'firstName lastName email role')
        .populate('stages.doctor.clockedInBy', 'firstName lastName email role')
        .populate('stages.doctor.clockedOutBy', 'firstName lastName email role')
        .populate('stages.gynae.clockedInBy', 'firstName lastName email role')
        .populate('stages.gynae.clockedOutBy', 'firstName lastName email role')
        .populate('stages.gynae.referredByDoctor', 'firstName lastName email role')
        .populate('stages.lab.clockedInBy', 'firstName lastName email role')
        .populate('stages.lab.clockedOutBy', 'firstName lastName email role')
        .populate('stages.xray.clockedInBy', 'firstName lastName email role')
        .populate('stages.xray.clockedOutBy', 'firstName lastName email role')
        .populate('stages.pharmacy.clockedInBy', 'firstName lastName email role')
        .populate('stages.pharmacy.clockedOutBy', 'firstName lastName email role')
        .populate('stages.billing.clockedInBy', 'firstName lastName email role')
        .populate('stages.billing.clockedOutBy', 'firstName lastName email role')
        .populate('stages.returnedToFrontDesk.clockedInBy', 'firstName lastName email role')
        .populate('stages.returnedToFrontDesk.clockedOutBy', 'firstName lastName email role');

      console.log('Handoff completed:', {
        visitId: body.visitId,
        updatedVisitId: updatedVisit?._id,
        currentStage: updatedVisit?.currentStage,
        status: updatedVisit?.status,
        nextStage: nextStage,
        branchId: updatedVisit?.branchId
      });

      let autoGeneratedInvoice = null;
      if (nextStage === 'billing' && body.autoGenerateInvoice !== false) {
        try {
          const existingInvoice = await checkExistingInvoice(body.visitId);
          if (!existingInvoice) {
            autoGeneratedInvoice = await generateInvoiceFromVisit(
              body.visitId,
              session.user.id,
              body.pricing || {}
            );
          } else {
            autoGeneratedInvoice = existingInvoice;
          }
        } catch (invoiceError: any) {
          console.error('Auto-generate invoice error (non-blocking):', invoiceError);
        }
      }

      console.log('Handoff completed:', {
        visitId: body.visitId,
        updatedVisitId: updatedVisit?._id,
        currentStage: updatedVisit?.currentStage,
        status: updatedVisit?.status,
        nextStage: nextStage
      });

      const responseMessage = nextStage === 'completed' 
        ? 'Visit completed successfully'
        : `Patient handed off to ${nextStage.replace('_', ' ')} successfully`;
      
      const response: any = {
        message: responseMessage,
        visit: updatedVisit
      };

      if (autoGeneratedInvoice) {
        response.invoice = autoGeneratedInvoice;
        response.message += '. Invoice automatically generated.';
      }

      return NextResponse.json(response, { status: 200 });

    } catch (error: any) {
      console.error('Handoff error:', error);
      return NextResponse.json(
        { error: 'Failed to hand off patient', message: error.message },
        { status: 500 }
      );
    }
  });
}
