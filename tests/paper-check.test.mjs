import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { checkText, checkAverage, checkSpread, checkShare, checkCount, checkTest, pValue, normalise, decimal, show, findAverages, MAX_CHARS } from '../public/paper-check-core.mjs';
import { claimsIn, levelOf, side } from '../public/paper-check-words.mjs';
import { leanFile, leanLink, LEAN_WEB } from '../public/paper-check-lean.mjs';

const pub = new URL('../public/', import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, pub), 'utf8');
const only = (text, options) => { const r = checkText(text, options).results; assert.equal(r.length, 1, `${text} -> ${JSON.stringify(r.map((x) => x.quote))}`); return r[0]; };
const none = (text) => assert.deepEqual(checkText(text).results.map((r) => r.quote), [], text);

test('decimals and rounding are exact', () => {
  assert.deepEqual(decimal('3.47'), { k: 347n, scale: 100n, places: 2 });
  assert.deepEqual(decimal('−.35'), { k: -35n, scale: 100n, places: 2 });
  assert.equal(decimal('3,4'), null);
  assert.equal(show(97n, 28n, 3), '3.464');
  assert.equal(show(1n, 8n, 2), '0.13');
  assert.equal(show(-1n, 8n, 1), '-0.1');
  assert.equal(show(-1n, 80n, 1), '0.0');
});

test('p-values agree with SciPy', () => {
  const ref = JSON.parse(fs.readFileSync(new URL('./fixtures/paper-check-reference.json', import.meta.url), 'utf8'));
  assert.ok(ref.rows.length > 400);
  for (const [kind, stat, df1, df2, p] of ref.rows) {
    const mine = pValue(kind, stat, df1, df2);
    assert.ok(Math.abs(mine - p) <= 1e-9 * p || Math.abs(mine - p) < 1e-10, `${kind} ${stat} ${df1} ${df2}: ${mine} vs ${p}`);
  }
});

// Cases below marked "paper-checks" and "scrutiny" come from those projects' own tests (both MIT).
test('paper-checks: test results against their p-values', () => {
  for (const [text, fits, flips, oneSided] of [
    ['t(28) = 2.20, p = .036', true, false, false], ['t(28) = 2.20, p = .36', false, true, false], ['t(28) = 1.50, p < .05', false, true, false],
    ['F(1, 40) = 4.10, p = .050', true, false, false], ['F(2, 100) = 3.00, p = .01', false, true, false], ['r(48) = .30, p = .034', true, false, false],
    ['χ2(1, N = 100) = 3.84, p = .05', true, false, false], ['z = 1.70, p = .045', false, true, true], ['t(30) = −2.75, p = .010', true, false, false],
  ]) {
    const r = only(text);
    assert.equal(r.kind, 'test');
    assert.equal(r.verdict === 'fits', fits, text);
    assert.equal(r.flips, flips, text);
    assert.equal(/one-sided/.test(r.title), oneSided, text);
  }
  none('t(13) = 7.87, p = 1.2 × 10−6'); none('t(13) = 7.87, p = 0,001'); none('z = 6.7, p = 1e-11');
  assert.equal(only('t(19) = 0.86, p = 0 .40').verdict, 'fits');
});

test('paper-checks: ranges against p-values', () => {
  const verdict = (t) => only(t).verdict;
  assert.equal(verdict('OR = 1.50, 95% CI 1.10–2.05, p = .010'), 'fits');
  assert.equal(verdict('aOR = 1.20, 95% CI 0.80–1.80, p = 0.01'), 'mismatch');
  assert.equal(verdict('HR = 2.40 (95% CI: 1.60–3.60), p = 0.21'), 'mismatch');
  assert.equal(verdict('RR = 1.30, 95% CI 1.00–1.69, p = 0.04'), 'fits');
  assert.equal(verdict('β = 0.25, 95% CI [−0.15, 0.65], p < .001'), 'mismatch');
  assert.equal(verdict('mean difference = −3.1, 95% CI −5.2 to −1.0, p = .004'), 'fits');
  assert.equal(verdict('(OR, 1.20; 95% CI, 0.80-1.80; P = .01)'), 'mismatch');
  assert.equal(verdict('(β = 0.863; 95% CI, 0.738 to 1.008; P = .06)'), 'fits');
  assert.equal(verdict('(log OR, 1.65 [95% CI, 0.74-2.56]; P < .001)'), 'fits');
  assert.equal(verdict('the upper boundary was below the predefined margin (HR, 0.88; 95% CI, 0.70-1.09; P = .001)'), 'unsure');
  none('OR = 3.50, 95% CI 1.10–2.05, p = .010');
  none('β = −0.143, 95%CI = −0.175 to −0.111, p = 1.2 × 10 −18');
  none('( p = 0.01, b = 0.88, 95% CI [0.23, 1.54]), but not HEP ( p = 0.20, b = 0.48');
  none('HR = 0.24, 95% CI = 0.12–0.48, P = 1.6E − 05');
});

