import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import IVFCycle from '@/models/IVFCycle';
import IVFStimulation from '@/models/IVFStimulation';
import { requireAuth, checkRole, UserRole } from '@/lib/middleware/auth';

async function ensureCycle(id: string) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  return IVFCycle.findById(id);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return requireAuth(req, async () => {
    try {
      await dbConnect();
      const { id } = await params;
      const cycle = await ensureCycle(id);
      if (!cycle) return NextResponse.json({ error: 'Cycle not found' }, { status: 404 });
      const items = await IVFStimulation.find({ cycleId: id }).sort({ startDate: 1 }).lean();
      return NextResponse.json({ items });
    } catch (error: any) {
      return NextResponse.json({ error: error.message || 'Failed to fetch stimulation data' }, { status: 500 });
    }
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return checkRole([UserRole.ADMIN, UserRole.DOCTOR, UserRole.NURSE])(
    req,
    async (req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const { id } = await params;
        const cycle = await ensureCycle(id);
        if (!cycle) return NextResponse.json({ error: 'Cycle not found' }, { status: 404 });
        if (cycle.locked) return NextResponse.json({ error: 'Cycle is locked' }, { status: 409 });

        const body = await req.json();
        if (!body.drugName || !body.dosage || !body.startDate) {
          return NextResponse.json({ error: 'drugName, dosage and startDate are required' }, { status: 400 });
        }

        const item = await IVFStimulation.create({
          cycleId: id,
          drugName: body.drugName,
          dosage: body.dosage,
          startDate: body.startDate,
          endDate: body.endDate,
          notes: body.notes,
          createdBy: session.user.id,
        });
        return NextResponse.json({ message: 'Stimulation entry added', item }, { status: 201 });
      } catch (error: any) {
        return NextResponse.json({ error: error.message || 'Failed to add stimulation entry' }, { status: 500 });
      }
    }
  );
}
