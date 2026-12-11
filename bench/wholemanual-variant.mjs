// Variant: whole-buffer read + unrolled per-byte loop over Uint8Array.
// Raced against the shipped chunked scan in bench.mjs.
import { readFileSync, writeSync } from 'node:fs';

const buf = readFileSync(0);
const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
const n = view.length;
let max = -1, ties = 0, cur = 0, i = 0;
const n4 = n - (n % 4);
for (; i < n4; i += 4) {
  const a = view[i], b = view[i + 1], c = view[i + 2], d = view[i + 3];
  if (a === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
  if (b === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
  if (c === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
  if (d === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
}
for (; i < n; i++) {
  if (view[i] === 10) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; cur = 0; } else cur++;
}
if (cur > 0) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; }
writeSync(1, `${max === -1 ? 0 : max} ${ties}\n`);
