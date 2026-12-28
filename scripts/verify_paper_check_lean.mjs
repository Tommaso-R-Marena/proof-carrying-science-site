// Has the real Lean 4.28.0 check the proofs that Paper Check writes: the page's own example, and
// a fixed set of generated findings of every kind. Also checks that Lean rejects false versions.
// Nothing is reported as verified when Lean is missing or a proof fails.
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkText } from '../public/paper-check-core.mjs';
import { leanFile } from '../public/paper-check-lean.mjs';
import { EXAMPLE } from '../public/paper-check.mjs';

const lean = process.env.PCS_LEAN_BIN || 'lean';
const version = spawnSync(lean, ['--version'], { encoding: 'utf8', timeout: 15000 });
if (version.error || version.status !== 0 || !/Lean \(version 4\.28\.0(?:,|\))/.test(version.stdout || '')) {
  console.error('LEAN_TOOLCHAIN_NOT_VERIFIED: expected Lean 4.28.0, got ' + (version.error?.message || (version.stdout || '').trim() || 'nothing'));
  process.exit(2);
}

let seed = 11;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const int = (a, b) => a + Math.floor(random() * (b - a + 1));
const LIMIT = { average: 60, spread: 60, count: 30, share: 30 };
const found = { average: [], spread: [], count: [], share: [] };
for (let i = 0; i < 100000 && Object.keys(LIMIT).some((k) => found[k].length < LIMIT[k]); i += 1) {
  const n = int(5, 90), items = int(0, 2) ? 1 : int(2, 6), k = int(0, 3);
  let text;
  if (k <= 1) text = `(n = ${n}, M = ${(random() * (int(0, 5) ? 7 : 60)).toFixed(int(1, 3))}, SD = ${(random() * (int(0, 4) ? 2.5 : 0.4)).toFixed(int(1, 3))})`;
  else if (k === 2) { const x = int(0, n); text = `${x}/${n} (${Math.max(1, (100 * x) / n + random() * 4 - 2).toFixed(int(0, 2))}%)`; }
  else text = `${(random() * 100).toFixed(int(0, 1))}% of the ${n} patients`;
  for (const r of checkText(text, { items }).results) if (r.verdict === 'impossible' && found[r.kind].length < LIMIT[r.kind]) found[r.kind].push(r);
}

const work = mkdtempSync(join(tmpdir(), 'pcs-paper-check-'));
const ALLOWED = /^'[a-z]+_\d+' (?:depends on axioms: \[(?:propext|Quot\.sound|Classical\.choice)(?:, (?:propext|Quot\.sound|Classical\.choice))*\]|does not depend on any axioms)$/;
let failed = 0;
function check(name, code) {
  const path = join(work, 'proof.lean');
  writeFileSync(path, code, 'utf8');
  const r = spawnSync(lean, [path], { encoding: 'utf8', timeout: 600000, maxBuffer: 8 * 1024 * 1024 });
  return { ok: !r.error && r.status === 0, lines: (r.stdout || '').trim().split('\n'), name };
}
try {
  const example = checkText(EXAMPLE.text).results;
  for (const [name, results] of [['example', example], ...Object.entries(found)]) {
    const code = leanFile(results), proofs = (code.match(/^theorem (?:average|spread|count|share)_\d+/gm) || []).length;
    const r = check(name, code);
    const expected = results.filter((x) => x.verdict === 'impossible').length;
    if (!r.ok || r.lines.length !== proofs || !r.lines.every((l) => ALLOWED.test(l)) || proofs !== expected) { failed += 1; console.error('LEAN_REJECTED', name, r.lines.slice(0, 5).join('\n')); } else console.log('LEAN_KERNEL_VERIFIED', name, proofs, 'proofs');
  }
  // The same proof with a number that can happen must fail, or the checks above mean nothing.
  for (const [name, from, to] of [['average', ' 348 100', ' 346 100'], ['spread', ' 1 116 100', ' 1 118 100'], ['count', '20 62 1', '20 65 1']]) {
    const code = leanFile(example);
    if (!code.includes(from) || check(name, code.replace(from, to)).ok) { failed += 1; console.error('FALSE_CLAIM_ACCEPTED', name); } else console.log('LEAN_REFUSED_FALSE_CLAIM', name);
  }
} finally { rmSync(work, { recursive: true, force: true }); }
process.exitCode = failed ? 1 : 0;
