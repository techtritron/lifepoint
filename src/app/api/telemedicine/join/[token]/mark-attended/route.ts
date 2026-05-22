import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking from '@/models/TelemedicineBooking';

type Ctx = { params: Promise<{ token: string }> };

export async function POST(_req: NextRequest, ctx: Ctx) {
  try {
    const { token: raw } = await ctx.params;
    const token = decodeURIComponent(raw || '').trim().toLowerCase();
    if (!/^[a-f0-9]{40}$/.test(token)) {
      return NextResponse.json({ error: 'Invalid link' }, { status: 400 });
    }

    await dbConnect();
    const res = await TelemedicineBooking.updateOne(
      { joinToken: token, status: 'confirmed', patientAttendedVideoAt: null },
      { $set: { patientAttendedVideoAt: new Date() } }
    );

    return NextResponse.json({ ok: true, marked: res.modifiedCount > 0 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
