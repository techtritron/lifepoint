import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityProcedureHistory from '@/models/FertilityProcedureHistory';
import FertilityInvestigationOrder from '@/models/FertilityInvestigationOrder';
import FertilityInvestigationResult from '@/models/FertilityInvestigationResult';
import FertilityIVFPlan from '@/models/FertilityIVFPlan';
import FertilityAssessment from '@/models/FertilityAssessment';
import FertilityReport from '@/models/FertilityReport';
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
      const profile = asFertilityProfileLean(
        await FertilityProfile.findById(profileId)
          .populate(
            'patientId',
            'firstName lastName patientId phoneNumber dateOfBirth gender maritalStatus'
          )
          .lean()
      );
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const [procedures, orders, investigationResult, ivfPlan, assessment] = await Promise.all([
        FertilityProcedureHistory.find({ profileId }).lean(),
        FertilityInvestigationOrder.find({ profileId }).lean(),
        FertilityInvestigationResult.findOne({ profileId }).lean(),
        FertilityIVFPlan.findOne({ profileId }).lean(),
        FertilityAssessment.findOne({ profileId }).lean(),
      ]);
      const sectionsJson = {
        generatedAt: new Date().toISOString(),
        profile,
        procedures,
        orders,
        investigationResult,
        ivfPlan,
        assessment,
      };
      const last = (await FertilityReport.findOne({ profileId }).sort({ version: -1 }).lean()) as {
        version?: number;
      } | null;
      const version = (last?.version || 0) + 1;
      const report = await FertilityReport.create({
        profileId,
        patientId: profile.patientId,
        branchId: profile.branchId,
        sectionsJson,
        generatedBy: session.user.id,
        version,
      });
      await logFertilityAudit(profileId, session.user.id, 'report_generated', { version });
      return NextResponse.json({ report });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
