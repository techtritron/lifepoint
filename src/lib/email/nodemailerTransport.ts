import nodemailer from 'nodemailer';

/** Trim and remove accidental wrapping quotes from .env values */
function normalizeEnvToken(raw: string | undefined): string {
  if (!raw) return '';
  let s = raw.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Gmail app passwords are 16 characters; Google often shows them with spaces — strip all spaces.
 */
function normalizeSmtpPassword(raw: string | undefined): string {
  return normalizeEnvToken(raw).replace(/\s+/g, '');
}

/**
 * Resolve SMTP username from common env names (teams often use GMAIL_USER / SMTP_EMAIL).
 */
function resolveSmtpUser(): string {
  return normalizeEnvToken(
    process.env.SMTP_USER || process.env.SMTP_EMAIL || process.env.GMAIL_USER || process.env.EMAIL_USER
  );
}

/**
 * Resolve password from common env names.
 */
function resolveSmtpPassword(): string {
  return normalizeSmtpPassword(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || process.env.EMAIL_PASSWORD);
}

/**
 * Port 465 uses implicit TLS (`secure: true`). Port 587 uses STARTTLS (`secure: false`, `requireTLS: true`).
 * If `SMTP_SECURE` is unset, we pick the correct mode from the port so Gmail 587 works out of the box.
 */
function resolveSecureFlag(port: number): boolean {
  const v = process.env.SMTP_SECURE?.trim().toLowerCase();
  if (v === 'false' || v === '0') return false;
  if (v === 'true' || v === '1') return true;
  return port === 465;
}

export function createSmtpTransport(): nodemailer.Transporter | null {
  const host = normalizeEnvToken(process.env.SMTP_HOST) || 'smtp.gmail.com';
  const portRaw = normalizeEnvToken(process.env.SMTP_PORT) || '465';
  const port = Number(portRaw) || 465;

  const user = resolveSmtpUser();
  const pass = resolveSmtpPassword();

  if (!user || !pass) {
    return null;
  }

  const secure = resolveSecureFlag(port);

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 25_000,
    greetingTimeout: 20_000,
    ...(port === 587
      ? {
          secure: false,
          requireTLS: true,
        }
      : {}),
    tls: {
      minVersion: 'TLSv1.2' as const,
    },
  });
}

export function getDefaultFromAddress(): string {
  return (
    normalizeEnvToken(process.env.SMTP_FROM) ||
    normalizeEnvToken(process.env.SMTP_USER) ||
    normalizeEnvToken(process.env.SMTP_EMAIL) ||
    normalizeEnvToken(process.env.GMAIL_USER) ||
    'noreply@lifepoint.example'
  );
}
