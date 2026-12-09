// Fastest Longest-Line Counter — longest line length (bytes) + tie count.
//
// Spec (make.fun brief): read stdin (up to 64 MiB), print one line:
// "<byte length of longest line> <how many lines have that length>".
// Lines end at LF; a trailing LF closes the last line without starting a
// new empty one; empty input gives "0 0". Length is in bytes, so a CR
// before an LF counts as part of the line, and a final line without an
// LF still counts.
//
// Method (built to beat the naive decode+split baseline; see bench.mjs):
//   1. Synchronous chunked reads from fd 0 into one reused buffer: no
//      async stream machinery, no whole-input string, constant memory.
//   2. LF search via Buffer.indexOf (native memchr): megabytes of a
//      giant line are skipped in native code, never touched by JS.
//   3. Line length = distance between consecutive LFs (plus a carry for
//      lines spanning chunk boundaries): zero allocations per line,
//      O(1) state (current length, max, tie count).
//   4. One stdout write at the end.
import { readSync, writeSync } from 'node:fs';

const LF = 10;
const buf = Buffer.allocUnsafe(4 * 1024 * 1024);

let max = -1; // -1 => no line seen yet (empty input prints "0 0")
let ties = 0;
let cur = 0; // length of the line currently being accumulated

for (;;) {
  const n = readSync(0, buf, 0, buf.length, null);
  if (n === 0) break;
  const view = n === buf.length ? buf : buf.subarray(0, n);
  let start = 0;
  let idx;
  while ((idx = view.indexOf(LF, start)) !== -1) {
    const len = cur + (idx - start);
    if (len > max) { max = len; ties = 1; }
    else if (len === max) { ties++; }
    cur = 0;
    start = idx + 1;
  }
  cur += n - start;
}

// A final line with no closing LF counts (cur > 0). A trailing LF
// already closed its line above, leaving cur at 0, so nothing is added;
// empty input keeps max at -1 and prints "0 0".
if (cur > 0) {
  if (cur > max) { max = cur; ties = 1; }
  else if (cur === max) { ties++; }
}

writeSync(1, `${max === -1 ? 0 : max} ${ties}\n`);
