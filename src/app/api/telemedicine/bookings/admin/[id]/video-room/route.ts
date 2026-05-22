import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { telemedicineJitsiRoomName } from '@/lib/telemedicine/jitsiRoom';

const TELEMED_STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
  UserRole.FRONT_DESK,
];

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  return checkRole(TELEMED_STAFF_ROLES)(req, async () => {
    try {
      const { id } = await ctx.params;
      if (!id || !mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
      }
      await dbConnect();
      const b = (await TelemedicineBooking.findById(id).select('status joinToken assignedDoctorName').lean()) as ITelemedicineBooking | null;
      if (!b || b.status !== 'confirmed' || !b.joinToken) {
        return NextResponse.json({ error: 'Video room not available for this booking' }, { status: 404 });
      }
      const roomName = telemedicineJitsiRoomName(b.joinToken);
      const origin = new URL(req.url).origin;
      const joinUrl = `${origin}/telemedicine-queue/video/${id}`;
      return NextResponse.json({
        roomName,
        joinUrl,
        doctorName: b.assignedDoctorName,
        rtc: true,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
