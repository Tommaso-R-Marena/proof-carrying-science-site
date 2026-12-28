// Reads the text of a PDF on this device with PDF.js (Mozilla, Apache-2.0). Loaded only when a PDF is opened.
import * as pdfjs from './vendor/pdfjs-6.5.438/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs-6.5.438/pdf.worker.min.mjs', import.meta.url).href;
const MAX_PAGES = 300;

/** Joins the pieces of one page. A word split at the end of a line is put back together. */
export function pageText(items) {
  let out = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    out += item.str;
    if (item.hasEOL) out += '\n';
  }
  return out.replace(/([a-z])-\n(?=[a-z])/g, '$1');
}

export async function readPdf(data, progress = () => {}) {
  const task = pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, stopAtErrors: false });
  try {
    const doc = await task.promise;
    if (doc.numPages > MAX_PAGES) throw new Error(`This PDF has ${doc.numPages} pages. This page reads up to ${MAX_PAGES}.`);
    const pages = [];
    for (let i = 1; i <= doc.numPages; i += 1) {
      progress(i, doc.numPages);
      const page = await doc.getPage(i);
      pages.push(pageText((await page.getTextContent()).items));
      page.cleanup();
    }
    return pages.join('\n');
  } finally { await task.destroy(); }
}
