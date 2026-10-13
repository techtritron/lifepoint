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

      if (!body.visitId) {
        return NextResponse.json(
          { error: 'Visit ID is required' },
          { status: 400 }
        );
      }

      if (!body.diagnosis || !body.diagnosis.trim()) {
        return NextResponse.json(
          { error: 'Gynaecology diagnosis is required' },
          { status: 400 }
        );
      }

      const userRole = session.user.role as UserRole;
      const effectiveModules = (session.user.effectiveModules || []) as ModulePermission[];
      const hasGynaePermission =
        effectiveModules.includes(ModulePermission.QUEUE_GYNAE) ||
        effectiveModules.includes(ModulePermission.GYNAE);

      // Strict Super Admin Access
      if (userRole !== UserRole.ADMIN && !hasGynaePermission) {
        return NextResponse.json(
          { error: 'Only Super Admin / Gynaecology Specialists have access to this consultation module' },
          { status: 403 }
        );
      }

      const visit = await PatientVisit.findById(body.visitId)
        .populate('patient', 'patientId firstName lastName phoneNumber email gender dateOfBirth');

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

      if (visit.currentStage !== 'gynae') {
        return NextResponse.json(
          {
            error: `Cannot clock in for Gynaecology. Patient is currently at ${visit.currentStage} stage`,
            currentStage: visit.currentStage,
          },
          { status: 400 }
        );
      }

      const lmpDate = body.lmp ? new Date(body.lmp) : undefined;
      let eddDate = body.edd ? new Date(body.edd) : undefined;
      let calculatedWeeks: number | undefined = body.gestationalAgeWeeks ? Number(body.gestationalAgeWeeks) : undefined;
      let calculatedDays: number | undefined = body.gestationalAgeDays ? Number(body.gestationalAgeDays) : undefined;

      // Auto-calculate EDD and Gestational Age from LMP using Naegele's rule if LMP is provided
      if (lmpDate && !isNaN(lmpDate.getTime())) {
        if (!eddDate) {
          eddDate = new Date(lmpDate.getTime() + 280 * 24 * 60 * 60 * 1000);
        }
        if (calculatedWeeks === undefined) {
          const diffMs = Date.now() - lmpDate.getTime();
          if (diffMs > 0) {
            const totalDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
            calculatedWeeks = Math.floor(totalDays / 7);
            calculatedDays = totalDays % 7;
          }
        }
      }

      const updateData: any = {
        'stages.gynae.clockedInBy': session.user.id,
        'stages.gynae.clockedInAt': new Date(),
        assignedGynae: session.user.id,
        'stages.gynae.diagnosis': body.diagnosis.trim(),
      };

      if (lmpDate) updateData['stages.gynae.lmp'] = lmpDate;
      if (eddDate) updateData['stages.gynae.edd'] = eddDate;
      if (calculatedWeeks !== undefined) updateData['stages.gynae.gestationalAgeWeeks'] = calculatedWeeks;
      if (calculatedDays !== undefined) updateData['stages.gynae.gestationalAgeDays'] = calculatedDays;

      if (body.gravida !== undefined && body.gravida !== '') updateData['stages.gynae.gravida'] = Number(body.gravida);
      if (body.para !== undefined && body.para !== '') updateData['stages.gynae.para'] = Number(body.para);
      if (body.abortions !== undefined && body.abortions !== '') updateData['stages.gynae.abortions'] = Number(body.abortions);
      if (body.livingChildren !== undefined && body.livingChildren !== '') updateData['stages.gynae.livingChildren'] = Number(body.livingChildren);

      if (body.menarcheAge !== undefined && body.menarcheAge !== '') updateData['stages.gynae.menarcheAge'] = Number(body.menarcheAge);
      if (body.cycleLengthDays !== undefined && body.cycleLengthDays !== '') updateData['stages.gynae.cycleLengthDays'] = Number(body.cycleLengthDays);
      if (body.flowDurationDays !== undefined && body.flowDurationDays !== '') updateData['stages.gynae.flowDurationDays'] = Number(body.flowDurationDays);
      if (body.flowIntensity) updateData['stages.gynae.flowIntensity'] = body.flowIntensity;
      if (body.dysmenorrhea) updateData['stages.gynae.dysmenorrhea'] = body.dysmenorrhea;
      if (body.intermenstrualBleeding !== undefined) updateData['stages.gynae.intermenstrualBleeding'] = Boolean(body.intermenstrualBleeding);

      if (body.contraceptiveMethod) updateData['stages.gynae.contraceptiveMethod'] = body.contraceptiveMethod;
      if (body.contraceptiveNotes) updateData['stages.gynae.contraceptiveNotes'] = body.contraceptiveNotes;
      if (body.obstetricHistory) updateData['stages.gynae.obstetricHistory'] = body.obstetricHistory;
      if (body.gynaecologicalHistory) updateData['stages.gynae.gynaecologicalHistory'] = body.gynaecologicalHistory;

      if (body.externalGenitalia) updateData['stages.gynae.externalGenitalia'] = body.externalGenitalia;
      if (body.speculumFindings) updateData['stages.gynae.speculumFindings'] = body.speculumFindings;
      if (body.bimanualFindings) updateData['stages.gynae.bimanualFindings'] = body.bimanualFindings;
      if (body.cervixAppearance) updateData['stages.gynae.cervixAppearance'] = body.cervixAppearance;
      if (body.vaginalDischarge) updateData['stages.gynae.vaginalDischarge'] = body.vaginalDischarge;
      if (body.pelvicScanFindings) updateData['stages.gynae.pelvicScanFindings'] = body.pelvicScanFindings;

      if (body.chiefComplaint) updateData['stages.gynae.chiefComplaint'] = body.chiefComplaint;
      if (body.historyOfPresentIllness) updateData['stages.gynae.historyOfPresentIllness'] = body.historyOfPresentIllness;
      if (body.physicalExamination) updateData['stages.gynae.physicalExamination'] = body.physicalExamination;
      if (body.treatmentPlan) updateData['stages.gynae.treatmentPlan'] = body.treatmentPlan;
      if (body.followUpInstructions) updateData['stages.gynae.followUpInstructions'] = body.followUpInstructions;
      if (body.notes) updateData['stages.gynae.notes'] = body.notes;

      // Handle Prescriptions
      if (body.prescriptions && Array.isArray(body.prescriptions) && body.prescriptions.length > 0) {
        updateData['stages.gynae.prescriptions'] = body.prescriptions;

        const branchId =
          typeof visit.branchId === 'object' && visit.branchId?._id
            ? visit.branchId._id.toString()
            : visit.branchId?.toString();

        const prescriptionCount = await Prescription.countDocuments();
        const prescriptionNumber = `RX${String(prescriptionCount + 1).padStart(6, '0')}`;

        const createdPrescription = await Prescription.create({
          prescriptionNumber,
          patient: visit.patient,
          doctor: session.user.id,
          branchId,
          medications: body.prescriptions.map((p: any) => ({
            name: p.medicineName,
            dosage: p.dosage || '1 unit',
            frequency: p.frequency || 'Daily',
            duration: p.duration || '5 days',
            instructions: p.instructions,
          })),
          diagnosis: body.diagnosis.trim(),
          notes: body.notes,
        });

        updateData['stages.gynae.prescription'] = createdPrescription._id;
      }

      // Handle Lab Orders
      if (body.labOrders && Array.isArray(body.labOrders) && body.labOrders.length > 0) {
        updateData['stages.gynae.labOrders'] = body.labOrders;

        const labCount = await LabTest.countDocuments();
        let createdLabCount = 0;

        for (const order of body.labOrders) {
          const testName = typeof order === 'string' ? order : order.testName;
          if (!testName) continue;

          let serviceChargeId = null;
          let testCategory = typeof order === 'object' ? order.category || 'laboratory' : 'laboratory';

          if (typeof order === 'object' && order.serviceChargeId) {
            try {
              const sc = await ServiceCharge.findById(order.serviceChargeId);
              if (sc) {
                serviceChargeId = sc._id;
                testCategory = sc.category || testCategory;
              }
            } catch {}
          }

          const testNumber = `LAB${String(labCount + createdLabCount + 1).padStart(6, '0')}`;
          await LabTest.create({
            testNumber,
            patient: visit.patient,
            doctor: session.user.id,
            visit: visit._id,
            branchId: visit.branchId,
            testName,
            testCategory,
            serviceCharge: serviceChargeId,
            status: 'pending',
            priority: 'routine',
            requestedBy: session.user.id,
            requestedAt: new Date(),
          });
          createdLabCount++;
        }
      }

      // Handle Imaging / Pelvic Scan Orders
      if (body.xrayOrders && Array.isArray(body.xrayOrders) && body.xrayOrders.length > 0) {
        updateData['stages.gynae.xrayOrders'] = body.xrayOrders;

        const scanCount = await XrayTest.countDocuments();
        let createdScanCount = 0;

        for (const order of body.xrayOrders) {
          const testName = typeof order === 'string' ? order : order.testName;
          if (!testName) continue;

          let serviceChargeId = null;
          let testCategory = typeof order === 'object' ? order.category || 'imaging' : 'imaging';

          if (typeof order === 'object' && order.serviceChargeId) {
            try {
              const sc = await ServiceCharge.findById(order.serviceChargeId);
              if (sc) {
                serviceChargeId = sc._id;
                testCategory = sc.category || testCategory;
              }
            } catch {}
          }

          const testNumber = `XR${String(scanCount + createdScanCount + 1).padStart(6, '0')}`;
          await XrayTest.create({
            testNumber,
            patient: visit.patient,
            doctor: session.user.id,
            visit: visit._id,
            branchId: visit.branchId,
            testName,
            testCategory,
            serviceCharge: serviceChargeId,
            status: 'pending',
            priority: 'routine',
            requestedBy: session.user.id,
            requestedAt: new Date(),
          });
          createdScanCount++;
        }
      }

      const updatedVisit = await PatientVisit.findByIdAndUpdate(
        body.visitId,
        { $set: updateData },
        { new: true }
      )
        .populate('patient', 'patientId firstName lastName phoneNumber email dateOfBirth gender')
        .populate('appointment')
        .populate('branchId', 'name address city state')
        .populate('assignedGynae', 'firstName lastName email role')
        .populate('stages.gynae.clockedInBy', 'firstName lastName email role')
        .populate('stages.gynae.referredByDoctor', 'firstName lastName email role');

      return NextResponse.json({
        message: 'Gynaecology consultation and assessment recorded successfully',
        visit: updatedVisit,
      });
    } catch (error: any) {
      console.error('Gynae clock-in error:', error);
      return NextResponse.json(
        { error: 'Failed to record Gynaecology consultation', message: error.message },
        { status: 500 }
      );
    }
  });
}
