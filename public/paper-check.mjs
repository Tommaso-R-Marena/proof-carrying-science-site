// The Paper Check page. Text and PDFs are read on this device and are never sent or stored.
import { checkText, normalise, show, VERSION, MAX_CHARS } from './paper-check-core.mjs';
import { leanFile, leanLink } from './paper-check-lean.mjs';

export const EXAMPLE = {
  label: 'Invented example, with mistakes planted in it',
  title: 'Ten calm minutes: a breathing app and exam stress',
  text: `48 students got a breathing app or a place on a waiting list. 31 of 48 (64.6%) were women. Each rated their exam stress with one whole number from 1 to 7.

App group (n = 28): average stress 3.48, SD = 1.21. Waiting group (n = 20): average stress 4.15, SD = 1.16. The app lowered stress, t(46) = 1.91, p = .006.

In the waiting group, 13 of 20 (62%) passed the exam. App users were more likely to pass, OR = 1.20, 95% CI 0.80–1.80, p = .01.`,
};
export const SAMPLES = ['17/35 (47%) agreed', 'The group (n = 25) had an average score of 4.31', 't(28) = 2.20, p = .36', '45% of the 28 participants', 'HR = 0.85, 95% CI 0.60–1.20, p = .002', 'The groups differed significantly (p = 0.155).'];

const BADGE = { impossible: 'Can’t be right', mismatch: 'Doesn’t match', unsure: 'Worth a look' };
const ORDER = { impossible: 0, mismatch: 1, unsure: 2 };
const LONG = 6000;

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k in node && k !== 'list') node[k] = v; else node.setAttribute(k, v); }
  node.append(...children.filter((c) => c !== null && c !== undefined));
  return node;
};
const svg = (tag, props = {}, text) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
};

const state = { text: EXAMPLE.text, title: EXAMPLE.title, label: '', example: true, items: {}, result: null };

// ---------- pictures ----------

/** A number line: what can happen as dots, what the paper says as a red mark in the gap. */
function numberLine(dots, printed, chosen) {
  const values = [...dots.map((d) => d.at), printed.at];
  const lo = Math.min(...values), hi = Math.max(...values), pad = (hi - lo) * 0.16 || 1;
  const x = (v) => 14 + ((v - lo + pad) / (hi - lo + 2 * pad)) * 312;
  const g = svg('svg', { viewBox: '0 0 340 92', class: 'line', role: 'img', 'aria-label': `Possible: ${dots.map((d) => d.label).join(', ')}. The paper says ${printed.label}, which falls in between.` });
  g.append(svg('line', { x1: 6, x2: 334, y1: 48, y2: 48, stroke: '#9fb5c1', 'stroke-width': 2 }));
  for (const d of dots) {
    const on = d.at === chosen;
    g.append(svg('circle', { cx: x(d.at), cy: 48, r: on ? 9 : 7, fill: on ? '#165b7a' : '#fff', stroke: '#165b7a', 'stroke-width': 2.5 }));
    g.append(svg('text', { x: x(d.at), y: 74, 'text-anchor': 'middle' }, d.label));
    if (d.note) g.append(svg('text', { x: x(d.at), y: 89, 'text-anchor': 'middle', class: 'small' }, d.note));
  }
  const p = x(printed.at);
  g.append(svg('path', { d: `M${p - 7} 41l14 14m0-14l-14 14`, stroke: '#b3261e', 'stroke-width': 3.2, 'stroke-linecap': 'round' }));
  g.append(svg('text', { x: Math.min(Math.max(p, 52), 288), y: 26, 'text-anchor': 'middle', style: 'fill:#b3261e' }, `paper: ${printed.label}`));
  return g;
}

