import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityInvestigationOrder from '@/models/FertilityInvestigationOrder';
import FertilityProfile from '@/models/FertilityProfile';
import { asFertilityProfileLean } from '@/lib/fertility/leanProfile';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessBranch } from '@/lib/fertility/sessionBranch';
import { logFertilityAudit } from '@/lib/fertility/audit';

const LAB_ROLES = [UserRole.LAB, UserRole.ADMIN, UserRole.MANAGER];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params;
  return checkRole(LAB_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const order = await FertilityInvestigationOrder.findById(orderId);
      if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const profile = asFertilityProfileLean(await FertilityProfile.findById(order.profileId).lean());
      if (!profile || !canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const body = await req.json();
      if (body.status) order.status = body.status;
      if (body.labNotes !== undefined) order.labNotes = body.labNotes;
      if (body.status === 'completed') order.completedAt = new Date();
      await order.save();
      await logFertilityAudit(String(order.profileId), session.user.id, 'lab_order_updated', {
        orderId,
        status: order.status,
      });
      return NextResponse.json({ order });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
