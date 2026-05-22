const fs = require('fs');
const path = require('path');

const transcript = process.argv[2];
const root = process.argv[3] || path.join(__dirname, '..');
const filterSubstrings = process.argv.slice(4);

function toRel(filePath) {
  const norm = String(filePath).replace(/\\/g, '/');
  const idx = norm.toLowerCase().indexOf('/mob/');
  return idx >= 0 ? norm.slice(idx + 5) : null;
}

const latest = new Map();
for (const line of fs.readFileSync(transcript, 'utf8').split(/\n/)) {
  try {
    const o = JSON.parse(line);
    for (const x of o.message?.content || []) {
      if (x.type !== 'tool_use' || x.name !== 'Write' || !x.input?.path || !x.input?.contents) continue;
      const rel = toRel(x.input.path);
      if (!rel) continue;
      if (filterSubstrings.length && !filterSubstrings.some((s) => rel.includes(s))) continue;
      latest.set(rel.toLowerCase(), { rel, contents: x.input.contents });
    }
  } catch {
    /* skip bad lines */
  }
}

for (const { rel, contents } of latest.values()) {
  const out = path.join(root, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, contents, 'utf8');
  console.log('WROTE', rel);
}
console.log('count', latest.size);
