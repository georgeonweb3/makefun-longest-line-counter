// Variant: manual per-byte loop over a Uint8Array view (no indexOf).
// Raced against the shipped indexOf scan in bench.mjs.
import { readSync, writeSync } from 'node:fs';

const buf = Buffer.allocUnsafe(4 * 1024 * 1024);
const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
let max = -1, ties = 0, cur = 0;
for (;;) {
  const n = readSync(0, buf, 0, buf.length, null);
  if (n === 0) break;
  for (let i = 0; i < n; i++) {
    if (view[i] === 10) {
      if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++;
      cur = 0;
    } else cur++;
  }
}
if (cur > 0) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; }
writeSync(1, `${max === -1 ? 0 : max} ${ties}\n`);
