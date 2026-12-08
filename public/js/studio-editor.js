import { esc } from './ui.js';
import { FONTS, PALETTES, gfont, fontOptions, themeCss, PREVIEW_ZOOM } from './studio-core.js';
import { ICONS, SHAPES, DIVIDERS, TEXTS, COMBOS, BACKGROUNDS, NEUTRALS } from './studio-elements.js';
import { exportPages } from './studio-export.js';

/*
 * Canva-style editor for the Design Studio. It works directly on the generated HTML inside the
 * preview iframe: a left panel to add elements / text / uploads / backgrounds and manage pages and
 * layers, a context toolbar to restyle the selection, drag / resize / rotate with snap guides,
 * keyboard shortcuts, undo / redo. Nothing is sent anywhere; no AI is involved.
 */

const EDIT_CSS = `
  [contenteditable]{outline:none;cursor:text}
  [contenteditable]:hover{outline:1px dashed #7c5cff88;outline-offset:1px}
  .ed-sel{outline:2px solid #7c5cff !important;outline-offset:2px}
  .ed-obj{position:absolute;box-sizing:border-box}
  .ed-obj:not([data-t=text]){cursor:move}
  .ed-obj[data-t=text]:not(:focus){cursor:move}
  .ed-obj[data-lock]{cursor:default !important}
  .ed-obj > svg{display:block;width:100%;height:100%;pointer-events:none}
  .ed-ui{position:absolute;z-index:99999;user-select:none}
  .ed-move{left:-11px;top:-11px;width:18px;height:18px;border-radius:50%;background:#7c5cff;cursor:move;border:2px solid #fff}
  .ed-resize{right:-11px;bottom:-11px;width:18px;height:18px;border-radius:5px;background:#fff;border:2px solid #7c5cff;cursor:nwse-resize}
  .ed-rotate{left:50%;top:-34px;width:20px;height:20px;margin-left:-10px;border-radius:50%;background:#fff;border:2px solid #7c5cff;cursor:grab}
  .ed-rotate::after{content:'↻';position:absolute;inset:0;font:700 12px/16px sans-serif;text-align:center;color:#7c5cff}
  .ed-guide{position:absolute;background:#ff3d8b;z-index:99998;pointer-events:none}
  img{user-select:none;-webkit-user-drag:none}
`;

const PANEL_CSS = `
  .ed-shell{display:flex;gap:10px;align-items:flex-start}
  .ed-side{width:280px;flex:none;border:1px solid var(--border);border-radius:12px;background:var(--surface);display:flex;flex-direction:column;height:78vh;overflow:hidden}
  .ed-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;padding:6px;border-bottom:1px solid var(--border);background:var(--surface-2)}
  .ed-tab{font:600 11.5px/1.2 inherit;padding:7px 2px;border-radius:8px;border:0;background:transparent;cursor:pointer;color:var(--text-2);white-space:nowrap}
  .ed-tab.on{background:var(--accent-soft);color:var(--accent-ink)}
  .ed-pane{padding:10px;overflow:auto;flex:1}
  .ed-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
  .ed-grid.g3{grid-template-columns:repeat(3,1fr)}
  .ed-tile{aspect-ratio:1;border:1px solid var(--border);border-radius:9px;background:var(--surface-2);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:9px;color:var(--acc);position:relative;overflow:hidden}
  .ed-tile:hover{border-color:var(--accent);background:#fff;box-shadow:var(--shadow)}
  .ed-tile svg{width:100%;height:100%}
  .ed-tile .lbl{position:absolute;left:0;right:0;bottom:2px;font-size:9px;color:var(--text-2);text-align:center}
  .ed-h{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:12px 0 6px}
  .ed-h:first-child{margin-top:0}
  .ed-txt{display:block;width:100%;text-align:center;border:1px solid var(--border);border-radius:9px;background:var(--surface-2);padding:9px 10px;margin-bottom:6px;cursor:pointer;color:var(--ink);line-height:1.15}
  .ed-txt:hover{border-color:var(--accent);background:#fff}
  .ed-sws{display:flex;flex-wrap:wrap;gap:6px}
  .ed-sws .ed-sw{width:26px;height:26px}
  .ed-list{display:flex;flex-direction:column;gap:4px}
  .ed-li{display:flex;align-items:center;gap:4px;border:1px solid var(--border);border-radius:8px;padding:5px 6px;font-size:12px;background:var(--surface-2)}
  .ed-li.on{border-color:var(--accent);background:var(--accent-soft)}
  .ed-li .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
  .ed-li button{border:0;background:transparent;cursor:pointer;padding:2px 4px;border-radius:5px;font-size:12px}
  .ed-li button:hover{background:#0001}
  .ed-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:6px}
  .ed-sep{width:1px;height:22px;background:var(--border)}
  .ed-row input[type=color]{width:30px;height:28px;padding:0;border:1px solid var(--border);border-radius:6px;background:none;vertical-align:middle;cursor:pointer}
  .ed-row .input{width:auto;padding:4px 6px;display:inline-block}
  .ed-sw{display:inline-block;width:20px;height:20px;border-radius:50%;border:1px solid #0003;cursor:pointer;flex:none}
  .ed-ups img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:8px;border:1px solid var(--border);cursor:pointer}
  .ed-frame-wrap{flex:1;min-width:0}
  .ed-mini{font-size:11px;color:var(--muted);margin:6px 0 0;line-height:1.4}
`;

const hex = (rgb) => {
  const m = String(rgb).match(/\d+(\.\d+)?/g);
  if (!m || m.length < 3 || (m.length > 3 && Number(m[3]) === 0)) return null;
  return '#' + m.slice(0, 3).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('');
};
const px = (v) => parseFloat(v) || 0;
const IN = 96;

let parentFontsLoaded = false;
function loadParentAssets() {
  if (!document.getElementById('ed-panel-css')) {
    const s = document.createElement('style');
    s.id = 'ed-panel-css';
    s.textContent = PANEL_CSS;
    document.head.appendChild(s);
  }
  if (!parentFontsLoaded) {
    parentFontsLoaded = true;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = gfont(Object.keys(FONTS));
    document.head.appendChild(l);
  }
}

