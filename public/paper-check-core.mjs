// Paper Check: finds numbers in a paper that cannot be right, or that disagree with each other.
// Everything runs on the reader's device. No network, no storage.
//
// Parts of this file are adapted from open projects. Full notices: paper-check-licenses.txt
//  - paper-checks, MIT, (c) 2026 Jonny Nadeau: how results are found in text, and the p-value,
//    interval and count-against-percentage rules.
//  - scrutiny, MIT, (c) 2024-2026 scrutiny authors: the exact rules for averages and spreads.
//  - jStat, MIT, (c) 2013 jStat: the gamma and beta functions.
// The average check is GRIM (Brown and Heathers, 2017). The spread check is GRIMMER (Anaya, 2016;
// Allard, 2018). Checking p-values against their own test results was made popular by statcheck
// (Nuijten and Epskamp). No statcheck code is used here.

import { claimsIn, levelOf } from './paper-check-words.mjs';

export const VERSION = '1.1.0';
export const MAX_CHARS = 2_000_000;

// ---------- exact numbers ----------

const abs = (x) => (x < 0n ? -x : x);
const floorDiv = (a, b) => { const q = a / b; return a % b !== 0n && (a < 0n) !== (b < 0n) ? q - 1n : q; };
const ceilDiv = (a, b) => -floorDiv(-a, b);

/** "3.47" -> { k: 347n, scale: 100n, places: 2 }. The sign is kept in k. */
export function decimal(text) {
  const clean = String(text).replace(/[\u2212\u2013]/g, '-').replace(/\s/g, '').replace(/^\+/, '');
  const m = /^(-?)(\d*)(?:\.(\d+))?$/.exec(clean);
  if (!m || (m[2] === '' && m[3] === undefined)) return null;
  const places = m[3] ? m[3].length : 0;
  const k = BigInt((m[2] || '0') + (m[3] || ''));
  return { k: m[1] ? -k : k, scale: 10n ** BigInt(places), places };
}

/** a / b with the given number of decimals, rounded half up. b must be positive. */
export function show(a, b, places) {
  const s = 10n ** BigInt(places);
  const negative = a < 0n;
  const q = (2n * abs(a) * s + b) / (2n * b);
  const whole = q / s;
  const rest = places ? '.' + String(q % s).padStart(places, '0') : '';
  return (negative && q > 0n ? '-' : '') + whole + rest;
}

/**
 * Could a / b be printed as k / scale? Rounding up, rounding to even and cutting short all count,
 * so a paper is never blamed for its rounding rule. b must be positive and k not negative.
 */
export function printsAs(a, b, k, scale) {
  return (2n * k - 1n) * b <= 2n * scale * a && 2n * scale * a < (2n * k + 2n) * b;
}

/** Whole totals t for which unit * t / den prints as k / scale: [lowest, highest]. */
function totals(k, scale, den, unit = 1n) {
  return [ceilDiv((2n * k - 1n) * den, 2n * scale * unit), floorDiv((2n * k + 2n) * den - 1n, 2n * scale * unit)];
}

// ---------- averages, spreads and percentages ----------

/** Can `n` people with whole-number points over `items` questions average this much? */
export function checkAverage(mean, n, items = 1) {
  const m = decimal(mean);
  const den = BigInt(n) * BigInt(items);
  if (!m || m.k < 0n || den < 1n) return null;
  let [lo, hi] = totals(m.k, m.scale, den);
  if (lo < 0n) lo = 0n;
  const below = floorDiv(m.k * den, m.scale);
  const shown = Math.max(m.places + 1, 3);
  const near = [below, below + 1n].map((t) => ({ total: String(t), value: show(t, den, m.places), longer: show(t, den, shown) }));
  return { possible: lo <= hi, lo, hi, near, den };
}

/** Least sum of squares of n whole numbers that add up to t. */
const leastSquares = (t, n) => { const q = floorDiv(t, n), r = t - q * n; return q * q * (n - r) + (q + 1n) * (q + 1n) * r; };

/**
 * Can the same people have this average and this standard deviation? Both formulas (dividing by n
 * and by n - 1) count. Returns null when the average itself is impossible.
 */
export function checkSpread(mean, sd, n, items = 1) {
  const m = decimal(mean), s = decimal(sd);
  const size = BigInt(n), parts = BigInt(items);
  if (!m || !s || m.k < 0n || s.k < 0n || size < 2n) return null;
  let [lo, hi] = totals(m.k, m.scale, size * parts);
  if (lo < 0n) lo = 0n;
  if (lo > hi) return null;
  if (hi - lo > 5000n) return { possible: true, sums: [] };
  const four = 4n * s.scale * s.scale;
  const low = 2n * s.k - 1n, high = 2n * s.k + 2n;
  const sums = [];
  let near = [];
  for (let t = lo; t <= hi; t += 1n) {
    sums.push(t);
    const least = leastSquares(t, size);
    for (const d of [size * (size - 1n), size * size]) {
      const unit = d * parts * parts;
      let a = low <= 0n ? 0n : ceilDiv(low * low * unit + four * t * t, four * size);
      const b = floorDiv(high * high * unit + four * t * t - 1n, four * size);
      if (a < least) a = least;
      if (a < b || (a === b && (a - t) % 2n === 0n)) return { possible: true, sums };
    }
    // Closest spreads these people could have had, for the explanation (dividing by n - 1).
    const d = size * (size - 1n);
    const target = floorDiv(s.k * s.k * d * parts * parts + s.scale * s.scale * t * t, s.scale * s.scale * size);
    const from = target - 3n > least ? target - 3n : least;
    for (let q = from; q <= from + 6n; q += 1n) {
      if ((q - t) % 2n === 0n) near.push(Math.sqrt(Number(size * q - t * t) / Number(d)) / Number(parts));
    }
  }
  const printed = Number(s.k) / Number(s.scale);
  const under = Math.max(...near.filter((x) => x <= printed)), over = Math.min(...near.filter((x) => x > printed));
  near = [under, over].filter(Number.isFinite).map((x) => x.toFixed(Math.max(s.places + 1, 3)));
  return { possible: false, sums, near };
}

