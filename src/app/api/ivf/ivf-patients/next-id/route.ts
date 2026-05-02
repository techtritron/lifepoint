import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import { requireAuth, UserRole } from '@/lib/middleware/auth';
import { peekNextIvfPatientId } from '@/lib/services/ivfPatientIdService';

export async function GET(req: NextRequest) {
  return requireAuth(req, async (request: NextRequest, session: any) => {
    try {
      await dbConnect();
      const { searchParams } = new URL(request.url);
      const branchParam = searchParams.get('branchId');
      const branchId =
        session?.user?.branch?._id || session?.user?.branch || branchParam;
      if (!branchId) {
        return NextResponse.json({ error: 'branchId is required' }, { status: 400 });
      }
      if (session.user.role !== UserRole.ADMIN && branchParam && branchParam !== String(branchId)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const { nextIvfPatientId } = await peekNextIvfPatientId(branchId);
      return NextResponse.json({ nextIvfPatientId });
    } catch (error: any) {
      return NextResponse.json(
        { error: error.message || 'Failed to peek IVF patient id' },
        { status: 500 }
      );
    }
  });
}
