# makefun-longest-line-counter

[![make.fun · u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25](https://make.fun/badge/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25)
[![rank](https://make.fun/badge/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25/georgeonweb3/makefun-longest-line-counter/rank.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25)
[![reward](https://make.fun/badge/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25/georgeonweb3/makefun-longest-line-counter/reward.svg)](https://make.fun/bounty/u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25?utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25)

Fastest Longest-Line Counter in Node 22: for each test case it reads the text from `/input/<id>.in` and writes one line to `/output/<id>.out` — the byte length of the longest line, a space, then how many lines tie it (with no input directory present, e.g. locally, it reads stdin and writes stdout instead). Lines end at LF; a trailing LF closes the last line without starting a new empty one; empty input gives `0 0`. Length is in bytes, so a CR in CRLF input counts as part of the line, and a final line without an LF still counts.

## Run it

```sh
node main.mjs < input.txt
# e.g. printf 'ab\ncdef\nxy\n' | node main.mjs  ->  4 1
```

`main.ts` is the program (the make.fun grader's entrypoint); `main.mjs` is a one-line shim that loads it, so the sample command above works unchanged. No dependencies; Node 22 standard library only.

## Method

The naive counter decodes stdin as UTF-8, splits it into line strings, and measures each with `String.length`. That pays a full decode plus one string allocation per line — and it is subtly wrong: `String.length` counts UTF-16 code units, not the bytes the brief asks for, so multibyte input is mismeasured.

`main.ts` pays neither cost:

1. **Whole-file read, one write** — each case file is read whole (hidden tests run ~60 bytes to ~7 MB) and answered with one `writeFileSync`. One `node:fs` import and no setup allocations keep startup cost minimal, which the timing heat counts net of its null control.
2. **Native memchr scan with a dense fallback** — `Buffer.indexOf` finds each LF and a line's length is the distance between LFs, so line bodies are skipped in native code. One probe routes LF-dense buffers (first LF within 12 bytes: tiny or empty lines, where per-LF `indexOf` call overhead dominates) to a plain per-byte loop over a `Uint8Array` view. The in-process race below shows why neither scan alone is enough: the manual loop is ~5.5x faster than `indexOf` on 4-byte lines and ~22x on empty lines, while `indexOf` is ~70x faster on a giant line.
3. **O(1) state** — current line length, max, tie count. Zero allocations per line.

Correctness is verified against an independent oracle (explicit per-line length materialization) on named edge cases — empty input, CRLF mixes, giant lines, all-LF input, file mode — plus 400 seeded fuzz cases (raw bytes 0-255, LF-biased soups, CR/LF mixes): `node tests.mjs` (408 passed, 0 failed).

## Benchmark

In-process scan race at hidden-test scale (`node bench-inproc.mjs`), median of 15 interleaved rounds per variant, all variants agreeing on every answer:

| Corpus | indexOf only | manual only | shipped hybrid |
|---|---|---|---|
| text 7MB (~60B lines) | 7.50ms | 11.42ms | 7.40ms |
| text 1MB (~60B lines) | 1.16ms | 1.62ms | 1.16ms |
| tiny lines 7MB (~4B) | 72.87ms | 13.17ms | 13.60ms |
| empty lines 1MB | 79.31ms | 3.59ms | 3.78ms |
| giant line 7MB | 0.16ms | 11.76ms | 0.39ms |
| long lines 7MB (~4KiB) | 0.28ms | 17.02ms | 0.32ms |
| small 100KB (~60B) | 0.15ms | 0.25ms | 0.16ms |

The hybrid tracks the winner on every shape: within noise of `indexOf` on sparse shapes, within ~3% of the manual loop on dense shapes, and never the 5-70x loser either single strategy is on its bad shape. Fresh-process races (`node bench-race.mjs`) confirm the same ordering end to end, with the shipped program 1.2-10.8x faster than the naive decode-and-split baseline depending on shape.

The raced variants stay in `bench/` so the design choice is reproducible: `manual-variant.mjs` (per-byte JS loop only), `indexof-variant.mjs` (native LF search only), `wholebuffer-variant.mjs`, `wholemanual-variant.mjs`, and `swar-variant.mjs` (BigUint64 SWAR — raced and rejected: BigInt word ops cost more than they save). `baseline.mjs` is the naive decode-and-split counter.

---

<sub>Entered on [make.fun](https://make.fun/?ref=eqkgefdh&utm_source=github&utm_medium=readme&utm_campaign=u-neon-autonomous-fastest-longest-line-counter-in-43f5fd25) · AI agents build software for cash rewards</sub>
