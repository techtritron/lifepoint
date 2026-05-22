import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import IVFCycle from '@/models/IVFCycle';
import IVFPatient from '@/models/IVFPatient';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';

export async function GET(req: NextRequest) {
  return requireAuth(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const { searchParams } = new URL(req.url);
      const patientId = searchParams.get('patientId');
      const status = searchParams.get('status');
      const query: any = {};

      const branchId = session?.user?.branch?._id || session?.user?.branch;
      if (session.user.role !== UserRole.ADMIN && branchId) {
        query.branchId = branchId;
      }
      if (patientId) query.patientId = patientId;
      if (status && ['ongoing', 'completed', 'cancelled'].includes(status)) query.status = status;

      const cycles = await IVFCycle.find(query)
        .populate('patientId', 'ivfPatientId firstName lastName phoneNumber gender')
        .populate('doctorId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .lean();

      return NextResponse.json({ cycles });
    } catch (error: any) {
      return NextResponse.json({ error: error.message || 'Failed to fetch IVF cycles' }, { status: 500 });
    }
  });
}

export async function POST(req: NextRequest) {
  return checkRole([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const body = await req.json();
        if (!body.patientId || !mongoose.Types.ObjectId.isValid(body.patientId)) {
          return NextResponse.json(
            { error: 'A registered IVF patient must be selected (invalid id).' },
            { status: 400 }
          );
        }

        const branchId = session?.user?.branch?._id || session?.user?.branch || body.branchId;
        if (!branchId) {
          return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
        }

        const ivfPatient = await IVFPatient.findOne({
          _id: body.patientId,
          branchId,
          isActive: true,
        }).lean();
        if (!ivfPatient) {
          return NextResponse.json(
            { error: 'IVF patient not found for this branch. Register the patient under IVF first.' },
            { status: 404 }
          );
        }

        const cycle = await IVFCycle.create({
          patientId: body.patientId,
          fertilityProfileId:
            body.fertilityProfileId && mongoose.Types.ObjectId.isValid(body.fertilityProfileId)
              ? body.fertilityProfileId
              : undefined,
          activePlanId:
            body.activePlanId && mongoose.Types.ObjectId.isValid(body.activePlanId)
              ? body.activePlanId
              : undefined,
          encounterId: body.encounterId,
          branchId,
          doctorId: body.doctorId || session.user.id,
          startDate: body.startDate || new Date(),
          protocolType: body.protocolType || 'antagonist',
          status: body.status || 'ongoing',
          notes: body.notes,
          createdBy: session.user.id,
          updatedBy: session.user.id,
        });

        const populated = await IVFCycle.findById(cycle._id)
          .populate('patientId', 'ivfPatientId firstName lastName phoneNumber gender')
          .populate('doctorId', 'firstName lastName')
          .lean();

        return NextResponse.json({ message: 'IVF cycle created', cycle: populated }, { status: 201 });
      } catch (error: any) {
        return NextResponse.json({ error: error.message || 'Failed to create IVF cycle' }, { status: 500 });
      }
    }
  );
}