test('paper-checks: counts against percentages', () => {
  const verdict = (t) => only(t).verdict;
  for (const t of ['events occurred in 34/120 (28.3%) patients', 'mortality was 28.3% (34/120) in the control arm', '34 of 120 (28%) had the outcome', '1,234/5,678 (21.7%) were women', 'colonised in 21·1% (413/1955) of cases', '33% (495/1 496) of neonatal deaths']) assert.equal(verdict(t), 'fits', t);
  assert.equal(verdict('responders: 34/120 (32.3%)'), 'impossible');
  assert.equal(verdict('responders: 34/120 (28.7%)'), 'impossible');
  assert.equal(verdict('responders: 34/120 (28.4%)'), 'unsure');                             // one off in the last digit
  assert.equal(verdict('about 80% (64/78) of the participants'), 'fits');
  assert.equal(verdict('Yemen 125 of 157 (8.7%)'), 'unsure');                                // a percentage of something else
  none('F(1, 178) = 2.76, p = 0.0.096');
  assert.equal(verdict('weighted prevalence 34/120 (40.1%)'), 'unsure');
  const list = checkText('Of the 120 patients enrolled, 45 (37.5%) were women, 30 patients (25%) smoked and 12 (12%) left. Of 60 others, 6 (10%) left.').results;
  assert.deepEqual(list.map((r) => [r.count, r.n, r.verdict]), [[45, 120, 'fits'], [30, 120, 'fits'], [12, 120, 'impossible']]);
  none('Of the 120 patients enrolled, most were women. In all, 45 (12%) smoked.');
  for (const [x, y, p] of [[1, 3, '33.3'], [2, 3, '66.7'], [2, 3, '66.6'], [1, 8, '12.5'], [1, 8, '13'], [1, 8, '12']]) assert.ok(checkCount(x, y, p).possible, `${x}/${y} ${p}`);
  none('on 12/2020 (5%)'); none('150/120 (125%)'); none('p = 0.03/0.05 (10%)'); none('PDQ-39 mobility scores < 50% (8/10)'); none('anticipated 68.4% (300/100,000) of outbreaks'); none('they take on 2/3 (66.2%) of hours');
});

test('scrutiny: averages and spreads', () => {
  // Everything scrutiny calls possible must be possible here. We also allow numbers that were cut short.
  const possible = [['5.21', 28, 1], ['5.25', 28, 1], ['5.29', 28, 1], ['0.150', 40, 3], ['0.153', 40 * 3, 3], ['0.80', 28, 2], ['0.82', 28, 2], ['0.84', 28, 2]];
  for (const [m, n, i] of possible) assert.ok(checkAverage(m, n, i).possible, `${m} ${n} ${i}`);
  for (const [m, n, i] of [['5.19', 28, 1], ['5.20', 28, 1], ['5.22', 28, 1], ['5.27', 28, 1], ['0.151', 120, 3], ['0.81', 28, 2]]) assert.ok(!checkAverage(m, n, i).possible, `${m} ${n} ${i}`);
  assert.ok(checkSpread('5.21', '1.6', 28).possible);
  assert.ok(checkSpread('2.57', '2.57', 30).possible);
  assert.ok(!checkSpread('1.2', '0.2', 57).possible, 'the least possible spread is 0.368');
  assert.ok(checkSpread('1.2', '0.3', 57).possible, 'cut short, 0.368 prints as 0.3');
  assert.ok(!checkSpread('3.6', '0.2', 11).possible);
});

