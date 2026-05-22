const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'src', 'app', 'api', 'telemedicine');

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
  if (!s.includes('.lean()') || !s.includes('TelemedicineBooking')) continue;

  if (!s.includes('ITelemedicineBooking')) {
    s = s.replace(
      /import TelemedicineBooking from '@\/models\/TelemedicineBooking';/,
      "import TelemedicineBooking, { type ITelemedicineBooking } from '@/models/TelemedicineBooking';"
    );
  }

  s = s.replace(
    /const b = await TelemedicineBooking\.findById\(([^)]+)\)([\s\S]*?)\.lean\(\);/g,
    'const b = (await TelemedicineBooking.findById($1)$2.lean()) as ITelemedicineBooking | null;'
  );

  s = s.replace(
    /const b = await TelemedicineBooking\.findOne\(([\s\S]*?)\)\.lean\(\);/g,
    'const b = (await TelemedicineBooking.findOne($1).lean()) as ITelemedicineBooking | null;'
  );

  s = s.replace(
    /const row = await TelemedicineBooking\.findOne\(([\s\S]*?)\)\.lean\(\);/g,
    'const row = (await TelemedicineBooking.findOne($1).lean()) as ITelemedicineBooking | null;'
  );

  fs.writeFileSync(file, s);
  console.log('patched', path.relative(process.cwd(), file));
}
