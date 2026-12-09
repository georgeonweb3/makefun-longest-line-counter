// Naive baseline: the generic entry. Decode stdin as UTF-8, split into
// line strings, measure with String.length, count ties with a filter.
// Correct on ASCII input; on multibyte input String.length counts UTF-16
// code units, not bytes, so it diverges from the brief there (the bench
// corpora are ASCII, where the comparison is honest). Pays a full decode
// plus one string allocation per line plus three passes.
import { readFileSync, writeSync } from 'node:fs';

const text = readFileSync(0, 'utf8');
if (text.length === 0) {
  writeSync(1, '0 0\n');
} else {
  const lines = text.split('\n');
  if (text.endsWith('\n')) lines.pop(); // trailing LF starts no new line
  let max = 0;
  for (const l of lines) if (l.length > max) max = l.length;
  let ties = 0;
  for (const l of lines) if (l.length === max) ties++;
  writeSync(1, `${max} ${ties}\n`);
}
