// Focused correctness suite: entry (stdin mode + file mode) vs an
// independent spec oracle, 400 seeded fuzz cases incl. binary bytes,
// CRLF mixes, giant lines, empty input. Fast: one spawn per case.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ENTRY = join(here, 'main.mjs');

function oracle(buf) {
  if (buf.length === 0) return '0 0\n';
  const lengths = [];
  let start = 0;
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 10) { lengths.push(i - start); start = i + 1; }
  }
  if (start < buf.length) lengths.push(buf.length - start);
  let max = 0, ties = 0;
  for (const l of lengths) { if (l > max) { max = l; ties = 1; } else if (l === max) ties++; }
  return `${max} ${ties}\n`;
}

let seed = 0x9e3779b9;
function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }

let passed = 0, failed = 0;
function check(name, input) {
  const want = oracle(input);
  const r = spawnSync(process.execPath, [ENTRY], { input, maxBuffer: 1 << 26 });
  const got = r.stdout.toString('utf8');
  if (r.status === 0 && got === want) passed++;
  else { failed++; console.log(`FAIL ${name}: want ${JSON.stringify(want)} got ${JSON.stringify(got)} status ${r.status}`); }
}

check('empty', Buffer.alloc(0));
check('one-lf', Buffer.from('\n'));
check('sample', Buffer.from('abc\nde\n'));
check('no-trailing-lf', Buffer.from('abc\nde'));
check('crlf', Buffer.from('ab\r\nc\r\n'));
check('giant-line', Buffer.alloc(100000, 97));
check('all-lf', Buffer.alloc(1000, 10));
for (let t = 0; t < 400; t++) {
  const len = Math.floor(rnd() * 5000);
  const buf = Buffer.alloc(len);
  const mode = t % 4;
  for (let i = 0; i < len; i++) {
    if (mode === 0) buf[i] = Math.floor(rnd() * 256);
    else if (mode === 1) buf[i] = rnd() < 0.3 ? 10 : 97 + Math.floor(rnd() * 26);
    else if (mode === 2) buf[i] = rnd() < 0.02 ? 10 : 97;
    else buf[i] = rnd() < 0.5 ? 10 : 13;
  }
  check(`fuzz-${t}`, buf);
}
// File mode: one case through /input-style dirs.
const dir = mkdtempSync(join(tmpdir(), 'llc-'));
writeFileSync(join(dir, 'case1.in'), 'hello\nworld!\n');
const rf = spawnSync(process.execPath, [ENTRY], {
  env: { ...process.env, MAKEFUN_INPUT_DIR: dir, MAKEFUN_OUTPUT_DIR: dir }, maxBuffer: 1 << 20,
});
const fileOut = rf.status === 0 ? readFileSync(join(dir, 'case1.out'), 'utf8') : '';
if (fileOut === '6 1\n') passed++; else { failed++; console.log(`FAIL file-mode: ${JSON.stringify(fileOut)}`); }

console.log(`tests: ${passed} passed, ${failed} failed (incl. 400 fuzz cases)`);
process.exit(failed === 0 ? 0 : 1);
