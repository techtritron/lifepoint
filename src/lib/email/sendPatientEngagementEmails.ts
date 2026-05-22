import type nodemailer from 'nodemailer';
import { getDefaultFromAddress } from '@/lib/email/nodemailerTransport';
import { escapeHtml, wrapLifePointEmail, emailPrimaryButton, escapeAttr } from '@/lib/email/emailBrandLayout';
import { getPublicAppUrl } from '@/lib/appBaseUrl';

function monthName(m: number): string {
  return [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ][m - 1] || '';
}

export async function sendPatientWelcomeEmail(
  transport: nodemailer.Transporter,
  p: {
    to: string;
    firstName: string;
    lastName?: string;
    patientId: string;
    branchName?: string;
  }
): Promise<void> {
  const from = getDefaultFromAddress();
  const subject = 'Welcome to Life Point Medical Centre';
  const portal = getPublicAppUrl();
  const greetingName = [p.firstName, p.lastName].filter(Boolean).join(' ').trim() || p.firstName;
  const branchLine = p.branchName
    ? `<p style="margin:0 0 16px;">You are registered at <strong>${escapeHtml(p.branchName)}</strong>.</p>`
    : '';

  const inner = `
    <p style="margin:0 0 16px;">Dear ${escapeHtml(greetingName)},</p>
    <p style="margin:0 0 16px;">Welcome to <strong>Life Point Medical Centre</strong>. We are glad to have you with us — your patient record has been created and our care team is ready to support you.</p>
    ${branchLine}
    <p style="margin:0 0 8px;"><strong>Your patient ID</strong> (please quote this on visits, calls, and telemedicine):</p>
    <p style="margin:0 0 20px;padding:14px 18px;background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;font-size:20px;font-weight:700;letter-spacing:0.04em;color:#115e59;font-family:ui-monospace,Consolas,monospace;">${escapeHtml(p.patientId)}</p>
    <p style="margin:0 0 16px;">Keep this ID somewhere safe. It helps us find your history quickly and keeps your care accurate.</p>
    <p style="margin:0 0 16px;">When you visit or book an appointment, bring a valid ID and this patient number. For emergencies, call your branch or go to the nearest appropriate facility.</p>
    ${emailPrimaryButton(portal, 'Visit Life Point online')}
    <p style="margin:16px 0 0;font-size:14px;color:#64748b;">Questions about registration or appointments? Contact your branch reception — we are here to help.</p>
  `;
  const html = wrapLifePointEmail({
    title: 'Welcome to Life Point',
    preheader: `Your patient ID is ${p.patientId}`,
    innerHtml: inner,
  });
  const text = [
    `Dear ${greetingName},`,
    '',
    'Welcome to Life Point Medical Centre. Your patient record has been created.',
    p.branchName ? `Branch: ${p.branchName}` : '',
    '',
    'Your patient ID (quote on visits and calls):',
    p.patientId,
    '',
    `More info: ${portal}`,
    '',
    '— Life Point Medical Centre',
  ]
    .filter(Boolean)
    .join('\n');

  await transport.sendMail({ from, to: p.to, subject, text, html });
}

export async function sendPatientBirthdayEmail(
  transport: nodemailer.Transporter,
  p: { to: string; firstName: string }
): Promise<void> {
  const from = getDefaultFromAddress();
  const subject = `Happy birthday, ${p.firstName}! — Life Point`;
  const inner = `
    <p style="margin:0 0 16px;">Dear ${escapeHtml(p.firstName)},</p>
    <p style="margin:0 0 16px;">Everyone at <strong>Life Point Medical Centre</strong> wishes you a very <strong>happy birthday</strong>. We hope your day is filled with joy and good health.</p>
    <p style="margin:0 0 16px;">Thank you for trusting us with your care. If you need to book a visit or speak to our team, your branch is always here for you.</p>
    <p style="margin:0;font-size:15px;color:#0f766e;font-weight:600;">Stay well — we celebrate you today.</p>
  `;
  const html = wrapLifePointEmail({
    title: 'Happy birthday!',
    preheader: 'Warm wishes from your care team',
    innerHtml: inner,
  });
  const text = [
    `Dear ${p.firstName},`,
    '',
    'Happy birthday from Life Point Medical Centre! We wish you excellent health and happiness today and always.',
    '',
    '— Life Point Medical Centre',
  ].join('\n');
  await transport.sendMail({ from, to: p.to, subject, text, html });
}

export async function sendPatientNewMonthEmail(
  transport: nodemailer.Transporter,
  p: { to: string; firstName: string; monthLabel: string }
): Promise<void> {
  const from = getDefaultFromAddress();
  const subject = `Happy new month — ${p.monthLabel} | Life Point`;
  const portal = getPublicAppUrl();
  const inner = `
    <p style="margin:0 0 16px;">Dear ${escapeHtml(p.firstName)},</p>
    <p style="margin:0 0 16px;">A fresh month begins — we hope <strong>${escapeHtml(p.monthLabel)}</strong> brings you strength, peace, and good health.</p>
    <p style="margin:0 0 16px;">Thank you for being part of the Life Point family. Whenever you need us, we are ready to support you.</p>
    ${emailPrimaryButton(portal, 'Learn more about Life Point')}
    <p style="margin:16px 0 0;font-size:14px;color:#64748b;">Stay consistent with medications and follow-ups agreed with your clinician.</p>
  `;
  const html = wrapLifePointEmail({
    title: `Happy new month — ${p.monthLabel}`,
    preheader: 'A warm greeting from Life Point',
    innerHtml: inner,
  });
  const text = [
    `Dear ${p.firstName},`,
    '',
    `Happy new month! We wish you a healthy and fulfilling ${p.monthLabel}.`,
    '',
    `— Life Point Medical Centre`,
    portal,
  ].join('\n');
  await transport.sendMail({ from, to: p.to, subject, text, html });
}

export { monthName };
