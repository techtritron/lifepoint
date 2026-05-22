import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';
import TelemedicineRtcSignal from '@/models/TelemedicineRtcSignal';
import { telemedicineRtcRoomIdForBooking } from '@/lib/telemedicine/telemedRtcRoomId';

const SIGNAL_TYPES = ['ring', 'offer', 'answer', 'candidate', 'hangup', 'chat', 'reaction'] as const;

async function resolveRoom(joinToken: string) {
  const token = joinToken.trim().toLowerCase();
  if (!/^[a-f0-9]{20,64}$/.test(token)) return null;
  const b = (await TelemedicineBooking.findOne({
    joinToken: token,
    status: 'confirmed',
  })
    .select('_id')
    .lean()) as { _id: unknown } | null;
  if (!b) return null;
  return telemedicineRtcRoomIdForBooking(String(b._id));
}

export async function POST(req: NextRequest) {
  try {
    await dbConnect();
    const body = await req.json();
    const joinToken = String(body.joinToken || '').trim().toLowerCase();
    const type = body.type as (typeof SIGNAL_TYPES)[number];
    const payload = body.payload;
    const media = body.media;

    if (!joinToken || !type || !SIGNAL_TYPES.includes(type)) {
      return NextResponse.json({ error: 'joinToken and valid type are required' }, { status: 400 });
    }

    const roomId = await resolveRoom(joinToken);
    if (!roomId) {
      return NextResponse.json({ error: 'Invalid or inactive visit link' }, { status: 404 });
    }

    const doc: Record<string, unknown> = {
      roomId,
      fromStaff: false,
      type,
      payload: payload ?? undefined,
    };

    if (type === 'ring') {
      doc.payload = {
        media: media === 'audio' ? 'audio' : 'video',
        ...(typeof payload === 'object' && payload ? payload : {}),
      };
      await TelemedicineRtcSignal.deleteMany({ roomId });
    }

    await TelemedicineRtcSignal.create(doc);
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed to send signal';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    await dbConnect();
    const { searchParams } = new URL(req.url);
    const joinToken = String(searchParams.get('joinToken') || '').trim().toLowerCase();
    const after = searchParams.get('after');

    if (!joinToken) {
      return NextResponse.json({ error: 'joinToken is required' }, { status: 400 });
    }

    const roomId = await resolveRoom(joinToken);
    if (!roomId) {
      return NextResponse.json({ error: 'Invalid visit' }, { status: 404 });
    }

    const filter: Record<string, unknown> = {
      roomId,
      fromStaff: true,
    };

    if (after && /^[a-f0-9]{24}$/i.test(after)) {
      filter._id = { $gt: new (await import('mongoose')).default.Types.ObjectId(after) };
    }

    const signals = (await TelemedicineRtcSignal.find(filter).sort({ _id: 1 }).limit(200).lean()) as unknown as Array<{
      _id: unknown;
      roomId: string;
      type: string;
      payload?: unknown;
      createdAt: Date;
    }>;

    const normalized = signals.map((s) => ({
      id: String(s._id),
      roomId: s.roomId,
      type: s.type,
      payload: s.payload,
      createdAt: s.createdAt,
    }));

    return NextResponse.json({ signals: normalized });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Failed to read signals';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
