import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import IVFCycle from '@/models/IVFCycle';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return requireAuth(req, async (_req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const { id } = await params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json({ error: 'Invalid cycle id' }, { status: 400 });
      }

      const cycle = await IVFCycle.findById(id)
        .populate('patientId', 'ivfPatientId firstName lastName phoneNumber gender')
        .populate('doctorId', 'firstName lastName')
        .lean() as any;
      if (!cycle) return NextResponse.json({ error: 'Cycle not found' }, { status: 404 });

      const branchId = session?.user?.branch?._id || session?.user?.branch;
      if (session.user.role !== UserRole.ADMIN && branchId && cycle.branchId?.toString() !== branchId.toString()) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return NextResponse.json({ cycle });
    } catch (error: any) {
      return NextResponse.json({ error: error.message || 'Failed to fetch IVF cycle' }, { status: 500 });
    }
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return checkRole([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
          return NextResponse.json({ error: 'Invalid cycle id' }, { status: 400 });
        }
        const cycle = await IVFCycle.findById(id);
        if (!cycle) return NextResponse.json({ error: 'Cycle not found' }, { status: 404 });
        if (cycle.locked) return NextResponse.json({ error: 'Cycle is locked (read-only)' }, { status: 409 });

        const body = await req.json();
        const allowedFields = ['startDate', 'protocolType', 'status', 'notes', 'doctorId', 'encounterId', 'locked'];
        const updateData: any = { updatedBy: session.user.id };
        allowedFields.forEach((field) => {
          if (body[field] !== undefined) updateData[field] = body[field];
        });

        const updated = await IVFCycle.findByIdAndUpdate(id, { $set: updateData }, { new: true })
          .populate('patientId', 'ivfPatientId firstName lastName phoneNumber gender')
          .populate('doctorId', 'firstName lastName')
          .lean();

        return NextResponse.json({ message: 'IVF cycle updated', cycle: updated });
      } catch (error: any) {
        return NextResponse.json({ error: error.message || 'Failed to update IVF cycle' }, { status: 500 });
      }
    }
  );
}
