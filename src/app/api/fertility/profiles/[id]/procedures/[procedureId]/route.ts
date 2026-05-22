import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProcedureHistory from '@/models/FertilityProcedureHistory';
import FertilityProfile from '@/models/FertilityProfile';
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
  context: { params: Promise<{ id: string; procedureId: string }> }
) {
  const { id: profileId, procedureId } = await context.params;
  return checkRole(CLINICAL_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const proc = await FertilityProcedureHistory.findOne({ _id: procedureId, profileId });
      if (!proc) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const profile = asFertilityProfileLean(await FertilityProfile.findById(profileId).lean());
      if (!profile || !canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const body = await req.json();
      Object.assign(proc, {
        procedureType: body.procedureType ?? proc.procedureType,
        surgeryType: body.surgeryType ?? proc.surgeryType,
        ivfAttempt: body.ivfAttempt ?? proc.ivfAttempt,
        procedureDate: body.procedureDate ? new Date(body.procedureDate) : proc.procedureDate,
        hospital: body.hospital ?? proc.hospital,
        outcome: body.outcome ?? proc.outcome,
        notes: body.notes ?? proc.notes,
      });
      await proc.save();
      await logFertilityAudit(profileId, session.user.id, 'procedure_updated', { procedureId });
      return NextResponse.json({ procedure: proc });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; procedureId: string }> }
) {
  const { id: profileId, procedureId } = await context.params;
  return checkRole(CLINICAL_ROLES)(req, async (_req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = asFertilityProfileLean(await FertilityProfile.findById(profileId).lean());
      if (!profile || !canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      await FertilityProcedureHistory.deleteOne({ _id: procedureId, profileId });
      await logFertilityAudit(profileId, session.user.id, 'procedure_deleted', { procedureId });
      return NextResponse.json({ ok: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
