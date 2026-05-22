/**
 * Stop anything on the dev port, then remove Next/webpack caches.
 * Prevents ENOENT / 500 errors from deleting .next while a server is still running.
 */
import { execSync } from 'child_process';
import fs from 'fs';

const port = Number(process.env.DEV_PORT || 3002);
const dirs = ['.next', '.turbo', 'node_modules/.cache'];

function killPortWindows(p) {
  try {
    const out = execSync(`netstat -ano | findstr :${p}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      const m = line.trim().match(/\s+(\d+)\s*$/);
      if (m && m[1] !== '0') pids.add(m[1]);
    }
    for (const pid of pids) {
      try {
        execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
        console.log(`Stopped process ${pid} on port ${p}`);
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* no listeners */
  }
}

function killPortUnix(p) {
  try {
    execSync(`lsof -ti:${p} | xargs -r kill -9`, { stdio: 'ignore', shell: true });
    console.log(`Stopped process(es) on port ${p}`);
  } catch {
    /* no listeners */
  }
}

if (process.platform === 'win32') killPortWindows(port);
else killPortUnix(port);

for (const dir of dirs) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
    console.log(`Removed ${dir}`);
  } catch {
    /* ignore */
  }
}

console.log(`\nCache cleared. Start dev with: npm run dev\n`);
