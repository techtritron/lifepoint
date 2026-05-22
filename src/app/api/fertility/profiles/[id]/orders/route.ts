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

type Item = { kind: 'lab' | 'imaging' | 'additional'; code: string; name: string };

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: profileId } = await context.params;
  return checkRole(CLINICAL_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = asFertilityProfileLean(await FertilityProfile.findById(profileId).lean());
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const body = await req.json();
      const items = body.items as Item[];
      const replaceDrafts = !!body.replaceDrafts;
      if (!Array.isArray(items) || items.length === 0) {
        return NextResponse.json({ error: 'items[] required' }, { status: 400 });
      }
      if (replaceDrafts) {
        await FertilityInvestigationOrder.deleteMany({
          profileId,
          status: 'draft',
        });
      }
      const docs = await FertilityInvestigationOrder.insertMany(
        items.map((it) => ({
          profileId,
          patientId: profile.patientId,
          branchId: profile.branchId,
          kind: it.kind,
          testCode: it.code,
          testName: it.name,
          status: 'draft',
          priority: body.priority || 'routine',
          orderedBy: session.user.id,
        }))
      );
      await logFertilityAudit(profileId, session.user.id, 'orders_drafted', {
        count: docs.length,
      });
      return NextResponse.json({ orders: docs });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