test('no real group of whole-number scores is ever called impossible', () => {
  const print = (x) => [1, 2, 3].flatMap((d) => { const f = 10 ** d, v = x * f, near = Math.round(v); const exact = Math.abs(v - near) < 1e-9 ? near : v; return [Math.floor(exact), Math.floor(exact + 0.5), exact % 1 === 0.5 && Math.floor(exact) % 2 === 0 ? Math.floor(exact) : Math.floor(exact + 0.5)].map((k) => (k / f).toFixed(d)); });
  let groups = 0;
  const visit = (scores, top, size) => {
    if (scores.length === size) {
      groups += 1;
      const sum = scores.reduce((a, b) => a + b, 0), sq = scores.reduce((a, b) => a + b * b, 0), v = size * sq - sum * sum;
      const sds = new Set([...print(Math.sqrt(v / (size * (size - 1)))), ...print(Math.sqrt(v) / size)]);
      for (const m of new Set(print(sum / size))) {
        assert.ok(checkAverage(m, size).possible, `${scores} ${m}`);
        for (const s of sds) assert.ok(checkSpread(m, s, size).possible, `${scores} mean ${m} sd ${s}`);
      }
      return;
    }
    for (let x = 0; x <= top; x += 1) visit([...scores, x], x, size);
  };
  for (const size of [2, 3, 5, 6]) visit([], 5, size);
  assert.ok(groups > 700);
  for (let n = 1; n <= 130; n += 1) for (let c = 0; c <= n; c += 1) for (const p of [Math.floor((100 * c) / n + 1e-9).toFixed(0), ((100 * c) / n).toFixed(1)]) { assert.ok(checkCount(c, n, p).possible); assert.ok(checkShare(p, n).possible); }
});

test('an impossible average or percentage really has no whole number behind it', () => {
  for (let n = 2; n <= 90; n += 1) for (let k = 0; k <= 700; k += 7) {
    const m = (k / 100).toFixed(2);
    // Anything whose average starts within one unit of the last digit counts as a candidate.
    const any = Array.from({ length: 8 * n + 1 }, (_, t) => t).some((t) => 200 * t >= (2 * k - 1) * n && 200 * t < (2 * k + 2) * n);
    assert.equal(checkAverage(m, n).possible, any, `${m} ${n}`);
  }
});

test('averages are tied to a group only when the text leaves no doubt', () => {
  const pairs = (t) => findAverages(normalise(t)).map((a) => [a.mean, a.n, a.sd?.value]);
  assert.deepEqual(pairs('App group (n = 28): average stress 3.48, SD = 1.21. Waiting group (n = 20): average stress 4.15, SD = 1.16.'), [['3.48', 28, '1.21'], ['4.15', 20, '1.16']]);
  assert.deepEqual(pairs('(control: M = 3.44, SD = 2.47, n = 18; app: M = 5.21, SD = 1.60, n = 28)'), [['3.44', 18, '2.47'], ['5.21', 28, '1.60']]);
  assert.deepEqual(pairs('The 25 participants had a mean score of 4.31 (SD = 1.10).'), [['4.31', 25, '1.10']]);
  for (const t of [
    'A total of 23 students were initially recruited and were aged 22 to 30 (M = 25.05, SD = 2.305).',
    'In the pilot (N = 54), ratings were higher for the first text (M = 3.84, SD = 0.59) than the second (M = 3.08, SD = 0.61).',
    'Skin temperature (IG: 33.76 ± 1.08 °C, n = 8).', 'The CON group (n = 15, age: 10.89 ± 0.31 years) trained.', 'Mean BMI was 24.31 (n = 25).', 'The mean reaction time was 512.33 ms (n = 25).',
    'The mean difference was 3.47 (n = 28).', 'DDAVP: 167.8 ± 14.92 vs. control: 100.0 ± 6.58 (n = 6).', 'The mean share was 64.79 ± 8.20% (n = 20).', 'M = 3.47 in study 1 (n = 28) and study 2 (n = 31).',
  ]) assert.deepEqual(pairs(t), [], t);
});

