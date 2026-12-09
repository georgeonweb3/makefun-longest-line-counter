// Variant: read all of stdin into one Buffer, then indexOf loop.
// Raced against the shipped chunked scan in bench.mjs.
import { readFileSync, writeSync } from 'node:fs';

const buf = readFileSync(0);
let max = -1, ties = 0, start = 0, idx;
while ((idx = buf.indexOf(10, start)) !== -1) {
  const len = idx - start;
  if (len > max) { max = len; ties = 1; } else if (len === max) ties++;
  start = idx + 1;
}
if (start < buf.length) {
  const len = buf.length - start;
  if (len > max) { max = len; ties = 1; } else if (len === max) ties++;
}
writeSync(1, `${max === -1 ? 0 : max} ${ties}\n`);
