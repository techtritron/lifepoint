import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Prescription from '@/models/Prescription';
import PatientVisit from '@/models/PatientVisit';
import Patient from '@/models/Patient';
import { requireAuth } from '@/lib/middleware/auth';
import { buildPaginationResponse } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

function mapInlineMedication(p: Record<string, unknown>) {
  return {
    name: String(p.medicineName || p.name || p.drugName || 'Medication'),
    dosage: String(p.dosage || ''),
    frequency: String(p.frequency || ''),
    duration: String(p.duration || ''),
    instructions: String(p.instructions || ''),
    quantity: typeof p.quantity === 'number' ? p.quantity : 1,
  };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return requireAuth(req, async (req: NextRequest, _session: unknown) => {
    try {
      await dbConnect();

      const { id: patientId } = await params;

      if (!mongoose.Types.ObjectId.isValid(patientId)) {
        return NextResponse.json({ error: 'Invalid patient ID' }, { status: 400 });
      }

      const patient = await Patient.findById(patientId).select('_id patientId').lean();
      if (!patient) {
        return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
      }

      const { searchParams } = new URL(req.url);
      const page = parseInt(searchParams.get('page') || '1', 10);
      const limit = Math.min(parseInt(searchParams.get('limit') || '20', 10), 100);
      const status = searchParams.get('status');
      const sort = searchParams.get('sort') === 'oldest' ? 'oldest' : 'newest';

      const rxQuery: Record<string, unknown> = { patient: patientId };
      if (status && ['active', 'dispensed', 'cancelled'].includes(status)) {
        rxQuery.status = status;
      }

      const dbPrescriptions = await Prescription.find(rxQuery)
        .populate('patient', 'firstName lastName patientId phoneNumber')
        .populate('doctor', 'firstName lastName')
        .populate('branchId', 'name')
        .populate('visit', 'visitNumber visitDate')
        .populate('dispensedBy', 'firstName lastName')
        .lean();

      const visitsWithInline = await PatientVisit.find({
        patient: patientId,
        'stages.doctor.prescriptions.0': { $exists: true },
      })
        .populate('assignedDoctor', 'firstName lastName')
        .select('visitNumber visitDate stages.doctor assignedDoctor')
        .lean();

      const visitIdsWithDbRx = new Set(
        dbPrescriptions
          .map((p) => {
            const v = p.visit as { _id?: { toString(): string } } | string | undefined;
            if (!v) return null;
            return typeof v === 'object' && v !== null && '_id' in v
              ? String(v._id)
              : String(v);
          })
          .filter(Boolean)
      );

      const syntheticFromVisits: Record<string, unknown>[] = [];

      for (const visit of visitsWithInline) {
        const visitId = String(visit._id);
        if (visitIdsWithDbRx.has(visitId)) continue;

        const inline = (visit.stages as { doctor?: { prescriptions?: unknown[] } })?.doctor
          ?.prescriptions;
        if (!Array.isArray(inline) || inline.length === 0) continue;

        const doctor = visit.assignedDoctor as
          | { _id?: unknown; firstName?: string; lastName?: string }
          | undefined;
        const doctorStage = (visit.stages as { doctor?: { diagnosis?: string; clockedOutAt?: Date; clockedInAt?: Date } })
          ?.doctor;

        syntheticFromVisits.push({
          _id: `visit-inline-${visitId}`,
          prescriptionNumber: visit.visitNumber ? `VISIT-${visit.visitNumber}` : `VISIT-${visitId.slice(-6).toUpperCase()}`,
          patient: patientId,
          doctor: doctor
            ? {
                _id: doctor._id,
                firstName: doctor.firstName,
                lastName: doctor.lastName,
              }
            : null,
          visit: {
            _id: visitId,
            visitNumber: visit.visitNumber,
            visitDate: visit.visitDate,
          },
          medications: inline.map((item) => mapInlineMedication(item as Record<string, unknown>)),
          diagnosis: doctorStage?.diagnosis || 'Recorded during visit',
          notes: 'From visit consultation record',
          status: 'active',
          source: 'visit_inline',
          createdAt:
            doctorStage?.clockedOutAt ||
            doctorStage?.clockedInAt ||
            visit.visitDate ||
            new Date(),
          updatedAt: visit.visitDate || new Date(),
        });
      }

      const combined = [
        ...dbPrescriptions.map((p) => ({ ...p, source: 'prescription' })),
        ...syntheticFromVisits,
      ];

      combined.sort((a, b) => {
        const rowA = a as { createdAt?: Date | string };
        const rowB = b as { createdAt?: Date | string };
        const da = new Date(rowA.createdAt || 0).getTime();
        const db = new Date(rowB.createdAt || 0).getTime();
        return sort === 'oldest' ? da - db : db - da;
      });

      const totalCount = combined.length;
      const skip = (page - 1) * limit;
      const prescriptions = combined.slice(skip, skip + limit);
      const pagination = buildPaginationResponse(page, totalCount, limit);

      return NextResponse.json({
        prescriptions,
        pagination,
        summary: {
          total: totalCount,
          fromRecords: dbPrescriptions.length,
          fromVisits: syntheticFromVisits.length,
        },
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('Get patient prescriptions error:', error);
      return NextResponse.json(
        { error: 'Failed to fetch patient prescriptions', message },
        { status: 500 }
      );
    }
  });
}
