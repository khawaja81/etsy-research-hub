/*
 * Listing Video Maker — looks at the seller's own product photos and builds a
 * captioned promo video, entirely in the browser.
 *
 *  1. analyzeShot()  — measures each photo (sharpness, exposure, contrast, background,
 *                      where the subject sits) and guesses what kind of shot it is.
 *  2. buildScript()  — turns those shots into an ordered scene list with captions that
 *                      talk about quality, craft and how the thing is made.
 *  3. makeRenderer() — draws any moment of that timeline onto a canvas (Ken Burns move,
 *                      crossfades, caption cards, brand chips).
 *  4. recordVideo()  — runs the renderer in real time into MediaRecorder and hands back a file.
 *
 * Nothing is uploaded and no API is called.
 */

export const PRESETS = {
  square: { w: 1080, h: 1080, label: 'Square 1:1', note: 'Etsy listing video' },
  vertical: { w: 1080, h: 1920, label: 'Vertical 9:16', note: 'Reels · TikTok · Pinterest' },
  wide: { w: 1920, h: 1080, label: 'Wide 16:9', note: 'YouTube · website' },
};

export const STYLES = {
  clean: { label: 'Clean', card: '#ffffff', ink: '#111827', sub: '#4b5563', accent: '#111827', chip: 'rgba(255,255,255,.92)', chipInk: '#111827', scrim: 0.18, font: '"Helvetica Neue", Arial, sans-serif' },
  bold: { label: 'Bold', card: '#0f172a', ink: '#ffffff', sub: '#cbd5e1', accent: '#f59e0b', chip: 'rgba(15,23,42,.88)', chipInk: '#ffffff', scrim: 0.3, font: '"Helvetica Neue", Arial, sans-serif' },
  warm: { label: 'Warm', card: '#fdf6ec', ink: '#3f2d20', sub: '#7c6450', accent: '#b4663a', chip: 'rgba(253,246,236,.92)', chipInk: '#3f2d20', scrim: 0.22, font: 'Georgia, "Times New Roman", serif' },
};

export const ROLES = {
  studio: 'Studio / clean background',
  closeup: 'Close-up detail',
  lifestyle: 'In use / styled',
  process: 'Making it (hands, tools, workbench)',
  packaging: 'Packaging / what ships',
};

/* ------------------------------------------------------------------ loading */

