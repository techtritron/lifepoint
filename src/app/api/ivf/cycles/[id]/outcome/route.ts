import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import IVFCycle from '@/models/IVFCycle';
import IVFOutcome from '@/models/IVFOutcome';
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
      const item = await IVFOutcome.findOne({ cycleId: id }).lean();
      return NextResponse.json({ item });
    } catch (error: any) {
      return NextResponse.json({ error: error.message || 'Failed to fetch outcome data' }, { status: 500 });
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
        if (!body.pregnancyTestResult) {
          return NextResponse.json({ error: 'pregnancyTestResult is required' }, { status: 400 });
        }

        const item = await IVFOutcome.findOneAndUpdate(
          { cycleId: id },
          {
            $set: {
              pregnancyTestResult: body.pregnancyTestResult,
              hcgLevel: body.hcgLevel,
              outcomeNotes: body.outcomeNotes,
              createdBy: session.user.id,
            },
          },
          { new: true, upsert: true, setDefaultsOnInsert: true }
        );

        // Lock and complete cycle automatically when outcome posted (unless explicitly prevented)
        if (body.markCycleComplete !== false) {
          await IVFCycle.findByIdAndUpdate(id, {
            $set: { status: 'completed', locked: true, updatedBy: session.user.id },
          });
        }

        return NextResponse.json({ message: 'Outcome saved', item }, { status: 201 });
      } catch (error: any) {
        return NextResponse.json({ error: error.message || 'Failed to save outcome' }, { status: 500 });
      }
    }
  );
}
