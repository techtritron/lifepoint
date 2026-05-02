import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import IVFCycle from '@/models/IVFCycle';
import IVFRetrieval from '@/models/IVFRetrieval';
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
      const item = await IVFRetrieval.findOne({ cycleId: id }).lean();
      return NextResponse.json({ item });
    } catch (error: any) {
      return NextResponse.json({ error: error.message || 'Failed to fetch retrieval data' }, { status: 500 });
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
        const item = await IVFRetrieval.findOneAndUpdate(
          { cycleId: id },
          {
            $set: {
              date: body.date || new Date(),
              oocytesRetrieved: body.oocytesRetrieved,
              maturityCount: body.maturityCount,
              complications: body.complications,
              notes: body.notes,
              createdBy: session.user.id,
            },
          },
          { new: true, upsert: true, setDefaultsOnInsert: true }
        );
        return NextResponse.json({ message: 'Retrieval saved', item }, { status: 201 });
      } catch (error: any) {
        return NextResponse.json({ error: error.message || 'Failed to save retrieval' }, { status: 500 });
      }
    }
  );
}
