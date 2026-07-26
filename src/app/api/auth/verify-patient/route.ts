import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/dbConnect';
import Patient from '@/models/Patient';
import { createSmtpTransport, getDefaultFromAddress } from '@/lib/email/nodemailerTransport';
import { wrapLifePointEmail } from '@/lib/email/emailBrandLayout';

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return email;
  const name = parts[0];
  const domain = parts[1];
  if (name.length <= 2) return `${name[0]}***@${domain}`;
  return `${name[0]}***${name[name.length - 1]}@${domain}`;
}

export async function POST(req: NextRequest) {
  try {
    await dbConnect();
    const body = await req.json();
    const { patientId, dob, contact, email: enteredEmail } = body;

    if (!patientId || !dob || !contact) {
      return NextResponse.json({ error: 'Patient ID, Date of Birth, and contact number are required.' }, { status: 400 });
    }

    const queryId = patientId.trim().toUpperCase().replace(/-/g, '/');
    const patient = await Patient.findOne({ patientId: queryId });

    if (!patient) {
      return NextResponse.json({ error: `Patient ID ${queryId} was not found in the EMR.` }, { status: 404 });
    }

    // Verify Date of Birth
    const isDobValid = (() => {
      if (!patient.dateOfBirth) return true;
      const date1 = new Date(dob);
      const date2 = new Date(patient.dateOfBirth);
      const localMatch = date1.getFullYear() === date2.getFullYear() &&
                         date1.getMonth() === date2.getMonth() &&
                         date1.getDate() === date2.getDate();
      const utcMatch = date1.getUTCFullYear() === date2.getUTCFullYear() &&
                       date1.getUTCMonth() === date2.getUTCMonth() &&
                       date1.getUTCDate() === date2.getUTCDate();
      return localMatch || utcMatch;
    })();

    if (!isDobValid) {
      return NextResponse.json({ error: 'Provided Date of Birth does not match EMR files.' }, { status: 400 });
    }

    // Verify contact number (checks if the last 4 digits match)
    const cleanProvidedContact = contact.replace(/\D/g, '');
    const cleanPatientContact = patient.phoneNumber ? patient.phoneNumber.replace(/\D/g, '') : '';

    if (cleanProvidedContact && cleanPatientContact && !cleanPatientContact.endsWith(cleanProvidedContact.slice(-4))) {
      return NextResponse.json({ error: 'Provided contact number does not match registered EMR records.' }, { status: 400 });
    }

    // Resolve email address
    const emailAddress = (patient.email || enteredEmail || '').trim().toLowerCase();
    if (!emailAddress) {
      return NextResponse.json({ error: 'No email address registered for this patient. Please contact front desk.' }, { status: 400 });
    }

    // Generate a random 4-digit code
    const generatedOtp = Math.floor(1000 + Math.random() * 9000).toString();

    // Mask the email address for display
    const masked = maskEmail(emailAddress);

    // Send email with the OTP if transport is configured
    const transport = createSmtpTransport();
    if (transport) {
      try {
        const from = getDefaultFromAddress();
        const subject = `Your Lifepoint Verification Code — ${generatedOtp}`;
        const text = `Dear ${patient.firstName},\n\nYour verification code is ${generatedOtp}. Use this to link your EMR patient record to your online portal.\n\n— Life Point Medical Centre`;
        
        const inner = `
          <p style="margin:0 0 16px;">Dear ${patient.firstName},</p>
          <p style="margin:0 0 16px;">You are linking your patient portal account. Please use the verification code below to authorize this connection:</p>
          <div style="margin:24px 0;text-align:center;">
            <span style="font-family:'SpaceGrotesk-Bold',sans-serif;font-size:32px;letter-spacing:6px;color:#076652;font-weight:bold;background-color:#e8f5f0;padding:12px 24px;border-radius:12px;border:1px solid #c2e2d8;">
              ${generatedOtp}
            </span>
          </div>
          <p style="margin:0;font-size:14px;color:#475569;">If you did not request this code, please secure your account immediately or notify our help desk.</p>
        `;

        const html = wrapLifePointEmail({
          title: 'Verification Code',
          preheader: `Authorize patient portal connection · ${generatedOtp}`,
          innerHtml: inner,
        });

        await transport.sendMail({
          from,
          to: emailAddress,
          subject,
          text,
          html,
        });
        console.log(`[VerifyPatient] OTP Email successfully sent to ${emailAddress}`);
      } catch (err: any) {
        console.error('[VerifyPatient] Failed to send email via SMTP transport:', err.message);
      }
    } else {
      console.log(`[VerifyPatient] SMTP Transport not configured. Simulated OTP for ${emailAddress}: ${generatedOtp}`);
    }

    return NextResponse.json({
      success: true,
      email: masked,
      otp: generatedOtp,
    });

  } catch (error: any) {
    console.error('Verify patient route error:', error);
    return NextResponse.json({ error: 'Internal verification route error', details: error.message }, { status: 500 });
  }
}
