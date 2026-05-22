import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking from '@/models/TelemedicineBooking';
import { requireAuth } from '@/lib/middleware/auth';
import { loadTelemedicineBookingForStaff } from '@/lib/telemedicine/staffBookingAccess';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  return requireAuth(_req, async (req: NextRequest, session: { user?: { id?: string } }) => {
    try {
      await dbConnect();
      const { bookingId } = await context.params;
      const row = await loadTelemedicineBookingForStaff(
        bookingId,
        session.user,
        'assignedDoctorId status staffVisitNotes staffVisitNotesUpdatedAt'
      );
      if (!row) {
        return NextResponse.json({ error: 'Not found or you cannot access this visit' }, { status: 403 });
      }
      return NextResponse.json({
        notes: row.staffVisitNotes || '',
        updatedAt: row.staffVisitNotesUpdatedAt || null,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load notes';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ bookingId: string }> }
) {
  return requireAuth(req, async (_request: NextRequest, session: { user?: { id?: string } }) => {
    try {
      await dbConnect();
      const { bookingId } = await context.params;
      const ok = await loadTelemedicineBookingForStaff(
        bookingId,
        session.user,
        'assignedDoctorId status'
      );
      if (!ok) {
        return NextResponse.json({ error: 'Not found or you cannot access this visit' }, { status: 403 });
      }

      const body = await req.json();
      const notes = typeof body.notes === 'string' ? body.notes.slice(0, 16000) : '';

      await TelemedicineBooking.updateOne(
        { _id: bookingId },
        { $set: { staffVisitNotes: notes, staffVisitNotesUpdatedAt: new Date() } }
      );

      return NextResponse.json({ ok: true });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to save notes';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