/** Can a whole number of people out of n be this percentage? */
export function checkShare(percent, n) {
  const p = decimal(percent), size = BigInt(n);
  if (!p || p.k < 0n || size < 1n) return null;
  let [lo, hi] = totals(p.k, p.scale, size, 100n);
  if (lo < 0n) lo = 0n;
  if (hi > size) hi = size;
  const below = floorDiv(p.k * size, 100n * p.scale);
  const near = [below, below + 1n].filter((c) => c >= 0n && c <= size)
    .map((c) => ({ total: String(c), value: show(100n * c, size, Math.max(p.places, 1)), longer: show(100n * c, size, p.places + 1) }));
  return { possible: lo <= hi, near };
}

/** Does count out of n print as this percentage? */
export function checkCount(count, n, percent) {
  const p = decimal(percent), c = BigInt(count), size = BigInt(n);
  if (!p || p.k < 0n || size < 1n) return null;
  const nearest = (200n * c * p.scale + size) / (2n * size);
  return { possible: printsAs(100n * c, size, p.k, p.scale), slip: abs(nearest - p.k) <= 1n, right: show(100n * c, size, p.places), longer: show(100n * c, size, p.places + 2) };
}

// ---------- probability functions (continued fractions as in jStat, with tighter limits) ----------

const STIRLING = [1 / 12, -1 / 360, 1 / 1260, -1 / 1680, 1 / 1188];
export function gammaln(x) {
  if (x > 15) {
    let sum = 0, p = 1 / x;
    for (const c of STIRLING) { sum += c * p; p /= x * x; }
    return (x - 0.5) * Math.log(x) - x + 0.5 * Math.log(2 * Math.PI) + sum;
  }
  // Shift small values up so that the series above is accurate to the last digits.
  let shift = 0, y = x;
  while (y <= 15) { shift += Math.log(y); y += 1; }
  return gammaln(y) - shift;
}

function betacf(x, a, b) {
  const tiny = 1e-300;
  const qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < tiny) d = tiny;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 20000; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < tiny) d = tiny;
    c = 1 + aa / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-15) break;
  }
  return h;
}

/** Regularised incomplete beta function. `y` is 1 - x, passed in so that no digits are lost. */
export function ibeta(x, y, a, b) {
  if (x <= 0) return 0;
  if (y <= 0) return 1;
  const front = Math.exp(gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log(y));
  return x < (a + 1) / (a + b + 2) ? (front * betacf(x, a, b)) / a : 1 - (front * betacf(y, b, a)) / b;
}

/** Upper regularised incomplete gamma function. */
export function upperGamma(a, x) {
  if (x <= 0) return 1;
  const front = Math.exp(-x + a * Math.log(x) - gammaln(a));
  if (x < a + 1) {
    let sum = 1 / a, del = sum;
    for (let ap = a + 1; ap < a + 20000; ap += 1) { del *= x / ap; sum += del; if (del < sum * 1e-16) break; }
    return 1 - sum * front;
  }
  const tiny = 1e-300;
  let b = x + 1 - a, c = 1 / tiny, d = 1 / b, h = d;
  for (let i = 1; i < 20000; i += 1) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < tiny) d = tiny;
    c = b + an / c; if (Math.abs(c) < tiny) c = tiny;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-15) break;
  }
  return front * h;
}

/** p-value for a printed test result; two-sided for t, r and z. NaN when the result makes no sense. */
export function pValue(kind, stat, df1, df2) {
  const a = Math.abs(stat);
  if (kind === 't') { const q = df1 + a * a; return ibeta(df1 / q, (a * a) / q, df1 / 2, 0.5); }
  if (kind === 'F') {
    if (stat < 0) return NaN;
    const q = df2 + df1 * stat;
    return ibeta(df2 / q, (df1 * stat) / q, df2 / 2, df1 / 2);
  }
  if (kind === 'z') return upperGamma(0.5, (a * a) / 2);
  if (kind === 'chi') return stat < 0 ? NaN : upperGamma(df1 / 2, stat / 2);
  if (kind === 'r') return a >= 1 ? NaN : ibeta(1 - a * a, a * a, df1 / 2, 0.5);
  return NaN;
}

// ---------- reading the text ----------

/** Builds a pattern in which a run of spaces has a limit, so that odd input cannot make it slow. */
const pattern = (source, flags) => new RegExp(source.replaceAll(String.raw`\s*`, String.raw`\s{0,9}`).replaceAll(String.raw`\s+`, String.raw`\s{1,9}`), flags);
const MATH_LETTER = /[\ud835][\udc00-\udfff]/g;
function plainLetter(pair) {
  const code = pair.codePointAt(0);
  if (code >= 0x1d7ce) return String.fromCharCode(48 + ((code - 0x1d7ce) % 10)) + ' ';
  if (code < 0x1d6a4) { const i = (code - 0x1d400) % 52; return String.fromCharCode(i < 26 ? 65 + i : 71 + i) + ' '; }
  // Mathematical Greek: only the two letters that matter here.
  const i = (code - 0x1d6a8) % 58;
  return (i === 47 ? '\u03c7' : i === 27 ? '\u03b2' : '?') + ' ';
}

