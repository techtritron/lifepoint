/**
 * Local pre-deploy check: env presence + MongoDB connectivity.
 * Usage: node scripts/check-env-db.mjs
 * Does not print secret values.
 */
import fs from 'fs';
import path from 'path';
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

const REQUIRED = ['MONGODB_URI', 'NEXTAUTH_SECRET', 'NEXTAUTH_URL'];
const RECOMMENDED = [
  'SMTP_USER',
  'SMTP_PASS',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
];

const env = { ...loadEnvFile('.env'), ...loadEnvFile('.env.local') };

console.log('\n=== Life Point EMR — env & database check ===\n');

let ok = true;
for (const key of REQUIRED) {
  const set = Boolean(env[key]?.trim());
  console.log(`${set ? '✓' : '✗'} ${key}${set ? '' : ' (missing)'}`);
  if (!set) ok = false;
}

console.log('\nRecommended (feature-specific):');
for (const key of RECOMMENDED) {
  const set = Boolean(env[key]?.trim()) || Boolean(env.CLOUDINARY_URL?.trim());
  if (key.startsWith('CLOUDINARY_') && env.CLOUDINARY_URL?.trim()) continue;
  console.log(`  ${env[key]?.trim() || (key === 'SMTP_USER' && (env.GMAIL_USER || env.EMAIL_USER)) ? '✓' : '○'} ${key}`);
}

const uri = env.MONGODB_URI?.trim();
if (!uri) {
  console.log('\nDatabase: skipped (no MONGODB_URI)\n');
  process.exit(1);
}

console.log('\nConnecting to MongoDB…');
try {
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 15_000,
  });
  const dbName = mongoose.connection.db?.databaseName;
  const collections = (await mongoose.connection.db.listCollections().toArray()).length;
  console.log(`✓ Connected — database: ${dbName ?? '(unknown)'}, collections: ${collections}`);
  await mongoose.disconnect();
  console.log('\nReady for deploy if Vercel env vars match .env.local.\n');
  process.exit(0);
} catch (err) {
  console.error('✗ Database connection failed:', err.message || err);
  console.error('  Check MONGODB_URI, IP allowlist (Atlas), and network.\n');
  process.exit(1);
}
