import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityProcedureHistory from '@/models/FertilityProcedureHistory';
import FertilityInvestigationOrder from '@/models/FertilityInvestigationOrder';
import FertilityInvestigationResult from '@/models/FertilityInvestigationResult';
import FertilityIVFPlan from '@/models/FertilityIVFPlan';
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

async function loadBundle(profileId: string) {
  const [
    profile,
    procedures,
    orders,
    investigationResult,
    ivfPlan,
    assessment,
  ] = await Promise.all([
    FertilityProfile.findById(profileId)
      .populate(
        'patientId',
        'firstName lastName middleName patientId phoneNumber dateOfBirth gender maritalStatus address city state country emergencyContact'
      )
      .lean(),
    FertilityProcedureHistory.find({ profileId }).sort({ procedureDate: -1 }).lean(),
    FertilityInvestigationOrder.find({ profileId }).sort({ createdAt: -1 }).lean(),
    FertilityInvestigationResult.findOne({ profileId }).lean(),
    FertilityIVFPlan.findOne({ profileId }).lean(),
    FertilityAssessment.findOne({ profileId }).lean(),
  ]);
  return {
    profile,
    procedures,
    orders,
    investigationResult,
    ivfPlan,
    assessment,
  };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return checkRole([...CLINICAL_ROLES, UserRole.LAB])(
    _req,
    async (_req: NextRequest, session: any) => {
      try {
        await dbConnect();
        const profile = asFertilityProfileLean(await FertilityProfile.findById(id).lean());
        if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
        if (!canAccessBranch(session, String(profile.branchId))) {
          return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        const bundle = await loadBundle(id);
        return NextResponse.json(bundle);
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Failed to load';
        return NextResponse.json({ error: msg }, { status: 500 });
      }
    }
  );
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return checkRole(CLINICAL_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = await FertilityProfile.findById(id);
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const body = await req.json();
      const allowed = [
        'fertilityStatus',
        'currentIvStage',
        'partnerName',
        'partnerPhone',
        'yearsMarried',
        'demographics',
        'menstrual',
        'parity',
        'fertilityHistory',
        'briefSummary',
        'additionalInvestigationsQueue',
      ] as const;
      for (const key of allowed) {
        if (body[key] !== undefined) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (profile as any)[key] = body[key];
        }
      }
      profile.updatedBy = session.user.id;
      profile.draftSavedAt = new Date();
      await profile.save();
      await logFertilityAudit(id, session.user.id, 'profile_updated', { keys: Object.keys(body) });
      const bundle = await loadBundle(id);
      return NextResponse.json(bundle);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to update';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
