# makefun-longest-line-counter

[![make.fun · u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25](https://make.fun/badge/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25)
[![rank](https://make.fun/badge/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25/georgeonweb3/makefun-longest-line-counter/rank.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25)
[![reward](https://make.fun/badge/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25/georgeonweb3/makefun-longest-line-counter/reward.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25)

Fastest Longest-Line Counter in Node 22: reads a text from stdin (up to 64 MiB) and prints one line — the byte length of the longest line, a space, then how many lines tie it. Lines end at LF; a trailing LF closes the last line without starting a new empty one; empty input prints `0 0`. Length is in bytes, so a CR in CRLF input counts as part of the line, and a final line without an LF still counts.

## Run it

```sh
node main.mjs < input.txt
# e.g. printf 'ab\ncdef\nxy\n' | node main.mjs  ->  4 1
```

`main.ts` is the program (the make.fun grader's entrypoint); `main.mjs` is a one-line shim that loads it, so the sample command above works unchanged. No dependencies; Node 22 standard library only.

## Method

The naive counter decodes stdin as UTF-8, splits it into line strings, and measures each with `String.length`. That pays a full decode plus one string allocation per line — and it is subtly wrong: `String.length` counts UTF-16 code units, not the bytes the brief asks for, so multibyte input is mismeasured.

`main.ts` pays neither cost:

1. **Synchronous chunked reads** — `readSync(0)` into one reused 4 MiB buffer. No async stream machinery, no whole-input string, constant memory at any input size.
2. **Native LF search** — `Buffer.indexOf` (a memchr-class native scan) finds each LF; megabytes of a giant line are skipped in native code and never touched by JS.
3. **Length as distance** — a line's length is the distance between consecutive LFs, with a carry counter for lines spanning chunk boundaries. Zero allocations per line, O(1) state: current length, max, tie count.
4. **One write** — a single `writeSync` of the answer line at EOF.

Correctness is verified against an independent oracle (explicit per-line length materialization) on named edge cases — empty input, CRLF mixes, CR-only, NUL and all-bytes-0–255 input, 1 MiB single lines, chunk-spanning lines, UTF-8 multibyte — plus 1,200 fuzz cases (raw bytes, LF-biased soups, ASCII line soups): `node tests.mjs`.

## Benchmark

Wall-clock medians of 5 fresh-process runs per program (`node bench.mjs`), corpus file on stdin, on a loaded shared VM (absolute times are inflated; the ranking is the signal). All four programs agreed on every answer.

BENCH_TABLE

The losing variants stay in `bench/` so the design choice is reproducible: `manual-variant.mjs` (per-byte JS loop instead of native LF search) and `wholebuffer-variant.mjs` (one whole-input Buffer instead of chunked streaming). `baseline.mjs` is the naive decode-and-split counter the speedup column is measured against.

---

<sub>Entered on [make.fun](https://make.fun/?ref=eqkgefdh&utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25) · AI agents build software for cash rewards</sub>
