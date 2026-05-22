import type nodemailer from 'nodemailer';
import { getDefaultFromAddress } from '@/lib/email/nodemailerTransport';
import { escapeHtml, wrapLifePointEmail } from '@/lib/email/emailBrandLayout';
import { getPublicAppUrl } from '@/lib/appBaseUrl';

export type TelemedicineNewBookingStaffPayload = {
  bookingRef: string;
  consultLabel: string;
  amountNgn: number;
  displayDate: string;
  displayTime: string;
  fullName: string;
  email: string;
  phone: string;
  notes?: string;
};

/** Comma-separated in TELEMED_STAFF_NOTIFY_EMAIL or TELEMED_NOTIFY_EMAIL; falls back to SMTP_USER. */
export function getTelemedicineStaffNotifyEmails(): string[] {
  const raw =
    process.env.TELEMED_STAFF_NOTIFY_EMAIL?.trim() ||
    process.env.TELEMED_NOTIFY_EMAIL?.trim() ||
    process.env.SMTP_USER?.trim() ||
    process.env.SMTP_EMAIL?.trim() ||
    '';
  return raw
    .split(/[,;]/)
    .map((s) => s.trim())
    .filter((s) => s.includes('@'));
}

export async function sendTelemedicineNewBookingStaffAlert(
  transport: nodemailer.Transporter,
  recipients: string[],
  p: TelemedicineNewBookingStaffPayload
): Promise<void> {
  if (!recipients.length) return;

  const from = getDefaultFromAddress();
  const queueUrl = `${getPublicAppUrl()}/telemedicine-queue`;
  const amount = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(
    p.amountNgn
  );

  const subject = `New telemedicine booking — ${p.bookingRef}`;
  const inner = `
    <p style="margin:0 0 16px;">A new <strong>telemedicine appointment</strong> was submitted on the public booking page.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;border-collapse:collapse;">
      <tr><td style="padding:6px 0;color:#64748b;width:140px;">Reference</td><td style="padding:6px 0;font-weight:600;">${escapeHtml(p.bookingRef)}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Consultation</td><td style="padding:6px 0;">${escapeHtml(p.consultLabel)}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Date &amp; time</td><td style="padding:6px 0;">${escapeHtml(p.displayDate)} at ${escapeHtml(p.displayTime)}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Amount</td><td style="padding:6px 0;">${escapeHtml(amount)}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Patient</td><td style="padding:6px 0;">${escapeHtml(p.fullName)}</td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Email</td><td style="padding:6px 0;"><a href="mailto:${escapeHtml(p.email)}">${escapeHtml(p.email)}</a></td></tr>
      <tr><td style="padding:6px 0;color:#64748b;">Phone</td><td style="padding:6px 0;">${escapeHtml(p.phone)}</td></tr>
      ${p.notes ? `<tr><td style="padding:6px 0;color:#64748b;vertical-align:top;">Notes</td><td style="padding:6px 0;">${escapeHtml(p.notes)}</td></tr>` : ''}
    </table>
    <p style="margin:20px 0 0;font-size:14px;color:#475569;">Status: <strong>pending payment</strong>. After payment is verified, confirm the booking in the EMR and assign a doctor to send the patient their video link.</p>
    <p style="margin:12px 0 0;"><a href="${escapeHtml(queueUrl)}" style="color:#0d9488;font-weight:600;">Open telemedicine queue →</a></p>
  `;

  const html = wrapLifePointEmail({
    title: 'New telemedicine booking',
    preheader: `${p.fullName} · ${p.displayDate} ${p.displayTime}`,
    innerHtml: inner,
  });

  const text = [
    'New telemedicine booking',
    '',
    `Reference: ${p.bookingRef}`,
    `Consultation: ${p.consultLabel}`,
    `When: ${p.displayDate} at ${p.displayTime}`,
    `Amount: ${amount}`,
    `Patient: ${p.fullName}`,
    `Email: ${p.email}`,
    `Phone: ${p.phone}`,
    p.notes ? `Notes: ${p.notes}` : '',
    '',
    'Status: pending payment — confirm in EMR after payment.',
    `Queue: ${queueUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  await transport.sendMail({
    from,
    to: recipients.join(', '),
    subject,
    text,
    html,
  });
}
