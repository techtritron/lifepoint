import type nodemailer from 'nodemailer';
import { getDefaultFromAddress } from '@/lib/email/nodemailerTransport';
import { escapeHtml, wrapLifePointEmail } from '@/lib/email/emailBrandLayout';

export type TelemedicinePostVisitThankYouPayload = {
  to: string;
  patientName: string;
  consultLabel: string;
  displayDate: string;
  displayTime: string;
  doctorName: string;
  bookingRef: string;
  publicOrigin?: string;
};

function firstName(full: string): string {
  const t = full.trim();
  if (!t) return 'there';
  return t.split(/\s+/)[0] || t;
}

export async function sendTelemedicinePostVisitThankYou(
  transport: nodemailer.Transporter,
  p: TelemedicinePostVisitThankYouPayload
): Promise<void> {
  const from = getDefaultFromAddress();
  const greeting = firstName(p.patientName);
  const subject = `Thank you for your telemedicine visit — ${p.bookingRef}`;

  const textLines = [
    `Dear ${greeting},`,
    '',
    'Thank you for joining your Life Point telemedicine consultation today.',
    '',
    `Consultation: ${p.consultLabel}`,
    `Clinician: ${p.doctorName}`,
    `Scheduled: ${p.displayDate} at ${p.displayTime}`,
    `Reference: ${p.bookingRef}`,
    '',
    'If you have follow-up questions, please contact the clinic through your usual channels.',
    '',
    '— Life Point Medical Centre',
  ];
  const text = textLines.join('\n');

  const inner = `
    <p style="margin:0 0 16px;">Dear ${escapeHtml(greeting)},</p>
    <p style="margin:0 0 16px;">Thank you for <strong>joining your telemedicine consultation</strong> with Life Point today. We appreciate you taking the time to connect with us.</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      <li><strong>Consultation:</strong> ${escapeHtml(p.consultLabel)}</li>
      <li><strong>Clinician:</strong> ${escapeHtml(p.doctorName)}</li>
      <li><strong>Scheduled:</strong> ${escapeHtml(p.displayDate)} at ${escapeHtml(p.displayTime)}</li>
      <li><strong>Reference:</strong> ${escapeHtml(p.bookingRef)}</li>
    </ul>
    <p style="margin:0;font-size:14px;color:#475569;">If you need follow-up care or have questions about your visit, please reach out to the clinic.</p>
  `;

  const html = wrapLifePointEmail({
    title: 'Thank you for your visit',
    preheader: `We’re glad you joined · ${p.bookingRef}`,
    innerHtml: inner,
  });

  await transport.sendMail({
    from,
    to: p.to,
    subject,
    text,
    html,
  });
}
