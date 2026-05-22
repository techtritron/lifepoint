import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityInvestigationResult from '@/models/FertilityInvestigationResult';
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

export async function PATCH(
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
      const doc = await FertilityInvestigationResult.findOneAndUpdate(
        { profileId },
        {
          $set: {
            patientId: profile.patientId,
            branchId: profile.branchId,
            tvsFindings: body.tvsFindings,
            shgFindings: body.shgFindings,
            hsgFindings: body.hsgFindings,
            pelvicUltrasoundFindings: body.pelvicUltrasoundFindings,
            labValues: body.labValues || {},
            attachments: body.attachments || [],
            enteredBy: session.user.id,
          },
        },
        { new: true, upsert: true }
      );
      await logFertilityAudit(profileId, session.user.id, 'results_saved', {});
      return NextResponse.json({ investigationResult: doc });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