test('honest papers are not blamed for corrections, one-sided tests or printing habits', () => {
  const v = (t) => only(t).verdict;
  assert.equal(v('t(594) = 2.99, p = .008'), 'unsure');                                     // a correction makes p larger
  assert.equal(v('After Bonferroni correction, F(1, 398) = 8.38, p < .001'), 'unsure');
  assert.equal(v('F[2, 74] = 1.419, p = 0.241'), 'unsure');
  assert.match(only('F(2, 594) = 0.52, p = .47').title, /result stays the same/);
  assert.match(only('t(24) = .47, p = 1.00').title, /larger than its own test/);
  assert.equal(v('t(104) = 1.64, p = .95'), 'unsure');                                      // one-sided, wrong direction
  assert.equal(v('F(3, 84) = 47.342, p = 0.0001'), 'fits');                                 // printed for "smaller than"
  assert.equal(v('t(30) = 9.1, p = .000'), 'fits');
  assert.equal(v('F(2, 87) = 9.36, p < 0.000'), 'fits');
  assert.equal(v('F1,31 = 4.130, P ≤ 0.05'), 'fits');
  assert.equal(v('F(7,161) = 4.66, p = 0.007'), 'unsure');                                  // repeated measures
  assert.equal(v('χ2 (4, N = 123) = 4.2, p = .04'), 'mismatch');
  assert.equal(v('t(46) = 1.91, p = .006'), 'mismatch');
  none('(ρ = 0.033, Fisher-z = 0.033, p < 0.001)');
  none('about 45% of the 28 participants');
  assert.equal(v('45% of the 28 participants'), 'impossible');
  assert.equal(v('46% of the 28 participants'), 'fits');
  assert.equal(v('weighted, 45% of the 28 participants'), 'unsure');
});

test('words against the p-value beside them', () => {
  const clash = (t) => { const c = claimsIn(normalise(t)); return c.length ? c.some((x) => x.clash) : null; };
  for (const t of ['There was a significant difference between groups (p = 0.155).', 'The difference remained significant (p = 0.071).', 'The effect of emotion was significant, F (2, 62) = .89, p = .42.',
    'Body mass did not differ significantly between groups (Diet A: 89.67 ± 4.42, n = 12; Diet B: 93.42 ± 3.96, n = 12; p = 0.040).', 'It was not statistically significant (p = 0.006).', 'A Welch t-test indicated a non-significant difference (p = 0.040).']) assert.equal(clash(t), true, t);
  for (const t of ['There was a significant difference between groups (p = 0.015).', 'No significant difference was found (p = 0.42).', 'The groups did not differ (p > .05).']) assert.equal(clash(t), false, t);
  // Another reading is possible, so nothing is said.
  for (const t of ['The difference was marginally significant (p = 0.071).', 'There was a trend towards a significant difference (p = 0.08).', 'P < 0.05 was considered significant.', 'Significant heterogeneity was found (I2 = 40%, p = 0.08).',
    'NO was significantly associated with P62 (rho = -0.297; P = 0.038) and with age (P = 0.21).', 'Differences are marked: ns, not significant; *, P < 0.05.', 'The variables significant at p < 0.05 were kept.',
    'Neither age (p = 0.34) nor side (p = 0.21) was significant.', 'The result was not significant after Bonferroni correction (p = 0.02).', 'A significant dose response was seen (p = 0.21, 0.03 and 0.04, respectively).']) assert.notEqual(clash(t), true, t);
  assert.deepEqual(levelOf('A p value below 0.10 was considered significant.'), { loose: true, strict: false, corrected: false });
  assert.equal(levelOf('Significance was set at p < 0.01.').strict, true);
  assert.equal(claimsIn('The effect was significant (p = 0.08).', { loose: true })[0].clash, false);
  assert.deepEqual([side('=', '0.05'), side('<', '0.10'), side('>', '0.05'), side('=', '.049')], [null, null, 'no', 'yes']);
  const r = only('The groups differed significantly (p = 0.155).');
  assert.deepEqual([r.kind, r.verdict, r.quote], ['words', 'unsure', 'p = 0.155']);
  assert.match(r.why, /claims a significant result, but p = 0\.155 is not below/);
  assert.match(only('There was no significant difference between the groups (p < 0.05).').why, /may be the cut-off/);
  // A p-value that fits its own test can still clash with the sentence.
  assert.deepEqual(checkText('The groups differed significantly, t(28) = 1.50, p = .145.').results.map((x) => [x.kind, x.verdict]), [['test', 'fits'], ['words', 'unsure']]);
});

test('the answer about the scores changes the result', () => {
  const text = 'The group (n = 28) had an average of 3.48 (SD = 1.21).';
  assert.equal(checkText(text).results[0].verdict, 'impossible');
  assert.equal(checkText(text, { items: 5 }).results[0].verdict, 'fits');
  const { id } = checkText(text).results[0];
  assert.equal(checkText(text, { items: { [id]: 0 } }).results[0].verdict, 'skip');
  assert.equal(checkText(text, { items: { [id]: 0 } }).tally.checked, 0);
});

