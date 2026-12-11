// Fastest Longest-Line Counter — longest line length (bytes) + tie count.
//
// Spec (make.fun brief + rules): for each test case, read the text from
// /input/<id>.in and write one line to /output/<id>.out: "<byte length
// of the longest line> <how many lines have that length>". Lines end at
// LF; a trailing LF closes the last line without starting a new empty
// one; empty input gives "0 0". Length is in bytes, so a CR before an
// LF counts as part of the line, and a final line without an LF still
// counts. Hidden tests run ~60 bytes to ~7 MB, so startup cost and
// per-byte cost at small sizes matter as much as peak throughput.
//
// Method (v4, raced in bench-race.mjs against indexOf-only, manual-loop,
// whole-buffer and the naive baseline):
//   1. One fs import, no setup allocations: enumerate the input
//      directory, read each case file whole (bounded by the 64 MiB
//      brief), scan it, write the answer file. When no input
//      directory exists (local bench/tests), the same scan runs over
//      stdin read whole and writes to stdout.
//   2. The scan is a native memchr loop (Buffer.indexOf): line length
//      is the distance between LFs, so line bodies are skipped in
//      native code and the JIT sees one hot loop.
//   3. One probe routes LF-dense buffers (first LF within 12 bytes:
//      tiny or empty lines, where per-LF indexOf call overhead
//      dominates) to a plain per-byte loop over a Uint8Array view.
//   4. Zero allocations per line, O(1) state, one write per case.
import { readdirSync, readFileSync, writeFileSync, writeSync } from 'node:fs';

const LF = 10;

function scan(buf) {
  const n = buf.length;
  let max = -1, ties = 0;
  const first = buf.indexOf(LF, 0);
  if (first !== -1 && first < 12) {
    const view = new Uint8Array(buf.buffer, buf.byteOffset, n);
    let cur = 0;
    for (let i = 0; i < n; i++) {
      if (view[i] === LF) {
        if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++;
        cur = 0;
      } else cur++;
    }
    if (cur > 0) { if (cur > max) { max = cur; ties = 1; } else if (cur === max) ties++; }
  } else {
    let start = 0;
    let idx = first;
    while (idx !== -1) {
      const len = idx - start;
      if (len > max) { max = len; ties = 1; } else if (len === max) ties++;
      start = idx + 1;
      idx = buf.indexOf(LF, start);
    }
    if (start < n) {
      const len = n - start;
      if (len > max) { max = len; ties = 1; } else if (len === max) ties++;
    }
  }
  return `${max === -1 ? 0 : max} ${ties}\n`;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
let files = null;
try {
  files = readdirSync(inDir).filter((f) => f.endsWith('.in'));
} catch {
  files = null;
}
if (files !== null && files.length > 0) {
  for (const f of files) {
    const answer = scan(readFileSync(`${inDir}/${f}`));
    writeFileSync(`${outDir}/${f.slice(0, -3)}.out`, answer);
  }
} else {
  writeSync(1, scan(readFileSync(0)));
}
