// Fastest Longest-Line Counter — longest line length (bytes) + tie count.
//
// Spec (make.fun brief): read stdin (up to 64 MiB), print one line:
// "<byte length of the longest line> <how many lines have that length>".
// Lines end at LF; a trailing LF closes the last line without starting a
// new empty one; empty input gives "0 0". Length is in bytes, so a CR
// before an LF counts as part of the line, and a final line without an
// LF still counts.
//
// Method (built to beat the naive decode+split baseline; see bench.mjs):
//   1. Synchronous chunked reads from fd 0 into one reused buffer: no
//      async stream machinery, no whole-input string, constant memory.
//   2. Two scan strategies, chosen per chunk by LF density (sampled
//      over the chunk's first 8 KiB, a bounded native scan):
//        - LF-sparse chunks: Buffer.indexOf (native memchr) finds each
//          LF; line length is the distance between LFs, so megabytes
//          of a giant line are skipped in native code.
//        - LF-dense chunks: a tight per-byte loop over a Uint8Array
//          view, because per-LF indexOf call overhead dominates when
//          lines are a few bytes long.
//      Each strategy lives in its own small function so the JIT can
//      optimize both hot loops independently (bench: keeping both in
//      one large loop body cost ~1.5x).
//   3. Zero allocations per line, O(1) state (current length, max,
//      tie count), one stdout write at the end.
import { readSync, writeSync } from 'node:fs';

const LF = 10;
const buf = Buffer.allocUnsafe(4 * 1024 * 1024);
const view = new Uint8Array(buf.buffer, buf.byteOffset, buf.length);

let max = -1; // -1 => no line seen yet (empty input prints "0 0")
let ties = 0;
let cur = 0; // length of the line currently being accumulated

function denseChunk(n) {
  let m = max, t = ties, c = cur;
  for (let i = 0; i < n; i++) {
    if (view[i] === LF) {
      if (c > m) { m = c; t = 1; }
      else if (c === m) { t++; }
      c = 0;
    } else {
      c++;
    }
  }
  max = m; ties = t; cur = c;
}

function sparseChunk(chunk, n) {
  let m = max, t = ties, c = cur;
  let start = 0;
  let idx;
  while ((idx = chunk.indexOf(LF, start)) !== -1) {
    const len = c + (idx - start);
    if (len > m) { m = len; t = 1; }
    else if (len === m) { t++; }
    c = 0;
    start = idx + 1;
  }
  cur = c + (n - start);
  max = m; ties = t;
}

function isDense(chunk, n) {
  const sampleEnd = n < 8192 ? n : 8192;
  let lfCount = 0;
  for (let s = 0; ;) {
    const i = chunk.indexOf(LF, s);
    if (i === -1 || i >= sampleEnd) break;
    lfCount++;
    s = i + 1;
  }
  return lfCount > 0 && sampleEnd / lfCount < 48;
}

for (;;) {
  const n = readSync(0, buf, 0, buf.length, null);
  if (n === 0) break;
  const chunk = n === buf.length ? buf : buf.subarray(0, n);
  if (isDense(chunk, n)) denseChunk(n);
  else sparseChunk(chunk, n);
}

// A final line with no closing LF counts (cur > 0). A trailing LF
// already closed its line above, leaving cur at 0, so nothing is added;
// empty input keeps max at -1 and prints "0 0".
if (cur > 0) {
  if (cur > max) { max = cur; ties = 1; }
  else if (cur === max) { ties++; }
}

writeSync(1, `${max === -1 ? 0 : max} ${ties}\n`);
