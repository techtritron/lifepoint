import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import Patient from '@/models/Patient';
import { asFertilityProfileLean } from '@/lib/fertility/leanProfile';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { sessionBranchId, canAccessBranch } from '@/lib/fertility/sessionBranch';
import { logFertilityAudit } from '@/lib/fertility/audit';

const CLINICAL_ROLES = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
];

export async function GET(req: NextRequest) {
  return checkRole(CLINICAL_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const { searchParams } = new URL(req.url);
      const patientId = searchParams.get('patientId');
      const branch = sessionBranchId(session);
      const filter: Record<string, unknown> = {};
      if (patientId) filter.patientId = patientId;
      if (session.user.role !== UserRole.ADMIN && session.user.role !== UserRole.MANAGER) {
        if (!branch) return NextResponse.json({ error: 'Branch context missing' }, { status: 400 });
        filter.branchId = branch;
      } else if (branch && searchParams.get('branchScoped') !== 'false') {
        filter.branchId = branch;
      }
      const profiles = await FertilityProfile.find(filter)
        .sort({ updatedAt: -1 })
        .limit(100)
        .populate('patientId', 'firstName lastName patientId phoneNumber dateOfBirth gender')
        .lean();
      return NextResponse.json({ profiles });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to list profiles';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}

export async function POST(req: NextRequest) {
  return checkRole(CLINICAL_ROLES)(req, async (req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const body = await req.json();
      const { patientId } = body;
      if (!patientId) {
        return NextResponse.json({ error: 'patientId is required' }, { status: 400 });
      }
      const branch = sessionBranchId(session);
      if (!branch && session.user.role !== UserRole.ADMIN) {
        return NextResponse.json({ error: 'Branch context missing' }, { status: 400 });
      }
      const patient = (await Patient.findById(patientId).lean()) as {
        branchId?: unknown;
        dateOfBirth?: Date | string;
      } | null;
      if (!patient) return NextResponse.json({ error: 'Patient not found' }, { status: 404 });
      const pBranch = String(patient.branchId);
      if (!canAccessBranch(session, pBranch)) {
        return NextResponse.json({ error: 'Forbidden for patient branch' }, { status: 403 });
      }
      const useBranch = branch || pBranch;
      let profile = await FertilityProfile.findOne({ patientId, branchId: useBranch });
      if (!profile) {
        profile = await FertilityProfile.create({
          patientId,
          branchId: useBranch,
          createdBy: session.user.id,
          demographics: {
            age: typeof patient.dateOfBirth === 'string' || patient.dateOfBirth
              ? undefined
              : undefined,
          },
        });
        await logFertilityAudit(String(profile._id), session.user.id, 'profile_created', {
          patientId,
        });
      }
      const populated = await FertilityProfile.findById(profile._id)
        .populate('patientId', 'firstName lastName patientId phoneNumber dateOfBirth gender maritalStatus')
        .lean();
      return NextResponse.json({ profile: populated });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to create profile';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
