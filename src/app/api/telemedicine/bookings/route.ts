import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking from '@/models/TelemedicineBooking';
import { createSmtpTransport } from '@/lib/email/nodemailerTransport';
import {
  getTelemedicineStaffNotifyEmails,
  sendTelemedicineNewBookingStaffAlert,
} from '@/lib/email/sendTelemedicineNewBookingStaffAlert';
import {
  TELEMED_CONSULT_TYPES,
  TELEMED_WINDOW,
  earliestStartTime,
  latestAllowedStartTime,
} from '@/lib/telemedicine/publicBookingConfig';

function parseTimeToMinutes(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function isWithinWindow(dateStr: string, timeStr: string): boolean {
  const startMin = TELEMED_WINDOW.startHour * 60 + TELEMED_WINDOW.startMinute;
  const endMin = TELEMED_WINDOW.endHour * 60 + TELEMED_WINDOW.endMinute;
  const t = parseTimeToMinutes(timeStr);
  if (t == null) return false;
  const latestStart = endMin - TELEMED_WINDOW.consultBlockMinutes;
  if (t < startMin || t > latestStart) return false;
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  if (d < today) return false;
  return true;
}

function buildScheduledAt(dateStr: string, timeStr: string): Date | null {
  const [y, mo, da] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !mo || !da || hh === undefined || mm === undefined) return null;
  return new Date(y, mo - 1, da, hh, mm, 0, 0);
}

export async function POST(req: NextRequest) {
  try {
    await dbConnect();
    const body = await req.json();
    const {
      consultTypeId,
      scheduledDate,
      scheduledTime,
      fullName,
      email,
      phone,
      notes,
    } = body as Record<string, string>;

    if (!consultTypeId || !scheduledDate || !scheduledTime || !fullName || !email || !phone) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const catalog = TELEMED_CONSULT_TYPES.find((c) => c.id === consultTypeId);
    if (!catalog) {
      return NextResponse.json({ error: 'Invalid consultation type' }, { status: 400 });
    }

    if (!isWithinWindow(scheduledDate, scheduledTime)) {
      return NextResponse.json(
        {
          error: `Choose a future date and a start time between ${earliestStartTime()} and ${latestAllowedStartTime()} (visits end by 5:00 PM).`,
        },
        { status: 400 }
      );
    }

    const scheduledAt = buildScheduledAt(scheduledDate, scheduledTime);
    if (!scheduledAt || Number.isNaN(scheduledAt.getTime())) {
      return NextResponse.json({ error: 'Invalid date or time' }, { status: 400 });
    }

    const bookingRef = `TM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const doc = await TelemedicineBooking.create({
      bookingRef,
      consultTypeId: catalog.id,
      consultLabel: catalog.label,
      amountNgn: catalog.priceNgn,
      scheduledAt,
      displayDate: scheduledDate,
      displayTime: scheduledTime,
      fullName: String(fullName).slice(0, 120),
      email: String(email).slice(0, 120).toLowerCase(),
      phone: String(phone).slice(0, 40),
      notes: notes ? String(notes).slice(0, 2000) : undefined,
      status: 'pending_payment',
    });

    const staffRecipients = getTelemedicineStaffNotifyEmails();
    const transport = createSmtpTransport();
    if (transport && staffRecipients.length) {
      try {
        await sendTelemedicineNewBookingStaffAlert(transport, staffRecipients, {
          bookingRef: doc.bookingRef,
          consultLabel: doc.consultLabel,
          amountNgn: doc.amountNgn,
          displayDate: doc.displayDate,
          displayTime: doc.displayTime,
          fullName: doc.fullName,
          email: doc.email,
          phone: doc.phone,
          notes: doc.notes,
        });
      } catch (err) {
        console.error('[telemedicine booking] staff notify email failed', err);
      }
    }

    return NextResponse.json({
      ok: true,
      booking: {
        bookingRef: doc.bookingRef,
        consultLabel: doc.consultLabel,
        amountNgn: doc.amountNgn,
        scheduledAt: doc.scheduledAt.toISOString(),
        displayDate: doc.displayDate,
        displayTime: doc.displayTime,
      },
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : 'Booking failed';
    if ((e as { code?: number })?.code === 11000) {
      return NextResponse.json({ error: 'Duplicate request — please try again.' }, { status: 409 });
    }
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
