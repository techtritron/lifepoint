import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityInvestigationOrder from '@/models/FertilityInvestigationOrder';
import { asFertilityProfileLean } from '@/lib/fertility/leanProfile';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessBranch } from '@/lib/fertility/sessionBranch';
import { logFertilityAudit } from '@/lib/fertility/audit';

const CLINICAL_ROLES = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
];

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: profileId } = await context.params;
  return checkRole(CLINICAL_ROLES)(req, async (_req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = asFertilityProfileLean(await FertilityProfile.findById(profileId).lean());
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const now = new Date();
      const res = await FertilityInvestigationOrder.updateMany(
        { profileId, status: 'draft' },
        { $set: { status: 'pending', sentToLabAt: now } }
      );
      await logFertilityAudit(profileId, session.user.id, 'sent_to_lab', {
        modifiedCount: res.modifiedCount,
      });
      const orders = await FertilityInvestigationOrder.find({ profileId }).sort({ createdAt: -1 }).lean();
      return NextResponse.json({ modifiedCount: res.modifiedCount, orders });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
