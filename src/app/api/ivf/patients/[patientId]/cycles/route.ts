import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import IVFCycle from '@/models/IVFCycle';
import { requireAuth, UserRole } from '@/lib/middleware/auth';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ patientId: string }> }
) {
  return requireAuth(req, async (_req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const { patientId } = await params;
      if (!mongoose.Types.ObjectId.isValid(patientId)) {
        return NextResponse.json({ error: 'Invalid IVF patient id' }, { status: 400 });
      }
      const query: any = { patientId };
      const branchId = session?.user?.branch?._id || session?.user?.branch;
      if (session.user.role !== UserRole.ADMIN && branchId) {
        query.branchId = branchId;
      }
      const cycles = await IVFCycle.find(query)
        .populate('doctorId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .lean();
      return NextResponse.json({ cycles });
    } catch (error: any) {
      return NextResponse.json({ error: error.message || 'Failed to fetch patient IVF cycles' }, { status: 500 });
    }
  });
}
