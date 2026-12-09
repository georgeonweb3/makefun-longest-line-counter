// Correctness suite: entry vs an independent spec oracle.
// Oracle: materializes every line length explicitly (different code path
// from the entry's streaming indexOf scan), then reduces.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ENTRY = join(here, 'main.mjs');
const BASELINE = join(here, 'baseline.mjs');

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

function run(prog, input) {
  const r = spawnSync(process.execPath, [prog], { input, maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`${prog} exited ${r.status}: ${r.stderr}`);
  return r.stdout.toString('utf8');
}

let passed = 0, failed = 0;
function check(name, input, { baselineToo = true } = {}) {
  const want = oracle(input);
  const got = run(ENTRY, input);
  const okEntry = got === want;
  let okBase = true;
  if (baselineToo) okBase = run(BASELINE, input) === want;
  if (okEntry && okBase) { passed++; }
  else {
    failed++;
    console.log(`FAIL ${name}: want ${JSON.stringify(want)} entry ${JSON.stringify(got)} baselineOk=${okBase} input=${JSON.stringify(input.subarray(0, 80))}`);
  }
}

const B = (s) => Buffer.from(s, 'latin1');

// Named edge cases (baseline agrees on all of these: ASCII only)
check('empty', B(''));
check('single char no LF', B('a'));
check('single char LF', B('a\n'));
check('one empty line', B('\n'));
check('two empty lines', B('\n\n'));
check('three empty lines', B('\n\n\n'));
check('no trailing LF, last wins', B('ab\nabc'));
check('tie at max', B('ab\ncd\nef\n'));
check('tie incl final unterminated', B('ab\ncd'));
check('max in middle', B('a\nabcd\nab\n'));
check('CRLF counts CR as byte', B('a\r\nbb\r\n'));
check('CRLF only', B('\r\n\r\n'));
check('CR alone is not a line break', B('a\rb\rc'));
check('empty lines around max', B('\n\nabc\n\n'));
check('only spaces', B('   \n  \n'));
check('tab bytes', B('\t\t\t\n\t\n'));
check('NUL bytes', Buffer.from([0, 0, 10, 0]));
check('all bytes 0-255 x4', Buffer.from(Array.from({ length: 1024 }, (_, i) => i % 256)), { baselineToo: false });
check('long single line 1MiB', Buffer.alloc(1 << 20, 0x61));
check('long line then LF', Buffer.concat([Buffer.alloc(1 << 20, 0x61), B('\n')]));
check('two 1MiB lines tie', Buffer.concat([Buffer.alloc(1 << 20, 0x61), B('\n'), Buffer.alloc(1 << 20, 0x62)]));
check('many tiny lines', B('a\n'.repeat(100000)));
check('many empty lines', B('\n'.repeat(100000)));
check('UTF-8 multibyte counts bytes', Buffer.from('héllo\nwörld!\n', 'utf8'), { baselineToo: false });
check('line spanning chunk boundary', Buffer.concat([Buffer.alloc((4 << 20) - 10, 0x61), B('\n'), Buffer.alloc((4 << 20) + 5, 0x62), B('\n')]));
check('dense-to-sparse density switch across chunks', Buffer.concat([B('b\n'.repeat(2200000)), Buffer.alloc(200000, 0x78), B('\n'), Buffer.alloc(50000, 0x7a)]));
check('sparse-to-dense density switch across chunks', Buffer.concat([Buffer.alloc(5000000, 0x78), B('\n'), B('ab\n'.repeat(1500000))]));

// Fuzz: random buffers + structured line soups. Baseline checked only on
// ASCII-safe fuzz (its UTF-16 length diverges on multibyte by design).
let seed = 0x9e3779b9;
function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }
let fuzzCount = 0;
for (let t = 0; t < 1200; t++) {
  const mode = t % 3;
  let input;
  if (mode === 0) { // raw random bytes
    const len = Math.floor(rnd() * 600);
    input = Buffer.alloc(len);
    for (let i = 0; i < len; i++) input[i] = Math.floor(rnd() * 256);
    check(`fuzz-raw-${t}`, input, { baselineToo: false });
  } else if (mode === 1) { // line soup, LF-biased alphabet
    const len = Math.floor(rnd() * 600);
    input = Buffer.alloc(len);
    const alpha = [10, 10, 10, 13, 97, 98, 32, 9, 0, 255];
    for (let i = 0; i < len; i++) input[i] = alpha[Math.floor(rnd() * alpha.length)];
    check(`fuzz-soup-${t}`, input, { baselineToo: false });
  } else { // ASCII line soup (baseline comparable)
    const lines = Math.floor(rnd() * 40);
    const parts = [];
    for (let i = 0; i < lines; i++) {
      const ll = Math.floor(rnd() * 30);
      let s = '';
      for (let j = 0; j < ll; j++) s += 'abc XYZ\t'[Math.floor(rnd() * 8)];
      parts.push(s);
    }
    let s = parts.join('\n');
    if (rnd() < 0.5 && s.length) s += '\n';
    check(`fuzz-ascii-${t}`, B(s));
  }
  fuzzCount++;
}

console.log(`tests: ${passed} passed, ${failed} failed (incl. ${fuzzCount} fuzz cases)`);
process.exit(failed ? 1 : 0);
