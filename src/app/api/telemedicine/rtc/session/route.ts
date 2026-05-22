import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware/auth';
import {
  assertStaffBookingAccess,
  getOrCreateSession,
  pushCandidate,
  resetSession,
  resolveBookingIdFromJoinToken,
  setPatientOffer,
  setStaffAnswer,
} from '@/lib/telemedicine/rtcSessionServer';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const joinToken = String(searchParams.get('joinToken') || '').trim().toLowerCase();
    const bookingIdParam = String(searchParams.get('bookingId') || '').trim();

    if (joinToken) {
      const bookingId = await resolveBookingIdFromJoinToken(joinToken);
      if (!bookingId) {
        return NextResponse.json({ error: 'Invalid or inactive visit link' }, { status: 404 });
      }
      const session = await getOrCreateSession(bookingId);
      return NextResponse.json({ ok: true, session });
    }

    if (bookingIdParam) {
      return requireAuth(req, async (_req, session) => {
        const bookingId = await assertStaffBookingAccess(bookingIdParam, session.user);
        if (!bookingId) {
          return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 403 });
        }
        const rtcSession = await getOrCreateSession(bookingId);
        return NextResponse.json({ ok: true, session: rtcSession });
      });
    }

    return NextResponse.json({ error: 'joinToken or bookingId required' }, { status: 400 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Session read failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || '');
    const joinToken = String(body.joinToken || '').trim().toLowerCase();
    const bookingIdParam = String(body.bookingId || '').trim();

    if (action === 'reset' && joinToken) {
      const bookingId = await resolveBookingIdFromJoinToken(joinToken);
      if (!bookingId) return NextResponse.json({ error: 'Invalid visit' }, { status: 404 });
      await resetSession(bookingId);
      return NextResponse.json({ ok: true });
    }

    if (action === 'offer' && joinToken) {
      const bookingId = await resolveBookingIdFromJoinToken(joinToken);
      if (!bookingId) return NextResponse.json({ error: 'Invalid visit' }, { status: 404 });
      const sdp = String(body.sdp || '');
      if (!sdp) return NextResponse.json({ error: 'sdp required' }, { status: 400 });
      await setPatientOffer(bookingId, sdp, 'offer');
      return NextResponse.json({ ok: true, bookingId });
    }

    if (action === 'candidate' && joinToken) {
      const bookingId = await resolveBookingIdFromJoinToken(joinToken);
      if (!bookingId) return NextResponse.json({ error: 'Invalid visit' }, { status: 404 });
      if (body.candidate) await pushCandidate(bookingId, 'patient', body.candidate);
      return NextResponse.json({ ok: true });
    }

    if (bookingIdParam) {
      return requireAuth(req, async (_req, session) => {
        const bookingId = await assertStaffBookingAccess(bookingIdParam, session.user);
        if (!bookingId) {
          return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 403 });
        }

        if (action === 'answer') {
          const sdp = String(body.sdp || '');
          if (!sdp) return NextResponse.json({ error: 'sdp required' }, { status: 400 });
          await setStaffAnswer(bookingId, sdp, 'answer');
          return NextResponse.json({ ok: true });
        }

        if (action === 'candidate' && body.candidate) {
          await pushCandidate(bookingId, 'staff', body.candidate);
          return NextResponse.json({ ok: true });
        }

        return NextResponse.json({ error: 'Invalid staff action' }, { status: 400 });
      });
    }

    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Session write failed';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
