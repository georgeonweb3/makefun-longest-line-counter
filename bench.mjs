// Benchmark: shipped entry vs naive baseline vs raced variants.
// Each run is a fresh `node` process with the corpus file on stdin;
// reported time is the median of 5 interleaved runs. Outputs must agree
// across every program on every corpus or the bench fails.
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
  ['text-like 1MiB (~60B lines)', textLike(1 * MiB, 60)],
  ['text-like 16MiB (~60B lines)', textLike(16 * MiB, 60)],
  ['text-like 64MiB (~60B lines)', textLike(64 * MiB, 60)],
  ['giant single line 64MiB', repeatTo(64 * MiB, 'abcdefghij')],
  ['tiny lines 64MiB (~4B lines)', repeatTo(64 * MiB, 'abc\n')],
  ['empty lines 16MiB', repeatTo(16 * MiB, '\n')],
  ['long lines 64MiB (~4KiB lines)', textLike(64 * MiB, 4096)],
];

const programs = [
  ['entry (shipped hybrid)', join(here, 'main.mjs')],
  ['manual-loop variant', join(here, 'bench/manual-variant.mjs')],
  ['indexOf-only variant', join(here, 'bench/indexof-variant.mjs')],
  ['whole-buffer variant', join(here, 'bench/wholebuffer-variant.mjs')],
  ['whole-manual variant', join(here, 'bench/wholemanual-variant.mjs')],
  ['swar variant', join(here, 'bench/swar-variant.mjs')],
  ['naive baseline', join(here, 'baseline.mjs')],
];

const RUNS = 5;
function timeOnce(prog, file) {
  const fd = openSync(file, 'r');
  const t0 = process.hrtime.bigint();
  const r = spawnSync(process.execPath, [prog], { stdio: [fd, 'pipe', 'pipe'], maxBuffer: 1 << 20 });
  const t1 = process.hrtime.bigint();
  closeSync(fd);
  if (r.status !== 0) throw new Error(`${prog} failed: ${r.stderr}`);
  return { ms: Number(t1 - t0) / 1e6, out: r.stdout.toString('utf8') };
}
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

console.log(`Longest-line counter bench — median of ${RUNS} fresh-process runs, corpus on stdin (file redirect)`);
console.log(`node ${process.version}, ${new Date().toISOString()}\n`);
const rows = [];
for (const [name, data] of corpora) {
  const file = join(dataDir, 'corpus.bin');
  writeFileSync(file, data);
  const times = programs.map(() => []);
  const outs = new Set();
  for (let r = 0; r < RUNS; r++) {
    programs.forEach(([pname, prog], pi) => {
      const { ms, out } = timeOnce(prog, file);
      times[pi].push(ms);
      outs.add(out.trim());
    });
  }
  if (outs.size !== 1) throw new Error(`output disagreement on ${name}: ${[...outs].join(' | ')}`);
  const med = times.map(median);
  const base = med[med.length - 1];
  rows.push([name, ...med, base / med[0], [...outs][0]]);
  console.log(`${name}: ` + programs.map(([pn], pi) => `${pn} ${med[pi].toFixed(1)}ms`).join(', ') + ` -> ${(base / med[0]).toFixed(2)}x vs baseline (answer ${[...outs][0]})`);
}
console.log('\n| Corpus | ' + programs.map(([pn]) => pn).join(' | ') + ' | speedup vs baseline | answer |');
console.log('|---|' + programs.map(() => '---:').join('|') + '|---:|---|');
for (const row of rows) {
  const [name, ...rest] = row;
  const ans = rest.pop(); const sp = rest.pop();
  console.log(`| ${name} | ` + rest.map((v) => `${v.toFixed(1)} ms`).join(' | ') + ` | ${sp.toFixed(2)}x | ${ans} |`);
}
