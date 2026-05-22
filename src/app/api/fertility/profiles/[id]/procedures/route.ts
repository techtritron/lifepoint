import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityProcedureHistory from '@/models/FertilityProcedureHistory';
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
  return checkRole(CLINICAL_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = asFertilityProfileLean(await FertilityProfile.findById(profileId).lean());
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const body = await req.json();
      const row = await FertilityProcedureHistory.create({
        profileId,
        patientId: profile.patientId,
        branchId: profile.branchId,
        procedureType: body.procedureType,
        surgeryType: body.surgeryType,
        ivfAttempt: body.ivfAttempt,
        procedureDate: body.procedureDate ? new Date(body.procedureDate) : undefined,
        hospital: body.hospital,
        outcome: body.outcome,
        notes: body.notes,
        createdBy: session.user.id,
      });
      await logFertilityAudit(profileId, session.user.id, 'procedure_added', {
        procedureType: body.procedureType,
      });
      return NextResponse.json({ procedure: row });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