function rangeLine(r) {
  const values = [r.lo, r.hi, r.none], lo = Math.min(...values), hi = Math.max(...values), pad = (hi - lo) * 0.14;
  const x = (v) => 14 + ((v - lo + pad) / (hi - lo + 2 * pad)) * 312;
  const g = svg('svg', { viewBox: '0 0 340 92', class: 'line', role: 'img', 'aria-label': `The range from ${r.lo} to ${r.hi}, with no effect at ${r.none}.` });
  g.append(svg('line', { x1: x(r.lo), x2: x(r.hi), y1: 52, y2: 52, stroke: '#165b7a', 'stroke-width': 8, 'stroke-linecap': 'round' }));
  g.append(svg('line', { x1: x(r.none), x2: x(r.none), y1: 30, y2: 70, stroke: '#b3261e', 'stroke-width': 2.5, 'stroke-dasharray': '4 4' }));
  g.append(svg('text', { x: Math.min(Math.max(x(r.none), 60), 280), y: 20, 'text-anchor': 'middle', style: 'fill:#b3261e' }, `no effect: ${r.none}`));
  for (const v of [r.lo, r.hi]) g.append(svg('text', { x: x(v), y: 86, 'text-anchor': 'middle' }, String(v)));
  return g;
}

/** "Try to land on it yourself": slide the total and watch the average or percentage. */
function slider(r) {
  const share = r.kind === 'share', den = share ? BigInt(r.n) : BigInt(r.n) * BigInt(r.items), unit = share ? 100n : 1n;
  const first = Number(r.near[0].total), printed = share ? r.percent : r.mean, tail = share ? '%' : '';
  const digits = (printed.split('.')[1] || '').length;
  const min = Math.max(0, first - 1), max = share ? Math.min(r.n, first + 3) : first + 3;
  const line = (t) => {
    const v = show(unit * BigInt(t), den, Math.max(digits + 1, share ? 1 : 3));
    return share ? `${t} of ${r.n} people is ${v}%` : `${t} points ÷ ${den} = ${v}`;
  };
  const out = el('output', {}, line(min));
  const input = el('input', { type: 'range', min: String(min), max: String(max), step: '1', value: String(min) });
  const holder = el('div');
  const draw = () => {
    const t = Number(input.value), dots = [];
    for (let i = min; i <= max; i += 1) dots.push({ at: (Number(unit) * i) / Number(den), label: show(unit * BigInt(i), den, digits + (share && !digits ? 1 : 0)) + tail, note: share ? `${i} people` : `total ${i}` });
    out.textContent = line(t);
    input.setAttribute('aria-valuetext', line(t));
    holder.replaceChildren(numberLine(dots, { at: Number(printed), label: printed + tail }, (Number(unit) * t) / Number(den)));
  };
  input.addEventListener('input', draw);
  draw();
  return [holder, el('div', { className: 'try' }, el('label', {}, `Slide to land on ${printed}${tail}`, input), out)];
}

// ---------- one finding ----------

function question(r) {
  if (!r.ifWhole) return null;
  const key = r.kind === 'average' ? r.id : r.averageId;
  const box = el('fieldset', { className: 'ask' }, el('legend', {}, 'What was each person’s score?'));
  const group = `score-${r.id}`;
  const many = el('input', { type: 'number', min: '2', max: '200', value: String(r.items > 1 ? r.items : 5), 'aria-label': 'How many questions' });
  const choose = (value) => { state.items[key] = value; run(r.id); $(`f-${r.id}`)?.querySelector('input[type=radio]:checked')?.focus({ preventScroll: true }); };
  const option = (checked, text, pick, extra) => {
    const radio = el('input', { type: 'radio', name: group, checked });
    radio.addEventListener('change', pick);
    return el('label', {}, radio, el('span', {}, text), extra);
  };
  const count = () => Math.min(200, Math.max(2, Math.round(Number(many.value)) || 2));
  many.addEventListener('change', () => choose(count()));
  box.append(
    option(r.items === 1, 'One whole number, like a rating from 1 to 7', () => choose(1)),
    option(r.items > 1, 'The average of this many questions:', () => choose(count()), many),
    option(r.items === 0, 'Something measured, or not whole', () => choose(0)),
  );
  return box;
}

