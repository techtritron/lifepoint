import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';
import { telemedicineJitsiMeetUrl, telemedicineJitsiRoomName } from '@/lib/telemedicine/jitsiRoom';

type Ctx = { params: Promise<{ token: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const { token: raw } = await ctx.params;
    const token = decodeURIComponent(raw || '').trim();
    if (!/^[a-f0-9]{20,64}$/i.test(token)) {
      return NextResponse.json({ error: 'Invalid link' }, { status: 400 });
    }

    await dbConnect();
    const b = (await TelemedicineBooking.findOne({
      joinToken: token.toLowerCase(),
      status: 'confirmed',
    })
      .select(
        'fullName consultLabel displayDate displayTime scheduledAt assignedDoctorName joinToken bookingRef'
      )
      .lean()) as Pick<
      ITelemedicineBooking,
      | 'fullName'
      | 'consultLabel'
      | 'displayDate'
      | 'displayTime'
      | 'scheduledAt'
      | 'assignedDoctorName'
      | 'joinToken'
      | 'bookingRef'
    > | null;

    if (!b || !b.joinToken) {
      return NextResponse.json({ error: 'Consultation not found or not confirmed yet.' }, { status: 404 });
    }

    const roomName = telemedicineJitsiRoomName(b.joinToken);
    const firstName = String(b.fullName || '').trim().split(/\s+/)[0] || 'Patient';
    const meetUrl = telemedicineJitsiMeetUrl(roomName, firstName);

    return NextResponse.json({
      ok: true,
      consultLabel: b.consultLabel,
      displayDate: b.displayDate,
      displayTime: b.displayTime,
      scheduledAt: b.scheduledAt,
      assignedDoctorName: b.assignedDoctorName,
      bookingRef: b.bookingRef,
      fullName: b.fullName,
      roomName,
      meetUrl,
      rtc: true,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
