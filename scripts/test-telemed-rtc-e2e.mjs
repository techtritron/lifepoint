/**
 * End-to-end telemedicine RTC check (API signaling + optional Playwright browsers).
 * Usage: node scripts/test-telemed-rtc-e2e.mjs [--browser] [--skip-server]
 */
import fs from 'fs';
import path from 'path';
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE = process.env.TELEMED_E2E_BASE_URL || 'http://localhost:3002';
const args = new Set(process.argv.slice(2));
const runBrowser = args.has('--browser');
const skipServer = args.has('--skip-server');

function fail(msg) {
  console.error(`\n✗ ${msg}\n`);
  process.exit(1);
}

function ok(msg) {
  console.log(`✓ ${msg}`);
}

async function waitForServer(url, ms = 120_000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    try {
      const res = await fetch(`${url}/api/auth/csrf`, { signal: AbortSignal.timeout(5000) });
      if (res.ok || res.status === 200 || res.status === 404) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  fail(`Server not reachable at ${url} after ${ms / 1000}s. Run: npm run dev:clean`);
}

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, init);
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { raw: text };
  }
  return { res, body };
}

/** Minimal valid-looking SDP for session storage (not a real media negotiation). */
const FAKE_OFFER_SDP = [
  'v=0',
  'o=- 0 0 IN IP4 127.0.0.1',
  's=-',
  't=0 0',
  'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',
  'a=ice-ufrag:test',
  'a=ice-pwd:testtesttesttesttesttest',
  'a=fingerprint:sha-256 00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00',
  'a=setup:actpass',
  'a=mid:0',
].join('\r\n');

const FAKE_ANSWER_SDP = FAKE_OFFER_SDP.replace('a=setup:actpass', 'a=setup:active');

function mergeCookies(jar, setCookieHeaders) {
  for (const raw of setCookieHeaders) {
    const part = raw.split(';')[0].trim();
    const eq = part.indexOf('=');
    if (eq < 1) continue;
    const name = part.slice(0, eq);
    jar.set(name, part.slice(eq + 1));
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function loginStaff(base) {
  const jar = new Map();

  const csrfRes = await fetch(`${base}/api/auth/csrf`);
  mergeCookies(jar, csrfRes.headers.getSetCookie?.() || []);
  const csrfBody = await csrfRes.json();
  const csrfToken = csrfBody?.csrfToken;
  if (!csrfToken) fail('Could not get NextAuth CSRF token');

  const body = new URLSearchParams({
    csrfToken,
    email: 'admin@lifepointmedical.com',
    password: 'admin123',
    callbackUrl: `${base}/dashboard`,
    json: 'true',
  });

  const signIn = await fetch(`${base}/api/auth/callback/credentials`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: mergeCookies(jar, []),
    },
    body,
    redirect: 'manual',
  });
  const cookieHeader = mergeCookies(jar, signIn.headers.getSetCookie?.() || []);

  const sessionRes = await fetch(`${base}/api/auth/session`, { headers: { Cookie: cookieHeader } });
  const session = await sessionRes.json();
  if (!session?.user?.email) {
    fail('Staff login failed — check admin@lifepointmedical.com / admin123 seed');
  }
  ok(`Staff logged in as ${session.user.email}`);
  return cookieHeader;
}

async function testSessionApi(fixture, cookieHeader) {
  const { joinToken, bookingId } = fixture;

  let r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session?joinToken=${encodeURIComponent(joinToken)}`);
  if (!r.res.ok) fail(`Patient GET session: ${r.res.status} ${r.body?.error || ''}`);
  ok('Patient can read RTC session');

  r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ joinToken, action: 'reset' }),
  });
  if (!r.res.ok) fail(`Patient reset: ${r.res.status}`);
  ok('Patient reset session');

  r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ joinToken, action: 'offer', sdp: FAKE_OFFER_SDP, type: 'offer' }),
  });
  if (!r.res.ok) fail(`Patient offer: ${r.res.status} ${r.body?.error || ''}`);
  ok('Patient posted offer');

  r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session?joinToken=${encodeURIComponent(joinToken)}`);
  if (!r.body?.session?.patientOffer?.sdp) fail('Offer not visible on patient GET');
  ok('Offer stored in Mongo session');

  r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session?bookingId=${encodeURIComponent(bookingId)}`, {
    headers: { Cookie: cookieHeader },
  });
  if (!r.res.ok) fail(`Staff GET session: ${r.res.status} ${r.body?.error || ''}`);
  if (!r.body?.session?.patientOffer?.sdp) fail('Staff cannot see patient offer');
  ok('Staff can read patient offer');

  r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
    body: JSON.stringify({ bookingId, action: 'answer', sdp: FAKE_ANSWER_SDP, type: 'answer' }),
  });
  if (!r.res.ok) fail(`Staff answer: ${r.res.status} ${r.body?.error || ''}`);
  ok('Staff posted answer');

  r = await jsonFetch(`${BASE}/api/telemedicine/rtc/session?joinToken=${encodeURIComponent(joinToken)}`);
  if (!r.body?.session?.staffAnswer?.sdp) fail('Patient cannot see staff answer');
  ok('Answer visible to patient — signaling path OK');

  r = await jsonFetch(`${BASE}/api/telemedicine/join/${encodeURIComponent(joinToken)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!r.res.ok || !r.body?.ok) fail(`Join API: ${r.res.status}`);
  ok('Patient join page API OK');
}

function startDevServer() {
  console.log('\nStarting dev server (webpack, port 3002)…');
  const child = spawn('npm', ['run', 'dev'], {
    cwd: root,
    shell: true,
    stdio: 'ignore',
    detached: process.platform !== 'win32',
  });
  child.unref?.();
  return child;
}

console.log('\n=== Telemedicine RTC E2E ===\n');

execSync('node scripts/telemed-e2e-seed.mjs', { cwd: root, stdio: 'inherit' });

const fixturePath = path.join(root, '.telemed-e2e', 'fixture.json');
if (!fs.existsSync(fixturePath)) fail('Fixture missing after seed');
const fixture = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
process.env.TELEMED_E2E_JOIN_TOKEN = fixture.joinToken;
process.env.TELEMED_E2E_BOOKING_ID = fixture.bookingId;
process.env.TELEMED_E2E_BASE_URL = BASE;

let devChild = null;
if (!skipServer) {
  try {
    const ping = await fetch(`${BASE}/api/auth/csrf`, { signal: AbortSignal.timeout(3000) });
    if (!ping.ok && ping.status !== 404) throw new Error('not up');
    ok(`Server already running at ${BASE}`);
  } catch {
    devChild = startDevServer();
    await waitForServer(BASE);
    ok(`Server ready at ${BASE}`);
  }
} else {
  await waitForServer(BASE, 30_000);
}

console.log('\n--- API signaling ---\n');
const cookie = await loginStaff(BASE);
await testSessionApi(fixture, cookie);

if (runBrowser) {
  console.log('\n--- Browser WebRTC (Playwright) ---\n');
  try {
    execSync('npx playwright test tests/telemedicine-video-rtc.spec.ts --reporter=line', {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, TELEMED_E2E_BASE_URL: BASE },
    });
    ok('Playwright WebRTC test passed');
  } catch {
    fail('Playwright WebRTC test failed');
  }
} else {
  console.log('\nTip: run with --browser for full WebRTC UI test (two Chromium windows).\n');
}

console.log('\n✓ Telemedicine RTC E2E passed (API signaling verified).\n');
console.log(`  Patient: ${BASE}${fixture.patientJoinUrl}`);
console.log(`  Staff:   ${BASE}${fixture.staffVideoUrl}\n`);

process.exit(0);