function body(r) {
  const out = [el('p', {}, r.why)];
  if (r.verdict === 'impossible' && (r.kind === 'average' || r.kind === 'share')) out.push(...slider(r));
  if (r.kind === 'spread' && r.nearSpread?.length) out.push(numberLine(r.nearSpread.map((v) => ({ at: Number(v), label: v })), { at: Number(r.sd), label: r.sd }));
  if (r.kind === 'count') out.push(el('div', { className: 'sides' }, el('div', {}, el('small', {}, 'The paper says'), el('strong', {}, `${r.percent}%`)), el('div', {}, el('small', {}, `${r.count} ÷ ${r.n} gives`), el('strong', {}, `${r.right}%`))));
  if (r.kind === 'test') {
    const p = (v) => (v < 0.001 ? 'p < .001' : 'p = ' + v.toFixed(v < 0.1 ? 3 : 2).replace(/^0/, ''));
    out.push(el('div', { className: 'sides' }, el('div', {}, el('small', {}, 'The paper says'), el('strong', {}, `p ${r.cmp} ${r.said.replace(/^0(?=\.)/, '')}`)), el('div', {}, el('small', {}, 'Worked out again'), el('strong', {}, p(r.right)))));
  }
  if (r.kind === 'interval') out.push(rangeLine(r));
  const ask = question(r);
  if (ask) out.push(ask);
  const code = leanFile([r]);
  if (code) out.push(el('a', { className: 'button', href: leanLink(code), target: '_blank', rel: 'noopener noreferrer' }, 'See the proof of this one'));
  return out;
}

function card(r, open) {
  const badge = r.verdict === 'skip' ? 'Set aside' : r.verdict === 'fits' ? 'Fits' : BADGE[r.verdict];
  const d = el('details', { className: `finding ${r.verdict}`, id: `f-${r.id}` },
    el('summary', {}, el('span', { className: 'badge' }, badge + (r.verdict === 'impossible' && r.ifWhole ? ', if scores were whole numbers' : '')), el('h3', {}, r.title)));
  const fill = () => { if (!d.querySelector('.body')) d.append(el('div', { className: 'body' }, ...body(r))); };
  d.addEventListener('toggle', () => { if (d.open) { fill(); point(r.id); } });
  if (open) { fill(); d.open = true; }
  return d;
}

function point(id) {
  for (const m of document.querySelectorAll('#excerpt mark')) m.classList.toggle('now', m.dataset.id === id);
}

// ---------- the marked-up text ----------

function marked(text, from, to, results) {
  const out = [];
  let at = from;
  for (const r of results) {
    if (r.at < at || r.end > to) continue;
    out.push(text.slice(at, r.at));
    const active = r.verdict in BADGE;
    const m = el('mark', { className: r.verdict, title: r.title }, text.slice(r.at, r.end));
    m.dataset.id = r.id;
    if (active) {
      m.setAttribute('role', 'button'); m.tabIndex = 0; m.setAttribute('aria-label', `${r.quote}. ${BADGE[r.verdict]}: ${r.title}`);
      const go = () => { const d = $(`f-${r.id}`); d.open = true; d.scrollIntoView({ block: 'start' }); d.querySelector('summary').focus({ preventScroll: true }); };
      m.addEventListener('click', go);
      m.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    }
    out.push(m);
    at = r.end;
  }
  out.push(text.slice(at, to));
  return out;
}

