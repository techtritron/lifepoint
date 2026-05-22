import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import User from '@/models/User';
import { checkRole, UserRole } from '@/lib/middleware/auth';

const TELEMED_STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
  UserRole.FRONT_DESK,
];

export async function GET(req: NextRequest) {
  return checkRole(TELEMED_STAFF_ROLES)(req, async () => {
    try {
      await dbConnect();
      const doctors = await User.find({ role: UserRole.DOCTOR, isActive: true })
        .sort({ lastName: 1, firstName: 1 })
        .select('firstName lastName email')
        .lean();

      return NextResponse.json({
        doctors: doctors.map((d) => ({
          _id: String(d._id),
          firstName: d.firstName,
          lastName: d.lastName,
          email: d.email,
          fullName: `${d.firstName} ${d.lastName}`.trim(),
        })),
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load doctors';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
