import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';
import User from '@/models/User';
import { checkRole, UserRole } from '@/lib/middleware/auth';
import { getPublicAppUrl } from '@/lib/appBaseUrl';
import { createSmtpTransport } from '@/lib/email/nodemailerTransport';
import { sendTelemedicinePatientInvite } from '@/lib/email/sendTelemedicinePatientInvite';

const TELEMED_STAFF_ROLES = [
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.DOCTOR,
  UserRole.NURSE,
  UserRole.FRONT_DESK,
];

export async function GET(req: NextRequest) {
  return checkRole(TELEMED_STAFF_ROLES)(req, async (request: NextRequest) => {
    try {
      await dbConnect();
      const { searchParams } = new URL(request.url);
      const status = searchParams.get('status') as 'pending_payment' | 'confirmed' | 'cancelled' | null;
      const q: Record<string, unknown> = {};
      if (status && ['pending_payment', 'confirmed', 'cancelled'].includes(status)) {
        q.status = status;
      }

      const rows = await TelemedicineBooking.find(q)
        .sort({ createdAt: -1 })
        .limit(200)
        .select('-joinToken')
        .lean();

      return NextResponse.json({
        bookings: rows.map((b) => ({
          _id: String(b._id),
          bookingRef: b.bookingRef,
          consultLabel: b.consultLabel,
          amountNgn: b.amountNgn,
          scheduledAt: b.scheduledAt,
          displayDate: b.displayDate,
          displayTime: b.displayTime,
          fullName: b.fullName,
          email: b.email,
          phone: b.phone,
          status: b.status,
          assignedDoctorName: b.assignedDoctorName,
          assignedDoctorId: b.assignedDoctorId ? String(b.assignedDoctorId) : null,
          confirmedAt: b.confirmedAt,
          patientJoinEmailSentAt: b.patientJoinEmailSentAt,
          createdAt: b.createdAt,
        })),
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Failed to load bookings';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}

export async function PATCH(req: NextRequest) {
  return checkRole(TELEMED_STAFF_ROLES)(req, async (request: NextRequest) => {
    try {
      await dbConnect();
      const body = await request.json();
      const bookingId = String(body.bookingId || '').trim();
      const assignedDoctorUserId = String(body.assignedDoctorUserId || '').trim();

      if (!bookingId || !mongoose.Types.ObjectId.isValid(bookingId)) {
        return NextResponse.json({ error: 'Invalid booking id' }, { status: 400 });
      }
      if (!assignedDoctorUserId || !mongoose.Types.ObjectId.isValid(assignedDoctorUserId)) {
        return NextResponse.json({ error: 'Invalid doctor id' }, { status: 400 });
      }

      const doctor = await User.findOne({
        _id: assignedDoctorUserId,
        role: UserRole.DOCTOR,
        isActive: true,
      }).lean();

      if (!doctor) {
        return NextResponse.json({ error: 'Doctor not found or inactive' }, { status: 400 });
      }

      const doc = doctor as unknown as { firstName?: string; lastName?: string };
      const doctorName =
        typeof doc.firstName === 'string'
          ? `${doc.firstName} ${doc.lastName || ''}`.trim()
          : 'Your clinician';

      const booking = await TelemedicineBooking.findById(bookingId);
      if (!booking) {
        return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
      }

      if (booking.status === 'cancelled') {
        return NextResponse.json({ error: 'Booking is cancelled' }, { status: 400 });
      }

      if (booking.status === 'confirmed' && booking.joinToken) {
        return NextResponse.json(
          { error: 'This booking is already confirmed. Contact IT to change assignment.' },
          { status: 409 }
        );
      }

      const joinToken = crypto.randomBytes(20).toString('hex');
      booking.status = 'confirmed';
      booking.joinToken = joinToken;
      booking.assignedDoctorId = new mongoose.Types.ObjectId(assignedDoctorUserId);
      booking.assignedDoctorName = doctorName;
      booking.confirmedAt = new Date();
      await booking.save();

      const base = getPublicAppUrl(request);
      const joinUrl = `${base}/telemedicine/join/${joinToken}`;

      const transport = createSmtpTransport();
      let emailSent = false;
      let emailError: string | undefined;

      if (!transport) {
        emailError = 'SMTP is not configured (set SMTP_USER and SMTP_PASS / GMAIL_APP_PASSWORD).';
      } else {
        try {
          await sendTelemedicinePatientInvite(transport, {
            to: booking.email,
            patientName: booking.fullName.split(/\s+/)[0] || booking.fullName,
            consultLabel: booking.consultLabel,
            displayDate: booking.displayDate,
            displayTime: booking.displayTime,
            doctorName,
            joinUrl,
            bookingRef: booking.bookingRef,
          });
          emailSent = true;
          booking.patientJoinEmailSentAt = new Date();
          await booking.save();
        } catch (err: unknown) {
          emailError = err instanceof Error ? err.message : 'Email send failed';
          console.error('[telemedicine confirm] email error', err);
        }
      }

      return NextResponse.json({
        ok: true,
        booking: {
          _id: String(booking._id),
          bookingRef: booking.bookingRef,
          status: booking.status,
          assignedDoctorName: booking.assignedDoctorName,
          patientJoinEmailSentAt: booking.patientJoinEmailSentAt,
        },
        emailSent,
        emailError,
        joinUrlPreview: emailSent ? undefined : joinUrl,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Confirm failed';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  });
}
