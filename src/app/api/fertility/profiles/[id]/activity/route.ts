import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import FertilityProfile from '@/models/FertilityProfile';
import FertilityAuditLog from '@/models/FertilityAuditLog';
import { asFertilityProfileLean } from '@/lib/fertility/leanProfile';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { canAccessBranch } from '@/lib/fertility/sessionBranch';
import { logFertilityAudit } from '@/lib/fertility/audit';

const CLINICAL_ROLES = [UserRole.ADMIN, UserRole.MANAGER, UserRole.DOCTOR, UserRole.NURSE];

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return checkRole(CLINICAL_ROLES)(_req, async (_req: NextRequest, session: any) => {
    try {
      await dbConnect();
      const profile = asFertilityProfileLean(await FertilityProfile.findById(id).lean());
      if (!profile) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      if (!canAccessBranch(session, String(profile.branchId))) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      const rows = await FertilityAuditLog.find({ profileId: id })
        .sort({ createdAt: -1 })
        .limit(150)
        .populate('userId', 'firstName lastName role')
        .lean();
      const items = rows.map((r: any) => ({
        id: r._id.toString(),
        action: r.action,
        meta: r.meta,
        createdAt: r.createdAt,
        user: r.userId
          ? {
              id: r.userId._id?.toString(),
              firstName: r.userId.firstName,
              lastName: r.userId.lastName,
              role: r.userId.role,
            }
          : null,
      }));
      return NextResponse.json({ items });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load activity';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) {
        return NextResponse.json({ error: 'text is required' }, { status: 400 });
      }
      const kind = body.kind === 'clock_in' ? 'clock_in' : 'note';
      const action = kind === 'clock_in' ? 'staff_clock_in' : 'activity_note';
      await logFertilityAudit(id, session.user.id, action, { text, kind });
      return NextResponse.json({ ok: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to save activity';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
