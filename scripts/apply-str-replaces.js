const fs = require('fs');

const transcript = process.argv[2];
const targetPath = process.argv[3].replace(/\\/g, '/').toLowerCase();

let content = fs.readFileSync(process.argv[4], 'utf8');
let applied = 0;
let failed = 0;

for (const line of fs.readFileSync(transcript, 'utf8').split(/\n/)) {
  try {
    const o = JSON.parse(line);
    for (const x of o.message?.content || []) {
      if (x.type !== 'tool_use' || x.name !== 'StrReplace' || !x.input?.path) continue;
      const p = String(x.input.path).replace(/\\/g, '/').toLowerCase();
      if (!p.includes(targetPath)) continue;
      const { old_string: oldS, new_string: newS } = x.input;
      if (!oldS || !newS) continue;
      if (content.includes(oldS)) {
        content = content.replace(oldS, newS);
        applied++;
      } else {
        failed++;
      }
    }
  } catch {
    /* skip */
  }
}

fs.writeFileSync(process.argv[4], content, 'utf8');
console.log('applied', applied, 'failed', failed);
console.log('linkedCycle', content.includes('linkedCycle'));
console.log('openProfileByProfileId', /const openProfileByProfileId/.test(content));
