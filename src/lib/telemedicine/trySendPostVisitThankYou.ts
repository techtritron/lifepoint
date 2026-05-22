import mongoose from 'mongoose';
import dbConnect from '@/lib/dbConnect';
import TelemedicineBooking from '@/models/TelemedicineBooking';
import { createSmtpTransport } from '@/lib/email/nodemailerTransport';
import { sendTelemedicinePostVisitThankYou } from '@/lib/email/sendTelemedicinePostVisitThankYou';
import { getPublicAppUrl } from '@/lib/appBaseUrl';

export type TrySendPostVisitResult = { ok: boolean; sent: boolean; reason?: string };

/**
 * Idempotent: sends at most one thank-you per booking when the patient attended video
 * and SMTP is configured. Uses an atomic claim on `postVisitThankYouSentAt` to avoid duplicates.
 */
export async function trySendPostVisitThankYouForBooking(bookingId: string): Promise<TrySendPostVisitResult> {
  if (!mongoose.Types.ObjectId.isValid(bookingId)) {
    return { ok: true, sent: false, reason: 'invalid_id' };
  }

  await dbConnect();

  const claimed = (await TelemedicineBooking.findOneAndUpdate(
    {
      _id: bookingId,
      status: 'confirmed',
      patientAttendedVideoAt: { $ne: null },
      postVisitThankYouSentAt: null,
    },
    { $set: { postVisitThankYouSentAt: new Date() } },
    { new: true, lean: true }
  )) as {
    email?: string;
    fullName?: string;
    consultLabel?: string;
    displayDate?: string;
    displayTime?: string;
    assignedDoctorName?: string | null;
    bookingRef?: string;
  } | null;

  if (!claimed) {
    return { ok: true, sent: false, reason: 'nothing_to_send' };
  }

  const transport = createSmtpTransport();
  if (!transport) {
    await TelemedicineBooking.updateOne({ _id: bookingId }, { $unset: { postVisitThankYouSentAt: 1 } });
    return { ok: true, sent: false, reason: 'no_smtp' };
  }

  try {
    await sendTelemedicinePostVisitThankYou(transport, {
      to: String(claimed.email || '').trim().toLowerCase(),
      patientName: claimed.fullName || 'there',
      consultLabel: claimed.consultLabel || 'Telemedicine',
      displayDate: claimed.displayDate || '',
      displayTime: claimed.displayTime || '',
      doctorName: claimed.assignedDoctorName || 'your clinician',
      bookingRef: claimed.bookingRef || '',
      publicOrigin: getPublicAppUrl(),
    });
    return { ok: true, sent: true };
  } catch {
    await TelemedicineBooking.updateOne({ _id: bookingId }, { $unset: { postVisitThankYouSentAt: 1 } });
    return { ok: false, sent: false, reason: 'send_failed' };
  }
}
