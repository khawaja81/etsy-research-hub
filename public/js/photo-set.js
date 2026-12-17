/*
 * Photo set matching — do all the photos in one listing look like one shoot?
 *
 * setTarget()  picks the reference look (the median of the set, or one chosen photo).
 * setReport()  measures every photo against it: exposure, white balance, saturation,
 *              contrast, background tone, resolution and crop, with plain-language flags.
 * harmonize()  re-renders a photo toward the reference — white balance, exposure (gamma,
 *              so nothing clips), contrast and saturation — and hands back a JPEG.
 *
 * This is ordinary product-photo correction: it makes a set consistent. It does not
 * add grain, noise or artefacts to disguise where an image came from.
 */

const clamp = (v, a = 0, b = 255) => Math.min(b, Math.max(a, v));
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The look everything is matched to: the set median, or one photo you nominate. */
export function setTarget(shots, refId = null) {
  const ref = refId && shots.find((s) => s.id === refId);
  if (ref)
    return {
      from: ref.id,
      label: `photo "${ref.name}"`,
      mean: ref.stats.mean,
      contrast: ref.stats.contrast,
      sat: ref.stats.sat,
      ratio: [...ref.stats.ratio],
      borderMean: ref.stats.borderMean,
      aspect: ref.stats.aspect,
    };
  return {
    from: null,
    label: 'the set median',
    mean: median(shots.map((s) => s.stats.mean)),
    contrast: median(shots.map((s) => s.stats.contrast)),
    sat: median(shots.map((s) => s.stats.sat)),
    ratio: [median(shots.map((s) => s.stats.ratio[0])), median(shots.map((s) => s.stats.ratio[1]))],
    borderMean: median(shots.map((s) => s.stats.borderMean)),
    aspect: median(shots.map((s) => s.stats.aspect)),
  };
}

const pctOff = (v, t) => (t ? (v - t) / t : 0);

/**
 * Per-photo deltas against the target plus a 0–100 match score for the whole set.
 * `deltas` are signed fractions (+0.18 = 18% brighter than the reference).
 */
export function setReport(shots, refId = null) {
  const target = setTarget(shots, refId);
  const rows = shots.map((s, i) => {
    const d = {
      exposure: pctOff(s.stats.mean, target.mean),
      contrast: pctOff(s.stats.contrast, target.contrast),
      sat: pctOff(s.stats.sat, target.sat),
      warm: pctOff(s.stats.ratio[0], target.ratio[0]),
      cool: pctOff(s.stats.ratio[1], target.ratio[1]),
      bg: pctOff(s.stats.borderMean, target.borderMean),
      aspect: pctOff(s.stats.aspect, target.aspect),
    };
    const flags = [];
    const pc = (x) => `${Math.abs(Math.round(x * 100))}%`;
    if (Math.abs(d.exposure) > 0.12) flags.push({ level: Math.abs(d.exposure) > 0.25 ? 'warn' : 'info', text: `${pc(d.exposure)} ${d.exposure > 0 ? 'brighter' : 'darker'} than ${target.label}` });
    if (Math.abs(d.warm) > 0.05) flags.push({ level: Math.abs(d.warm) > 0.1 ? 'warn' : 'info', text: `white balance is ${d.warm > 0 ? 'warmer' : 'cooler'} — reds sit ${pc(d.warm)} off` });
    if (Math.abs(d.cool) > 0.06) flags.push({ level: 'info', text: `blues sit ${pc(d.cool)} ${d.cool > 0 ? 'high' : 'low'}` });
    if (Math.abs(d.sat) > 0.15) flags.push({ level: Math.abs(d.sat) > 0.3 ? 'warn' : 'info', text: `colour is ${pc(d.sat)} ${d.sat > 0 ? 'more' : 'less'} saturated` });
    if (Math.abs(d.contrast) > 0.18) flags.push({ level: 'info', text: `contrast ${pc(d.contrast)} ${d.contrast > 0 ? 'higher' : 'flatter'}` });
    if (Math.abs(d.bg) > 0.15) flags.push({ level: 'info', text: `background tone ${pc(d.bg)} ${d.bg > 0 ? 'lighter' : 'darker'} — a set reads better on one backdrop` });
    if (Math.abs(d.aspect) > 0.02) flags.push({ level: 'warn', text: `crop is ${s.width}×${s.height} while the set is about ${target.aspect.toFixed(2)}:1 — Etsy crops thumbnails square, so mixed crops lose different edges` });
    if (Math.min(s.width, s.height) < 2000) flags.push({ level: Math.min(s.width, s.height) < 1200 ? 'warn' : 'info', text: `${s.width}×${s.height} — Etsy wants 2000px on the short side for zoom` });
    const off = (Math.abs(d.exposure) * 1.2 + Math.abs(d.warm) * 2.4 + Math.abs(d.cool) * 1.6 + Math.abs(d.sat) * 0.9 + Math.abs(d.contrast) * 0.6 + Math.abs(d.bg) * 0.5) / 7.2;
    return { id: s.id, i, name: s.name, deltas: d, flags, match: Math.round(Math.max(0, 1 - off * 4) * 100) };
  });
  const score = Math.round(rows.reduce((a, r) => a + r.match, 0) / Math.max(1, rows.length));
  const sizes = new Set(shots.map((s) => `${s.width}x${s.height}`));
  const notes = [];
  if (sizes.size > 1) notes.push(`${sizes.size} different image sizes in the set — export them all at the same size (2000×2000 is the safe default).`);
  if (score >= 90) notes.push('The set already reads as one shoot.');
  return { target, rows, score, notes };
}

