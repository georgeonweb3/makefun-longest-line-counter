// Focused v2 race: shipped v2 vs indexOf-only vs manual vs whole-buffer
// vs naive baseline on the four shapes that decide the lane. Median of 5.
import { spawnSync } from 'node:child_process';
import { openSync, closeSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, 'bench-data');
mkdirSync(dataDir, { recursive: true });
const MiB = 1024 * 1024;
let seed = 0x1234567;
function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }
function textLike(bytes, avgLine) {
  const out = Buffer.alloc(bytes);
  let i = 0;
  while (i < bytes) {
    const ll = Math.max(0, Math.floor(avgLine * (0.2 + rnd() * 1.6)));
    for (let j = 0; j < ll && i < bytes; j++, i++) out[i] = 97 + Math.floor(rnd() * 26);
    if (i < bytes) out[i++] = 10;
  }
  return out;
}
function repeatTo(bytes, unit) {
  const u = Buffer.from(unit, 'latin1');
  const out = Buffer.alloc(bytes);
  for (let i = 0; i < bytes; i++) out[i] = u[i % u.length];
  return out;
}
const corpora = [
  ['text 64MiB (~60B lines)', textLike(64 * MiB, 60)],
  ['tiny lines 64MiB (~4B)', repeatTo(64 * MiB, 'abc\n')],
  ['giant line 64MiB', repeatTo(64 * MiB, 'abcdefghij')],
  ['long lines 64MiB (~4KiB)', textLike(64 * MiB, 4096)],
  ['empty lines 16MiB', repeatTo(16 * MiB, '\n')],
];
const programs = [
  ['entry v2', join(here, 'main.mjs')],
  ['indexOf-only', join(here, 'bench/indexof-variant.mjs')],
  ['manual-loop', join(here, 'bench/manual-variant.mjs')],
  ['whole-buffer', join(here, 'bench/wholebuffer-variant.mjs')],
  ['naive baseline', join(here, 'baseline.mjs')],
];
function timeOnce(prog, file) {
  const fd = openSync(file, 'r');
  const t0 = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [prog], { stdio: [fd, 'pipe', 'pipe'], maxBuffer: 1 << 20 });
  const t1 = process.hrtime.bigint();
  closeSync(fd);
  if (r.status !== 0) throw new Error(`${prog} exit ${r.status}: ${r.stderr}`);
  return { ms: Number(t1 - t0) / 1e6, out: r.stdout.toString() };
}
for (const [name, data] of corpora) {
  const file = join(dataDir, 'race.bin');
  writeFileSync(file, data);
  const times = programs.map(() => []);
  const outs = new Set();
  for (let run = 0; run < 5; run++) {
    programs.forEach(([, prog], pi) => {
      const { ms, out } = timeOnce(prog, file);
      times[pi].push(ms); outs.add(out);
    });
  }
  if (outs.size !== 1) throw new Error(`output mismatch on ${name}: ${[...outs]}`);
  const med = times.map((ts) => ts.sort((a, b) => a - b)[2]);
  const parts = programs.map(([pn], pi) => `${pn} ${med[pi].toFixed(1)}ms`).join(', ');
  console.log(`${name}: ${parts} -> v2 ${(med[4] / med[0]).toFixed(2)}x vs baseline (answer ${[...outs][0].trim()})`);
}