export function createEditor({ frame, bar, side, getState, notify, getName }) {
  let on = false;
  let sel = null;
  let sheet = null;
  let lastRange = null;
  let undo = [];
  let redo = [];
  let zoom = PREVIEW_ZOOM;
  let timer = null;
  let clip = null;
  let snapOn = true;
  let tab = 'elements';
  let dragEnd = 0; // time a drag / resize / rotate ended — the click that follows must not change the selection
  const uploads = [];
  const fonts = new Set();
  const doc = () => frame.contentDocument;
  const win = () => frame.contentWindow;
  const cs = (el) => win().getComputedStyle(el);

  // ---------- history ----------
  const cleanClone = (forExport, keepMeta) => {
    const c = doc().body.cloneNode(true);
    c.querySelectorAll('.ed-ui').forEach((n) => n.remove());
    c.querySelectorAll('.ed-sel').forEach((n) => { n.classList.remove('ed-sel'); if (!n.getAttribute('class')) n.removeAttribute('class'); });
    if (forExport) {
      c.querySelectorAll('[contenteditable]').forEach((n) => { n.removeAttribute('contenteditable'); n.removeAttribute('spellcheck'); });
      if (!keepMeta) c.querySelectorAll('[data-t],[data-lock]').forEach((n) => { n.removeAttribute('data-t'); n.removeAttribute('data-lock'); });
    }
    return c;
  };
  const snap = () => {
    const h = cleanClone(false).innerHTML;
    if (h !== undo[undo.length - 1]) {
      undo.push(h);
      if (undo.length > 80) undo.shift();
      redo = [];
    }
    syncBar();
    if (tab === 'pages' || tab === 'layers') refreshSide();
  };
  const restore = (h) => {
    clearSel();
    doc().body.innerHTML = h;
    sheet = null;
    markEditable();
    syncBar();
    refreshSide();
  };
  const doUndo = () => { if (undo.length > 1) { redo.push(undo.pop()); restore(undo[undo.length - 1]); } };
  const doRedo = () => { if (redo.length) { const h = redo.pop(); undo.push(h); restore(h); } };

  // ---------- selection ----------
  const NO_HANDLE = new Set(['TR', 'TD', 'TH', 'TABLE', 'TBODY', 'THEAD', 'COL', 'COLGROUP', 'SECTION', 'BODY', 'HTML', 'IMG', 'SPAN', 'B', 'I', 'U', 'BR', 'svg', 'path']);
  const canHandle = (el) => !NO_HANDLE.has(el.tagName) && !el.classList.contains('sheet');
  const isObj = (el) => el?.classList?.contains('ed-obj');
  const removeUi = () => doc().querySelectorAll('.ed-ui').forEach((n) => n.remove());
  function clearSel() {
    if (sel) sel.classList.remove('ed-sel');
    removeUi();
    sel = null;
  }
  function select(el) {
    clearSel();
    sel = el || null;
    if (sel) {
      sheet = sel.closest('.sheet') || sheet;
      sel.classList.add('ed-sel');
      if ((isObj(sel) || canHandle(sel)) && !sel.dataset.lock) {
        if (!isObj(sel) && cs(sel).position === 'static') sel.style.position = 'relative';
        for (const c of isObj(sel) ? ['ed-move', 'ed-resize', 'ed-rotate'] : ['ed-move', 'ed-resize']) {
          const u = doc().createElement('div');
          u.className = `ed-ui ${c}`;
          u.setAttribute('contenteditable', 'false');
          sel.appendChild(u);
        }
      }
    }
    syncBar();
    if (tab === 'layers' || tab === 'pages') refreshSide();
  }
  const typing = () => {
    const a = doc().activeElement;
    return Boolean(a && a.isContentEditable && a !== doc().body);
  };

  // ---------- transforms ----------
  const setTransform = (el) => {
    const r = Number(el.dataset.rot || 0);
    const f = el.dataset.flip === '1';
    el.style.transform = [r ? `rotate(${r}deg)` : '', f ? 'scaleX(-1)' : ''].filter(Boolean).join(' ');
  };

  // ---------- helpers ----------
  const ensureFont = (name) => {
    if (!FONTS[name] || fonts.has(name)) return;
    fonts.add(name);
    const l = doc().createElement('link');
    l.rel = 'stylesheet';
    l.href = gfont([name]);
    doc().head.appendChild(l);
  };
  const rangeText = () => {
    const s = doc().getSelection();
    return s && s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
  };
  // Run an execCommand on the saved text selection (the toolbar steals focus from the iframe).
  function onText(fn) {
    if (!lastRange || lastRange.collapsed || !doc().contains(lastRange.startContainer)) return false;
    if (sel && !sel.contains(lastRange.commonAncestorContainer) && !lastRange.commonAncestorContainer.contains?.(sel)) return false;
    const s = doc().getSelection();
    s.removeAllRanges();
    s.addRange(lastRange);
    doc().execCommand('styleWithCSS', false, true);
    fn();
    return true;
  }
  const sheets = () => [...doc().querySelectorAll('.sheet')];
  const sheetOf = () => (sheet && doc().contains(sheet) ? sheet : null) || visibleSheet() || sheets()[0];
  function visibleSheet() {
    const vh = win().innerHeight;
    let best = null, bestA = 0;
    for (const s of sheets()) {
      const r = s.getBoundingClientRect();
      const a = Math.min(r.bottom, vh) - Math.max(r.top, 0);
      if (a > bestA) { bestA = a; best = s; }
    }
    return best;
  }
  const place = (obj, dy = 0) => {
    const sh = sheetOf();
    if (!sh) return null;
    obj.style.zIndex = String(nextZ(sh));
    sh.appendChild(obj);
    const W = px(cs(sh).width), H = px(cs(sh).height);
    const w = px(cs(obj).width), h = px(cs(obj).height);
    obj.style.left = `${Math.round((W - w) / 2)}px`;
    obj.style.top = `${Math.round(Math.max(0, H * 0.38 - h / 2 + dy))}px`;
    // stop typing in whatever text was focused before, so Delete / arrows act on the new item
    const a = doc().activeElement;
    if (a && a !== doc().body) a.blur?.();
    return obj;
  };
  const nextZ = (sh) => Math.max(10, ...[...sh.querySelectorAll(':scope > .ed-obj')].map((o) => Number(o.style.zIndex) || 10)) + 1;
  const newObj = (type, style, inner = '') => {
    const o = doc().createElement('div');
    o.className = 'ed-obj';
    o.dataset.t = type;
    o.setAttribute('style', style);
    o.innerHTML = inner;
    if (type === 'text') { o.setAttribute('contenteditable', 'true'); o.setAttribute('spellcheck', 'false'); }
    return o;
  };
  const textCss = (s) => {
    const fam = s.font === 'head' ? 'var(--head),serif' : s.font === 'body' ? 'var(--body),sans-serif' : `'${s.font}'`;
    if (FONTS[s.font]) ensureFont(s.font);
    return `width:${s.width || 4.2}in;font-family:${fam};font-size:${s.size}px;${s.weight ? `font-weight:${s.weight};` : ''}${s.italic ? 'font-style:italic;' : ''}${s.spacing ? `letter-spacing:${s.spacing};` : ''}${s.upper ? 'text-transform:uppercase;' : ''}color:${s.color || 'var(--ink)'};text-align:center;line-height:1.2`;
  };

  // ---------- add things ----------
  function addText(id) {
    const t = TEXTS.find((x) => x[0] === id) || TEXTS[0];
    const o = place(newObj('text', textCss(t[2]), esc(t[3])));
    if (o) { select(o); snap(); }
  }
  function addCombo(id) {
    const c = COMBOS.find((x) => x[0] === id);
    if (!c) return;
    let last = null;
    c[2].forEach((part) => { last = place(newObj('text', textCss({ width: 5, ...part.s }), esc(part.html)), part.y * IN - 40) || last; });
    if (last) { select(last); snap(); }
  }
  function addIcon(id) {
    const all = [...ICONS, ...DIVIDERS];
    const it = all.find((x) => x[0] === id);
    if (!it) return;
    const [w, h] = it[3] || [1.2, 1.2];
    const o = place(newObj('icon', `width:${w}in;height:${h}in;color:var(--acc)`, it[2]));
    if (o) { o.dataset.ar = String(h / w); select(o); snap(); }
  }
  function addShape(id) {
    const s = SHAPES.find((x) => x[0] === id);
    if (!s) return;
    const o = place(newObj(s[3] ? 'line' : 'shape', s[2] + (s[3] ? ';padding:6px 0;background-clip:content-box' : '')));
    if (o) { select(o); snap(); }
  }
  function addImage(src) {
    const probe = new Image();
    probe.onload = () => {
      const ar = probe.naturalHeight / probe.naturalWidth || 1;
      const w = ar > 1 ? 2.4 / ar : 2.4;
      const o = place(newObj('image', `width:${w.toFixed(2)}in;height:${(w * ar).toFixed(2)}in`, `<img src="${src}" alt="" style="width:100%;height:100%;object-fit:cover;pointer-events:none;border-radius:inherit">`));
      if (o) { o.dataset.ar = String(ar); select(o); snap(); }
    };
    probe.src = src;
  }
  const readImage = (file, max, cb) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|svg\+xml|gif)$/.test(file.type)) { notify('Use a PNG, JPG, WebP or SVG image'); return; }
    if (file.size > max * 1024 * 1024) { notify(`Image is over ${max} MB — use a smaller file`); return; }
    const r = new FileReader();
    r.onload = () => cb(r.result);
    r.readAsDataURL(file);
  };
  function pageStyle(style, all) {
    const list = all ? sheets() : [sheetOf()].filter(Boolean);
    list.forEach((sh) => {
      // explicit position / repeat so a page decoration's background settings can't distort the pattern
      sh.style.backgroundImage = '';
      sh.style.backgroundColor = '';
      sh.style.backgroundSize = 'auto';
      sh.style.backgroundPosition = '0 0';
      sh.style.backgroundRepeat = 'repeat';
      style.split(';').filter(Boolean).forEach((decl) => {
        const i = decl.indexOf(':');
        sh.style.setProperty(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
      });
    });
    snap();
  }
  function pageImage(src, all) {
    (all ? sheets() : [sheetOf()].filter(Boolean)).forEach((sh) => {
      sh.style.backgroundImage = `url("${src}")`;
      sh.style.backgroundSize = 'cover';
      sh.style.backgroundPosition = 'center';
      sh.style.backgroundRepeat = 'no-repeat';
    });
    snap();
  }

  // ---------- page operations ----------
  const strip = (n) => { n.querySelectorAll('.ed-ui').forEach((x) => x.remove()); n.classList.remove('ed-sel'); n.querySelectorAll('.ed-sel').forEach((x) => x.classList.remove('ed-sel')); };
  function dupPage(sh = sheetOf()) {
    if (!sh) return;
    clearSel();
    const c = sh.cloneNode(true);
    strip(c);
    sh.after(c);
    sheet = c;
    snap();
    c.scrollIntoView({ block: 'center' });
  }
  function delPage(sh = sheetOf()) {
    if (!sh || sheets().length < 2) { notify('A design needs at least one page'); return; }
    clearSel();
    const next = sh.nextElementSibling?.classList.contains('sheet') ? sh.nextElementSibling : sh.previousElementSibling;
    sh.remove();
    sheet = next;
    snap();
  }
  function blankPage() {
    const sh = sheetOf();
    clearSel();
    const n = doc().createElement('section');
    n.className = 'sheet';
    if (sh) sh.after(n); else doc().body.appendChild(n);
    sheet = n;
    snap();
    n.scrollIntoView({ block: 'center' });
  }
  function movePage(sh, dir) {
    const other = dir < 0 ? sh.previousElementSibling : sh.nextElementSibling;
    if (!other?.classList.contains('sheet')) return;
    clearSel();
    if (dir < 0) other.before(sh); else other.after(sh);
    sheet = sh;
    snap();
    sh.scrollIntoView({ block: 'center' });
  }
  function copyCard() {
    const card = sel?.closest?.('.st-card') || sheetOf()?.querySelector('.st-card');
    if (!card) { notify('Click inside a card first'); return; }
    clearSel();
    const html = card.innerHTML;
    doc().querySelectorAll('.st-card').forEach((c) => { if (c !== card) c.innerHTML = html; });
    markEditable();
    snap();
    notify('Copied to every card');
  }

  // ---------- element operations ----------
  function delSel() {
    if (!sel) return;
    if (sel.dataset.lock) { notify('Unlock it first (🔒)'); return; }
    const s = sel;
    clearSel();
    s.remove();
    snap();
  }
  function dupSel() {
    if (!sel) return;
    const c = sel.cloneNode(true);
    strip(c);
    delete c.dataset.lock;
    if (isObj(c)) { c.style.left = `${px(cs(sel).left) + 18}px`; c.style.top = `${px(cs(sel).top) + 18}px`; c.style.zIndex = String(nextZ(sel.parentElement)); }
    sel.after(c);
    select(c);
    snap();
  }
  function copySel() {
    if (!sel || !isObj(sel)) return false;
    const c = sel.cloneNode(true);
    strip(c);
    clip = c.outerHTML;
    notify('Copied — press Ctrl+V to paste (also on another page)');
    return true;
  }
  function paste() {
    if (!clip) return false;
    const sh = sheetOf();
    if (!sh) return false;
    const t = doc().createElement('div');
    t.innerHTML = clip;
    const o = t.firstElementChild;
    if (!o) return false;
    o.style.left = `${px(o.style.left) + 18}px`;
    o.style.top = `${px(o.style.top) + 18}px`;
    o.style.zIndex = String(nextZ(sh));
    sh.appendChild(o);
    clip = o.outerHTML;
    if (o.dataset.t === 'text') o.setAttribute('contenteditable', 'true');
    select(o);
    snap();
    return true;
  }
  function setStyle(prop, val) { if (sel) { sel.style[prop] = val; snap(); } }
  function alignPage(where) {
    if (!sel || !isObj(sel)) { notify('Align works on added items (text, shapes, icons, images)'); return; }
    const sh = sel.parentElement;
    const W = px(cs(sh).width), H = px(cs(sh).height), w = px(cs(sel).width), h = px(cs(sel).height);
    const M = 0.4 * IN;
    const pos = { left: [M, null], hcenter: [(W - w) / 2, null], right: [W - M - w, null], top: [null, M], vcenter: [null, (H - h) / 2], bottom: [null, H - M - h] }[where];
    if (pos[0] != null) sel.style.left = `${Math.round(pos[0])}px`;
    if (pos[1] != null) sel.style.top = `${Math.round(pos[1])}px`;
    snap();
  }
  function layer(dir) {
    if (!sel || !isObj(sel)) return;
    const sibs = [...sel.parentElement.querySelectorAll(':scope > .ed-obj')].filter((o) => o !== sel).map((o) => Number(o.style.zIndex) || 10);
    const z = dir > 0 ? Math.max(10, ...sibs) + 1 : Math.max(1, Math.min(10, ...sibs) - 1);
    setStyle('zIndex', String(z));
  }
  function toggleLock(el = sel) {
    if (!el || !isObj(el)) return;
    if (el.dataset.lock) delete el.dataset.lock; else el.dataset.lock = '1';
    if (el === sel) select(el);
    snap();
  }

  // ---------- toolbar ----------
  const IC = { left: '⇤', hcenter: '↔', right: '⇥', top: '⤒', vcenter: '↕', bottom: '⤓' };
  bar.innerHTML = `
    <div class="ed-row">
      <button class="btn secondary sm" data-c="undo" title="Undo (Ctrl+Z)">↶ Undo</button><button class="btn secondary sm" data-c="redo" title="Redo (Ctrl+Y)">↷ Redo</button>
      <span class="ed-sep"></span>
      <label class="small">Zoom <select class="input" data-c="zoom"><option value="0.2">20%</option><option value="0.3">30%</option><option value="0.4">40%</option><option value="0.5">50%</option><option value="0.62">62%</option><option value="0.8">80%</option><option value="1">100%</option><option value="1.25">125%</option></select></label>
      <label class="small" title="Snap to page centre and margins while dragging"><input type="checkbox" data-c="snap" checked> Snap guides</label>
      <span class="ed-sep"></span>
      <button class="btn secondary sm" data-c="png" title="Download the current page as a 300 DPI PNG">⬇ This page PNG</button>
      <span class="spacer"></span>
      <span class="muted small" id="ed-selname"></span>
    </div>
    <div class="ed-row" id="ed-sel-row">
      <select class="input" data-c="font" style="max-width:160px">${fontOptions('')}</select>
      <button class="btn secondary sm" data-c="sizeminus" title="Smaller">A−</button><input class="input" data-c="size" type="number" min="4" max="600" style="width:62px"><button class="btn secondary sm" data-c="sizeplus" title="Bigger">A+</button>
      <label class="small" title="Text / icon colour">A <input type="color" data-c="color"></label>
      <span id="ed-sw" style="display:inline-flex;gap:3px"></span>
      <button class="btn secondary sm" data-c="bold" title="Bold"><b>B</b></button><button class="btn secondary sm" data-c="italic" title="Italic"><i>I</i></button><button class="btn secondary sm" data-c="underline" title="Underline"><u>U</u></button><button class="btn secondary sm" data-c="upper" title="UPPERCASE on/off">Aa</button>
      <button class="btn secondary sm" data-c="aleft" title="Align text left">⯇</button><button class="btn secondary sm" data-c="acenter" title="Centre text">≡</button><button class="btn secondary sm" data-c="aright" title="Align text right">⯈</button>
      <label class="small" title="Letter spacing">↔ <input class="input" data-c="spacing" type="number" min="-10" max="100" step="1" style="width:54px"></label>
      <label class="small" title="Line height">↕ <select class="input" data-c="lh"><option value="">–</option><option>1</option><option>1.15</option><option>1.3</option><option>1.5</option><option>1.8</option><option>2</option></select></label>
      <span class="ed-sep"></span>
      <label class="small" title="Fill colour">Fill <input type="color" data-c="fill"></label><button class="btn secondary sm" data-c="nofill" title="No fill">⌀</button>
      <label class="small" title="Border colour">Border <input type="color" data-c="border"></label>
      <select class="input" data-c="bw" title="Border width"><option value="">w</option><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="5">5</option><option value="8">8</option></select>
      <select class="input" data-c="bs" title="Border style"><option value="solid">solid</option><option value="dashed">dashed</option><option value="dotted">dotted</option><option value="double">double</option></select>
      <label class="small" title="Corner radius">◜ <input class="input" data-c="radius" type="number" min="0" max="400" style="width:54px"></label>
      <span class="ed-sep"></span>
      <label class="small" title="Transparency">◐ <input type="range" data-c="opacity" min="10" max="100" style="width:70px;vertical-align:middle"></label>
      <label class="small" title="Rotate (degrees)">↻ <input class="input" data-c="rot" type="number" min="-180" max="180" style="width:56px"></label>
      <button class="btn secondary sm" data-c="shadow" title="Soft shadow on/off">☁ Shadow</button>
      <button class="btn secondary sm" data-c="flip" title="Flip horizontally">⇋ Flip</button>
      <span class="ed-sep"></span>
      ${Object.entries(IC).map(([k, v]) => `<button class="btn secondary sm" data-c="al-${k}" title="Align to page: ${k}">${v}</button>`).join('')}
      <span class="ed-sep"></span>
      <button class="btn secondary sm" data-c="dup" title="Duplicate (Ctrl+D)">⧉</button><button class="btn secondary sm" data-c="front" title="Bring forward">▲</button><button class="btn secondary sm" data-c="back" title="Send backward">▼</button>
      <button class="btn secondary sm" data-c="lock" title="Lock / unlock position">🔒</button><button class="btn secondary sm" data-c="resetmove" title="Put a moved template element back in place">↺</button><button class="btn secondary sm" data-c="del" title="Delete (Del)">🗑</button>
    </div>
    <p class="muted small" style="margin:2px 0 0">Click once to select · click again to type · drag to move · ● move ■ resize ↻ rotate · Arrow keys nudge · Ctrl+C / Ctrl+V / Ctrl+D · select part of a text to style just that part.</p>`;

  bar.addEventListener('mousedown', (e) => {
    // keep the text selection inside the iframe when clicking buttons
    if (e.target.closest('button')) e.preventDefault();
  });
  const act = (c, v, target) => {
    const d = doc();
    if (c.startsWith('al-')) return alignPage(c.slice(3));
    switch (c) {
      case 'undo': doUndo(); break;
      case 'redo': doRedo(); break;
      case 'zoom': zoom = Number(v) || 0.62; d.body.style.zoom = zoom; break;
      case 'snap': snapOn = target.checked; break;
      case 'png': exportCurrent(); break;
      case 'dup': dupSel(); break;
      case 'del': delSel(); break;
      case 'front': layer(1); break;
      case 'back': layer(-1); break;
      case 'lock': toggleLock(); break;
      case 'nofill': setStyle('background', 'transparent'); break;
      case 'aleft': case 'acenter': case 'aright': setStyle('textAlign', c.slice(1)); break;
      case 'sizeplus': case 'sizeminus': if (sel) setStyle('fontSize', `${Math.max(4, Math.round(px(cs(sel).fontSize)) + (c === 'sizeplus' ? 2 : -2))}px`); break;
      case 'size': if (sel && Number(v) > 0) setStyle('fontSize', `${Number(v)}px`); break;
      case 'spacing': if (sel) setStyle('letterSpacing', `${(Number(v) || 0) / 100}em`); break;
      case 'lh': if (sel && v) setStyle('lineHeight', v); break;
      case 'upper': if (sel) setStyle('textTransform', cs(sel).textTransform === 'uppercase' ? 'none' : 'uppercase'); break;
      case 'font':
        ensureFont(v);
        if (!onText(() => d.execCommand('fontName', false, v)) && sel) setStyle('fontFamily', `'${v}'`); else snap();
        break;
      case 'color':
        if (!onText(() => d.execCommand('foreColor', false, v)) && sel) setStyle('color', v); else snap();
        break;
      case 'bold': case 'italic': case 'underline':
        if (!onText(() => d.execCommand(c))) {
          if (sel) {
            const s = cs(sel);
            if (c === 'bold') setStyle('fontWeight', Number(s.fontWeight) >= 600 ? '400' : '700');
            else if (c === 'italic') setStyle('fontStyle', s.fontStyle === 'italic' ? 'normal' : 'italic');
            else setStyle('textDecoration', s.textDecorationLine.includes('underline') ? 'none' : 'underline');
          }
        } else snap();
        break;
      case 'fill': setStyle('background', v); break;
      case 'border': if (sel) { if (!px(cs(sel).borderTopWidth)) { sel.style.borderWidth = '2px'; sel.style.borderStyle = 'solid'; } setStyle('borderColor', v); } break;
      case 'bw': if (sel && v !== '') { sel.style.borderStyle = cs(sel).borderTopStyle === 'none' ? 'solid' : cs(sel).borderTopStyle; setStyle('borderWidth', `${v}px`); } break;
      case 'bs': if (sel) { if (!px(cs(sel).borderTopWidth)) sel.style.borderWidth = '2px'; setStyle('borderStyle', v); } break;
      case 'radius': if (sel) setStyle('borderRadius', `${Number(v) || 0}px`); break;
      case 'opacity': if (sel) setStyle('opacity', String((Number(v) || 100) / 100)); break;
      case 'rot': if (sel) { sel.dataset.rot = String(Number(v) || 0); setTransform(sel); snap(); } break;
      case 'flip': if (sel) { sel.dataset.flip = sel.dataset.flip === '1' ? '' : '1'; setTransform(sel); snap(); } break;
      case 'shadow':
        if (sel) {
          const textish = sel.dataset.t === 'text' || (!isObj(sel) && !sel.querySelector('img,svg'));
          if (textish) setStyle('textShadow', sel.style.textShadow ? '' : '0 2px 6px rgba(0,0,0,.25)');
          else setStyle('filter', sel.style.filter ? '' : 'drop-shadow(0 6px 10px rgba(0,0,0,.22))');
        }
        break;
      case 'resetmove': if (sel && !isObj(sel)) { ['position', 'left', 'top', 'width', 'height', 'transform', 'flex'].forEach((p) => { sel.style[p] = ''; }); delete sel.dataset.rot; snap(); select(sel); } break;
      default: break;
    }
  };
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-c]');
    if (b) act(b.dataset.c, null, b);
    const sw = e.target.closest('.ed-sw');
    if (sw) act('color', sw.dataset.v);
  });
  bar.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('input[type=color],select[data-c],input[type=range]')) act(t.dataset.c, t.value, t);
  });
  bar.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('input[type=number]')) act(t.dataset.c, t.value, t);
    if (t.matches('input[type=checkbox]')) act(t.dataset.c, t.checked, t);
  });

  async function exportCurrent() {
    const sh = sheetOf();
    if (!sh) return;
    clearSel();
    try {
      notify('Making a 300 DPI PNG…');
      await exportPages(doc(), { which: sheets().indexOf(sh), dpi: 300, name: getName?.() || 'design' });
    } catch (err) {
      notify(`Could not export: ${err.message}`);
    }
  }

  function syncBar() {
    const row = bar.querySelector('#ed-sel-row');
    if (!row || !doc()) return;
    const has = Boolean(sel);
    row.style.opacity = has ? '1' : '.45';
    row.style.pointerEvents = has ? 'auto' : 'none';
    bar.querySelector('[data-c=undo]').disabled = undo.length < 2;
    bar.querySelector('[data-c=redo]').disabled = !redo.length;
    const st = getState();
    const p = PALETTES[st.palette] || PALETTES.sage;
    bar.querySelector('#ed-sw').innerHTML = [p.ink, p.accent, p.soft, '#ffffff', '#000000'].map((c) => `<span class="ed-sw" data-v="${c}" style="background:${c}" title="${c}"></span>`).join('');
    const name = bar.querySelector('#ed-selname');
    if (!has) { name.textContent = 'Nothing selected — click something on the page'; return; }
    const kind = isObj(sel) ? { text: 'Text box', icon: 'Graphic', image: 'Image', shape: 'Shape', line: 'Line' }[sel.dataset.t] || 'Item' : `Template ${sel.tagName.toLowerCase()}`;
    name.textContent = `${kind}${sel.dataset.lock ? ' (locked)' : ''}`;
    const s = cs(sel);
    const fam = s.fontFamily.split(',')[0].replace(/["']/g, '').trim();
    const f = bar.querySelector('[data-c=font]');
    f.value = FONTS[fam] ? fam : '';
    bar.querySelector('[data-c=size]').value = Math.round(px(s.fontSize));
    bar.querySelector('[data-c=color]').value = hex(s.color) || '#000000';
    bar.querySelector('[data-c=fill]').value = hex(s.backgroundColor) || '#ffffff';
    bar.querySelector('[data-c=border]').value = hex(s.borderTopColor) || '#000000';
    bar.querySelector('[data-c=bw]').value = String(Math.round(px(s.borderTopWidth)));
    bar.querySelector('[data-c=bs]').value = ['solid', 'dashed', 'dotted', 'double'].includes(s.borderTopStyle) ? s.borderTopStyle : 'solid';
    bar.querySelector('[data-c=radius]').value = Math.round(px(s.borderTopLeftRadius));
    bar.querySelector('[data-c=opacity]').value = Math.round(Number(s.opacity) * 100);
    bar.querySelector('[data-c=rot]').value = Number(sel.dataset.rot || 0);
    bar.querySelector('[data-c=spacing]').value = Math.round((px(s.letterSpacing) / (px(s.fontSize) || 1)) * 100);
    const lh = px(s.lineHeight) / (px(s.fontSize) || 1);
    bar.querySelector('[data-c=lh]').value = [1, 1.15, 1.3, 1.5, 1.8, 2].find((x) => Math.abs(x - lh) < 0.05)?.toString() || '';
    const lockBtn = bar.querySelector('[data-c=lock]');
    lockBtn.textContent = sel.dataset.lock ? '🔓' : '🔒';
    lockBtn.disabled = !isObj(sel);
  }

  // ---------- left panel ----------
  const TABS = [['elements', '✦ Elements'], ['text', 'T Text'], ['uploads', '⬆ Uploads'], ['bg', '▧ Background'], ['pages', '▤ Pages'], ['layers', '☰ Layers']];
  const tile = (id, inner, label, kind) => `<button type="button" class="ed-tile" data-add="${kind}" data-id="${id}" title="${esc(label)}">${inner}</button>`;
  const shapeTile = ([id, name, style, line]) => tile(id, `<div style="${style};width:${line ? 34 : 30}px;height:${line ? 0 : id === 'pill' ? 12 : 30}px"></div>`, name, 'shape');
  function paneHtml() {
    const st = getState();
    if (tab === 'elements') {
      return `<input class="input" id="ed-q" placeholder="Search elements — heart, moon, frame…" style="width:100%;margin-bottom:8px">
        <div class="ed-h">Shapes & lines</div><div class="ed-grid">${SHAPES.map(shapeTile).join('')}</div>
        <div class="ed-h">Frames, banners & dividers</div><div class="ed-grid">${DIVIDERS.map(([id, n, svg]) => tile(id, svg, n, 'icon')).join('')}</div>
        <div class="ed-h">Graphics</div><div class="ed-grid">${ICONS.map(([id, n, svg]) => tile(id, svg, n, 'icon')).join('')}</div>
        <p class="ed-mini">All graphics are drawn by this app — original and safe for products you sell. They follow your colour palette; recolour with the A colour picker.</p>`;
    }
    if (tab === 'text') {
      const fam = (f) => (f === 'head' ? st.head : f === 'body' ? st.body : f);
      return `<div class="ed-h">Click to add</div>
        ${TEXTS.map(([id, label, s]) => `<button type="button" class="ed-txt" data-add="text" data-id="${id}" style="font-family:'${fam(s.font)}';font-size:${Math.min(26, Math.max(12, s.size * 0.42))}px;${s.weight ? `font-weight:${s.weight};` : ''}${s.italic ? 'font-style:italic;' : ''}${s.upper ? 'text-transform:uppercase;letter-spacing:.12em;' : ''}${s.color ? 'color:var(--acc)' : ''}">${esc(label)}</button>`).join('')}
        <div class="ed-h">Text combinations</div>
        ${COMBOS.map(([id, label]) => `<button type="button" class="ed-txt" data-add="combo" data-id="${id}" style="font-size:13px">✦ ${esc(label)}</button>`).join('')}
        <p class="ed-mini">“Heading” and “body” text follow the fonts you pick in Style &amp; branding (or a Template look), so you can restyle everything at once.</p>`;
    }
    if (tab === 'uploads') {
      return `<label class="btn sm" style="cursor:pointer;width:100%;justify-content:center">⬆ Upload images<input type="file" id="ed-up" accept="image/png,image/jpeg,image/svg+xml,image/webp" multiple hidden></label>
        <p class="ed-mini">PNG, JPG, WebP or SVG up to 4 MB. Use your own photos, drawings or graphics you have a commercial licence for. If an image was made with AI, you must disclose that in your Etsy listing.</p>
        <div class="ed-h">This session</div>
        ${uploads.length ? `<div class="ed-grid g3 ed-ups">${uploads.map((u, i) => `<div><img src="${u}" data-up="${i}" title="Add to page"><button type="button" class="btn secondary sm" data-upbg="${i}" style="width:100%;margin-top:3px;padding:2px;font-size:10px">Page bg</button></div>`).join('')}</div>` : '<p class="ed-mini">Nothing uploaded yet.</p>'}`;
    }
    if (tab === 'bg') {
      const p = PALETTES[st.palette] || PALETTES.sage;
      return `<label class="small" style="display:flex;gap:6px;align-items:center;margin-bottom:8px"><input type="checkbox" id="ed-bgall"> Apply to all pages</label>
        <div class="ed-h">Colour</div>
        <div class="ed-sws">${[p.bg, p.soft, p.accent, p.ink, ...NEUTRALS].map((c) => `<span class="ed-sw" data-bgc="${c}" style="background:${c}" title="${c}"></span>`).join('')}<input type="color" id="ed-bgpick" title="Any colour" style="width:26px;height:26px;padding:0;border:1px solid var(--border);border-radius:50%"></div>
        <div class="ed-h">Patterns</div>
        <div class="ed-grid g3">${BACKGROUNDS.map(([id, n, style]) => `<button type="button" class="ed-tile" data-bg="${id}" title="${esc(n)}" style="${style.replace(/\.(\d+)in/g, (m, d) => `${(Number('0.' + d) * 30).toFixed(0)}px`)}"><span class="lbl" style="background:#fffc;border-radius:4px">${esc(n)}</span></button>`).join('')}</div>
        <div class="ed-h">Image</div>
        <label class="btn secondary sm" style="cursor:pointer">🖼 Page image<input type="file" id="ed-bgimg" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden></label>
        <button type="button" class="btn secondary sm" id="ed-bgnone">Reset to theme</button>
        <p class="ed-mini">Page decorations (frames, corners, confetti…) are in Style &amp; branding → Decoration.</p>`;
    }
    if (tab === 'pages') {
      const list = sheets();
      const cur = sheetOf();
      return `<div class="ed-list">${list.map((s, i) => `<div class="ed-li ${s === cur ? 'on' : ''}" data-pg="${i}"><span class="nm" data-pgo="${i}">Page ${i + 1}${s.classList.contains('flush') ? ' · full-bleed' : ''}</span>
          <button type="button" data-pgu="${i}" title="Move up">↑</button><button type="button" data-pgd="${i}" title="Move down">↓</button><button type="button" data-pgc="${i}" title="Duplicate">⧉</button><button type="button" data-pgx="${i}" title="Delete">🗑</button></div>`).join('')}</div>
        <div class="row" style="margin-top:8px;flex-wrap:wrap;gap:6px"><button type="button" class="btn secondary sm" id="ed-pgadd">＋ Blank page</button>${doc().querySelector('.st-card') ? '<button type="button" class="btn secondary sm" id="ed-copycard" title="For invitations: copy the selected card to all cards">⇉ Copy card to all</button>' : ''}</div>
        <p class="ed-mini">Click a page name to jump to it. New items are added to the page you last clicked.</p>`;
    }
    // layers
    const sh = sheetOf();
    const objs = sh ? [...sh.querySelectorAll(':scope > .ed-obj')].sort((a, b) => (Number(b.style.zIndex) || 10) - (Number(a.style.zIndex) || 10)) : [];
    const label = (o) => ({ text: 'T ', icon: '✦ ', image: '🖼 ', shape: '▭ ', line: '— ' }[o.dataset.t] || '') + (o.dataset.t === 'text' ? (o.textContent || '').trim().slice(0, 28) || 'Text' : { icon: 'Graphic', image: 'Image', shape: 'Shape', line: 'Line' }[o.dataset.t] || 'Item');
    return `<div class="ed-h">Page ${sheets().indexOf(sh) + 1} — top to bottom</div>
      ${objs.length ? `<div class="ed-list">${objs.map((o, i) => `<div class="ed-li ${o === sel ? 'on' : ''}"><span class="nm" data-ly="${i}">${esc(label(o))}</span><button type="button" data-lyl="${i}" title="Lock / unlock">${o.dataset.lock ? '🔒' : '🔓'}</button><button type="button" data-lyx="${i}" title="Delete">🗑</button></div>`).join('')}</div>` : '<p class="ed-mini">No added items on this page yet. Template parts (titles, boxes) are edited by clicking them on the page.</p>'}`;
  }
  let layerList = [];
  function refreshSide() {
    if (!on || !side) return;
    const pane = side.querySelector('.ed-pane');
    if (!pane) return;
    const top = pane.scrollTop;
    const q = side.querySelector('#ed-q')?.value || '';
    pane.innerHTML = paneHtml();
    pane.scrollTop = top;
    if (tab === 'layers') {
      const sh = sheetOf();
      layerList = sh ? [...sh.querySelectorAll(':scope > .ed-obj')].sort((a, b) => (Number(b.style.zIndex) || 10) - (Number(a.style.zIndex) || 10)) : [];
    }
    if (q && side.querySelector('#ed-q')) { side.querySelector('#ed-q').value = q; filterTiles(q); }
  }
  const filterTiles = (q) => {
    const s = q.toLowerCase().trim();
    side.querySelectorAll('.ed-tile[data-add]').forEach((t) => { t.style.display = !s || t.title.toLowerCase().includes(s) ? '' : 'none'; });
  };
  function renderSide() {
    if (!side) return;
    side.innerHTML = `<div class="ed-tabs">${TABS.map(([id, l]) => `<button type="button" class="ed-tab ${id === tab ? 'on' : ''}" data-tab="${id}">${l}</button>`).join('')}</div><div class="ed-pane"></div>`;
    refreshSide();
  }
  const themeVars = (st) => {
    const p = PALETTES[st.palette] || PALETTES.sage;
    if (side) side.setAttribute('style', `--ink:${p.ink};--acc:${p.accent};--soft:${p.soft};--bg:${p.bg};--line:${p.ink}55;--head:'${st.head}';--body:'${st.body}'`);
  };
  if (side) {
    side.addEventListener('mousedown', (e) => { if (e.target.closest('button,.ed-sw,img')) e.preventDefault(); });
    side.addEventListener('click', (e) => {
      const t = e.target;
      const tb = t.closest('[data-tab]');
      if (tb) { tab = tb.dataset.tab; renderSide(); return; }
      const add = t.closest('[data-add]');
      if (add) {
        const k = add.dataset.add, id = add.dataset.id;
        if (k === 'text') addText(id); else if (k === 'combo') addCombo(id); else if (k === 'icon') addIcon(id); else if (k === 'shape') addShape(id);
        return;
      }
      const all = side.querySelector('#ed-bgall')?.checked;
      if (t.dataset.bgc) return pageStyle(`background-image:none;background-color:${t.dataset.bgc}`, all);
      const bg = t.closest('[data-bg]');
      if (bg) return pageStyle(BACKGROUNDS.find((x) => x[0] === bg.dataset.bg)[2], all);
      if (t.id === 'ed-bgnone') { (all ? sheets() : [sheetOf()]).forEach((sh) => { if (sh) ['backgroundImage', 'backgroundColor', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat'].forEach((p) => { sh.style[p] = ''; }); }); snap(); return; }
      if (t.dataset.up) return addImage(uploads[Number(t.dataset.up)]);
      if (t.dataset.upbg) return pageImage(uploads[Number(t.dataset.upbg)], false);
      const pg = (k) => sheets()[Number(t.dataset[k])];
      if (t.dataset.pgo) { sheet = pg('pgo'); sheet.scrollIntoView({ block: 'start', behavior: 'smooth' }); refreshSide(); return; }
      if (t.dataset.pgu) return movePage(pg('pgu'), -1);
      if (t.dataset.pgd) return movePage(pg('pgd'), 1);
      if (t.dataset.pgc) return dupPage(pg('pgc'));
      if (t.dataset.pgx) { if (confirm(`Delete page ${Number(t.dataset.pgx) + 1}?`)) delPage(pg('pgx')); return; }
      if (t.id === 'ed-pgadd') return blankPage();
      if (t.id === 'ed-copycard') return copyCard();
      if (t.dataset.ly) { const o = layerList[Number(t.dataset.ly)]; if (o) { select(o); o.scrollIntoView({ block: 'center' }); } return; }
      if (t.dataset.lyl) return toggleLock(layerList[Number(t.dataset.lyl)]);
      if (t.dataset.lyx) { const o = layerList[Number(t.dataset.lyx)]; if (o) { if (sel === o) clearSel(); o.remove(); snap(); } }
    });
    side.addEventListener('input', (e) => {
      if (e.target.id === 'ed-q') filterTiles(e.target.value);
      if (e.target.id === 'ed-bgpick') pageStyle(`background-image:none;background-color:${e.target.value}`, side.querySelector('#ed-bgall')?.checked);
    });
    side.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'ed-up') {
        [...(t.files || [])].forEach((f) => readImage(f, 4, (src) => { uploads.unshift(src); if (uploads.length > 24) uploads.pop(); addImage(src); refreshSide(); }));
        t.value = '';
      }
      if (t.id === 'ed-bgimg') { readImage(t.files?.[0], 6, (src) => pageImage(src, side.querySelector('#ed-bgall')?.checked)); t.value = ''; }
    });
  }

  // ---------- iframe wiring ----------
  function markEditable() {
    const d = doc();
    d.querySelectorAll('body *').forEach((el) => {
      if (['SCRIPT', 'STYLE', 'IMG'].includes(el.tagName) || el.closest('svg') || el.closest('.ed-obj:not([data-t=text])') || el.classList.contains('ed-ui')) return;
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own && !el.closest('.ed-obj[data-t=text]')) { el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'false'); }
    });
    d.querySelectorAll('.ed-obj[data-t=text]').forEach((el) => { el.setAttribute('contenteditable', 'true'); el.setAttribute('spellcheck', 'false'); });
  }
  function guides(sh, xs, ys) {
    sh.querySelectorAll('.ed-guide').forEach((g) => g.remove());
    const mk = (style) => { const g = doc().createElement('div'); g.className = 'ed-ui ed-guide'; g.setAttribute('style', style); sh.appendChild(g); };
    xs.forEach((x) => mk(`left:${x}px;top:0;width:1px;height:100%`));
    ys.forEach((y) => mk(`top:${y}px;left:0;height:1px;width:100%`));
  }
  function startRotate(e, obj) {
    e.preventDefault();
    const d = doc();
    const r = obj.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const mv = (ev) => {
      let a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      if (a > 180) a -= 360;
      a = ev.shiftKey ? Math.round(a / 15) * 15 : Math.round(a);
      for (const k of [0, 90, -90, 180, -180]) if (Math.abs(a - k) < 4) a = k;
      obj.dataset.rot = String(a);
      setTransform(obj);
      bar.querySelector('[data-c=rot]').value = a;
    };
    const up = () => { d.removeEventListener('mousemove', mv); d.removeEventListener('mouseup', up); dragEnd = Date.now(); snap(); };
    d.addEventListener('mousemove', mv);
    d.addEventListener('mouseup', up);
  }
  function wire() {
    const d = doc();
    if (!d.getElementById('ed-style')) {
      const s = d.createElement('style');
      s.id = 'ed-style';
      s.textContent = EDIT_CSS;
      d.head.appendChild(s);
    }
    d.body.style.zoom = zoom;
    markEditable();
    d.addEventListener('click', (e) => {
      const t = e.target;
      const sh = t.closest?.('.sheet');
      if (sh && sh !== sheet) { sheet = sh; if (tab === 'pages' || tab === 'layers') refreshSide(); }
      if (t.closest?.('.ed-ui') || Date.now() - dragEnd < 300) return;
      if (t === d.body || t === d.documentElement || t.classList?.contains('sheet')) { select(null); return; }
      const target = t.closest('.ed-obj') || t;
      if (target !== sel) select(target);
    });
    d.addEventListener('dblclick', (e) => {
      const o = e.target.closest?.('.ed-obj[data-t=text]');
      if (o && !o.dataset.lock) { o.focus(); d.execCommand('selectAll'); }
    });
    d.addEventListener('selectionchange', () => { const r = rangeText(); if (r) lastRange = r.cloneRange(); });
    d.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(snap, 500); });
    d.addEventListener('keydown', (e) => onKey(e, false));
    d.addEventListener('mousedown', onMouseDown);
  }
  // Keyboard shortcuts. fromParent: the key was pressed while the focus was in the app page (e.g. after
  // clicking the left panel), so nothing inside the design is being typed into.
  function onKey(e, fromParent) {
    {
      const d = doc();
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const editingText = fromParent ? false : typing();
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
      else if (mod && k === 'y') { e.preventDefault(); doRedo(); }
      else if (mod && k === 'd') { e.preventDefault(); dupSel(); }
      else if (mod && k === 'c' && !editingText && !rangeText()) { if (copySel()) e.preventDefault(); }
      else if (mod && k === 'v' && !editingText && clip) { e.preventDefault(); paste(); }
      else if (e.key === 'Escape') { d.activeElement?.blur?.(); select(null); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !editingText) { e.preventDefault(); delSel(); }
      else if (e.key.startsWith('Arrow') && sel && isObj(sel) && !editingText && !sel.dataset.lock) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        sel.style.left = `${px(cs(sel).left) + dx}px`;
        sel.style.top = `${px(cs(sel).top) + dy}px`;
        clearTimeout(timer);
        timer = setTimeout(snap, 400);
      }
    }
  }
  function onMouseDown(e) {
    {
      const d = doc();
      const ui = e.target.closest?.('.ed-ui');
      if (ui?.classList.contains('ed-rotate')) return startRotate(e, ui.parentElement);
      const obj = ui ? ui.parentElement : e.target.closest?.('.ed-obj');
      if (!obj) return;
      const objMode = isObj(obj);
      const isText = obj.dataset.t === 'text';
      if (objMode && isText && !ui && d.activeElement === obj) return; // typing inside the text box
      if (obj.dataset.lock) { if (!ui) { e.preventDefault(); if (sel !== obj) select(obj); } return; }
      const resize = ui?.classList.contains('ed-resize');
      if (!objMode && !ui) return; // template element: normal click / typing
      e.preventDefault();
      if (d.activeElement && d.activeElement !== obj && d.activeElement !== d.body) d.activeElement.blur?.();
      const wasSel = sel === obj;
      if (!wasSel) select(obj);
      if (!objMode && cs(obj).position === 'static') obj.style.position = 'relative';
      const c0 = cs(obj);
      const sx = e.clientX, sy = e.clientY, l = px(c0.left), t = px(c0.top), w = px(c0.width), h = px(c0.height);
      const sh = obj.parentElement;
      const canSnap = objMode && sh?.classList.contains('sheet');
      const W = canSnap ? px(cs(sh).width) : 0, H = canSnap ? px(cs(sh).height) : 0;
      const M = 0.4 * IN;
      const ar = Number(obj.dataset.ar) || h / (w || 1);
      let moved = false;
      const mv = (ev) => {
        const dx = (ev.clientX - sx) / zoom, dy = (ev.clientY - sy) / zoom;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return;
        moved = true;
        if (resize) {
          const nw = Math.max(16, w + dx);
          obj.style.width = `${nw}px`;
          const kind = obj.dataset.t;
          if (kind === 'icon' || kind === 'image') obj.style.height = `${Math.max(8, ev.shiftKey ? h + dy : nw * ar)}px`;
          else if (kind !== 'text' && kind !== 'line') { obj.style.height = `${Math.max(8, h + dy)}px`; if (!objMode) obj.style.flex = 'none'; }
          return;
        }
        let nl = l + dx, nt = t + dy;
        const gx = [], gy = [];
        if (canSnap && snapOn && !ev.altKey) {
          const th = 6 / zoom;
          const lx = [0, M, W / 2, W - M, W], ly = [0, M, H / 2, H - M, H];
          let bx = th, by = th;
          for (const a of [0, w / 2, w]) for (const L of lx) { const dd = Math.abs(nl + a - L); if (dd < bx) { bx = dd; nl = L - a; gx[0] = L; } }
          for (const a of [0, h / 2, h]) for (const L of ly) { const dd = Math.abs(nt + a - L); if (dd < by) { by = dd; nt = L - a; gy[0] = L; } }
          guides(sh, gx.filter((x) => x != null), gy.filter((y) => y != null));
        }
        obj.style.left = `${nl}px`;
        obj.style.top = `${nt}px`;
      };
      const up = (ev) => {
        d.removeEventListener('mousemove', mv);
        d.removeEventListener('mouseup', up);
        if (canSnap) guides(sh, [], []);
        if (moved) { dragEnd = Date.now(); snap(); return; }
        if (isText && wasSel && !ui) {
          // second click on a selected text box: start typing where clicked
          obj.focus();
          const r = d.caretRangeFromPoint?.(ev.clientX, ev.clientY);
          if (r && obj.contains(r.startContainer)) { const s = d.getSelection(); s.removeAllRanges(); s.addRange(r); }
        }
      };
      d.addEventListener('mousemove', mv);
      d.addEventListener('mouseup', up);
    }
  }
  // Shortcuts also work when the focus is in the app page (after using the left panel or toolbar).
  const parentKey = (e) => {
    if (!frame.isConnected) { document.removeEventListener('keydown', parentKey); return; }
    if (!on || e.defaultPrevented || e.target.closest?.('input,textarea,select,[contenteditable="true"],[contenteditable=""]')) return;
    if (!sel && !(e.ctrlKey || e.metaKey)) return;
    onKey(e, true);
  };
  document.addEventListener('keydown', parentKey);

  return {
    isOn: () => on,
    enable(o) {
      on = true;
      loadParentAssets();
      undo = []; redo = []; sel = null; sheet = null; lastRange = null;
      fonts.clear();
      (o?.fonts || []).forEach((f) => fonts.add(f));
      if (o?.zoom) zoom = o.zoom;
      wire();
      bar.hidden = false;
      if (side) { side.hidden = false; themeVars(getState()); renderSide(); }
      bar.querySelector('[data-c=zoom]').value = String(zoom);
      snap();
      syncBar();
    },
    disable() { on = false; bar.hidden = true; if (side) side.hidden = true; sel = null; },
    // Palette / font / paper / decoration changes while editing: restyle live without losing edits.
    applyTheme(st) {
      if (!on) return;
      const d = doc();
      ensureFont(st.head);
      ensureFont(st.body);
      let s = d.getElementById('theme');
      if (!s) { s = d.createElement('style'); s.id = 'theme'; d.head.appendChild(s); }
      s.textContent = themeCss(st);
      themeVars(st);
      syncBar();
      if (tab === 'bg' || tab === 'text') refreshSide();
    },
    usedFonts: () => [...fonts],
    exportBody: (o) => cleanClone(true, o?.keepMeta).innerHTML,
    clearSelection: () => clearSel(),
  };
}