function drawText(results) {
  const box = $('excerpt'), text = state.text, shown = results.filter((r) => r.verdict !== 'skip' && !(r.verdict === 'fits' && results.some((o) => o.verdict in BADGE && o.at < r.end && o.end > r.at)));
  box.replaceChildren();
  if (state.title) box.append(el('h3', {}, state.title));
  if (text.length <= LONG) {
    let at = 0;
    for (const part of text.split(/(\n\s*\n)/)) {
      if (part.trim()) box.append(el('p', {}, ...marked(text, at, at + part.length, shown)));
      at += part.length;
    }
    return;
  }
  // A long paper: only the places with a mark, each with a little text around it.
  const flat = normalise(text);
  let last = -1;
  for (const r of shown.filter((x) => x.verdict in BADGE)) {
    if (r.at < last) continue;
    const from = Math.max(0, flat.lastIndexOf('. ', r.at - 40) + 1, r.at - 260);
    const stop = flat.indexOf('. ', r.end + 20), to = Math.min(text.length, r.end + 260, stop < 0 ? text.length : stop + 1);
    box.append(el('p', {}, '… ', ...marked(text, from, to, shown), ' …'));
    last = to;
  }
}

// ---------- run ----------

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function run(keepOpen) {
  let result;
  try { result = checkText(state.text, { items: state.items }); } catch (error) { $('status').textContent = error.message; return; }
  // A spread depends on the answer given for its average.
  for (const r of result.results) if (r.kind === 'spread') r.averageId = result.results.filter((a) => a.kind === 'average' && a.at < r.at).at(-1)?.id;
  state.result = result;
  const { results, tally } = result;
  const marks = results.filter((r) => r.verdict in BADGE || (r.kind === 'average' && r.id in state.items) || (r.kind === 'spread' && r.averageId in state.items));
  // An answered card stays where it was, whatever the answer does to its verdict.
  marks.sort((a, b) => (ORDER[a.verdict] ?? 0) - (ORDER[b.verdict] ?? 0) || a.at - b.at);
  const wrong = tally.impossible + tally.mismatch;
  drawText(results);
  $('paper').hidden = !state.text.trim() || (state.text.length > LONG && !marks.length);
  $('summary').textContent = !state.text.trim() ? 'Paste some text to start'
    : !tally.checked ? 'No numbers here that we can check'
      : wrong ? `${wrong} of ${plural(tally.checked, 'number', 'numbers')} ${wrong === 1 ? 'doesn’t' : 'don’t'} add up`
        : tally.unsure ? `${plural(tally.unsure, 'number is', 'numbers are')} worth a look`
          : `${tally.checked === 1 ? 'The number we checked fits' : `All ${tally.checked} numbers we checked fit`}`;
  $('summaryNote').textContent = wrong && tally.unsure ? `${plural(tally.unsure, 'more is', 'more are')} worth a look. Tap a mark to see why.` : wrong ? 'Tap a mark to see why.' : '';
  const box = $('findings');
  box.replaceChildren(...marks.map((r, i) => card(r, keepOpen ? r.id === keepOpen || r.averageId === keepOpen : i === 0 && state.example)));
  if (state.text.trim() && !tally.checked) box.append(el('div', { className: 'nothing' }, el('p', {}, 'We look for numbers written like this:'), el('p', {}, el('code', {}, 'n = 28, M = 3.48, SD = 1.21')), el('p', {}, el('code', {}, '17/35 (47%)')), el('p', {}, el('code', {}, 't(46) = 1.91, p = .006')), el('p', {}, el('code', {}, 'OR = 1.20, 95% CI 0.80–1.80, p = .01')), el('p', {}, el('code', {}, 'did not differ significantly (p = .42)'))));
  const good = results.filter((r) => r.verdict === 'fits' && !marks.includes(r));
  $('fine').hidden = !good.length;
  $('fineTitle').textContent = `${plural(good.length, 'number fits', 'numbers fit')}`;
  $('fineList').replaceChildren(...good.slice(0, 200).map((r) => el('li', {}, `${r.title}. ${r.why}`)));
  const code = leanFile(results, { title: state.example ? 'Paper Check: the invented example' : 'Paper Check' });
  $('proof').hidden = !code;
  if (code) {
    $('leanAll').href = leanLink(code);
    $('proofCount').textContent = `ⓘ ${code.match(/^#print axioms/gm).length}`;
  }
}

