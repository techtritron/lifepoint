import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import IVFCycle from '@/models/IVFCycle';
import { asFertilityProfileLean } from '@/lib/fertility/leanProfile';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessBranch } from '@/lib/fertility/sessionBranch';

const ROLES = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
  UserRole.LAB,
];

/** Latest ongoing IVF cycle linked to this fertility profile (optional bridge field on IVFCycle). */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: profileId } = await context.params;
  return checkRole(ROLES)(_req, async (_r: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = asFertilityProfileLean(await FertilityProfile.findById(profileId).lean());
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const cycle = (await IVFCycle.findOne({
        fertilityProfileId: profileId,
        status: 'ongoing',
      })
        .sort({ startDate: -1 })
        .lean()) as {
        _id: unknown;
        protocolType?: string;
        status?: string;
        startDate?: Date;
      } | null;

      if (!cycle) {
        return NextResponse.json({
          cycle: null,
        });
      }

      return NextResponse.json({
        cycle: {
          _id: String(cycle._id),
          protocolType: cycle.protocolType,
          status: cycle.status,
          startDate: cycle.startDate ? new Date(cycle.startDate).toISOString() : undefined,
        },
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
