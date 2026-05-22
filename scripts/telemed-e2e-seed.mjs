/**
 * Ensures a confirmed telemedicine booking exists for RTC E2E tests.
 * Writes fixture: test-results/telemed-e2e-fixture.json
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function loadEnvFile(name) {
  const file = path.join(root, name);
  if (!fs.existsSync(file)) return {};
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 1) continue;
    const key = t.slice(0, i).trim();
    let val = t.slice(i + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const env = { ...loadEnvFile('.env'), ...loadEnvFile('.env.local') };
const uri = env.MONGODB_URI?.trim();
if (!uri) {
  console.error('MONGODB_URI missing');
  process.exit(1);
}

const outDir = path.join(root, '.telemed-e2e');
fs.mkdirSync(outDir, { recursive: true });

await mongoose.connect(uri, { serverSelectionTimeoutMS: 15_000 });

const Booking =
  mongoose.models.TelemedicineBooking ||
  mongoose.model(
    'TelemedicineBooking',
    new mongoose.Schema(
      {
        bookingRef: String,
        consultTypeId: String,
        consultLabel: String,
        amountNgn: Number,
        scheduledAt: Date,
        displayDate: String,
        displayTime: String,
        fullName: String,
        email: String,
        phone: String,
        status: String,
        joinToken: String,
        confirmedAt: Date,
      },
      { collection: 'telemedicine_bookings', strict: false }
    )
  );

let doc = await Booking.findOne({ status: 'confirmed', joinToken: { $exists: true, $ne: null } })
  .sort({ updatedAt: -1 })
  .lean();

if (!doc?.joinToken) {
  const joinToken = crypto.randomBytes(20).toString('hex');
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dateStr = tomorrow.toISOString().slice(0, 10);
  doc = await Booking.create({
    bookingRef: `E2E-${Date.now()}`,
    consultTypeId: 'physician',
    consultLabel: 'E2E RTC test visit',
    amountNgn: 25000,
    scheduledAt: new Date(`${dateStr}T10:00:00`),
    displayDate: dateStr,
    displayTime: '10:00',
    fullName: 'E2E Test Patient',
    email: 'e2e-patient@test.local',
    phone: '+2348000000000',
    status: 'confirmed',
    joinToken,
    confirmedAt: now,
  });
  doc = doc.toObject();
  console.log('Created E2E telemedicine booking:', doc.bookingRef);
} else {
  console.log('Using existing confirmed booking:', doc.bookingRef);
}

const fixture = {
  bookingId: String(doc._id),
  joinToken: String(doc.joinToken).toLowerCase(),
  bookingRef: doc.bookingRef,
  patientJoinUrl: `/telemedicine/join/${doc.joinToken}`,
  staffVideoUrl: `/telemedicine-queue/video/${doc._id}`,
};

const fixturePath = path.join(outDir, 'fixture.json');
fs.writeFileSync(fixturePath, JSON.stringify(fixture, null, 2));
console.log('Fixture written:', fixturePath);

await mongoose.disconnect();
process.exit(0);
