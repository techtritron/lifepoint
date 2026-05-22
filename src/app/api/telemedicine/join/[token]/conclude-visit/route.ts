import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';
import { trySendPostVisitThankYouForBooking } from '@/lib/telemedicine/trySendPostVisitThankYou';

type Ctx = { params: Promise<{ token: string }> };

export async function POST(_req: NextRequest, ctx: Ctx) {
  try {
    const { token: raw } = await ctx.params;
    const token = decodeURIComponent(raw || '').trim().toLowerCase();
    if (!/^[a-f0-9]{40}$/.test(token)) {
      return NextResponse.json({ error: 'Invalid link' }, { status: 400 });
    }

    await dbConnect();
    const row = (await TelemedicineBooking.findOne({ joinToken: token, status: 'confirmed' }).select('_id').lean()) as ITelemedicineBooking | null;
    if (!row?._id) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const out = await trySendPostVisitThankYouForBooking(String(row._id));
    return NextResponse.json({ ok: out.ok, sent: out.sent, reason: out.reason });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
