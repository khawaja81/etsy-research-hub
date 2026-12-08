/*
 * Page → PNG / JPG export for the Design Studio, done fully in the browser.
 * Each page is drawn through an SVG <foreignObject>; the Google Fonts it uses are fetched once
 * and embedded as data URLs (an SVG image cannot load outside files).
 */

const fontCache = new Map(); // css url -> embedded css text
const KEEP = /^(latin|latin-ext|arabic)$/;

async function toDataUrl(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('font download failed');
  const b = await r.blob();
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
}

async function embedFonts(doc) {
  const links = [...doc.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href).filter((h) => /^https:\/\/fonts\.googleapis\.com\//.test(h));
  const out = [];
  for (const href of links) {
    if (!fontCache.has(href)) {
      try {
        const css = await (await fetch(href)).text();
        // Google returns one @font-face per script subset, each preceded by /* subset */ — keep the useful ones
        const blocks = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*{[^}]*})/g)].filter((m) => KEEP.test(m[1])).map((m) => m[2]);
        const list = blocks.length ? blocks : css.match(/@font-face\s*{[^}]*}/g) || [];
        const done = await Promise.all(list.map(async (b) => {
          const m = b.match(/url\((['"]?)([^)'"]+)\1\)/);
          if (!m) return '';
          try { return b.replace(m[0], `url(${await toDataUrl(m[2])})`); } catch { return ''; }
        }));
        fontCache.set(href, done.join('\n'));
      } catch {
        fontCache.set(href, '');
      }
    }
    out.push(fontCache.get(href));
  }
  return out.join('\n');
}

const CLEAN = `.ed-ui,.ed-guide{display:none!important}.ed-sel{outline:none!important}[contenteditable]{outline:none!important}
  .sheet{margin:0!important;box-shadow:none!important;break-after:auto!important}`;

/** Renders one .sheet of `doc` to a canvas. dpi: 72–300. */
export async function sheetToCanvas(doc, sheet, { dpi = 300, transparent = false } = {}) {
  const win = doc.defaultView;
  const cs = win.getComputedStyle(sheet);
  const w = parseFloat(cs.width), h = parseFloat(cs.height); // CSS px at 96/in
  let scale = dpi / 96;
  const MAX = 9000;
  if (Math.max(w, h) * scale > MAX) scale = MAX / Math.max(w, h);
  const fonts = await embedFonts(doc);
  const styles = [...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n');
  const bodyCs = win.getComputedStyle(doc.body);
  const clone = sheet.cloneNode(true);
  clone.querySelectorAll('.ed-ui,.ed-guide').forEach((n) => n.remove());
  if (transparent) clone.style.background = 'transparent';
  const inner = new XMLSerializer().serializeToString(clone);
  const css = `${fonts}\n${styles}\n${CLEAN}`.replace(/body\s*{\s*zoom:[^}]*}/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const font = bodyCs.fontFamily.replace(/"/g, "'").replace(/&/g, '');
  const xhtml = `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;font-family:${font};color:${bodyCs.color}"><style>${css}</style>${inner}</div>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">${xhtml}</foreignObject></svg>`;
  const img = new Image();
  img.decoding = 'sync';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  await new Promise((r) => setTimeout(r, 60)); // let embedded fonts settle
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext('2d');
  if (!transparent) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height); }
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

const download = (blob, name) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
};

/** Downloads pages as PNG/JPG. which: 'all' | number (0-based index). */
export async function exportPages(doc, { which = 'all', dpi = 300, type = 'png', name = 'design', transparent = false, onProgress } = {}) {
  const sheets = [...doc.querySelectorAll('.sheet')];
  const list = which === 'all' ? sheets : [sheets[which]].filter(Boolean);
  const mime = type === 'jpg' ? 'image/jpeg' : 'image/png';
  const slug = String(name || 'design').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'design';
  for (let i = 0; i < list.length; i++) {
    onProgress?.(i + 1, list.length);
    const canvas = await sheetToCanvas(doc, list[i], { dpi, transparent: transparent && type === 'png' });
    const blob = await new Promise((r) => canvas.toBlob(r, mime, 0.93));
    if (!blob) throw new Error('The browser could not create the image (page too large?). Try a lower DPI.');
    const n = which === 'all' ? sheets.indexOf(list[i]) + 1 : which + 1;
    download(blob, `${slug}-page-${n}.${type}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  return list.length;
}