/** Reads one file into an <img> we can draw from. Caller revokes `url` when done. */
export function loadShot(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({ id: `s${Math.random().toString(36).slice(2, 9)}`, name: file.name, size: file.size, url, img, width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name} could not be read as an image`));
    };
    img.src = url;
  });
}

/* ----------------------------------------------------------------- analysis */

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const score01 = (v, lo, hi) => clamp((v - lo) / (hi - lo));

/**
 * Measures a photo on a 256px working copy: exposure, contrast, saturation,
 * sharpness (Laplacian variance), how clean the border is, and the centre of
 * detail so the pan can move toward the product rather than empty space.
 */
export function analyzeShot(shot) {
  const { img, width, height } = shot;
  const side = 256;
  const scale = Math.min(side / width, side / height, 1);
  const w = Math.max(16, Math.round(width * scale));
  const h = Math.max(16, Math.round(height * scale));
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const n = w * h;
  const luma = new Float32Array(n);
  let sumL = 0, sumSat = 0, dark = 0, blown = 0, sumR = 0, sumG = 0, sumB = 0;
  for (let i = 0; i < n; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = l;
    sumL += l;
    sumR += r; sumG += g; sumB += b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sumSat += mx === 0 ? 0 : (mx - mn) / mx;
    if (l < 12) dark++;
    if (l > 248) blown++;
  }
  const mean = sumL / n;
  let varL = 0;
  for (let i = 0; i < n; i++) varL += (luma[i] - mean) ** 2;
  const contrast = Math.sqrt(varL / n);
  const sat = sumSat / n;

  // Laplacian variance = sharpness, and an 8×8 grid of edge energy = where the subject is.
  const gx = 8, gy = 8;
  const grid = new Float32Array(gx * gy);
  let lapSum = 0, lapSq = 0, lapN = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = 4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - w] - luma[i + w];
      lapSum += lap;
      lapSq += lap * lap;
      lapN++;
      grid[Math.min(gy - 1, (y * gy / h) | 0) * gx + Math.min(gx - 1, (x * gx / w) | 0)] += Math.abs(lap);
    }
  }
  const lapMean = lapSum / lapN;
  const sharpness = Math.sqrt(lapSq / lapN - lapMean * lapMean);

  // Border ring: a clean studio background is uniform and usually bright.
  const ring = [];
  let bR = 0, bG = 0, bB = 0;
  const pad = Math.max(2, Math.round(Math.min(w, h) * 0.06));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < pad || y < pad || x >= w - pad || y >= h - pad) {
        const i = y * w + x;
        ring.push(luma[i]);
        bR += data[i * 4]; bG += data[i * 4 + 1]; bB += data[i * 4 + 2];
      }
    }
  }
  const bMean = ring.reduce((a, b) => a + b, 0) / ring.length;
  const bSd = Math.sqrt(ring.reduce((a, b) => a + (b - bMean) ** 2, 0) / ring.length);

  // Detail centroid + spread, from the grid.
  let gSum = 0, cx = 0, cy = 0, gMax = 0;
  for (let i = 0; i < grid.length; i++) {
    gSum += grid[i];
    gMax = Math.max(gMax, grid[i]);
    cx += grid[i] * (((i % gx) + 0.5) / gx);
    cy += grid[i] * (((i / gx | 0) + 0.5) / gy);
  }
  const focus = gSum > 0 ? { x: clamp(cx / gSum, 0.2, 0.8), y: clamp(cy / gSum, 0.2, 0.8) } : { x: 0.5, y: 0.5 };
  const busy = grid.filter((v) => v > gMax * 0.35).length / grid.length; // how much of the frame carries detail

  const stats = {
    mean: Math.round(mean),
    contrast: +contrast.toFixed(1),
    sat: +sat.toFixed(3),
    sharpness: +sharpness.toFixed(1),
    borderMean: Math.round(bMean),
    borderSd: +bSd.toFixed(1),
    busy: +busy.toFixed(2),
    clipped: +((dark + blown) / n).toFixed(3),
    focus,
    // channel means — the basis for matching colour and white balance across a set
    rgb: [sumR / n, sumG / n, sumB / n].map((x) => +x.toFixed(1)),
    bgRgb: [bR / ring.length, bG / ring.length, bB / ring.length].map((x) => +x.toFixed(1)),
    ratio: [sumR / Math.max(1, sumG), sumB / Math.max(1, sumG)].map((x) => +x.toFixed(3)),
    aspect: +(width / height).toFixed(3),
  };

  const cleanBg = bSd < 14 && (bMean > 170 || bMean < 70);
  const role = cleanBg && busy < 0.45 ? 'studio' : busy > 0.6 && sharpness > 9 ? 'closeup' : cleanBg ? 'studio' : 'lifestyle';

  // Quality read-out, mostly so the seller fixes the photo before it goes in a video.
  const minSide = Math.min(width, height);
  const parts = [
    ['Resolution', score01(minSide, 800, 2000), `${width} × ${height}px`],
    ['Sharpness', score01(sharpness, 4, 16), sharpness < 5 ? 'soft — may look blurry when zoomed' : 'crisp enough to pan across'],
    ['Exposure', 1 - Math.abs(mean - 142) / 142, mean < 95 ? 'dark' : mean > 195 ? 'bright / near blown out' : 'well exposed'],
    ['Contrast', score01(contrast, 18, 55), contrast < 20 ? 'flat' : 'good separation'],
    ['Background', cleanBg ? 1 : score01(1 - busy, 0.2, 0.7), cleanBg ? 'clean and even' : 'busy — fine for a styled shot'],
  ];
  const quality = Math.round((parts.reduce((a, p) => a + clamp(p[1]), 0) / parts.length) * 100);

  const tips = [];
  if (minSide < 1200) tips.push(`Only ${width}×${height}px — Etsy wants 2000px on the short side, and the pan will soften it.`);
  if (sharpness < 5) tips.push('Low edge detail: reshoot on a tripod or stop the zoom down on this one.');
  if (mean < 95) tips.push('Underexposed — lift it before it goes in the video, dark frames read as cheap.');
  if (mean > 195 && blown / n > 0.02) tips.push('Highlights are clipped, so white areas will be flat in the video.');
  if (contrast < 20) tips.push('Very flat; a little contrast makes the product read on a phone screen.');

  return { ...shot, stats, role, quality, qualityParts: parts.map(([k, v, note]) => ({ k, v: Math.round(clamp(v) * 100), note })), tips };
}

/* ------------------------------------------------------------------ captions */

const fill = (s, info) =>
  s
    .replace(/{material}/g, info.material || 'the material')
    .replace(/{place}/g, info.place || 'our studio')
    .replace(/{product}/g, info.product || 'this piece')
    .replace(/{ship}/g, info.ship || 'ready to ship');

const LINES = {
  quality: {
    studio: ['Photographed exactly as it arrives', 'Nothing retouched — this is the piece', 'Finished, checked, ready to ship'],
    closeup: ['Look closely: {material}, worked by hand', 'Every edge finished by hand', 'The detail is the whole point'],
    lifestyle: ['Made to be used, not shelved', 'Sits right in a real room', 'Built to last past the first season'],
    process: ['Made by hand in {place}', 'Hours of work in a single piece', 'Cut, shaped and finished here'],
    packaging: ['Packed so it arrives perfect', 'Wrapped by hand, {ship}', 'Gift-ready out of the box'],
  },
  production: {
    studio: ['From the bench to your door', 'One maker, start to finish', 'Small batch, never mass produced'],
    closeup: ['Hand-worked {material}, up close', 'No two come out identical', 'This is what hand-finished looks like'],
    lifestyle: ['Made to live with', 'Where it ends up', 'Your turn to use it'],
    process: ['It starts as raw {material}', 'Shaped by hand in {place}', 'Each step done by one pair of hands'],
    packaging: ['Checked, wrapped, posted', 'Packed the same day', 'Then it is on its way to you'],
  },
  gift: {
    studio: ['{product} — ready to gift', 'Arrives looking like this', 'Simple, honest, well made'],
    closeup: ['The detail they will notice', 'Quality you can feel', 'Worth a second look'],
    lifestyle: ['A gift that gets used', 'Fits any home', 'For someone who notices things'],
    process: ['Handmade in {place}', 'Made one at a time', 'Real work, real hands'],
    packaging: ['Comes gift-wrapped', '{ship} — no extra wait', 'Open it and it is ready'],
  },
};

/*
 * Safe pools. The pools above all talk about hand work, so they only fit an item
 * the seller really makes. These are used instead whenever that claim would not
 * be true: AI_SAFE when a photo reads as AI-generated, DESIGN_SAFE for digital
 * files and print on demand, STOCK_SAFE for supplies and resold items.
 */
const AI_SAFE = {
  studio: ['Designed with AI tools, finished by me', 'The design exactly as you receive it', 'Print-ready and checked by me'],
  closeup: ['A closer look at the design', 'Every element placed by me', 'Detail from the artwork'],
  lifestyle: ['How it looks once printed', 'Framed and on the wall', 'Where it ends up'],
  process: ['Drafted, edited and finished by me', 'AI-assisted, then reworked by hand', 'Several passes before it ships'],
  packaging: ['Packed and posted by me', '{ship}', 'Gift-ready'],
};

const DESIGN_SAFE = {
  studio: ['The design exactly as you receive it', 'Print-ready and checked by me', 'Designed in my own shop'],
  closeup: ['A closer look at the design', 'Every element placed by me', 'Detail from the artwork'],
  lifestyle: ['How it looks once printed', 'Framed and on the wall', 'Where it ends up'],
  process: ['Drafted, edited and finished by me', 'Reworked until it was right', 'Several passes before it ships'],
  packaging: ['{ship}', 'Ready the moment you order', 'Gift-ready'],
};

const STOCK_SAFE = {
  studio: ['{product}, photographed in my shop', 'Exactly what ships to you', 'Checked before it goes out'],
  closeup: ['A closer look', 'The detail up close', 'Worth a second look'],
  lifestyle: ['How it looks in use', 'Ready for your project', 'Where it ends up'],
  process: ['Sorted and checked by me', 'Picked over before it ships', 'Nothing goes out unchecked'],
  packaging: ['Packed and posted by me', '{ship}', 'Wrapped so it arrives safe'],
};

/** Which pool fits this item: hand-work lines only when that claim is true. */
export function poolFor(shot, { aiSafe = false, itemType = 'handmade', focusKey = 'quality' } = {}) {
  if (aiSafe || shot.aiLikely) return AI_SAFE[shot.role] || AI_SAFE.studio;
  if (itemType === 'digital' || itemType === 'pod') return DESIGN_SAFE[shot.role] || DESIGN_SAFE.studio;
  if (itemType === 'supply-resell') return STOCK_SAFE[shot.role] || STOCK_SAFE.studio;
  return (LINES[focusKey] || LINES.quality)[shot.role] || LINES.quality.studio;
}

/**
 * Suggests a caption for one shot. No caption claims the piece was made by hand
 * unless that is true for this item type — and if one photo in the set is
 * AI-generated, the whole listing's "handmade" framing is in question, so the
 * safe pool is used for every shot.
 */
export function captionFor(shot, info, focusKey, i, { aiSafe = false, itemType = 'handmade' } = {}) {
  const pool = poolFor(shot, { aiSafe, itemType, focusKey });
  return fill(pool[i % pool.length], info);
}

/**
 * Builds the scene list: optional title card, the shots in order, an optional
 * spec card, and an optional closing call to action.
 */
export function buildScript(shots, info, opts) {
  const scenes = [];
  const dur = opts.shotDur ?? 2.6;
  if (opts.intro !== false && shots.length) {
    scenes.push({ kind: 'intro', shot: shots[0], dur: Math.max(1.6, dur * 0.8), title: info.product || 'Handmade', sub: [info.material, info.place && `Made in ${info.place}`].filter(Boolean).join(' · ') });
  }
  const aiSafe = !!opts.aiSafe || shots.some((s) => s.aiLikely);
  const itemType = opts.itemType || 'handmade';
  shots.forEach((s, i) => scenes.push({ kind: 'shot', shot: s, dur, caption: s.caption ?? captionFor(s, info, opts.focus, i, { aiSafe, itemType }) }));
  // AI disclosure card, shown early so nobody misses it
  if (opts.disclosure) {
    const at = opts.intro !== false ? 1 : 0;
    scenes.splice(at, 0, { kind: 'note', shot: shots[0], dur: Math.max(2.2, dur * 0.85), caption: opts.disclosure, label: 'AI disclosure' });
  }
  const specs = (info.specs || []).filter(Boolean);
  if (specs.length) {
    const at = Math.min(scenes.length, (opts.intro !== false ? 1 : 0) + Math.ceil(shots.length / 2));
    scenes.splice(at, 0, { kind: 'specs', shot: shots[Math.min(shots.length - 1, 1)] || shots[0], dur: Math.max(2.4, specs.length * 0.75), specs });
  }
  if (opts.outro !== false && shots.length) {
    scenes.push({ kind: 'outro', shot: shots[shots.length - 1], dur: Math.max(1.8, dur * 0.85), title: info.shop || 'Shop the piece', sub: info.cta || 'Now on Etsy' });
  }
  return scenes;
}

export const totalDuration = (scenes, fade = 0.45) => scenes.reduce((a, s) => a + s.dur, 0) - Math.max(0, scenes.length - 1) * fade;

/* ------------------------------------------------------------------ drawing */

const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const out = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCover(ctx, img, W, H, zoom, focus) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const s = Math.max(W / iw, H / ih) * zoom;
  const dw = iw * s, dh = ih * s;
  const dx = clamp(0.5 + (0.5 - focus.x) * 0.6, 0, 1) * (W - dw);
  const dy = clamp(0.5 + (0.5 - focus.y) * 0.6, 0, 1) * (H - dh);
  ctx.drawImage(img, dx, dy, dw, dh);
}

/**
 * Returns { total, draw(ctx, t) } for the whole timeline — the same function
 * feeds the live preview and the recorder.
 */
export function makeRenderer({ scenes, preset, style = 'clean', info = {}, fade = 0.45, progressBar = true }) {
  const P = typeof preset === 'string' ? PRESETS[preset] : preset;
  const S = STYLES[style] || STYLES.clean;
  const W = P.w, H = P.h;
  const u = Math.min(W, H) / 1080; // one design unit, so every size scales with the canvas

  const starts = [];
  let t = 0;
  scenes.forEach((s, i) => {
    starts[i] = t;
    t += s.dur - (i < scenes.length - 1 ? fade : 0);
  });
  const total = Math.max(0.1, t);

  function layer(ctx, scene, p, i) {
    const zoomIn = i % 2 === 0;
    const z = zoomIn ? 1.02 + 0.1 * ease(p) : 1.12 - 0.1 * ease(p);
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    drawCover(ctx, scene.shot.img, W, H, z, scene.shot.stats?.focus || { x: 0.5, y: 0.5 });

    // readability scrim: light everywhere, heavier where text sits
    if (S.scrim) {
      ctx.fillStyle = `rgba(0,0,0,${S.scrim * (scene.kind === 'shot' ? 0.5 : 1)})`;
      ctx.fillRect(0, 0, W, H);
    }
    const g = ctx.createLinearGradient(0, H * 0.55, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${scene.kind === 'shot' ? 0.55 : 0.35})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
    ctx.restore();

    const inP = clamp(p / 0.22), outP = 1 - clamp((p - 0.86) / 0.14);
    const a = inP * outP;

    if (scene.kind === 'intro' || scene.kind === 'outro') {
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      const cxp = W / 2, base = H / 2;
      ctx.font = `700 ${Math.round(68 * u)}px ${S.font}`;
      const lines = wrap(ctx, scene.title, W * 0.78).slice(0, 3);
      const lh = 78 * u;
      const top = base - (lines.length * lh) / 2 + (1 - inP) * 24 * u;
      ctx.fillStyle = '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.45)';
      ctx.shadowBlur = 18 * u;
      lines.forEach((l, k) => ctx.fillText(l, cxp, top + lh * (k + 0.75)));
      if (scene.sub) {
        ctx.font = `${Math.round(30 * u)}px ${S.font}`;
        ctx.fillStyle = 'rgba(255,255,255,.88)';
        ctx.fillText(scene.sub, cxp, top + lh * lines.length + 46 * u);
      }
      ctx.restore();
      if (scene.kind === 'intro') {
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = S.accent;
        const bw = 120 * u * ease(inP);
        ctx.fillRect(cxp - bw / 2, base - (lines.length * lh) / 2 - 34 * u, bw, 5 * u);
        ctx.restore();
      }
    }

    if (scene.kind === 'specs') {
      ctx.save();
      const rows = scene.specs.slice(0, 5);
      const fs = Math.round(34 * u);
      ctx.font = `600 ${fs}px ${S.font}`;
      const wMax = rows.reduce((m, r) => Math.max(m, ctx.measureText(r).width), 0) + 108 * u;
      const rh = 62 * u;
      const bw = Math.min(W * 0.86, Math.max(W * 0.5, wMax));
      const bh = rows.length * rh + 44 * u;
      const bx = (W - bw) / 2, by = (H - bh) / 2;
      ctx.globalAlpha = a;
      ctx.fillStyle = S.card;
      ctx.shadowColor = 'rgba(0,0,0,.35)';
      ctx.shadowBlur = 30 * u;
      roundRect(ctx, bx, by, bw, bh, 24 * u);
      ctx.fill();
      ctx.shadowBlur = 0;
      rows.forEach((r, k) => {
        const rp = clamp((p - 0.1 - k * 0.09) / 0.25);
        ctx.globalAlpha = a * rp;
        const y = by + 22 * u + rh * (k + 0.5) + (1 - rp) * 12 * u;
        ctx.fillStyle = S.accent;
        ctx.beginPath();
        ctx.arc(bx + 44 * u, y, 11 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = S.card;
        ctx.lineWidth = 3 * u;
        ctx.beginPath();
        ctx.moveTo(bx + 39 * u, y);
        ctx.lineTo(bx + 43 * u, y + 4.5 * u);
        ctx.lineTo(bx + 50 * u, y - 4.5 * u);
        ctx.stroke();
        ctx.fillStyle = S.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${fs}px ${S.font}`;
        ctx.fillText(r, bx + 70 * u, y);
      });
      ctx.restore();
    }

    if ((scene.kind === 'shot' || scene.kind === 'note') && scene.caption) {
      ctx.save();
      const fs = Math.round((scene.kind === 'note' ? 36 : 40) * u);
      ctx.font = `600 ${fs}px ${S.font}`;
      const maxW = W * 0.78;
      const lines = wrap(ctx, scene.caption, maxW).slice(0, 3);
      const lh = fs * 1.3;
      const padX = 32 * u, padY = 26 * u;
      const tw = Math.min(maxW, lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0));
      const bw = tw + padX * 2, bh = lines.length * lh + padY * 2 - lh * 0.1;
      const bx = (W - bw) / 2;
      const by = scene.kind === 'note'
        ? (H - bh) / 2 + (1 - ease(inP)) * 20 * u
        : H - bh - H * (P.h > P.w ? 0.14 : 0.08) + (1 - ease(inP)) * 40 * u;
      ctx.globalAlpha = a;
      ctx.fillStyle = S.card;
      ctx.shadowColor = 'rgba(0,0,0,.3)';
      ctx.shadowBlur = 24 * u;
      roundRect(ctx, bx, by, bw, bh, 18 * u);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = S.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      lines.forEach((l, k) => ctx.fillText(l, W / 2, by + padY + lh * (k + 0.78)));
      if (scene.label) {
        ctx.font = `700 ${Math.round(20 * u)}px ${S.font}`;
        ctx.fillStyle = '#fff';
        ctx.shadowColor = 'rgba(0,0,0,.6)';
        ctx.shadowBlur = 10 * u;
        ctx.fillText(scene.label.toUpperCase(), W / 2, by - 18 * u);
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    }
    return a;
  }

  function chrome(ctx, t) {
    const pad = 36 * u;
    if (info.shop) {
      ctx.save();
      ctx.font = `600 ${Math.round(26 * u)}px ${S.font}`;
      const w = ctx.measureText(info.shop).width + 36 * u;
      ctx.fillStyle = S.chip;
      roundRect(ctx, pad, pad, w, 50 * u, 25 * u);
      ctx.fill();
      ctx.fillStyle = S.chipInk;
      ctx.textBaseline = 'middle';
      ctx.fillText(info.shop, pad + 18 * u, pad + 26 * u);
      ctx.restore();
    }
    if (info.price) {
      ctx.save();
      ctx.font = `700 ${Math.round(26 * u)}px ${S.font}`;
      const w = ctx.measureText(info.price).width + 36 * u;
      ctx.fillStyle = S.accent;
      roundRect(ctx, W - pad - w, pad, w, 50 * u, 25 * u);
      ctx.fill();
      ctx.fillStyle = style === 'clean' ? '#fff' : '#fff';
      ctx.textBaseline = 'middle';
      ctx.fillText(info.price, W - pad - w + 18 * u, pad + 26 * u);
      ctx.restore();
    }
    if (progressBar) {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.28)';
      ctx.fillRect(0, 0, W, 6 * u);
      ctx.fillStyle = S.accent;
      ctx.fillRect(0, 0, W * clamp(t / total), 6 * u);
      ctx.restore();
    }
  }

  function draw(ctx, time) {
    const t = clamp(time, 0, total);
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // current scene, plus the one before it while they crossfade
    let i = 0;
    for (let k = 0; k < scenes.length; k++) if (t >= starts[k]) i = k;
    const local = t - starts[i];
    const mix = i > 0 && local < fade ? local / fade : 1;
    if (mix < 1) {
      const prev = scenes[i - 1];
      layer(ctx, prev, clamp((starts[i] - starts[i - 1] + local) / prev.dur), i - 1);
      ctx.save();
      ctx.globalAlpha = ease(mix);
      layer(ctx, scenes[i], clamp(local / scenes[i].dur), i);
      ctx.restore();
    } else {
      layer(ctx, scenes[i], clamp(local / scenes[i].dur), i);
    }
    chrome(ctx, t);
  }

  return { draw, total, W, H, starts };
}