test('marks point at the right characters, also with look-alike signs', () => {
  const t = 'In 𝑎 study, 𝑡(28) = 2.20, 𝑝 = .036.\tχ²(2)\u2009=\u20096.504, p\u00a0=\u00a00.065.\n\nApp (n\u2009=\u200928): average 3.48.';
  assert.equal(normalise(t).length, t.length);
  const r = checkText(t).results;
  assert.deepEqual(r.map((x) => x.kind), ['test', 'test', 'average']);
  assert.ok(t.slice(r[0].at, r[0].end).startsWith('𝑡(28)'));
  assert.equal(t.slice(r[2].at, r[2].end), '3.48');
});

test('long and hostile text is handled quickly', () => {
  const started = Date.now();
  for (const t of ['('.repeat(60000), 't(28) = '.repeat(20000), 't(28) =' + ' '.repeat(150000) + '2', 'mean '.repeat(40000), '1'.repeat(200000), 'OR = 1.2, 95% CI '.repeat(12000), 'n = 28, M = '.repeat(15000), '45% of the '.repeat(15000), 'not significant (p = 0.04) '.repeat(9000), 'significant '.repeat(20000), 'no '.repeat(60000) + 'significant (p = 0.04)', 'p = 0.2 and '.repeat(20000)]) checkText(t);
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
  assert.throws(() => checkText('x'.repeat(MAX_CHARS + 1)), RangeError);
});

test('proof files hold every whole-number finding and none of the pasted words', () => {
  const text = 'Secret-/ sorry axiom name (n = 28): average 3.48. Waiting (n = 20): average 4.15, SD = 1.16. 13 of 20 (62%). 45% of the 28 participants. t(46) = 1.91, p = .006.';
  const { results } = checkText(text), code = leanFile(results);
  assert.equal((code.match(/^theorem (?:average|spread|count|share)_\d/gm) || []).length, 4);
  for (const word of ['Secret', 'sorry', 'native_decide', 'axiom name', 'import ']) assert.ok(!code.includes(word), word);
  assert.match(code, /scores\.length \* 1\) 348 100/);
  assert.match(code, /PrintsAs \(100 \* 13\) 20 62 1/);
  assert.match(code, /shows 4 blue notes/);
  assert.equal((code.match(/^#print axioms/gm) || []).length, 4);
  assert.equal(leanFile(results.filter((r) => r.kind === 'test')), null);
  const link = leanLink(code);
  assert.ok(link.startsWith(LEAN_WEB + '#code='));
  assert.equal(decodeURIComponent(link.split('#code=')[1]), code);
  assert.ok(!/[()']/.test(link));
});

test('the page keeps its promises', async () => {
  const html = read('paper-check.html'), page = read('paper-check.mjs'), pdf = read('paper-check-pdf.mjs');
  for (const code of [page, pdf, read('paper-check-core.mjs'), read('paper-check-words.mjs'), read('paper-check-lean.mjs')]) for (const word of ['fetch(', 'XMLHttpRequest', 'sendBeacon', 'WebSocket', 'localStorage', 'sessionStorage', 'indexedDB', 'innerHTML', 'eval(']) assert.ok(!code.includes(word), word);
  assert.ok(!/from '\.\/paper-check-pdf|vendor\/pdfjs/.test(page), 'PDF.js is loaded only when a PDF is opened');
  for (const said of ['Your text stays on this device', 'not a verdict on them', 'No marks doesn’t mean the paper is right', 'if each score was a whole number', 'not your text']) assert.ok(html.includes(said), said);
  const { EXAMPLE, SAMPLES } = await import('../public/paper-check.mjs');
  assert.match(EXAMPLE.label, /Invented example/);
  const { tally } = checkText(EXAMPLE.text);
  assert.deepEqual(tally, { checked: 7, impossible: 3, mismatch: 2, unsure: 0, fits: 2 });
  for (const s of SAMPLES) assert.equal(checkText(s).tally.checked, 1, s);
  const notices = read('paper-check-licenses.txt');
  for (const owner of ['Copyright (c) 2026 Jonny Nadeau', 'Copyright (c) 2024-2026 scrutiny authors', 'Copyright (c) 2013 jStat', 'Mozilla Foundation', 'None of its code is used']) assert.ok(notices.includes(owner), owner);
  assert.ok(checkTest('t', { stat: '2.20', df1: '28', pcmp: '=', pval: '.036' }).fits);
});
