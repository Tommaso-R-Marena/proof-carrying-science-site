// Paper Check in a real browser: the example, the slider, the question about scores, own text, a PDF,
// the proof link and the downloads. Authored automation; no person took part.
const { chromium } = require('playwright');
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../public');
const out = process.env.PCS_PAPER_CHECK_OUTPUT || fs.mkdtempSync(path.join(os.tmpdir(), 'pcs-paper-check-'));
const policy = /Content-Security-Policy: (.*)/.exec(fs.readFileSync(path.join(root, '_headers'), 'utf8'))[1].replace('; upgrade-insecure-requests', '');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.mjs': 'text/javascript', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-security-policy': policy });
  return fs.createReadStream(file).pipe(res);
});

/** A small real PDF with one line of text per entry. */
function pdf(lines) {
  const body = 'BT /F1 11 Tf 40 760 Td 16 TL ' + lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) Tj T*`).join(' ') + ' ET';
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let file = '%PDF-1.4\n'; const at = [];
  objects.forEach((o, i) => { at.push(file.length); file += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const start = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((x) => String(x).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(file, 'latin1');
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.PCS_CHROMIUM || '/usr/bin/chromium', args: ['--no-sandbox'] });
  const report = { format: 'pcs-paper-check-browser-v1', human_participants: 0, rows: [] };
  try {
    for (const width of [320, 390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce', acceptDownloads: true });
      const errors = [], other = [], asked = [];
      await context.route('**/*', (r) => { const q = r.request(); asked.push(new URL(q.url()).pathname); if (!q.url().startsWith(base) || q.method() !== 'GET') { other.push(q.url()); return r.abort(); } return r.continue(); });
      const p = await context.newPage();
      p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      const fits = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      await p.goto(base + '/paper-check.html');
      // The example is already checked, says that it is invented, and shows the result on the first screen.
      const summary = p.locator('#summary');
      await summary.filter({ hasText: '5 of 7 numbers don’t add up' }).waitFor();
      assert.ok((await summary.boundingBox()).y < 844, 'the result shows without scrolling');
      assert.match(await p.locator('#paperLabel').innerText(), /Invented example/);
      assert.equal(await p.locator('#excerpt mark').count(), 7);
      assert.equal(await p.locator('.finding').count(), 5);
      assert.equal(await p.locator('.finding[open]').count(), 1);
      assert.equal(await fits(), true);
      await p.screenshot({ path: path.join(out, `example-${width}.png`), fullPage: true });
      // No position of the slider lands on the printed average.
      const slide = p.locator('.finding[open] input[type=range]'), says = p.locator('.finding[open] output'), seen = [];
      const [min, max] = await slide.evaluate((e) => [Number(e.min), Number(e.max)]);
      for (let v = min; v <= max; v += 1) { await slide.fill(String(v)); seen.push(await says.innerText()); }
      assert.equal(new Set(seen).size, 5); assert.ok(seen.every((t) => !/= 3\.48/.test(t))); assert.ok(seen.includes('97 points ÷ 28 = 3.464'));
      // Every mark opens its own explanation, with the keyboard too.
      const marks = p.locator('#excerpt mark[role=button]');
      assert.equal(await marks.count(), 5);
      for (let i = 0; i < 5; i += 1) { await marks.nth(i).focus(); await p.keyboard.press('Enter'); }
      assert.equal(await p.locator('.finding[open]').count(), 5);
      assert.equal(await fits(), true);
      // The answer about the scores changes the verdict, and the answer stays visible.
      const card = p.locator('.finding').first();
      await card.getByLabel('Something measured, or not whole').click();
      await summary.filter({ hasText: '4 of 6 numbers don’t add up' }).waitFor();
      assert.equal(await card.getAttribute('class'), 'finding skip');
      assert.equal(await card.getByLabel('Something measured, or not whole').evaluate((e) => e.checked && e === document.activeElement), true);
      await card.getByLabel('One whole number, like a rating from 1 to 7').click();
      await summary.filter({ hasText: '5 of 7 numbers' }).waitFor();
      // The proof goes to Lean's own site in the address, and holds no words from the text.
      const href = await p.locator('#leanAll').getAttribute('href');
      assert.ok(href.startsWith('https://live.lean-lang.org/#code='));
      const code = decodeURIComponent(href.split('#code=')[1]);
      assert.equal((code.match(/^theorem (?:average|spread|count)_\d/gm) || []).length, 3); assert.ok(!/breathing|students|stress/.test(code));
      assert.equal(await p.locator('#proofCount').innerText(), 'ⓘ 3');
      const download = p.waitForEvent('download'); await p.locator('#saveLean').click();
      assert.equal(fs.readFileSync(await (await download).path(), 'utf8').replace('Paper Check\n', 'Paper Check: the invented example\n'), code);
      // Own text: checked while typing, script text stays text, and an empty box says so.
      await p.locator('#own').click();
      assert.equal(await summary.innerText(), 'Paste some text to start');
      await p.locator('#text').fill('<img src=x onerror=alert(1)> The group (n = 25) had an average score of 4.31. In all, 20 of 25 (80%) agreed.');
      await summary.filter({ hasText: '1 of 2 numbers doesn’t add up' }).waitFor();
      assert.equal(await p.locator('#excerpt img').count(), 0);
      assert.match(await p.locator('.finding h3').innerText(), /4\.31 can’t happen with 25 people/);
      await p.locator('#text').fill('Nothing to see here.');
      await summary.filter({ hasText: 'No numbers here that we can check' }).waitFor();
      assert.equal(await p.locator('#proof').isHidden(), true);
      for (const chip of await p.locator('#chips button').all()) { await chip.click(); assert.equal(await p.locator('.finding').count(), 1); assert.equal(await fits(), true); }
      // A PDF is read here; its reader is loaded only now.
      assert.ok(!asked.some((a) => a.includes('/vendor/pdfjs')), 'the PDF reader is not loaded before it is needed');
      await p.locator('#file').setInputFiles({ name: 'paper.pdf', mimeType: 'application/pdf', buffer: pdf(['Results', 'App group (n = 28): average stress 3.48, SD = 1.21.', 'In all, 13 of 20 (62%) passed, t(46) = 1.91, p = .006.']) });
      await summary.filter({ hasText: '3 of 3 numbers don’t add up' }).waitFor({ timeout: 30000 });
      assert.equal(await p.locator('#paperLabel').innerText(), 'paper.pdf');
      await p.locator('#file').setInputFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a pdf') });
      await p.locator('#status').filter({ hasText: 'doesn’t open as a PDF' }).waitFor({ timeout: 30000 });
      await p.locator('#own').click(); await p.locator('#back').click();
      await summary.filter({ hasText: '5 of 7 numbers don’t add up' }).waitFor();
      for (const d of await p.locator('.limits details').all()) await d.locator('summary').click();
      assert.equal(await fits(), true);
      assert.deepEqual(errors, []); assert.deepEqual(other, []);
      const kept = await p.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]);
      assert.deepEqual(kept, [0, 0, '']);
      report.rows.push({ width, marks: 7, slider_never_lands: true, keyboard: true, pdf_read_locally: true, external_requests: 0, stored: 0, overflow: false });
      await context.close();
    }
    report.status = 'PASS';
    fs.writeFileSync(path.join(out, 'result.json'), JSON.stringify(report, null, 1) + '\n');
    console.log(JSON.stringify(report));
  } finally { await browser.close(); server.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
