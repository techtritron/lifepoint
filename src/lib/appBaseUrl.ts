import type { NextRequest } from 'next/server';

import { BRAND_LOGO_PUBLIC_PATH } from '@/lib/brandLogo';

export function getPublicAppUrl(req?: NextRequest): string {
  const fromEnv = process.env.NEXTAUTH_URL?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;

  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/\/$/, '')}`;
  }

  if (req) {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    const proto = req.headers.get('x-forwarded-proto') || 'http';
    if (host) return `${proto}://${host}`.replace(/\/$/, '');
  }

  return 'http://localhost:3002';
}

export function getEmailHeaderLogoUrl(req?: NextRequest): string {
  return `${getPublicAppUrl(req)}${BRAND_LOGO_PUBLIC_PATH}`;
}
