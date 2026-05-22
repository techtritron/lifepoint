import type nodemailer from 'nodemailer';
import { getDefaultFromAddress } from '@/lib/email/nodemailerTransport';
import { escapeHtml, wrapLifePointEmail, emailPrimaryButton, escapeAttr } from '@/lib/email/emailBrandLayout';

export type TelemedicineInvitePayload = {
  to: string;
  patientName: string;
  consultLabel: string;
  displayDate: string;
  displayTime: string;
  doctorName: string;
  joinUrl: string;
  bookingRef: string;
  /** Optional hospital MRN / patient ID if supplied at booking */
  hospitalPatientId?: string | null;
};

export async function sendTelemedicinePatientInvite(
  transport: nodemailer.Transporter,
  p: TelemedicineInvitePayload
): Promise<void> {
  const from = getDefaultFromAddress();
  const subject = `Confirmed: your Life Point telemedicine consultation — ${p.displayDate} at ${p.displayTime}`;

  const idLine = p.hospitalPatientId
    ? `\nHospital patient ID on file: ${p.hospitalPatientId}\n`
    : '';

  const text = [
    `Dear ${p.patientName},`,
    '',
    'Thank you — your payment has been confirmed and your online consultation is scheduled.',
    idLine.trimEnd() ? `${idLine.trim()}\n` : '',
    `Consultation: ${p.consultLabel}`,
    `Assigned clinician: ${p.doctorName}`,
    `Date & time: ${p.displayDate} at ${p.displayTime}`,
    `Booking reference: ${p.bookingRef}`,
    '',
    'Please attend your visit using our secure in-browser video (Life Point WebRTC). Open this link at your appointment time:',
    p.joinUrl,
    '',
    'Allow your browser to use the camera and microphone when prompted. If the link does not open, copy and paste it into Chrome or Edge.',
    '',
    '— Life Point Medical Centre',
  ]
    .filter(Boolean)
    .join('\n');

  const idBlock = p.hospitalPatientId
    ? `<li><strong>Your hospital patient ID:</strong> ${escapeHtml(p.hospitalPatientId)}</li>`
    : '';

  const inner = `
    <p style="margin:0 0 16px;">Dear ${escapeHtml(p.patientName)},</p>
    <p style="margin:0 0 16px;">Your <strong>payment is confirmed</strong> and your <strong>telemedicine consultation</strong> is scheduled. Please join at the date and time below.</p>
    <ul style="margin:0 0 16px;padding-left:20px;">
      ${idBlock}
      <li><strong>Consultation:</strong> ${escapeHtml(p.consultLabel)}</li>
      <li><strong>Assigned clinician:</strong> ${escapeHtml(p.doctorName)}</li>
      <li><strong>Date &amp; time:</strong> ${escapeHtml(p.displayDate)} at ${escapeHtml(p.displayTime)}</li>
      <li><strong>Reference:</strong> ${escapeHtml(p.bookingRef)}</li>
    </ul>
    ${emailPrimaryButton(p.joinUrl, 'Join your video consultation')}
    <p style="margin:0 0 12px;font-size:14px;color:#475569;">This opens Life Point's private in-browser video session (no third-party meeting app). Use a quiet space with good lighting.</p>
    <p style="margin:0;font-size:12px;color:#94a3b8;">If the button does not work, copy this link:<br/><span style="word-break:break-all;">${escapeHtml(p.joinUrl)}</span></p>
  `;

  const html = wrapLifePointEmail({
    title: 'Consultation confirmed',
    preheader: `${p.displayDate} · ${p.displayTime} · ${p.doctorName}`,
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
