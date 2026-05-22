import { test, expect, chromium } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const ADMIN_EMAIL = 'admin@lifepointmedical.com';
const ADMIN_PASSWORD = 'admin123';

type Fixture = {
  bookingId: string;
  joinToken: string;
  patientJoinUrl: string;
  staffVideoUrl: string;
};

function loadFixture(): Fixture {
  const p = path.join(process.cwd(), '.telemed-e2e', 'fixture.json');
  if (!fs.existsSync(p)) {
    throw new Error('Missing .telemed-e2e/fixture.json — run: node scripts/telemed-e2e-seed.mjs');
  }
  return JSON.parse(fs.readFileSync(p, 'utf8')) as Fixture;
}

async function staffLogin(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.fill('input[type="email"]', ADMIN_EMAIL);
  await page.fill('input[type="password"]', ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/dashboard/, { timeout: 60_000 });
}

test('telemedicine video connects patient then staff (WebRTC)', async () => {
  test.setTimeout(180_000);

  const fixture = loadFixture();
  const joinToken = process.env.TELEMED_E2E_JOIN_TOKEN || fixture.joinToken;
  const bookingId = process.env.TELEMED_E2E_BOOKING_ID || fixture.bookingId;

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });

  const patientContext = await browser.newContext({
    permissions: ['camera', 'microphone'],
  });
  const staffContext = await browser.newContext({
    permissions: ['camera', 'microphone'],
  });

  const patientPage = await patientContext.newPage();
  const staffPage = await staffContext.newPage();

  try {
    await Promise.all([
      patientPage.waitForResponse(
        (res) => res.url().includes(`/api/telemedicine/join/${joinToken}`) && res.status() === 200,
        { timeout: 90_000 }
      ),
      patientPage.goto(`/telemedicine/join/${joinToken}`, { waitUntil: 'domcontentloaded', timeout: 90_000 }),
    ]);
    await expect(patientPage.getByRole('button', { name: 'Join now' })).toBeVisible({ timeout: 30_000 });
    await patientPage.getByRole('button', { name: 'Join now' }).click();

    await expect(patientPage.locator('.telemed-meet-status-pill')).toBeVisible({ timeout: 20_000 });
    const patientStatus = patientPage.locator('.telemed-meet-status-pill');
    await expect(patientStatus).toContainText(/Connecting|Live|In call/, { timeout: 15_000 });

    await staffLogin(staffPage);
    await staffPage.goto(`/telemedicine-queue/video/${bookingId}`, {
      waitUntil: 'domcontentloaded',
      timeout: 90_000,
    });
    await expect(staffPage.getByRole('button', { name: 'Join meeting' })).toBeVisible({ timeout: 60_000 });
    await staffPage.getByRole('button', { name: 'Join meeting' }).click();

    const staffStatus = staffPage.locator('.telemed-meet-status-pill');
    await expect(staffStatus).toContainText(/Connecting|Live|In call/, { timeout: 20_000 });

    await expect
      .poll(
        async () => {
          const p = (await patientStatus.textContent())?.trim() || '';
          const s = (await staffStatus.textContent())?.trim() || '';
          return p === 'Live' && s === 'Live';
        },
        { timeout: 90_000, message: 'Both sides should reach Live' }
      )
      .toBe(true);

    const sessionOk = await patientPage.evaluate(async (token) => {
      const res = await fetch(`/api/telemedicine/rtc/session?joinToken=${encodeURIComponent(token)}`);
      const data = await res.json();
      return Boolean(data?.session?.patientOffer?.sdp && data?.session?.staffAnswer?.sdp);
    }, joinToken);
    expect(sessionOk).toBe(true);
  } finally {
    await browser.close();
  }
});
