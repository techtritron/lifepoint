import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Admission, { AdmissionStatus } from '@/models/Admission';
import TreatmentChart from '@/models/TreatmentChart';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessResource } from '@/lib/utils/queryHelpers';
import mongoose from 'mongoose';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN])(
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
            { error: 'Forbidden. You do not have access to this admission.' },
            { status: 403 }
          );
        }

        let treatmentChart = await TreatmentChart.findOne({ admissionId: id })
          .populate('entries.administeredBy', 'firstName lastName email role')
          .populate('patientId', 'patientId firstName lastName')
          .populate('createdBy', 'firstName lastName');

        if (!treatmentChart) {
          treatmentChart = await TreatmentChart.create({
            admissionId: id,
            patientId: admission.patientId,
            branchId: admission.branchId,
            entries: [],
            createdBy: session.user.id
          });
        }

        return NextResponse.json({
          treatmentChart
        });

      } catch (error: any) {
        console.error('Get treatment chart error:', error);
        return NextResponse.json(
          { error: 'Failed to get treatment chart', message: error.message },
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
  return checkRole([UserRole.DOCTOR, UserRole.NURSE, UserRole.ADMIN])(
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
            { error: 'Forbidden. You do not have access to this admission.' },
            { status: 403 }
          );
        }

        if (admission.status === AdmissionStatus.DISCHARGED) {
          return NextResponse.json(
            { error: 'Cannot add treatment to a discharged patient' },
            { status: 400 }
          );
        }

        const body = await req.json();

        if (!body.treatmentType || !body.treatmentName || !body.time) {
          return NextResponse.json(
            { error: 'Treatment type, name, and time are required' },
            { status: 400 }
          );
        }

        const newEntry: any = {
          date: body.date ? new Date(body.date) : new Date(),
          time: body.time,
          treatmentType: body.treatmentType,
          treatmentName: body.treatmentName,
          dosage: body.dosage,
          route: body.route,
          volume: body.volume ? parseFloat(body.volume) : undefined,
          unit: body.unit,
          notes: body.notes,
          isCustomTreatment: body.isCustomTreatment || false,
          administeredBy: session.user.id
        };

        if (body.pharmacyItemId && mongoose.Types.ObjectId.isValid(body.pharmacyItemId)) {
          newEntry.pharmacyItemId = body.pharmacyItemId;
        }

        if (body.unitPrice !== undefined && body.unitPrice !== null && body.unitPrice !== '') {
          newEntry.unitPrice = parseFloat(body.unitPrice);
        }

        let treatmentChart = await TreatmentChart.findOne({ admissionId: id });

        if (!treatmentChart) {
          treatmentChart = await TreatmentChart.create({
            admissionId: id,
            patientId: admission.patientId,
            branchId: admission.branchId,
            entries: [newEntry],
            createdBy: session.user.id
          });
        } else {
          treatmentChart = await TreatmentChart.findByIdAndUpdate(
            treatmentChart._id,
            { $push: { entries: newEntry } },
            { new: true }
          );
        }

        const updatedChart = await TreatmentChart.findById(treatmentChart._id)
          .populate('entries.administeredBy', 'firstName lastName email role')
          .populate('patientId', 'patientId firstName lastName')
          .populate('createdBy', 'firstName lastName');

        return NextResponse.json({
          message: 'Treatment entry added successfully',
          treatmentChart: updatedChart
        });

      } catch (error: any) {
        console.error('Add treatment entry error:', error);
        return NextResponse.json(
          { error: 'Failed to add treatment entry', message: error.message },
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
  return checkRole([UserRole.NURSE, UserRole.ADMIN])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();

        const { id } = await params;
        const { searchParams } = new URL(req.url);
        const entryId = searchParams.get('entryId');

        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json(
            { error: 'Invalid admission ID' },
            { status: 400 }
          );
        }

        if (!entryId || !mongoose.Types.ObjectId.isValid(entryId)) {
          return NextResponse.json(
            { error: 'Invalid entry ID' },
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
            { error: 'Forbidden. You do not have access to this admission.' },
            { status: 403 }
          );
        }

        const updatedChart = await TreatmentChart.findOneAndUpdate(
          { admissionId: id },
          { $pull: { entries: { _id: entryId } } },
          { new: true }
        )
          .populate('entries.administeredBy', 'firstName lastName email role')
          .populate('patientId', 'patientId firstName lastName');

        return NextResponse.json({
          message: 'Treatment entry deleted successfully',
          treatmentChart: updatedChart
        });

      } catch (error: any) {
        console.error('Delete treatment entry error:', error);
        return NextResponse.json(
          { error: 'Failed to delete treatment entry', message: error.message },
          { status: 500 }
        );
      }
    }
  );
}