/* --------------------------------------------------------------- correction */

const MAX_SIDE = 3000;

/**
 * The correction curves for one photo, kept separate from any canvas so the maths
 * can be checked on its own.
 *   gainR/gainB  white balance, as a multiplier on the red and blue channels
 *   gamma        exposure: out = in^gamma, so 0 stays 0 and 255 stays 255
 *   contrast     scale around mid grey
 *   saturation   distance from luma
 */
export function matchCurves(st, target, strength = 1) {
  const mix = (now, want) => now + (want - now) * strength;
  const from = clamp(st.mean, 4, 251) / 255;
  const to = clamp(mix(st.mean, target.mean), 4, 251) / 255;
  return {
    gainR: clamp(mix(st.ratio[0], target.ratio[0]) / (st.ratio[0] || 1), 0.75, 1.35),
    gainB: clamp(mix(st.ratio[1], target.ratio[1]) / (st.ratio[1] || 1), 0.75, 1.35),
    gamma: clamp(Math.log(to) / Math.log(from), 0.4, 2.2),
    contrast: clamp(mix(st.contrast, target.contrast) / (st.contrast || 1), 0.7, 1.4),
    saturation: st.sat > 0.002 ? clamp(mix(st.sat, target.sat) / st.sat, 0.6, 1.5) : 1,
  };
}

/** One channel's 256-entry lookup table from those curves. */
export function channelLut(gain, gamma, contrast) {
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = clamp(v * gain) / 255;
    x = Math.pow(x, gamma);           // exposure — brightens when gamma < 1
    x = 0.5 + (x - 0.5) * contrast;   // contrast around mid grey
    lut[v] = clamp(x * 255);
  }
  return lut;
}

/**
 * Re-renders one photo toward `target`. Returns { blob, url, width, height, img }.
 * `strength` 0–1 decides how far it moves (1 = all the way to the reference).
 */
export async function harmonize(shot, target, { strength = 1, quality = 0.92 } = {}) {
  const sc = Math.min(1, MAX_SIDE / Math.max(shot.width, shot.height));
  const W = Math.round(shot.width * sc), H = Math.round(shot.height * sc);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(shot.img, 0, 0, W, H);
  const id = ctx.getImageData(0, 0, W, H);
  const px = id.data;

  const c = matchCurves(shot.stats, target, strength);
  const lut = [
    channelLut(c.gainR, c.gamma, c.contrast),
    channelLut(1, c.gamma, c.contrast),
    channelLut(c.gainB, c.gamma, c.contrast),
  ];
  const sg = c.saturation;
  for (let i = 0; i < px.length; i += 4) {
    const r = lut[0][px[i]], g = lut[1][px[i + 1]], b = lut[2][px[i + 2]];
    if (sg === 1) {
      px[i] = r; px[i + 1] = g; px[i + 2] = b;
    } else {
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      px[i] = clamp(y + (r - y) * sg);
      px[i + 1] = clamp(y + (g - y) * sg);
      px[i + 2] = clamp(y + (b - y) * sg);
    }
  }
  ctx.putImageData(id, 0, 0);

  const blob = await new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('Could not re-encode the photo'))), 'image/jpeg', quality));
  const url = URL.createObjectURL(blob);
  const img = await new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('Corrected photo failed to load'));
    im.src = url;
  });
  return { blob, url, width: W, height: H, img, applied: c };
}
