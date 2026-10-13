import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import PatientVisit from '@/models/PatientVisit';
import Prescription from '@/models/Prescription';
import LabTest from '@/models/LabTest';
import XrayTest from '@/models/XrayTest';
import ServiceCharge from '@/models/ServiceCharge';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { ModulePermission } from '@/types/emr';

export async function POST(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();

      const body = await req.json();
      const isAddendumOnly = body.mode === 'addendum';

      if (!body.visitId) {
        return NextResponse.json(
          { error: 'Visit ID is required' },
          { status: 400 }
        );
      }

      if (!isAddendumOnly && (!body.diagnosis || !body.diagnosis.trim())) {
        return NextResponse.json(
          { error: 'Diagnosis is required' },
          { status: 400 }
        );
      }

      const userRole = session.user.role as UserRole;
      const effectiveModules = (session.user.effectiveModules || []) as ModulePermission[];
      const hasDoctorPermission = effectiveModules.includes(ModulePermission.QUEUE_DOCTOR);

      if (userRole !== UserRole.DOCTOR && userRole !== UserRole.ADMIN && !hasDoctorPermission) {
        return NextResponse.json(
          { error: 'Only staff with doctor permissions can clock in and record consultation' },
          { status: 403 }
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

      if (visit.currentStage !== 'doctor') {
        return NextResponse.json(
          { 
            error: `Cannot clock in. Patient is currently at ${visit.currentStage} stage`,
            currentStage: visit.currentStage
          },
          { status: 400 }
        );
      }

      const encounterStatus = visit.encounterStatus || 'open';
      const isLockedEncounter = encounterStatus !== 'open' || visit.status === 'completed';

      // Allow re-clock in if doctor has already clocked out (patient was sent back)
      // Only prevent if doctor is currently clocked in (hasn't clocked out yet)
      if (visit.stages.doctor?.clockedInAt && !visit.stages.doctor?.clockedOutAt) {
        return NextResponse.json(
          { error: 'Doctor has already clocked in for this visit. Please clock out before clocking in again.' },
          { status: 400 }
        );
      }

      const updateData: any = {
        'stages.doctor.clockedInBy': session.user.id,
        'stages.doctor.clockedInAt': new Date(),
        // Update assignedDoctor to the doctor who is actually clocking in
        assignedDoctor: session.user.id
      };

      if (isLockedEncounter && !isAddendumOnly) {
        return NextResponse.json(
          {
            error: 'Encounter is locked after submission. Use addendum mode for updates.',
            encounterStatus
          },
          { status: 409 }
        );
      }

      if (!isAddendumOnly) {
        updateData['stages.doctor.diagnosis'] = body.diagnosis.trim();
      }

      if (!isAddendumOnly && body.chiefComplaint && body.chiefComplaint.trim()) {
        updateData['stages.doctor.chiefComplaint'] = body.chiefComplaint.trim();
      }

      if (!isAddendumOnly && body.historyOfPresentIllness && body.historyOfPresentIllness.trim()) {
        updateData['stages.doctor.historyOfPresentIllness'] = body.historyOfPresentIllness.trim();
      }

      if (!isAddendumOnly && body.physicalExamination && body.physicalExamination.trim()) {
        updateData['stages.doctor.physicalExamination'] = body.physicalExamination.trim();
      }

      if (!isAddendumOnly && body.treatmentPlan && body.treatmentPlan.trim()) {
        updateData['stages.doctor.treatmentPlan'] = body.treatmentPlan.trim();
      }

      if (!isAddendumOnly && body.prescriptions && Array.isArray(body.prescriptions) && body.prescriptions.length > 0) {
        updateData['stages.doctor.prescriptions'] = body.prescriptions;
      }

      if (!isAddendumOnly && body.labOrders && Array.isArray(body.labOrders) && body.labOrders.length > 0) {
        updateData['stages.doctor.labOrders'] = body.labOrders;
      }

      if (!isAddendumOnly && body.xrayOrders && Array.isArray(body.xrayOrders) && body.xrayOrders.length > 0) {
        updateData['stages.doctor.xrayOrders'] = body.xrayOrders;
      }

      if (!isAddendumOnly && body.followUpInstructions && body.followUpInstructions.trim()) {
        updateData['stages.doctor.followUpInstructions'] = body.followUpInstructions.trim();
      }

      if (!isAddendumOnly && body.notes && body.notes.trim()) {
        updateData['stages.doctor.notes'] = body.notes.trim();
      }

      if (!isAddendumOnly && body.gynaeReferral && body.gynaeReferral.referred) {
        updateData['stages.doctor.gynaeReferral'] = {
          referred: true,
          referredAt: new Date(),
          reason: body.gynaeReferral.reason || undefined,
          notes: body.gynaeReferral.notes || undefined,
          urgency: body.gynaeReferral.urgency || 'routine',
        };
        updateData['stages.gynae.referredByDoctor'] = session.user.id;
        updateData['stages.gynae.referralReason'] = body.gynaeReferral.reason || undefined;
        updateData['stages.gynae.referralNotes'] = body.gynaeReferral.notes || undefined;
        updateData['stages.gynae.referralUrgency'] = body.gynaeReferral.urgency || 'routine';

        if (body.transferDirectlyToGynae) {
          updateData.currentStage = 'gynae';
          updateData['stages.doctor.clockedOutBy'] = session.user.id;
          updateData['stages.doctor.clockedOutAt'] = new Date();
          updateData['stages.doctor.nextAction'] = 'Referred to Gynaecology Clinic';
        }
      }

      if (isAddendumOnly) {
        const hasAddendumContent = Boolean(
          body.symptomsUpdate?.trim() ||
          body.diagnosisUpdate?.trim() ||
          body.addendumNote?.trim()
        );
        if (!hasAddendumContent) {
          return NextResponse.json(
            { error: 'Addendum requires symptoms update, diagnosis update, or note.' },
            { status: 400 }
          );
        }
        updateData.$push = {
          'stages.doctor.addendums': {
            addedBy: session.user.id,
            addedAt: new Date(),
            symptomsUpdate: body.symptomsUpdate?.trim() || undefined,
            diagnosisUpdate: body.diagnosisUpdate?.trim() || undefined,
            note: body.addendumNote?.trim() || undefined
          }
        };
      }

      const pushPayload = updateData.$push;
      if (pushPayload) {
        delete updateData.$push;
      }
      const updateOps: any = { $set: updateData };
      if (pushPayload) {
        updateOps.$push = pushPayload;
      }

      const updatedVisit = await PatientVisit.findByIdAndUpdate(
        body.visitId,
        updateOps,
        { new: true }
      )
        .populate('patient', 'patientId firstName lastName phoneNumber email dateOfBirth gender')
        .populate('appointment')
        .populate('branchId', 'name address city state')
        .populate('assignedDoctor', 'firstName lastName email')
        .populate('stages.frontDesk.clockedInBy', 'firstName lastName email role')
        .populate('stages.frontDesk.clockedOutBy', 'firstName lastName email role')
        .populate('stages.nurse.clockedInBy', 'firstName lastName email role')
        .populate('stages.nurse.clockedOutBy', 'firstName lastName email role')
        .populate('stages.doctor.clockedInBy', 'firstName lastName email role')
        .populate('stages.doctor.clockedOutBy', 'firstName lastName email role')
        .populate('stages.lab.clockedInBy', 'firstName lastName email role')
        .populate('stages.lab.clockedOutBy', 'firstName lastName email role')
        .populate('stages.pharmacy.clockedInBy', 'firstName lastName email role')
        .populate('stages.pharmacy.clockedOutBy', 'firstName lastName email role')
        .populate('stages.billing.clockedInBy', 'firstName lastName email role')
        .populate('stages.billing.clockedOutBy', 'firstName lastName email role')
        .populate('stages.returnedToFrontDesk.clockedInBy', 'firstName lastName email role')
        .populate('stages.returnedToFrontDesk.clockedOutBy', 'firstName lastName email role');

      // Handle prescriptions - update existing or create new
      if (!isAddendumOnly && body.prescriptions && Array.isArray(body.prescriptions) && body.prescriptions.length > 0) {
        // Map prescription data to match the Prescription model
        const medications = body.prescriptions.map((rx: any) => ({
          name: rx.medicineName,
          dosage: rx.dosage,
          frequency: rx.frequency,
          duration: rx.duration,
          instructions: rx.instructions || '',
          quantity: 1 // Default quantity, can be updated by pharmacy
        }));

        // Check if prescriptions already exist for this visit (callback scenario)
        const existingPrescriptions = await Prescription.find({
          visit: body.visitId,
          status: { $ne: 'cancelled' }
        });

        if (existingPrescriptions.length > 0) {
          // Update existing prescriptions - cancel old ones and create updated ones
          await Prescription.updateMany(
            { visit: body.visitId, status: { $ne: 'cancelled' } },
            { status: 'cancelled', updatedAt: new Date() }
          );

          // Create new prescriptions with updated data
          const prescriptionCount = await Prescription.countDocuments();
          const prescriptionNumber = `RX${String(prescriptionCount + 1).padStart(6, '0')}`;

          await Prescription.create({
            prescriptionNumber,
            patient: visit.patient,
            doctor: session.user.id,
            visit: body.visitId,
            branchId: visit.branchId,
            medications,
            diagnosis: body.diagnosis,
            notes: body.notes || '',
            status: 'active'
          });
        } else {
          // Create new prescriptions
          const prescriptionCount = await Prescription.countDocuments();
          const prescriptionNumber = `RX${String(prescriptionCount + 1).padStart(6, '0')}`;

          await Prescription.create({
            prescriptionNumber,
            patient: visit.patient,
            doctor: session.user.id,
            visit: body.visitId,
            branchId: visit.branchId,
            medications,
            diagnosis: body.diagnosis,
            notes: body.notes || '',
            status: 'active'
          });
        }
      }

      // Handle lab orders - update existing or create new
      if (!isAddendumOnly && body.labOrders && Array.isArray(body.labOrders) && body.labOrders.length > 0) {
        // Check if lab tests already exist for this visit (callback scenario)
        const existingLabTests = await LabTest.find({
          visit: body.visitId,
          status: { $ne: 'cancelled' }
        });

        // Cancel existing lab tests that haven't been completed (callback scenario)
        if (existingLabTests.length > 0) {
          await LabTest.updateMany(
            { 
              visit: body.visitId, 
              status: { $nin: ['completed', 'cancelled'] }
            },
            { 
              status: 'cancelled', 
              updatedAt: new Date(),
              notes: 'Cancelled due to lab order modification by doctor'
            }
          );
        }

        // Create new LabTest documents for updated lab orders
        // Get all existing test names (including cancelled) to avoid duplicates
        const allExistingTests = await LabTest.find({ 
          visit: body.visitId
        });
        const existingTestNames = new Set(allExistingTests.map(t => t.testName.toLowerCase().trim()));
        
        const labTestCount = await LabTest.countDocuments();
        let createdCount = 0;
        
        for (let i = 0; i < body.labOrders.length; i++) {
          const labOrder = body.labOrders[i];
          const testNameLower = labOrder.testName.toLowerCase().trim();
          
          // Skip if this test already exists for this visit (to avoid duplicates)
          // Note: We're creating new tests even if cancelled ones exist, as this is a modification
          const hasActiveTest = allExistingTests.some(t => 
            t.testName.toLowerCase().trim() === testNameLower && 
            !['cancelled', 'completed'].includes(t.status)
          );
          
          if (hasActiveTest) {
            console.log(`Skipping duplicate active lab test: ${labOrder.testName} for visit ${body.visitId}`);
            continue;
          }
          
          const testNumber = `LAB${String(labTestCount + createdCount + 1).padStart(6, '0')}`;

          // Fetch service charge details if serviceChargeId is provided
          let serviceChargeId = null;
          let testCategory = labOrder.category || 'laboratory';
          let description = '';

          if (labOrder.serviceChargeId) {
            try {
              const serviceCharge = await ServiceCharge.findById(labOrder.serviceChargeId);
              if (serviceCharge) {
                serviceChargeId = serviceCharge._id;
                testCategory = serviceCharge.category || 'laboratory';
                description = serviceCharge.description || '';
              }
            } catch (error) {
              console.error('Error fetching service charge:', error);
            }
          }

          await LabTest.create({
            testNumber,
            patient: visit.patient,
            doctor: session.user.id,
            visit: body.visitId,
            branchId: visit.branchId,
            testName: labOrder.testName,
            testCategory,
            description,
            serviceCharge: serviceChargeId,
            status: 'pending',
            priority: 'routine',
            requestedBy: session.user.id,
            requestedAt: new Date()
          });
          
          createdCount++;
          existingTestNames.add(testNameLower); // Add to set to prevent duplicates in same batch
        }
      }

      // Handle X-Ray orders - update existing or create new
      if (!isAddendumOnly && body.xrayOrders && Array.isArray(body.xrayOrders) && body.xrayOrders.length > 0) {
        const allExistingXrayTests = await XrayTest.find({ 
          visit: body.visitId
        });
        const existingXrayTestNames = new Set(allExistingXrayTests.map(t => t.testName.toLowerCase().trim()));
        
        const xrayTestCount = await XrayTest.countDocuments();
        let createdXrayCount = 0;
        
        for (let i = 0; i < body.xrayOrders.length; i++) {
          const xrayOrder = body.xrayOrders[i];
          const testName = typeof xrayOrder === 'string' ? xrayOrder : xrayOrder.testName || xrayOrder.name;
          if (!testName || typeof testName !== 'string') continue;
          
          const testNameLower = testName.toLowerCase().trim();
          
          const hasActiveTest = allExistingXrayTests.some(t => 
            t.testName.toLowerCase().trim() === testNameLower && 
            !['cancelled', 'completed'].includes(t.status)
          );
          
          if (hasActiveTest) {
            console.log(`Skipping duplicate active X-Ray test: ${testName} for visit ${body.visitId}`);
            continue;
          }
          
          const testNumber = `XR${String(xrayTestCount + createdXrayCount + 1).padStart(6, '0')}`;

          let serviceChargeId = null;
          let testCategory = typeof xrayOrder === 'object' ? xrayOrder.category || 'imaging' : 'imaging';
          let description = '';

          if (typeof xrayOrder === 'object' && xrayOrder.serviceChargeId) {
            try {
              const serviceCharge = await ServiceCharge.findById(xrayOrder.serviceChargeId);
              if (serviceCharge) {
                serviceChargeId = serviceCharge._id;
                testCategory = serviceCharge.category || 'imaging';
                description = serviceCharge.description || '';
              }
            } catch (error) {
              console.error('Error fetching service charge for X-Ray:', error);
            }
          }

          await XrayTest.create({
            testNumber,
            patient: visit.patient,
            doctor: session.user.id,
            visit: body.visitId,
            branchId: visit.branchId,
            testName,
            testCategory,
            description,
            serviceCharge: serviceChargeId,
            status: 'pending',
            priority: 'routine',
            requestedBy: session.user.id,
            requestedAt: new Date()
          });
          
          createdXrayCount++;
          existingXrayTestNames.add(testNameLower);
        }
      }

      return NextResponse.json(
        {
          message: isAddendumOnly
            ? 'Encounter addendum recorded successfully'
            : 'Consultation recorded and clocked in successfully',
          visit: updatedVisit
        },
        { status: 200 }
      );

    } catch (error: any) {
      console.error('Doctor clock-in error:', error);
      return NextResponse.json(
        { error: 'Failed to clock in and record consultation', message: error.message },
        { status: 500 }
      );
    }
  });
}
