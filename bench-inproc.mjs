// In-process scan race at hidden-test scale (<=7MB): interleaved timing
// of scan variants, median of 15 rounds. Removes spawn noise.
function scanIndexOf(buf) {
  let max = -1, ties = 0, start = 0, idx;
  while ((idx = buf.indexOf(10, start)) !== -1) {
    const len = idx - start;
    if (len > max) { max = len; ties = 1; } else if (len === max) ties++;
    start = idx + 1;
  }
  if (start < buf.length) { const len = buf.length - start; if (len > max) { max = len; ties = 1; } else if (len === max) ties++; }
  return max * 100000000 + ties;
}
function scanManual(buf) {
  const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  let max = -1, ties = 0, cur = 0;
  for (let i = 0; i < view.length; i++) {
    if (view[i] === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
  }
  if (cur > 0) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; }
  return max * 100000000 + ties;
}
function scanHybrid(buf) {
  const first = buf.indexOf(10, 0);
  if (first !== -1 && first < 12) return scanManual(buf);
  return scanIndexOf(buf);
}
function scanManualUnrolled(buf) {
  const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
  const n = view.length;
  let max = -1, ties = 0, cur = 0, i = 0;
  const n4 = n & ~3;
  for (; i < n4; i += 4) {
    const a = view[i], b = view[i + 1], c = view[i + 2], d = view[i + 3];
    if (a !== 10 && b !== 10 && c !== 10 && d !== 10) { cur += 4; continue; }
    if (a === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
    if (b === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
    if (c === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
    if (d === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
  }
  for (; i < n; i++) { if (view[i] === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++; }
  if (cur > 0) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; }
  return max * 100000000 + ties;
}
function scanHybridUnrolled(buf) {
  const first = buf.indexOf(10, 0);
  if (first !== -1 && first < 12) return scanManualUnrolled(buf);
  return scanIndexOf(buf);
}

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
const MB = 1024 * 1024;
const corpora = [
  ['text 7MB ~60B', textLike(7 * MB, 60)],
  ['text 1MB ~60B', textLike(1 * MB, 60)],
  ['tiny 7MB ~4B', repeatTo(7 * MB, 'abc\n')],
  ['empty-lines 1MB', repeatTo(1 * MB, '\n')],
  ['giant 7MB', repeatTo(7 * MB, 'abcdefghij')],
  ['long 7MB ~4KiB', textLike(7 * MB, 4096)],
  ['small 100KB ~60B', textLike(100 * 1024, 60)],
];
const fns = [['indexOf', scanIndexOf], ['manual', scanManual], ['hybrid', scanHybrid], ['manualU4', scanManualUnrolled], ['hybridU4', scanHybridUnrolled]];
for (const [name, buf] of corpora) {
  const want = scanIndexOf(buf);
  for (const [, fn] of fns) if (fn(buf) !== want) throw new Error(`mismatch ${name}`);
  const times = fns.map(() => []);
  for (let r = 0; r < 15; r++) {
    fns.forEach(([, fn], i) => {
      const t0 = process.hrtime.bigint();
      fn(buf);
      times[i].push(Number(process.hrtime.bigint() - t0) / 1e6);
    });
  }
  const med = times.map((ts) => ts.sort((a, b) => a - b)[7]);
  console.log(`${name}: ` + fns.map(([n], i) => `${n} ${med[i].toFixed(2)}ms`).join(', '));
}
