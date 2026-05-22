import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityInvestigationOrder from '@/models/FertilityInvestigationOrder';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { sessionBranchId, canAccessBranch } from '@/lib/fertility/sessionBranch';

const LAB_ROLES = [UserRole.LAB, UserRole.ADMIN, UserRole.MANAGER, UserRole.DOCTOR];

export async function GET(req: NextRequest) {
  return checkRole(LAB_ROLES)(req, async (_req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const branch = sessionBranchId(session);
      const filter: Record<string, unknown> = {
        status: { $in: ['pending', 'in_progress'] },
      };
      if (session.user.role !== UserRole.ADMIN && session.user.role !== UserRole.MANAGER) {
        if (!branch) return NextResponse.json({ error: 'Branch missing' }, { status: 400 });
        filter.branchId = branch;
      }
      const orders = await FertilityInvestigationOrder.find(filter)
        .sort({ sentToLabAt: -1, createdAt: -1 })
        .limit(200)
        .populate('patientId', 'firstName lastName patientId phoneNumber')
        .populate('orderedBy', 'firstName lastName role')
        .populate('profileId', 'fertilityStatus currentIvStage')
        .lean();

      const scoped = orders.filter((o) => {
        const b = String(o.branchId);
        return canAccessBranch(session, b);
      });

      return NextResponse.json({ orders: scoped });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
