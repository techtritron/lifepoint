import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import { requireAuth } from '@/lib/middleware/auth';
import { trySendPostVisitThankYouForBooking } from '@/lib/telemedicine/trySendPostVisitThankYou';
import { loadTelemedicineBookingForStaff } from '@/lib/telemedicine/staffBookingAccess';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  return requireAuth(req, async (_request: NextRequest, session: { user?: { id?: string } }) => {
    try {
      await dbConnect();
      const { bookingId } = await context.params;
      const ok = await loadTelemedicineBookingForStaff(bookingId, session.user, 'assignedDoctorId status');
      if (!ok) {
        return NextResponse.json({ error: 'Not found or you cannot access this visit' }, { status: 403 });
      }

      const out = await trySendPostVisitThankYouForBooking(bookingId);
      return NextResponse.json({ ok: out.ok, sent: out.sent, reason: out.reason });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
