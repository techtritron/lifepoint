import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import TelemedicineRtcSignal from '@/models/TelemedicineRtcSignal';
import { requireAuth } from '@/lib/middleware/auth';
import { resolveTelemedicineStaffRtcRoom } from '@/lib/telemedicine/staffBookingAccess';

const SIGNAL_TYPES = ['ring', 'offer', 'answer', 'candidate', 'hangup', 'chat', 'reaction'] as const;

export async function POST(req: NextRequest) {
  return requireAuth(req, async (request: NextRequest, session: { user?: { id?: string } }) => {
    try {
      await dbConnect();
      const staffId = String(session.user?.id || '');
      if (!staffId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }

      const body = await request.json();
      const bookingId = String(body.bookingId || '').trim();
      const type = body.type as (typeof SIGNAL_TYPES)[number];
      const payload = body.payload;
      const media = body.media;

      if (!bookingId || !type || !SIGNAL_TYPES.includes(type)) {
        return NextResponse.json({ error: 'bookingId and valid type are required' }, { status: 400 });
      }

      const roomId = await resolveTelemedicineStaffRtcRoom(bookingId, session.user);
      if (!roomId) {
        return NextResponse.json({ error: 'Booking not found or you cannot access this video room' }, { status: 403 });
      }

      const doc: Record<string, unknown> = {
        roomId,
        fromStaff: true,
        type,
        payload: payload ?? undefined,
      };

      if (type === 'ring') {
        doc.payload = {
          media: media === 'audio' ? 'audio' : 'video',
          ...(typeof payload === 'object' && payload ? payload : {}),
        };
      }

      await TelemedicineRtcSignal.create(doc);
      return NextResponse.json({ ok: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to send signal';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}

export async function GET(req: NextRequest) {
  return requireAuth(req, async (request: NextRequest, session: { user?: { id?: string } }) => {
    try {
      await dbConnect();
      const staffId = String(session.user?.id || '');
      if (!staffId) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }

      const { searchParams } = new URL(request.url);
      const bookingId = String(searchParams.get('bookingId') || '').trim();
      const after = searchParams.get('after');

      if (!bookingId) {
        return NextResponse.json({ error: 'bookingId is required' }, { status: 400 });
      }

      const roomId = await resolveTelemedicineStaffRtcRoom(bookingId, session.user);
      if (!roomId) {
        return NextResponse.json({ error: 'Booking not found or you cannot access this video room' }, { status: 403 });
      }

      const filter: Record<string, unknown> = {
        roomId,
        fromStaff: false,
      };

      if (after && mongoose.Types.ObjectId.isValid(after)) {
        filter._id = { $gt: new mongoose.Types.ObjectId(after) };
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
  });
}
