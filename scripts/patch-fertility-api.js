const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'src', 'app', 'api', 'fertility');
const importLine = "import { asFertilityProfileLean } from '@/lib/fertility/leanProfile';";

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.name.endsWith('.ts')) acc.push(p);
  }
  return acc;
}

for (const file of walk(root)) {
  let s = fs.readFileSync(file, 'utf8');
  if (!s.includes('FertilityProfile.findById')) continue;

  if (!s.includes('asFertilityProfileLean')) {
    const anchor = "import { checkRole";
    const idx = s.indexOf(anchor);
    if (idx >= 0) {
      s = `${s.slice(0, idx)}${importLine}\n${s.slice(idx)}`;
    } else {
      s = s.replace(/import dbConnect[^\n]+\n/, (m) => `${m}${importLine}\n`);
    }
  }

  s = s.replace(
    /const profile = await FertilityProfile\.findById\(([^)]+)\)\.lean\(\);/g,
    'const profile = asFertilityProfileLean(await FertilityProfile.findById($1).lean());'
  );

  fs.writeFileSync(file, s);
  console.log('patched', path.relative(process.cwd(), file));
}
