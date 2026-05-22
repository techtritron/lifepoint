import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityAssessment from '@/models/FertilityAssessment';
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
      const doc = await FertilityAssessment.findOneAndUpdate(
        { profileId },
        {
          $set: {
            patientId: profile.patientId,
            branchId: profile.branchId,
            subjective: body.subjective,
            objectiveFindings: body.objectiveFindings,
            objectiveLabsSummary: body.objectiveLabsSummary,
            objectiveScansSummary: body.objectiveScansSummary,
            assessmentTags: body.assessmentTags || [],
            planMedication: body.planMedication,
            planIvfRecommendation: body.planIvfRecommendation,
            planAdditionalTests: body.planAdditionalTests || [],
            planFollowUpDate: body.planFollowUpDate ? new Date(body.planFollowUpDate) : undefined,
            authorId: session.user.id,
          },
        },
        { new: true, upsert: true }
      );
      await logFertilityAudit(profileId, session.user.id, 'assessment_saved', {});
      return NextResponse.json({ assessment: doc });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