/* ----------------------------------------------------------------- encoding */

const MIMES = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function pickMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  return MIMES.find((m) => MediaRecorder.isTypeSupported(m)) || null;
}

export const supported = () => typeof MediaRecorder !== 'undefined' && !!document.createElement('canvas').captureStream && !!pickMime();

/**
 * Plays the timeline once in real time into MediaRecorder.
 * Resolves with { blob, ext, mime, seconds }.
 */
export function recordVideo({ scenes, preset, style, info, fps = 30, bitrate = 9_000_000, onProgress, canvas }) {
  return new Promise((resolve, reject) => {
    const mime = pickMime();
    if (!mime) return reject(new Error('This browser cannot record canvas video. Chrome or Edge works.'));
    const r = makeRenderer({ scenes, preset, style, info });
    const cv = canvas || document.createElement('canvas');
    cv.width = r.W;
    cv.height = r.H;
    const ctx = cv.getContext('2d');
    const stream = cv.captureStream(fps);
    let rec;
    try {
      rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: bitrate });
    } catch (err) {
      return reject(new Error(`Recorder refused the settings: ${err.message}`));
    }
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onerror = (e) => reject(e.error || new Error('Recording failed'));
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mime });
      resolve({ blob, mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm', seconds: r.total });
    };

    r.draw(ctx, 0);
    rec.start(200);
    const t0 = performance.now();
    const step = () => {
      const t = (performance.now() - t0) / 1000;
      if (t >= r.total) {
        r.draw(ctx, r.total);
        onProgress?.(1);
        setTimeout(() => rec.state !== 'inactive' && rec.stop(), 250);
        return;
      }
      r.draw(ctx, t);
      onProgress?.(t / r.total);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** Loops the timeline into a visible canvas. Returns a stop function. */
export function playPreview(canvas, opts) {
  const r = makeRenderer(opts);
  canvas.width = r.W;
  canvas.height = r.H;
  const ctx = canvas.getContext('2d');
  let raf = 0, t0 = performance.now(), stopped = false;
  const step = () => {
    if (stopped) return;
    const t = ((performance.now() - t0) / 1000) % r.total;
    r.draw(ctx, t);
    raf = requestAnimationFrame(step);
  };
  step();
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
  };
}
