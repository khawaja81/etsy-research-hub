import { esc } from './ui.js';

export const PALETTES = {
  sage: { name: 'Sage & Cream', bg: '#fbf9f4', ink: '#2f3a33', accent: '#5f7d68', soft: '#e8efe9' },
  blush: { name: 'Blush & Plum', bg: '#fff8f7', ink: '#4a2f3a', accent: '#b4566f', soft: '#fbe6ea' },
  navy: { name: 'Navy & Gold', bg: '#fffdf8', ink: '#1f2a44', accent: '#b8903a', soft: '#f3ecd9' },
  terracotta: { name: 'Terracotta', bg: '#fff9f4', ink: '#4b2e24', accent: '#c0603c', soft: '#f9e5da' },
  emerald: { name: 'Emerald & Gold', bg: '#fbfaf3', ink: '#123c33', accent: '#1b7a62', soft: '#e1f0e9' },
  holiday: { name: 'Holiday Red & Green', bg: '#fffefb', ink: '#2c3b2e', accent: '#b22f3a', soft: '#f6e3e3' },
  dustyblue: { name: 'Dusty Blue', bg: '#fbfcfd', ink: '#27384a', accent: '#5b7f9e', soft: '#e4edf4' },
  burgundy: { name: 'Burgundy & Gold', bg: '#fffcf7', ink: '#3a1d27', accent: '#8a2f45', soft: '#f5e4e8' },
  lavender: { name: 'Lavender', bg: '#fcfaff', ink: '#35294a', accent: '#7a5fa8', soft: '#ece6f6' },
  mono: { name: 'Black & White', bg: '#ffffff', ink: '#111111', accent: '#111111', soft: '#f1f1f1' },
  boho: { name: 'Boho Neutral', bg: '#faf6f0', ink: '#4a3f35', accent: '#b07d56', soft: '#efe4d6' },
  blackgold: { name: 'Modern Black & Gold', bg: '#ffffff', ink: '#1a1a1a', accent: '#a8842c', soft: '#f4efe3' },
  greige: { name: 'Minimal Greige', bg: '#faf9f7', ink: '#3d3a36', accent: '#8c8279', soft: '#eeebe7' },
  olive: { name: 'Earthy Olive', bg: '#fbfaf5', ink: '#3a3a2c', accent: '#7a7d3c', soft: '#edeedd' },
  mauve: { name: 'Dusty Mauve', bg: '#fcf8f8', ink: '#4a3640', accent: '#a26b7f', soft: '#f3e6eb' },
  coral: { name: 'Coral Peach', bg: '#fffaf7', ink: '#4a2e2a', accent: '#e0735a', soft: '#fde6dc' },
  ocean: { name: 'Ocean Teal', bg: '#f9fdfd', ink: '#1d3b44', accent: '#2a8c8c', soft: '#dff1f0' },
  mustard: { name: 'Retro Mustard', bg: '#fffcf3', ink: '#3b3226', accent: '#c99a2e', soft: '#f7ecc9' },
  kids: { name: 'Bright Kids', bg: '#fffef8', ink: '#2b2d42', accent: '#ef6f3c', soft: '#fff1c9' },
  candy: { name: 'Candy Pastel', bg: '#fffdfb', ink: '#4b4453', accent: '#e58fa5', soft: '#fdeef2' },
  pinkparty: { name: 'Hot Pink Party', bg: '#fff8fb', ink: '#4a1d33', accent: '#e0428a', soft: '#fde3ef' },
  forest: { name: 'Forest Green', bg: '#fbfaf6', ink: '#1f3326', accent: '#2f6b45', soft: '#e3eee5' },
};
// Every font here is SIL Open Font License (Google Fonts) — allowed inside a product you sell.
export const FONTS = {
  'Playfair Display': 'Playfair+Display:wght@500;700',
  Lora: 'Lora:wght@400;600',
  'Cormorant Garamond': 'Cormorant+Garamond:ital,wght@0,500;0,700;1,500',
  'DM Serif Display': 'DM+Serif+Display',
  'Libre Baskerville': 'Libre+Baskerville:wght@400;700',
  'EB Garamond': 'EB+Garamond:wght@400;600',
  Cinzel: 'Cinzel:wght@500;700',
  'Abril Fatface': 'Abril+Fatface',
  Amiri: 'Amiri:wght@400;700',
  'Reem Kufi': 'Reem+Kufi:wght@400;700',
  Poppins: 'Poppins:wght@300;400;600',
  Montserrat: 'Montserrat:wght@400;600;700',
  Raleway: 'Raleway:wght@300;400;600;700',
  'Josefin Sans': 'Josefin+Sans:wght@300;400;600',
  Inter: 'Inter:wght@400;600;700',
  Outfit: 'Outfit:wght@300;400;600',
  Nunito: 'Nunito:wght@400;600;800',
  Quicksand: 'Quicksand:wght@400;600;700',
  'Bebas Neue': 'Bebas+Neue',
  'Dancing Script': 'Dancing+Script:wght@600',
  'Great Vibes': 'Great+Vibes',
  'Pinyon Script': 'Pinyon+Script',
  Parisienne: 'Parisienne',
  Allura: 'Allura',
  Sacramento: 'Sacramento',
  Pacifico: 'Pacifico',
  Caveat: 'Caveat:wght@500;700',
  'Amatic SC': 'Amatic+SC:wght@700',
  Fredoka: 'Fredoka:wght@400;600',
  'Baloo 2': 'Baloo+2:wght@500;700',
  Comfortaa: 'Comfortaa:wght@400;700',
  Andika: 'Andika:wght@400;700',
};
export const FONT_GROUPS = {
  Serif: ['Playfair Display', 'Lora', 'Cormorant Garamond', 'DM Serif Display', 'Libre Baskerville', 'EB Garamond', 'Cinzel', 'Abril Fatface', 'Amiri', 'Reem Kufi'],
  'Sans serif': ['Poppins', 'Montserrat', 'Raleway', 'Josefin Sans', 'Inter', 'Outfit', 'Nunito', 'Quicksand', 'Bebas Neue'],
  Script: ['Dancing Script', 'Great Vibes', 'Pinyon Script', 'Parisienne', 'Allura', 'Sacramento', 'Pacifico', 'Caveat', 'Amatic SC'],
  'Kids & rounded': ['Fredoka', 'Baloo 2', 'Comfortaa', 'Andika'],
};
export const fontOptions = (cur) => Object.entries(FONT_GROUPS).map(([g, list]) => `<optgroup label="${g}">${list.map((f) => `<option value="${f}" style="font-family:'${f}'" ${f === cur ? 'selected' : ''}>${f}</option>`).join('')}</optgroup>`).join('');
export const gfont = (names) => `https://fonts.googleapis.com/css2?${[...new Set(names)].filter((n) => FONTS[n]).map((n) => `family=${FONTS[n]}`).join('&')}&display=swap`;

