import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Admission, { AdmissionStatus } from '@/models/Admission';
import InpatientNursingChart from '@/models/InpatientNursingChart';
import NursingReport from '@/models/NursingReport';
import Pharmacy from '@/models/Pharmacy';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.NURSE, UserRole.DOCTOR, UserRole.ADMIN, UserRole.PHARMACY])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json({ error: 'Invalid admission ID' }, { status: 400 });
        }

        const admission = await Admission.findById(id).populate('patientId');
        if (!admission) {
          return NextResponse.json({ error: 'Admission not found' }, { status: 404 });
        }

        if (!canAccessResource(session.user, admission.branchId)) {
          return NextResponse.json({ error: 'Forbidden. Branch access denied.' }, { status: 403 });
        }

        let nursingChart = await InpatientNursingChart.findOne({ admissionId: id })
          .populate('vitalSigns.recordedBy', 'firstName lastName role')
          .populate('fluidEntries.recordedBy', 'firstName lastName role')
          .populate('treatmentEntries.administeredBy', 'firstName lastName role')
          .populate('treatmentEntries.pharmacyItemId', 'productName price')
          .populate('shiftNotes.nurseId', 'firstName lastName role')
          .lean();

        if (!nursingChart) {
          const newChart = await InpatientNursingChart.create({
            admissionId: id,
            patientId: admission.patientId._id || admission.patientId,
            branchId: admission.branchId,
            vitalSigns: [],
            fluidEntries: [],
            treatmentEntries: [],
            shiftNotes: [],
            createdBy: session.user.id
          });

          nursingChart = await InpatientNursingChart.findById(newChart._id).lean();
        }

        return NextResponse.json({
          nursingChart,
          admission
        });

      } catch (error: any) {
        console.error('Get nursing chart error:', error);
        return NextResponse.json(
          { error: 'Failed to fetch nursing chart', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.NURSE, UserRole.DOCTOR, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json({ error: 'Invalid admission ID' }, { status: 400 });
        }

        const admission = await Admission.findById(id);
        if (!admission) {
          return NextResponse.json({ error: 'Admission not found' }, { status: 404 });
        }

        if (admission.status === AdmissionStatus.DISCHARGED) {
          return NextResponse.json({ error: 'Cannot update chart for a discharged patient' }, { status: 400 });
        }

        if (!canAccessResource(session.user, admission.branchId)) {
          return NextResponse.json({ error: 'Forbidden. Branch access denied.' }, { status: 403 });
        }

        const body = await req.json();
        const { section } = body;

        let nursingChart = await InpatientNursingChart.findOne({ admissionId: id });
        if (!nursingChart) {
          nursingChart = await InpatientNursingChart.create({
            admissionId: id,
            patientId: admission.patientId,
            branchId: admission.branchId,
            vitalSigns: [],
            fluidEntries: [],
            treatmentEntries: [],
            shiftNotes: [],
            createdBy: session.user.id
          });
        }

        const now = new Date();
        const currentDateStr = body.date || now.toISOString().split('T')[0];
        const currentTimeStr = body.time || now.toTimeString().slice(0, 5);
        const recordDate = new Date(`${currentDateStr}T${currentTimeStr}:00`);

        if (section === 'vitals') {
          if (!body.bloodPressure && !body.pulse && !body.temperature && !body.respiratoryRate && !body.oxygenSaturation && !body.bloodGlucose) {
            return NextResponse.json({ error: 'At least one vital sign value is required' }, { status: 400 });
          }

          nursingChart.vitalSigns.push({
            date: recordDate,
            time: currentTimeStr,
            bloodPressure: body.bloodPressure,
            pulse: body.pulse ? Number(body.pulse) : undefined,
            temperature: body.temperature ? Number(body.temperature) : undefined,
            respiratoryRate: body.respiratoryRate ? Number(body.respiratoryRate) : undefined,
            oxygenSaturation: body.oxygenSaturation ? Number(body.oxygenSaturation) : undefined,
            bloodGlucose: body.bloodGlucose ? Number(body.bloodGlucose) : undefined,
            painScore: body.painScore !== undefined && body.painScore !== '' ? Number(body.painScore) : undefined,
            gcs: body.gcs,
            notes: body.notes,
            recordedBy: new mongoose.Types.ObjectId(session.user.id)
          });
        } else if (section === 'fluid') {
          if (!body.entryType || !body.category || !body.volumeMl) {
            return NextResponse.json({ error: 'Entry type, category, and volume (mL) are required' }, { status: 400 });
          }

          nursingChart.fluidEntries.push({
            date: recordDate,
            time: currentTimeStr,
            entryType: body.entryType,
            category: body.category,
            itemDescription: body.itemDescription,
            volumeMl: Number(body.volumeMl),
            notes: body.notes,
            recordedBy: new mongoose.Types.ObjectId(session.user.id)
          });
        } else if (section === 'treatment') {
          if (!body.treatmentType || !body.treatmentName) {
            return NextResponse.json({ error: 'Treatment type and treatment name are required' }, { status: 400 });
          }

          let unitPrice = body.unitPrice ? Number(body.unitPrice) : undefined;
          let pharmacyItemId = body.pharmacyItemId ? new mongoose.Types.ObjectId(body.pharmacyItemId) : undefined;

          // If linked to pharmacy item, deduct stock if applicable
          if (body.pharmacyItemId && body.deductStock) {
            const pharmacyItem = await Pharmacy.findById(body.pharmacyItemId);
            if (pharmacyItem) {
              unitPrice = pharmacyItem.price;
              const quantity = body.volume ? Number(body.volume) : 1;
              if (pharmacyItem.stock >= quantity) {
                const stockBefore = pharmacyItem.stock;
                pharmacyItem.stock -= quantity;
                const stockAfter = pharmacyItem.stock;
                await pharmacyItem.save();

                const { recordDispenseLog } = await import('@/lib/services/pharmacyInventoryService');
                const dispenserName = session.user?.name || 
                  (session.user?.firstName ? `${session.user.firstName} ${session.user.lastName || ''}`.trim() : undefined);

                // Fetch patient name if available
                let patientName: string | undefined;
                let patientCode: string | undefined;
                try {
                  const Patient = (await import('@/models/Patient')).default;
                  const patientDoc = await Patient.findById(admission.patientId).select('firstName lastName patientId');
                  if (patientDoc) {
                    patientName = `${patientDoc.firstName || ''} ${patientDoc.lastName || ''}`.trim();
                    patientCode = patientDoc.patientId;
                  }
                } catch (pErr) {
                  console.error('Error fetching patient for dispense log:', pErr);
                }

                await recordDispenseLog({
                  pharmacyId: pharmacyItem._id,
                  productId: pharmacyItem.productId,
                  productName: pharmacyItem.productName,
                  genericName: pharmacyItem.genericName,
                  category: pharmacyItem.category,
                  branchId: pharmacyItem.branchId || admission.branchId,
                  patientId: admission.patientId,
                  patientName,
                  patientCode,
                  admissionId: admission._id,
                  quantity,
                  unit: body.unit || pharmacyItem.unit || 'unit',
                  dosage: body.dosage,
                  instructions: body.notes,
                  unitPrice,
                  totalPrice: (unitPrice || 0) * quantity,
                  dispenseType: 'inpatient_nursing',
                  dispensedBy: session.user.id,
                  dispensedByName: dispenserName,
                  dispensedByRole: session.user.role || 'nurse',
                  stockBefore,
                  stockAfter,
                  notes: `Inpatient Nursing Admin: ${body.treatmentName || ''} (${body.dosage || ''})`,
                  dispensedAt: recordDate,
                });
              }
            }
          }

          nursingChart.treatmentEntries.push({
            date: recordDate,
            time: currentTimeStr,
            treatmentType: body.treatmentType,
            treatmentName: body.treatmentName,
            dosage: body.dosage,
            route: body.route,
            volume: body.volume ? Number(body.volume) : undefined,
            unit: body.unit,
            notes: body.notes,
            pharmacyItemId,
            isCustomTreatment: body.isCustomTreatment ?? !body.pharmacyItemId,
            unitPrice,
            administeredBy: new mongoose.Types.ObjectId(session.user.id)
          });
        } else if (section === 'shift_note') {
          if (!body.patientCondition || !body.handoverNotes || !body.shiftType) {
            return NextResponse.json({ error: 'Shift type, patient condition, and handover notes are required' }, { status: 400 });
          }

          const shiftDate = body.shiftDate ? new Date(body.shiftDate) : now;

          nursingChart.shiftNotes.push({
            shiftDate,
            shiftType: body.shiftType,
            shiftStartTime: body.shiftStartTime || '08:00',
            shiftEndTime: body.shiftEndTime || '16:00',
            patientCondition: body.patientCondition,
            treatmentGiven: body.treatmentGiven,
            medicationsAdministered: body.medicationsAdministered,
            patientResponse: body.patientResponse,
            concerns: body.concerns,
            handoverNotes: body.handoverNotes,
            nurseId: new mongoose.Types.ObjectId(session.user.id)
          });

          // Also create a standalone NursingReport entry for unified handover tracking
          await NursingReport.create({
            admissionId: admission._id,
            patientId: admission.patientId,
            branchId: admission.branchId,
            nurseId: session.user.id,
            shiftType: body.shiftType,
            shiftDate,
            shiftStartTime: body.shiftStartTime || '08:00',
            shiftEndTime: body.shiftEndTime || '16:00',
            generalReport: `${body.patientCondition}\n\nHandover: ${body.handoverNotes}`,
            patientCondition: body.patientCondition,
            treatmentGiven: body.treatmentGiven,
            handoverNotes: body.handoverNotes,
            concerns: body.concerns
          });
        } else {
          return NextResponse.json({ error: 'Invalid section specified' }, { status: 400 });
        }

        await nursingChart.save();

        const updatedChart = await InpatientNursingChart.findById(nursingChart._id)
          .populate('vitalSigns.recordedBy', 'firstName lastName role')
          .populate('fluidEntries.recordedBy', 'firstName lastName role')
          .populate('treatmentEntries.administeredBy', 'firstName lastName role')
          .populate('treatmentEntries.pharmacyItemId', 'productName price')
          .populate('shiftNotes.nurseId', 'firstName lastName role')
          .lean();

        return NextResponse.json({
          message: 'Nursing chart record added successfully',
          nursingChart: updatedChart
        }, { status: 201 });

      } catch (error: any) {
        console.error('Post nursing chart entry error:', error);
        return NextResponse.json(
          { error: 'Failed to add nursing chart record', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.NURSE, UserRole.DOCTOR, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const { id } = await params;

        const { searchParams } = new URL(req.url);
        const section = searchParams.get('section');
        const entryId = searchParams.get('entryId');

        if (!section || !entryId) {
          return NextResponse.json({ error: 'Section and entryId are required' }, { status: 400 });
        }

        const nursingChart = await InpatientNursingChart.findOne({ admissionId: id });
        if (!nursingChart) {
          return NextResponse.json({ error: 'Nursing chart not found' }, { status: 404 });
        }

        if (section === 'vitals') {
          nursingChart.vitalSigns = nursingChart.vitalSigns.filter(
            (item: any) => item._id.toString() !== entryId
          );
        } else if (section === 'fluid') {
          nursingChart.fluidEntries = nursingChart.fluidEntries.filter(
            (item: any) => item._id.toString() !== entryId
          );
        } else if (section === 'treatment') {
          nursingChart.treatmentEntries = nursingChart.treatmentEntries.filter(
            (item: any) => item._id.toString() !== entryId
          );
        } else if (section === 'shift_note') {
          nursingChart.shiftNotes = nursingChart.shiftNotes.filter(
            (item: any) => item._id.toString() !== entryId
          );
        }

        await nursingChart.save();

        const updatedChart = await InpatientNursingChart.findById(nursingChart._id)
          .populate('vitalSigns.recordedBy', 'firstName lastName role')
          .populate('fluidEntries.recordedBy', 'firstName lastName role')
          .populate('treatmentEntries.administeredBy', 'firstName lastName role')
          .populate('treatmentEntries.pharmacyItemId', 'productName price')
          .populate('shiftNotes.nurseId', 'firstName lastName role')
          .lean();

        return NextResponse.json({
          message: 'Entry deleted successfully',
          nursingChart: updatedChart
        });

      } catch (error: any) {
        console.error('Delete nursing chart entry error:', error);
        return NextResponse.json(
          { error: 'Failed to delete nursing chart entry', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
