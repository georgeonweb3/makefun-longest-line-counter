// Variant: whole-buffer read + SWAR LF detection over BigUint64 words.
// Each 8-byte word is tested for LF bytes in parallel; words with no LF
// just advance the current line length by 8, words with LFs fall back
// to a per-byte scan of that word. Raced in bench.mjs.
import { readFileSync, writeSync } from 'node:fs';

const buf = readFileSync(0);
const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);
const words = new BigUint64Array(buf.buffer, buf.byteOffset, Math.floor(buf.length / 8));
const LF8 = 0x0a0a0a0a0a0a0a0an;
const ONE8 = 0x0101010101010101n;
const HI8 = 0x8080808080808080n;
let max = -1, ties = 0, cur = 0;
const nWords = words.length;
for (let w = 0; w < nWords; w++) {
  const x = words[w] ^ LF8;
  const hit = (x - ONE8) & ~x & HI8;
  if (hit === 0n) { cur += 8; continue; }
  const base = w * 8;
  for (let i = 0; i < 8; i++) {
    if (view[base + i] === 10) {
      if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++;
      cur = 0;
    } else cur++;
  }
}
for (let i = nWords * 8; i < view.length; i++) {
  if (view[i] === 10) {
    if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++;
    cur = 0;
  } else cur++;
}
if (cur > 0) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; }
writeSync(1, `${max === -1 ? 0 : max} ${ties}\n`);