// Page sizes. Most templates are designed for Letter/A4; prints, cards and wall art add their own sizes.
export const PAPERS = {
  letter: { name: 'US Letter (8.5×11 in)', w: '8.5in', h: '11in' },
  A4: { name: 'A4 (210×297 mm)', w: '210mm', h: '297mm' },
  A5: { name: 'A5 (148×210 mm)', w: '148mm', h: '210mm' },
  half: { name: 'Half letter (5.5×8.5 in)', w: '5.5in', h: '8.5in' },
  '4x6': { name: '4×6 in (2:3)', w: '4in', h: '6in' },
  '5x7': { name: '5×7 in', w: '5in', h: '7in' },
  '8x10': { name: '8×10 in (4:5)', w: '8in', h: '10in' },
  '11x14': { name: '11×14 in', w: '11in', h: '14in' },
  '16x20': { name: '16×20 in (4:5)', w: '16in', h: '20in' },
  '18x24': { name: '18×24 in (3:4)', w: '18in', h: '24in' },
  '24x36': { name: '24×36 in (2:3)', w: '24in', h: '36in' },
  A3: { name: 'A3 (ISO, 297×420 mm)', w: '297mm', h: '420mm' },
  sq8: { name: 'Square 8×8 in', w: '8in', h: '8in' },
};
export const paperOf = (k) => PAPERS[k] || PAPERS.letter;