/** Makes look-alike characters plain without moving anything: the length never changes. */
export function normalise(text) {
  return String(text)
    .replace(MATH_LETTER, plainLetter)
    .replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000\t\r\f\v]/g, ' ')
    .replace(/(?<!\n)\n(?!\n)/g, ' ')
    .replace(/[\u2010\u2011\u2212\ufe63\uff0d]/g, '-')
    .replace(/(?<=\d)[\u00b7\u2219\u22c5](?=\d)/g, '.')
    .replace(/\uff1d/g, '=').replace(/\ufe64|\uff1c/g, '<').replace(/\uff1e/g, '>')
    .replace(/([pP] *[=<>\u2264\u2265] *)0( +)\.(?=\d)/g, (_, a, gap) => a + gap + '0.');
}

const NUM = String.raw`[-\u2013]?\s*\d*\.?\d+`;
const POWER = String.raw`(?![\d.,\u00d7xX\u22c5\u00b7*eE\s]*(?:[\u00d7xX\u22c5\u00b7*]\s*10|[eE]\s*[-\u2013+]?\s*\d|,\d))(?!\d|\.\d)`;
const P = String.raw`(?<pcmp>[=<>\u2264\u2265])\s*(?<pval>0?\.\d+|1(?:\.0+)?|0)` + POWER;
const THEN_P = String.raw`\s*[,;]?\s*(?:and\s+)?(?:two-(?:tailed|sided)\s+)?[pP](?:[- ]?values?)?\s*` + P;
const DF = String.raw`(?:\[?\s*df\s*=\s*)?`;
const TESTS = [
  ['t', pattern(String.raw`(?<![A-Za-z])t\s*[(\[]\s*` + DF + String.raw`(?<df1>\d+(?:\.\d+)?)\s*[)\]]\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
  ['t', pattern(String.raw`(?<![A-Za-z])t\s?(?<df1>\d{1,4}(?:\.\d+)?)\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
  ['t', pattern(String.raw`(?<![A-Za-z])t\s*=\s*(?<stat>` + NUM + String.raw`)\s*[,;]\s*df\s*=\s*(?<df1>\d+(?:\.\d+)?)` + THEN_P, 'g')],
  ['F', pattern(String.raw`(?<![A-Za-z])F\s*[(\[]\s*` + DF + String.raw`(?<df1>\d+(?:\.\d+)?)\s*[,;]\s*(?<df2>\d+(?:\.\d+)?)\s*[)\]]\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
  ['F', pattern(String.raw`(?<![A-Za-z])F\s?(?<df1>\d{1,2})\s?,\s?(?<df2>\d{1,4})\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
  ['r', pattern(String.raw`(?<![A-Za-z])r\s*[(\[]\s*` + DF + String.raw`(?<df1>\d+)\s*[)\]]\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
  ['chi', pattern(String.raw`(?:[\u03c7X]\s*\^?\s*2|[\u03c7X]\u00b2|[Cc]hi-?\s?squared?)\s*[(\[]\s*` + DF + String.raw`(?<df1>\d+)\s*(?:,\s*[Nn]\s*=\s*[\d,]+\s*)?[)\]]\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
  ['z', pattern(String.raw`(?<![A-Za-z]|[A-Za-z][-\u2013'\u2019 ]{1,3}(?=z\s*=\s*0?\.))[zZ]\s*=\s*(?<stat>` + NUM + ')' + THEN_P, 'g')],
];

const CORRECTION = /Greenhouse|Huynh|sphericity|Bonferroni|Holm|[S\u0160]id[a\u00e1]k|FDR|false discovery|adjusted|corrected|correction|Tukey|Benjamini|Welch|bootstrap|permutation|Satterthwaite|Kenward|robust standard|PERMANOVA|adonis|permutational|multiple comparisons|multiple testing/i;
const EQUIVALENCE = /equivalence|TOST|two one-sided|non-?inferiority|superiority margin/i;
const ONE_TAILED = /one[- ]?(?:tailed|sided)|1-(?:tailed|sided)|directional (?:test|hypothes)/i;

const RATIO = String.raw`(?:a?ORs?|a?HRs?|a?RRs?|a?IRRs?|a?PRs?|odds ratios?|hazard ratios?|risk ratios?|rate ratios?|prevalence ratios?)`;
const RATIO_ONLY = new RegExp('^' + RATIO + '$', 'i');
const DIFFERENCE = String.raw`(?:\u03b2|beta|B|b|MD|SMD|mean difference)`;
const INTERVAL = pattern(
  String.raw`(?<logpre>\blog[- ]?)?(?<![A-Za-z])(?<label>` + RATIO + '|' + DIFFERENCE + String.raw`)\s*(?:\([^()]{0,20}\)\s*)?[=:,]?\s*(?<est>` + NUM
  + String.raw`)\s*[,;(\[]?\s*95\s?%\s?(?:CI|confidence interval)\s*[:=,]?\s*[(\[]?\s*(?<lo>` + NUM
  + String.raw`)\s*(?:,|;|to|\u2013|\u2014|\s-\s|-(?=\d))\s*(?<hi>` + NUM + String.raw`)\s*[)\]]?[\s,;:)\]]{0,6}\bp\s*` + P, 'gi');
const INTERVAL_SKIP = /\bvs\b|versus|subgroup|non-?inferiority|equivalence|margin|over time|pleiotropy|MR-?Egger|for difference|for comparison|for trend|p[- ]trend|interaction|heterogeneity|for linearity|for non-?linearity|Bonferroni|FDR|adjusted p|q\s*=/i;

const COUNT = String.raw`\d{1,3}(?:[, ]\d{3})+(?!\d)|\d+`;
const PERCENT = String.raw`\d{1,3}(?:\.\d+)?`;
const FRACTION = '(?<x>' + COUNT + String.raw`)\s*(?:/|of|out of)\s*(?:the\s+)?(?<y>` + COUNT + ')';
const WHO = String.raw`(?:\s+[a-z-]+){0,2}`;
const SHARE_A = pattern(String.raw`(?<![\d.,/])` + FRACTION + WHO + String.raw`\s*[(\[]\s*(?<p>` + PERCENT + String.raw`)\s*%\s*[)\],;]`, 'g');
const SHARE_B = pattern(String.raw`(?<![\d.<>\u2264\u2265])(?<![<>\u2264\u2265] )(?<p>` + PERCENT + String.raw`)\s*%\s*[(\[]\s*(?:[Nn]\s*=\s*)?` + FRACTION + String.raw`\s*[)\],;]`, 'g');
const SHARE_SKIP = /weight|less than|more than|fewer than|over|under|at least|up to|change|increase|decrease|growth|imput|adjusted|standardi[sz]ed|age-?adjusted|estimated|projected/i;
const PEOPLE = String.raw`(?:participants|patients|people|students|adults|children|volunteers|respondents|women|men|mice|rats|teachers|parents|nurses|cases|controls|subjects|individuals|users|employees|athletes|players|infants)`;
const GROUP_SHARE = pattern(String.raw`(?<![\d.])(?<p>` + PERCENT + String.raw`)\s*%\s+of\s+(?:the|our|all|all the|these|those)?\s*(?<y>` + COUNT + String.raw`)\s+(?:[a-z-]+\s+){0,2}?` + PEOPLE + String.raw`\b`, 'g');
const RECRUITED = /recruit|enrol|invited|initial|exclu|approached|screened|drop(?:ped)?[ -]?out|withdr/i;
// "Of 120 patients, 45 (37.5%) were women and 30 (25%) smoked": one group size, then counts of it.
const OF_GROUP = pattern(String.raw`(?<![A-Za-z])[Oo]f\s+(?:the|these|those|all|our)?\s*(?:total\s+)?(?<y>` + COUNT + String.raw`)\s+(?:[a-z-]+\s+){0,3}?(?:` + PEOPLE + String.raw`|responses|samples|studies|articles|items)\b(?:\s+[a-z-]+){0,6}\s*,\s*(?:only\s+)?(?=\d)`, 'g');
const COUNT_SHARE = pattern(String.raw`(?<![\d.,/=])(?<x>` + COUNT + String.raw`)\s*(?:[a-z-]+\s+){0,3}\(\s*(?<p>` + PERCENT + String.raw`)\s*%\s*\)`, 'g');
const ROUGH = /(?:about|approximately|around|roughly|nearly|almost|over|more than|less than|under|at least|up to|some|~|\u2248|>|<|\u2265|\u2264)\s*$/i;

const VALUE = String.raw`(?<mean>\d{1,6}\.\d{1,4})(?![\d%])`;
const MEANS = [
  pattern(String.raw`(?<![A-Za-z])M\s*(?:_?\s*(?:age|Age))?\s*=\s*` + VALUE, 'g'),
  pattern(String.raw`(?<![A-Za-z])(?:[Mm]ean|[Aa]verage)(?!\s+(?:difference|change|square|rank|increase|decrease|reduction|gain))\b[^.;:()=\d\u00b1%]{0,60}?(?:=|:|\bwas|\bof|\bis|\s)\s*` + VALUE, 'g'),
];
const SD_NEAR = /^[^.;=\d]{0,25}?[,;]?\s*[(\[]?\s*[,;]?\s*(?:SDs?|[Ss]tandard deviation|[Ss]\.[Dd]\.)\s*(?:=|:|of|was)?\s*(?<sd>\d{1,6}\.\d{1,4})(?![\d%])/;
const GROUP_SIZE = /(?<![A-Za-z])[nN]\s*=\s*(?<n>\d{1,3}(?:,\d{3})+|\d+)(?![\d.%])/g;
const GROUP_WORDS = pattern(String.raw`\b(?:[Tt]he|[Aa]ll|[Oo]ur|[Tt]hese|[Aa]mong|[Aa]cross|[Ff]rom)\s+(?:the\s+)?(?<n>\d{1,3}(?:,\d{3})+|\d+)\s+(?:[a-z-]+\s+){0,2}?` + PEOPLE + String.raw`\b`, 'g');
// Things that are measured, not counted: a whole-number rule says nothing about them.
const MEASURED_AFTER = /^\s*(?:\)|,)?\s*(?:kg|g\b|mg|cm|mm|m\b|km|ms|msec|s\b|sec|seconds|minutes|min\b|hours|h\b|mL|ml|L\b|mmHg|bpm|Hz|kHz|\u00b0|\u00b5|\u03bc|mmol|nmol|pg|ng|IU|U\/|kcal|kJ|W\b|watts|dB|MPa|kPa|N\b|m\/s|km\/h|months)/;
const MEASURED_BEFORE = /BMI|body mass|height|weight|reaction time|response time|latenc|duration|temperature|pressure|concentration|z-?score|\blog|ratio|index|proportion|accuracy|percent|rate\b|velocity|speed|distance|thickness|volume|time\b|SEM\b|standard error|normali[sz]ed|relative|sentiment/i;

const number = (s) => Number(s.replace(/[-\u2013]/g, '-').replace(/\s/g, ''));
const whole = (s) => Number(s.replace(/[, ]/g, ''));
const places = (s) => (s.includes('.') ? s.split('.')[1].trim().length : 0);

/** Pieces of text that belong together: sentences, and brackets split at semicolons. */
function sentences(text) {
  const out = [];
  let start = 0;
  const end = /[.!?](?=\s+["'(\[]?[A-Z\u0391-\u03a9])|\n{2,}/g;
  for (let m; (m = end.exec(text));) {
    if (/(?:\b(?:vs|cf|Fig|Eq|et al|e\.g|i\.e|approx|No|Dr|SD|SE|M)|\b[A-Z])$/.test(text.slice(Math.max(0, m.index - 8), m.index))) continue;
    out.push([start, m.index + 1]);
    start = m.index + 1;
  }
  out.push([start, text.length]);
  return out;
}

function brackets(text, from, to) {
  const out = [], stack = [];
  for (let i = from; i < to; i += 1) {
    const c = text[i];
    if (c === '(' || c === '[') stack.push(i);
    else if ((c === ')' || c === ']') && stack.length) out.push([stack.pop(), i + 1]);
  }
  return out;
}

const all = (re, text, from, to) => {
  const part = text.slice(from, to), out = [];
  re.lastIndex = 0;
  for (let m; (m = re.exec(part));) { out.push({ at: from + m.index, end: from + m.index + m[0].length, g: { ...m.groups }, text: m[0] }); if (m.index === re.lastIndex) re.lastIndex += 1; }
  return out;
};

/** Every average we can tie to one group size, with its standard deviation when it is printed next to it. */
export function findAverages(text) {
  const found = [];
  for (const [from, to] of sentences(text)) {
    if (to - from > 1500) continue;
    const seen = new Set(), means = [];
    for (const re of MEANS) for (const m of all(re, text, from, to)) {
      const at = m.end - m.g.mean.length;
      if (seen.has(at)) continue;
      seen.add(at);
      means.push({ at: m.at, value: at, end: m.end, mean: m.g.mean, lead: m.text });
    }
    if (!means.length) continue;
    const sizes = all(GROUP_SIZE, text, from, to).map((m) => ({ ...m, n: whole(m.g.n) }));
    const words = sizes.length || RECRUITED.test(text.slice(from, to)) ? [] : all(GROUP_WORDS, text, from, to).map((m) => ({ ...m, n: whole(m.g.n) }));
    const groups = brackets(text, from, to);
    for (const m of means) {
      const tail = /^\s*(?:\u00b1|\+\/-)\s*[\d.]+/.exec(text.slice(m.end, m.end + 24));
      const next = text.slice(m.end + (tail ? tail[0].length : 0), m.end + 40);
      if (MEASURED_AFTER.test(next) || (tail && /^\s*(?:%|years?|yrs?|y\b)/.test(next)) || MEASURED_BEFORE.test(text.slice(Math.max(from, m.at - 60), m.value))) continue;
      let size = null;
      // First choice: the group size inside the same bracket (and the same part of it).
      for (const [a, b] of groups.filter(([a, b]) => a < m.value && m.value < b).sort((x, y) => (x[1] - x[0]) - (y[1] - y[0]))) {
        const inside = text.slice(a, b);
        const left = inside.lastIndexOf(';', m.value - a), right = inside.indexOf(';', m.value - a);
        const part = [left < 0 ? a : a + left, right < 0 ? b : a + right];
        const here = sizes.filter((s) => s.at >= part[0] && s.at < part[1]);
        const pool = here.length ? here : sizes.filter((s) => s.at >= a && s.at < b);
        if (pool.length === 1) { size = pool[0]; break; }
        if (pool.length > 1) { size = undefined; break; }
      }
      // Otherwise: the only group size in the sentence, when it holds only this one average.
      if (size === null && means.length === 1) { const pool = sizes.length ? sizes : words; if (new Set(pool.map((s) => s.n)).size === 1) [size] = pool; }
      if (!size || size.n < 2) continue;
      const after = SD_NEAR.exec(text.slice(m.end, Math.min(to, m.end + 60)));
      const sd = after ? { value: after.groups.sd, at: m.end + after[0].length - after.groups.sd.length, end: m.end + after[0].length } : null;
      found.push({ mean: m.mean, at: m.value, end: m.end, n: size.n, sizeAt: size.at, sizeEnd: size.end, sd });
    }
  }
  return found;
}

// ---------- p-values and intervals ----------

const shortP = (p) => (p < 0.001 ? 'below .001' : p > 0.995 ? 'about 1' : '= ' + p.toFixed(p < 0.1 ? 3 : 2).replace(/^0/, ''));

export function checkTest(kind, d) {
  const stat = number(d.stat), k = places(d.stat);
  const unit = 10 ** -k, half = unit / 2;
  const df1 = d.df1 ? Number(d.df1) : null, df2 = d.df2 ? Number(d.df2) : null;
  if (df1 === 0 || df2 === 0) return null;
  const lo = Math.max(Math.abs(stat) - half, 0);
  let hi = Math.abs(stat) + unit;                        // allows for numbers that were cut short
  if (kind === 'r') { if (Math.abs(stat) >= 1) return null; hi = Math.min(hi, 0.9999); }
  if (stat < 0 && (kind === 'F' || kind === 'chi')) return null;
  const pmax = pValue(kind, lo, df1, df2), pmin = pValue(kind, hi, df1, df2);
  if (![pmin, pmax].every(Number.isFinite)) return null;
  const cmp = d.pcmp.replace('\u2264', '<').replace('\u2265', '>'), p = Number(d.pval), kp = places(d.pval);
  let from, to;
  // "p = .000" and "p = .0001" are how some programs print "smaller than".
  if (cmp === '=') { from = p <= 0.001 ? 0 : p - 0.5 * 10 ** -kp; to = p === 0 ? 0.001 : p + 10 ** -kp; }
  else if (cmp === '<') { from = 0; to = p === 0 ? 0.001 : d.pcmp === '\u2264' ? p + 0.5 * 10 ** -kp : p; }
  else { from = p; to = 1; }
  const fits = !(pmax < from || pmin > to);
  const claimsYes = (cmp === '<' && p <= 0.05) || (cmp === '=' && p < 0.05);
  const claimsNo = (cmp === '>' && p >= 0.05) || (cmp === '=' && p >= 0.05);
  const flips = !fits && ((claimsYes && pmin >= 0.05) || (claimsNo && pmax < 0.05));
  const oneSided = !fits && ['t', 'z', 'r'].includes(kind) && (!(pmax / 2 < from || pmin / 2 > to) || !(1 - pmin / 2 < from || 1 - pmax / 2 > to));
  const right = pValue(kind, Math.abs(stat), df1, df2);
  // Corrections for running several tests make p-values larger, never smaller.
  // The strictest correction for repeated measures (dividing both df by df1) sets the limit for F.
  const most = kind === 'F' && df1 > 1 ? Math.max(50 * right, pValue('F', Math.abs(stat), 1, df2 / df1)) : 50 * right;
  const larger = !fits && cmp !== '<' && pmax < from && p <= most;
  const small = !fits && !flips && p >= right / 2 && p <= 2 * right && Math.abs(p - right) <= 0.05;
  const same = !fits && !flips && claimsNo && p >= right / 2;
  return { stat, df1, df2, cmp, p, right, pmin, pmax, fits, flips, claimsYes, oneSided, larger, small, same };
}

function pFromInterval(est, lo, hi, ratio) {
  if (ratio) { if (Math.min(est, lo, hi) <= 0) return null; est = Math.log(est); lo = Math.log(lo); hi = Math.log(hi); }
  const se = (hi - lo) / (2 * 1.959963984540054);
  return se > 0 ? pValue('z', est / se) : null;
}

export function checkInterval(d) {
  const ratio = RATIO_ONLY.test(d.label) && !d.logpre;
  const est = number(d.est);
  let lo = number(d.lo), hi = number(d.hi), a = d.lo, b = d.hi;
  if (lo > hi) { [lo, hi] = [hi, lo]; [a, b] = [b, a]; }
  const he = 0.5 * 10 ** -places(d.est), hl = 0.5 * 10 ** -places(a), hh = 0.5 * 10 ** -places(b);
  if (!(lo - hl <= est + he && est - he <= hi + hh)) return null;
  const none = ratio ? 1 : 0;
  const excludes = lo - hl > none || hi + hh < none, contains = lo + hl < none && hi - hh > none;
  const ps = [];
  for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const l of [-1, 0, 1]) {
    const p = pFromInterval(est + i * he, lo + j * hl, hi + l * hh, ratio);
    if (p !== null) ps.push(p);
  }
  if (!ps.length) return null;
  const pmin = Math.min(...ps), pmax = Math.max(...ps);
  const cmp = d.pcmp.replace('\u2264', '<').replace('\u2265', '>'), p = Number(d.pval), hp = 0.5 * 10 ** -places(d.pval);
  const yes = (cmp === '<' && p <= 0.05) || (cmp === '=' && p + hp <= 0.05);
  const no = (cmp === '>' && p >= 0.05) || (cmp === '=' && p - hp >= 0.05);
  let conflict = (yes && contains && pmin >= 0.10) || (no && excludes && pmax <= 0.01);
  if (conflict && !ratio && Math.min(est, lo, hi) > 0) {
    // Ratios are sometimes labelled beta or b. If reading them as ratios settles it, say nothing.
    const pr = pFromInterval(est, lo, hi, true);
    const ex = lo - hl > 1 || hi + hh < 1, inn = lo + hl < 1 && hi - hh > 1;
    if (pr !== null && !((yes && inn && pr >= 0.10) || (no && ex && pr <= 0.01))) conflict = false;
  }
  return { ratio, est, lo, hi, none, cmp, p, pmin, pmax, excludes, contains, conflict, yes };
}

// ---------- putting it together ----------

const TEST_NAME = { t: 't-test', F: 'F-test', r: 'correlation', chi: 'chi-square test', z: 'z-test' };
const pText = (cmp, v) => `p ${cmp} ${v}`;

/**
 * Checks a text. `items` says how many questions each averaged score is made of: a number for all of
 * them, or an object from result id to number. 0 means the scores were not whole numbers.
 */
export function checkText(input, { items = 1 } = {}) {
  const original = String(input);
  if (original.length > MAX_CHARS) throw new RangeError('This text is too long to check in one go.');
  const text = normalise(original);
  const out = [];
  const add = (kind, at, end, verdict, more) => out.push({ id: `${kind}-${at}`, kind, at, end, quote: original.slice(at, end).replace(/\s+/g, ' ').trim(), verdict, ...more });
  const taken = [];
  const free = (at, end) => !taken.some(([a, b]) => at < b && end > a);

  for (const a of findAverages(text)) {
    const id = `average-${a.at}`;
    const parts = typeof items === 'number' ? items : items[id] ?? 1;
    const about = { n: a.n, mean: a.mean, items: parts, also: [[a.sizeAt, a.sizeEnd]] };
    if (parts === 0) { add('average', a.at, a.end, 'skip', { ...about, ifWhole: true, title: `Average of ${a.mean}, ${a.n} people`, why: 'You said these scores were not whole numbers, so this rule does not apply.' }); continue; }
    const r = checkAverage(a.mean, a.n, parts);
    if (!r) continue;
    const whom = parts === 1 ? `${a.n} whole-number scores` : `${a.n} people answering ${parts} questions each in whole numbers`;
    if (!r.possible) {
      const [u, v] = r.near;
      add('average', a.at, a.end, 'impossible', { ...about, ifWhole: true, near: r.near,
        title: `An average of ${a.mean} can’t happen with ${a.n} people`,
        why: `${whom} add up to a whole number. If they add up to ${u.total}, the average is ${u.longer}. If they add up to ${v.total}, it is ${v.longer}. Nothing in between is possible, so it can’t be ${a.mean}.` });
      continue;
    }
    add('average', a.at, a.end, 'fits', { ...about, ifWhole: true, title: `Average of ${a.mean}, ${a.n} people`, why: 'This average is possible for a group of this size.' });
    if (!a.sd) continue;
    const s = checkSpread(a.mean, a.sd.value, a.n, parts);
    if (!s) continue;
    if (s.possible) add('spread', a.sd.at, a.sd.end, 'fits', { ...about, sd: a.sd.value, ifWhole: true, title: `Spread (SD) of ${a.sd.value}`, why: 'This spread is possible with this average and group size.' });
    else add('spread', a.sd.at, a.sd.end, 'impossible', { ...about, sd: a.sd.value, ifWhole: true, sums: s.sums.map(String), nearSpread: s.near, also: [[a.at, a.end], [a.sizeAt, a.sizeEnd]],
      title: `A spread of ${a.sd.value} can’t go with this average`,
      why: `The standard deviation (SD) says how spread out the scores are. With ${whom} averaging ${a.mean}, ${s.near.length > 1 ? `the closest possible values are ${s.near.join(' and ')}. ${a.sd.value} falls in the gap.` : `the smallest possible value is ${s.near[0]}. ${a.sd.value} is too small.`}` });
  }

  const shares = [];
  for (const re of [SHARE_A, SHARE_B]) for (const m of all(re, text, 0, text.length)) shares.push(m);
  for (const m of all(OF_GROUP, text, 0, text.length)) {
    // The list ends with its sentence, or where another "of" starts a new total.
    const rest = text.slice(m.end, m.end + 1500), stop = rest.search(/[.;](?=\s)|\bof\b/), counts = all(COUNT_SHARE, rest.slice(0, stop < 0 ? rest.length : stop), 0, rest.length);
    if (counts[0]?.at === 0) for (const c of counts) shares.push({ at: m.end + c.at, end: m.end + c.end, g: { x: c.g.x, y: m.g.y, p: c.g.p } });
  }
  for (const m of shares.sort((a, b) => a.at - b.at)) {
    const x = whole(m.g.x), y = whole(m.g.y);
    if (y < 5 || x > y || (y >= 1900 && y <= 2099 && x <= 12 && !m.g.y.includes(',')) || [1000, 10000, 100000, 1000000].includes(y) || !free(m.at, m.end)) continue;
    const r = checkCount(x, y, m.g.p);
    if (!r) continue;
    taken.push([m.at, m.end]);
    const about = { count: x, n: y, percent: m.g.p, right: r.right };
    if (r.possible) add('count', m.at, m.end, 'fits', { ...about, title: `${x} of ${y} is ${m.g.p}%`, why: 'The count and the percentage agree.' });
    else if (ROUGH.test(text.slice(Math.max(0, m.at - 16), m.at)) && Math.abs(Number(r.right) - Number(m.g.p)) <= 3) add('count', m.at, m.end, 'fits', { ...about, title: `${x} of ${y} is roughly ${m.g.p}%`, why: `The text says it is a rough figure. The exact one is ${r.longer}%.` });
    else if (r.slip) add('count', m.at, m.end, 'unsure', { ...about, title: `${x} of ${y} is ${r.right}%, not ${m.g.p}%`, why: 'The last digit is off by one. Rounding twice, or nudging percentages so that they add up to 100, can cause this.' });
    else if (Math.abs(Number(r.right) - Number(m.g.p)) > 25) add('count', m.at, m.end, 'unsure', { ...about, title: `${x} of ${y} is ${r.right}%, not ${m.g.p}%`, why: 'The two are far apart, so the percentage may be of a different total. If it is, the text should say which.' });
    else if (SHARE_SKIP.test(text.slice(Math.max(0, m.at - 80), m.end + 20))) add('count', m.at, m.end, 'unsure', { ...about, title: `${x} of ${y} is ${r.right}%, not ${m.g.p}%`, why: 'The text nearby suggests an adjusted or approximate percentage, which can explain the difference.' });
    else add('count', m.at, m.end, 'impossible', { ...about, title: `${x} of ${y} is not ${m.g.p}%`, why: `${x} divided by ${y} is ${r.longer}%, which prints as ${r.right}%. No rounding turns it into ${m.g.p}%.` });
  }

  for (const m of all(GROUP_SHARE, text, 0, text.length)) {
    if (!free(m.at, m.end) || ROUGH.test(text.slice(Math.max(0, m.at - 16), m.at))) continue;
    const y = whole(m.g.y), r = checkShare(m.g.p, y);
    if (!r || y < 2 || Number(m.g.p) > 100) continue;
    taken.push([m.at, m.end]);
    const about = { n: y, percent: m.g.p, near: r.near };
    if (r.possible) add('share', m.at, m.end, 'fits', { ...about, title: `${m.g.p}% of ${y}`, why: 'A whole number of people gives this percentage.' });
    else if (SHARE_SKIP.test(text.slice(Math.max(0, m.at - 160), m.end + 60))) add('share', m.at, m.end, 'unsure', { ...about, title: `${m.g.p}% of ${y} isn’t a whole number of people`, why: 'The text nearby suggests an adjusted or weighted percentage, which can explain it.' });
    else add('share', m.at, m.end, 'impossible', { ...about, title: `${m.g.p}% of ${y} people can’t happen`, why: `People come in whole numbers. ${r.near.map((c) => `${c.total} of ${y} is ${c.value}%`).join(' and ')}. Nothing in between is possible.` });
  }

  const paperOneSided = ONE_TAILED.test(text);
  for (const [kind, re] of TESTS) for (const m of all(re, text, 0, text.length)) {
    if (!free(m.at, m.end)) continue;
    const r = checkTest(kind, m.g);
    if (!r) continue;
    taken.push([m.at, m.end]);
    const said = pText(m.g.pcmp, m.g.pval), right = shortP(r.right);
    const about = { test: kind, stat: r.stat, df1: r.df1, df2: r.df2, cmp: m.g.pcmp, printed: r.p, said: m.g.pval, right: r.right, flips: r.flips };
    const near = text.slice(Math.max(0, m.at - 300), m.end + 150);
    if (r.fits) add('test', m.at, m.end, 'fits', { ...about, title: `${TEST_NAME[kind]}: ${said}`, why: 'The p-value matches its own test result.' });
    else if (r.oneSided) add('test', m.at, m.end, 'unsure', { ...about, title: `This p-value only fits a one-sided test`, why: `The printed result gives p ${right} for the usual two-sided test. Half of that matches the paper, so the authors probably tested one direction only${paperOneSided ? ', and the text does mention that' : '. Check that they say so'}.` });
    else if (CORRECTION.test(near) || EQUIVALENCE.test(near)) add('test', m.at, m.end, 'unsure', { ...about, title: `This p-value doesn’t match, but there may be a reason`, why: `The printed result gives p ${right}, not ${said}. The text nearby mentions a correction or a special kind of test, which can explain the difference.` });
    else if (r.small) add('test', m.at, m.end, 'unsure', { ...about, title: 'This p-value is slightly off', why: `The printed result gives p ${right}, not ${said}. The difference is small and doesn’t change the result. A different version of the test can cause it.` });
    else if (r.larger) add('test', m.at, m.end, 'unsure', { ...about, title: 'This p-value is larger than its own test gives', why: `The printed result gives p ${right}, not ${said}. Correcting for several tests at once makes p-values larger. If the paper did not do that, a digit may be wrong.` });
    else if (r.same) add('test', m.at, m.end, 'unsure', { ...about, title: 'This p-value is off, but the result stays the same', why: `The printed result gives p ${right}, not ${said}. Neither is below the usual .05 cut-off. One of the printed numbers may be wrong.` });
    else add('test', m.at, m.end, 'mismatch', { ...about, title: r.flips ? 'This p-value doesn’t match, and it changes the result' : 'This p-value doesn’t match its own test',
      why: `Working it out again from the printed ${TEST_NAME[kind]} result gives p ${right}. The paper says ${said}.` + (r.flips ? (r.claimsYes ? ' With the recalculated value, the result is no longer below the usual .05 cut-off.' : ' With the recalculated value, the result would be below the usual .05 cut-off.') : '') });
  }

  for (const m of all(INTERVAL, text, 0, text.length)) {
    const r = checkInterval(m.g);
    if (!r) continue;
    const about = { est: r.est, lo: r.lo, hi: r.hi, none: r.none, cmp: r.cmp, printed: r.p };
    const said = pText(m.g.pcmp, m.g.pval);
    if (!r.conflict) { add('interval', m.at, m.end, 'fits', { ...about, title: `Range ${r.lo} to ${r.hi}, ${said}`, why: 'The range and the p-value tell the same story.' }); continue; }
    const story = r.yes
      ? `The 95% range runs from ${r.lo} to ${r.hi}. It includes ${r.none}, which means “no effect”, so this can’t be a clear result. But the paper says ${said}, which claims one.`
      : `The 95% range runs from ${r.lo} to ${r.hi}. It leaves out ${r.none}, which means “no effect”, so this should be a clear result. But the paper says ${said}, which says it isn’t.`;
    const doubt = INTERVAL_SKIP.test(text.slice(Math.max(0, m.at - 120), m.end + 40));
    add('interval', m.at, m.end, doubt ? 'unsure' : 'mismatch', { ...about, title: 'The range and the p-value disagree', why: story + (doubt ? ' The text nearby suggests the p-value may belong to a different comparison.' : '') });
  }

  // Words against the p-value beside them: "a significant difference (p = 0.155)".
  const level = levelOf(text);
  for (const [from, to] of sentences(text)) for (const c of claimsIn(text.slice(from, to), level)) {
    const at = from + c.at, end = from + c.end, said = pText(c.cmp, c.val), about = { cmp: c.cmp, printed: Number(c.val), said: c.val, says: c.says };
    if (!c.clash) { if (!out.some((r) => r.at < end && r.end > at)) add('words', at, end, 'fits', { ...about, title: `The words match ${said}`, why: `The sentence claims ${c.says === 'yes' ? 'a significant result' : 'no significant result'}, and so does its p-value.` }); continue; }
    const bar = c.cmp !== '=' && c.says === 'no';
    const claim = !c.strong ? (c.says === 'yes' ? 'The sentence says that there is a difference' : 'The sentence says that there is no difference') : c.says === 'yes' ? 'The sentence claims a significant result' : 'The sentence says that the result is not significant';
    // In published papers this clash is rare (about 1 claim in 1,000), so a wrong reading is as likely as a real one.
    add('words', at, end, 'unsure', { ...about, title: `The words and ${said} say opposite things`,
      why: `${claim}, but ${said} is ${c.says === 'yes' ? 'not below' : 'below'} the usual .05 cut-off. ${bar ? 'It may be the cut-off that the authors used, not the result. If so, the sentence should give the result too.' : 'Either the words or the number is wrong, the paper uses another cut-off, or the p-value is about something else.'}` });
  }

  out.sort((a, b) => a.at - b.at || a.end - b.end);
  const tally = { checked: 0, impossible: 0, mismatch: 0, unsure: 0, fits: 0 };
  for (const r of out) if (r.verdict !== 'skip') { tally.checked += 1; tally[r.verdict] += 1; }
  return { version: VERSION, results: out, tally };
}