export function report() {
  const { results, tally } = state.result, lines = [];
  lines.push(`Paper Check ${VERSION}: ${tally.checked} numbers checked, ${tally.impossible} can't be right, ${tally.mismatch} don't match, ${tally.unsure} worth a look.`, '');
  for (const r of results.filter((x) => x.verdict in BADGE).sort((a, b) => ORDER[a.verdict] - ORDER[b.verdict] || a.at - b.at)) {
    lines.push(`${BADGE[r.verdict]}${r.verdict === 'impossible' && r.ifWhole ? (r.items > 1 ? ` (if each score is the average of ${r.items} whole-number questions)` : ' (if scores were whole numbers)') : ''}: ${r.quote}`, `  ${r.title}. ${r.why}`, '');
  }
  lines.push('A mark is a question for the authors, not a verdict on them.', 'https://proof-carrying-science-site.marenatommaso.workers.dev/paper-check.html');
  return lines.join('\n');
}

function save(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const a = el('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function use(text, { example = false, title = '', label = 'Your text', editor = true } = {}) {
  Object.assign(state, { text, title, example, items: {} });
  $('paperLabel').textContent = label;
  $('editor').hidden = !editor;
  $('own').hidden = editor;
  run();
}

async function open(file) {
  const status = $('status');
  try {
    if (file.size > 60_000_000) throw new Error('This file is over 60 MB, which is too big for this page.');
    let text;
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      status.textContent = 'Opening the PDF…';
      const { readPdf } = await import('./paper-check-pdf.mjs');
      text = await readPdf(await file.arrayBuffer(), (page, pages) => { status.textContent = `Reading page ${page} of ${pages}…`; });
      if (text.replace(/\s/g, '').length < 40) throw new Error('This PDF holds no text we can read. It may be a scan. You can paste the text instead.');
    } else text = await file.text();
    if (text.length > MAX_CHARS) throw new Error('This file holds too much text to check in one go.');
    status.textContent = '';
    $('text').value = '';
    use(text, { label: text.length > LONG ? `${file.name}: the places with a mark` : file.name, editor: false });
    $('own').hidden = false;
    $('summary').scrollIntoView({ block: 'center' });
  } catch (error) {
    status.textContent = /password/i.test(error?.name + error?.message) ? 'This PDF is locked with a password. You can paste the text instead.' : error?.name === 'InvalidPDFException' ? 'This file doesn’t open as a PDF. You can paste the text instead.' : error?.message || 'This file could not be opened. You can paste the text instead.';
  }
}

export function start() {
  $('own').addEventListener('click', () => { $('status').textContent = ''; use($('text').value); $('text').focus(); });
  $('back').addEventListener('click', () => { use(EXAMPLE.text, { example: true, title: EXAMPLE.title, label: EXAMPLE.label, editor: false }); $('main').scrollIntoView(); });
  let wait;
  $('text').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => use($('text').value), 180); });
  $('chips').append(...SAMPLES.map((s) => { const b = el('button', { type: 'button' }, s); b.addEventListener('click', () => { $('text').value = s; use(s); }); return b; }));
  $('file').addEventListener('change', (e) => { const [f] = e.target.files; e.target.value = ''; if (f) open(f); });
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drag'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drag'); });
  addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('drag'); const [f] = e.dataTransfer.files; if (f) open(f); });
  $('saveLean').addEventListener('click', () => save('paper-check.lean', leanFile(state.result.results)));
  $('copy').addEventListener('click', async () => {
    const text = report();
    try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy the findings'; }, 2000); } catch { save('paper-check.txt', text); }
  });
  use(EXAMPLE.text, { example: true, title: EXAMPLE.title, label: EXAMPLE.label, editor: false });
}

if (typeof document !== 'undefined') start();