// ---------- page decorations (pure CSS / inline SVG, drawn in the page margin or softly behind content) ----------
export const DECOR = {
  none: 'None',
  frame: 'Thin double frame',
  corners: 'Corner flourishes',
  botanical: 'Botanical leaves',
  arch: 'Arch frame',
  bands: 'Top & bottom bands',
  dotted: 'Dotted rounded border',
  scallop: 'Scalloped edges',
  confetti: 'Confetti dots',
  stars: 'Little stars',
  grid: 'Soft grid paper',
};
const svgUrl = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const corner = (c, rot) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="rotate(${rot} 50 50)" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"><path d="M8 92 V30 Q8 8 30 8 H92"/><path d="M16 92 V36 Q16 16 36 16 H92" stroke-width=".8"/><path d="M22 40 Q30 30 40 32 Q32 38 22 40Z M40 22 Q30 30 32 40 Q38 32 40 22Z" fill="${c}" stroke="none"/><circle cx="26" cy="26" r="2.4" fill="${c}" stroke="none"/></g></svg>`;
// L-shaped leafy vine that hugs two page edges and stays inside the margin (never over the content).
const sprig = (c, rot) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g transform="rotate(${rot} 50 50)" fill="${c}"><path d="M6 94Q40 90 80 93M6 94Q10 60 7 20" fill="none" stroke="${c}" stroke-width="1.1"/>${[[17, 91, -25], [26, 95, 25], [36, 90.5, -25], [45, 94.5, 25], [55, 90.5, -25], [64, 94, 25], [73, 91, -25], [11, 83, -62], [4, 73, 62], [11, 63, -62], [4, 53, 62], [10, 43, -62], [4, 33, 62]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="5.6" ry="2.4" transform="rotate(${r} ${x} ${y})" opacity=".85"/>`).join('')}<circle cx="6" cy="94" r="2.6"/><circle cx="10.5" cy="90" r="1.6"/><circle cx="2.5" cy="89.5" r="1.4"/></g></svg>`;
export function decorCss(id, p) {
  const a = p.accent, s = p.soft;
  const layer = (img, pos, size, rep = 'no-repeat') => ({ img, pos, size, rep });
  const L = {
    frame: [layer(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><rect x="2.6%" y="2%" width="94.8%" height="96%" fill="none" stroke="${a}" stroke-width="2"/><rect x="3.6%" y="2.8%" width="92.8%" height="94.4%" fill="none" stroke="${a}" stroke-width=".8"/></svg>`), '0 0', '100% 100%')],
    corners: ['left top', 'right top', 'right bottom', 'left bottom'].map((pos, i) => layer(svgUrl(corner(a, i * 90)), pos, '1.15in 1.15in')),
    botanical: [layer(svgUrl(sprig(a, 0)), 'left bottom', '1.9in 1.9in'), layer(svgUrl(sprig(a, 180)), 'right top', '1.9in 1.9in')],
    arch: [layer(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M5 98 V28 A45 26 0 0 1 95 28 V98 Z" fill="none" stroke="${a}" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="M6.6 96.8 V28.4 A43.4 24.6 0 0 1 93.4 28.4 V96.8 Z" fill="none" stroke="${a}" stroke-width=".7" vector-effect="non-scaling-stroke"/></svg>`), '0 0', '100% 100%')],
    bands: [layer(`linear-gradient(${s},${s})`, 'left top', '100% .32in'), layer(`linear-gradient(${s},${s})`, 'left bottom', '100% .32in'), layer(`linear-gradient(${a},${a})`, 'left .32in', '100% 2px'), layer(`linear-gradient(${a},${a})`, 'left calc(100% - .32in)', '100% 2px')],
    dotted: [layer(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%"><rect x="3%" y="2.3%" width="94%" height="95.4%" rx="18" fill="none" stroke="${a}" stroke-width="2.4" stroke-dasharray="0.1 8" stroke-linecap="round"/></svg>`), '0 0', '100% 100%')],
    scallop: [layer(`radial-gradient(circle at 50% 0,${s} 9px,${a} 9px,${a} 10.5px,transparent 11px)`, 'left top', '22px 14px', 'repeat-x'), layer(`radial-gradient(circle at 50% 100%,${s} 9px,${a} 9px,${a} 10.5px,transparent 11px)`, 'left bottom', '22px 14px', 'repeat-x')],
    confetti: [layer(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${[[18, 22, a], [160, 30, s], [90, 70, a], [40, 120, s], [175, 140, a], [120, 180, s], [70, 175, a], [130, 100, s]].map(([x, y, c], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 4 : 2.6}" fill="${c}" opacity=".32"/>`).join('')}</svg>`), '0 0', '2.2in 2.2in', 'repeat')],
    stars: [layer(svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="${a}" opacity=".28">${[[30, 30, 7], [150, 50, 5], [90, 120, 6], [170, 170, 4], [40, 160, 5]].map(([x, y, r]) => `<path d="M${x} ${y - r * 2}C${x + r * 0.3} ${y - r * 0.3} ${x + r * 0.3} ${y - r * 0.3} ${x + r * 2} ${y}C${x + r * 0.3} ${y + r * 0.3} ${x + r * 0.3} ${y + r * 0.3} ${x} ${y + r * 2}C${x - r * 0.3} ${y + r * 0.3} ${x - r * 0.3} ${y + r * 0.3} ${x - r * 2} ${y}C${x - r * 0.3} ${y - r * 0.3} ${x - r * 0.3} ${y - r * 0.3} ${x} ${y - r * 2}Z"/>`).join('')}</svg>`), '0 0', '2.4in 2.4in', 'repeat')],
    grid: [layer(`linear-gradient(${s} 1px,transparent 1px)`, '0 0', '.25in .25in', 'repeat'), layer(`linear-gradient(90deg,${s} 1px,transparent 1px)`, '0 0', '.25in .25in', 'repeat')],
  }[id];
  if (!L) return '';
  return `.sheet:not(.flush){background-image:${L.map((l) => l.img).join(',')};background-position:${L.map((l) => l.pos).join(',')};background-size:${L.map((l) => l.size).join(',')};background-repeat:${L.map((l) => l.rep).join(',')}}`;
}

// The theme part of the document CSS (colors, fonts, page size, decoration). The editor re-applies it live.
export function themeCss(o) {
  const p = PALETTES[o.palette] || PALETTES.sage;
  const P = paperOf(o.paper);
  return `@page{size:${P.w} ${P.h};margin:0}
    :root{--ink:${p.ink};--acc:${p.accent};--soft:${p.soft};--bg:${p.bg};--line:${p.ink}66;--head:'${o.head}';--body:'${o.body}'}
    body{font-family:'${o.body}',sans-serif;color:${p.ink}}
    .sheet{width:${P.w};height:${P.h};background-color:${p.bg}}
    .h{font-family:'${o.head}',serif;color:${p.accent}}
    .foot{color:${p.ink}99} .line{border-bottom-color:${p.ink}66} .rule{background:${p.accent}} .box{border-color:${p.accent}} .soft{background:${p.soft}} .small{color:${p.ink}b3}
    ${decorCss(o.decor, p)}`;
}

// ---------- shared document builder ----------
// Wraps already-built <section class="sheet"> markup in the full print/preview document.
export function docShell({ bodyHtml, o, preview }) {
  const p = PALETTES[o.palette] || PALETTES.sage;
  const css = `
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    html,body{margin:0;background:${preview ? '#e8e6e2' : '#fff'}}
    body{font-synthesis-weight:none}
    .ruled{flex:1;min-height:.3in;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(.3in - 1px),var(--line) calc(.3in - 1px),var(--line) .3in)}
    .chk{display:inline-block;width:.14in;height:.14in;border:1.3px solid var(--ink);border-radius:3px;flex:none}
    .circ{display:inline-block;width:.2in;height:.2in;border:1.3px solid var(--ink);border-radius:50%}
    .cellb{border:1.2px solid var(--ink)}
    .flush{padding:0 !important}
    .ed-obj{position:absolute;box-sizing:border-box}
    ${preview ? `body{zoom:${o.zoom || 0.62};padding:14px 0}` : ''}
    .sheet{padding:.55in;position:relative;overflow:hidden;background-color:${p.bg};
      break-after:page;page-break-after:always;${preview ? 'margin:0 auto 18px;box-shadow:0 2px 14px #0003' : ''}}
    .sheet:last-child{break-after:auto;page-break-after:auto}
    .h{margin:0;font-weight:700}
    .foot{position:absolute;left:0;right:0;bottom:.36in;text-align:center;font-size:9px;letter-spacing:.04em}
    .line{border-bottom:1.2px solid;height:.26in}
    .rule{height:2px;width:1.2in;margin:.1in auto}
    .box{border:1.6px solid;border-radius:6px}
    .small{font-size:10px}
    .cq{container-type:size;width:100%;height:100%;position:relative}
  `;
  const fonts = [o.head, o.body, ...(o.extraFonts || [])].filter((f) => FONTS[f]);
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(o.title || 'Printable')}</title>
    <link rel="stylesheet" href="${gfont(fonts)}"><style>${css}</style><style id="theme">${themeCss(o)}</style></head><body>${bodyHtml}</body></html>`;
}
export function pagesToBody(pages, o) {
  const foot = [o.shop && `© ${esc(o.shop)}`, o.license && esc(o.license)].filter(Boolean).join(' · ');
  return pages
    .map((pg) => {
      const q = typeof pg === 'string' ? { html: pg } : pg;
      return `<section class="sheet ${q.flush ? 'flush' : ''}">${q.html}${foot && !q.flush ? `<div class="foot">${foot}</div>` : ''}</section>`;
    })
    .join('');
}
export function sheetDoc({ pages, o, preview }) {
  return docShell({ bodyHtml: pagesToBody(pages, o), o, preview });
}
export const PREVIEW_ZOOM = 0.62;
export const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
export const lines = (n) => Array.from({ length: n }, () => '<div class="line"></div>').join('');
export const list = (s) => String(s || '').split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);


// ---------- layout helpers shared by all products ----------
export const col = (inner, extra = '') => `<div style="height:100%;display:flex;flex-direction:column;gap:.12in;${extra}">${inner}</div>`;
export const head = (t, sub) => `<div style="text-align:center"><h1 class="h" style="font-size:30px;line-height:1.1">${esc(t)}</h1>${sub ? `<div class="small" style="margin-top:3px">${sub}</div>` : ''}</div>`;
export const sec = (title, inner, flex = 1, extra = '') => `<div class="box" style="flex:${flex};padding:.08in .14in .1in;display:flex;flex-direction:column;min-height:0;${extra}"><div class="h" style="font-size:13px;margin-bottom:3px">${esc(title)}</div>${inner}</div>`;
export const ruled = '<div class="ruled"></div>';
export const todo = (n) => Array.from({ length: n }, () => '<div style="display:flex;gap:7px;align-items:center;flex:1;max-height:.36in;border-bottom:1px solid var(--line)"><span class="chk"></span></div>').join('');
export const numbered = (n) => Array.from({ length: n }, (_, i) => `<div style="display:flex;gap:7px;align-items:end;flex:1;max-height:.38in;border-bottom:1px solid var(--line);font-size:11px"><b class="h" style="font-size:13px">${i + 1}</b></div>`).join('');
export const row = (inner, extra = '') => `<div style="display:flex;gap:.12in;${extra}">${inner}</div>`;
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Generic table. cols: header strings; rows: array of arrays (strings, already escaped) or a number of empty rows.
export function table(cols, rows, { rowH = '.3in', widths = [], fs = 10 } = {}) {
  const body = (typeof rows === 'number' ? Array.from({ length: rows }, () => cols.map(() => '')) : rows)
    .map((r) => `<tr>${cols.map((_, i) => `<td class="cellb" style="height:${rowH};padding:0 5px;font-size:${fs}px">${r[i] ?? ''}</td>`).join('')}</tr>`)
    .join('');
  return `<table style="width:100%;border-collapse:collapse;table-layout:fixed"><colgroup>${cols.map((_, i) => `<col${widths[i] ? ` style="width:${widths[i]}"` : ''}>`).join('')}</colgroup>
    <thead><tr>${cols.map((c) => `<th class="cellb soft" style="padding:4px 3px;font-size:${fs}px;font-family:inherit">${c}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>`;
}
