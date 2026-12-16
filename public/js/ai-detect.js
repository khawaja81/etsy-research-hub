// AI image detection — heuristic forensics that run entirely in the browser.
// Two independent layers: file metadata (strong, but easily stripped) and
// pixel statistics (weak individually, useful combined). Never a verdict.

const AI_TOKENS = [
  ['stable diffusion', 'Stable Diffusion'], ['stablediffusion', 'Stable Diffusion'], ['sdxl', 'SDXL'],
  ['automatic1111', 'AUTOMATIC1111'], ['comfyui', 'ComfyUI'], ['invokeai', 'InvokeAI'], ['novelai', 'NovelAI'],
  ['midjourney', 'Midjourney'], ['dall-e', 'DALL·E'], ['dalle', 'DALL·E'], ['openai', 'OpenAI'],
  ['adobe firefly', 'Adobe Firefly'], ['firefly', 'Adobe Firefly'], ['ideogram', 'Ideogram'],
  ['leonardo.ai', 'Leonardo.Ai'], ['playground ai', 'Playground AI'], ['nightcafe', 'NightCafe'],
  ['craiyon', 'Craiyon'], ['bing image creator', 'Bing Image Creator'], ['designer.microsoft', 'MS Designer'],
  ['recraft', 'Recraft'], ['seaart', 'SeaArt'], ['flux.1', 'FLUX'], ['black-forest-labs', 'FLUX'],
  ['imagen', 'Google Imagen'], ['gemini', 'Google Gemini'], ['grok', 'Grok Imagine'],
  ['trainedalgorithmicmedia', 'C2PA: AI-generated'], ['compositewithtrainedalgorithmicmedia', 'C2PA: partly AI'],
];

const EDITOR_TOKENS = ['adobe photoshop', 'lightroom', 'gimp', 'affinity photo', 'capture one', 'darktable', 'snapseed', 'canva'];

// Sizes diffusion models emit natively. Every one is a multiple of 64.
const AI_DIMS = new Set([512, 576, 640, 704, 768, 832, 896, 960, 1024, 1088, 1152, 1216, 1280, 1344,
  1408, 1472, 1536, 1600, 1664, 1728, 1792, 1856, 1920, 2048, 2304, 2560, 3072, 4096]);

/* ---------------------------------- container + metadata ---------------------------------- */

function kindOf(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) return 'webp';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'gif';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'heif/avif';
  return 'unknown';
}

const latin1 = (b, from, to) => {
  let s = '';
  for (let i = from; i < to; i++) s += String.fromCharCode(b[i]);
  return s;
};

const EXIF_TAGS = {
  0x010f: 'Make', 0x0110: 'Model', 0x0131: 'Software', 0x0132: 'DateTime', 0x013b: 'Artist',
  0x8298: 'Copyright', 0x829a: 'ExposureTime', 0x829d: 'FNumber', 0x8827: 'ISO',
  0x9003: 'DateTimeOriginal', 0x920a: 'FocalLength', 0x9286: 'UserComment',
  0xa002: 'PixelXDimension', 0xa003: 'PixelYDimension', 0xa433: 'LensMake', 0xa434: 'LensModel',
};
const TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

function readExif(b, tiffStart) {
  const out = {};
  const le = b[tiffStart] === 0x49;
  const dv = new DataView(b.buffer, b.byteOffset);
  const u16 = (o) => dv.getUint16(o, le);
  const u32 = (o) => dv.getUint32(o, le);
  if (u16(tiffStart + 2) !== 0x2a) return out;

  const readIfd = (offset, depth) => {
    if (offset <= 0 || offset + 2 > b.length || depth > 3) return;
    const n = u16(offset);
    if (n > 512) return;
    for (let i = 0; i < n; i++) {
      const e = offset + 2 + i * 12;
      if (e + 12 > b.length) return;
      const tag = u16(e), type = u16(e + 2), count = u32(e + 4);
      const bytes = (TYPE_SIZE[type] || 0) * count;
      if (!bytes || bytes > 1 << 20) continue;
      const vo = bytes <= 4 ? e + 8 : tiffStart + u32(e + 8);
      if (vo < 0 || vo + bytes > b.length) continue;

      if (tag === 0x8769 || tag === 0xa005) { readIfd(tiffStart + u32(e + 8), depth + 1); continue; }
      if (tag === 0x8825) { out.GPS = true; continue; }

      const name = EXIF_TAGS[tag];
      if (!name) continue;
      if (type === 2) out[name] = latin1(b, vo, vo + bytes).replace(/\0+$/, '').trim();
      else if (type === 3) out[name] = u16(vo);
      else if (type === 4) out[name] = u32(vo);
      else if (type === 5 || type === 10) {
        const den = u32(vo + 4);
        out[name] = den ? +(u32(vo) / den).toFixed(4) : null;
      }
    }
    const next = offset + 2 + n * 12;
    if (depth === 0 && next + 4 <= b.length) readIfd(tiffStart + u32(next), depth + 1);
  };
  readIfd(tiffStart + u32(tiffStart + 4), 0);
  return out;
}

function readMeta(buf) {
  const b = new Uint8Array(buf);
  const kind = kindOf(b);
  const meta = { kind, exif: {}, text: {}, hasXmp: false, hasC2pa: false, bytes: b.length };

  if (kind === 'jpeg') {
    let i = 2;
    const dv = new DataView(buf);
    while (i + 4 < b.length && b[i] === 0xff) {
      const marker = b[i + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      if (marker === 0xda) break;
      const len = dv.getUint16(i + 2);
      const seg = i + 4;
      if (len < 2 || seg + len - 2 > b.length) break;
      const head = latin1(b, seg, Math.min(seg + 32, b.length));
      if (marker === 0xe1 && head.startsWith('Exif\0\0')) Object.assign(meta.exif, readExif(b, seg + 6));
      if (marker === 0xe1 && head.includes('ns.adobe.com/xap')) meta.hasXmp = true;
      if (marker === 0xeb || head.includes('c2pa')) meta.hasC2pa ||= head.includes('c2pa');
      if (marker === 0xfe) meta.text.Comment = latin1(b, seg, seg + len - 2).slice(0, 400);
      i = seg + len - 2;
    }
  } else if (kind === 'png') {
    let i = 8;
    const dv = new DataView(buf);
    while (i + 8 <= b.length) {
      const len = dv.getUint32(i);
      const type = latin1(b, i + 4, i + 8);
      const data = i + 8;
      if (len > b.length) break;
      if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
        const raw = latin1(b, data, Math.min(data + Math.min(len, 4000), b.length));
        const z = raw.indexOf('\0');
        const key = z < 0 ? raw : raw.slice(0, z);
        meta.text[key] = type === 'zTXt' ? '(compressed)' : raw.slice(z + 1).replace(/\0/g, ' ').trim().slice(0, 600);
      }
      if (type === 'eXIf') Object.assign(meta.exif, readExif(b, data));
      if (type === 'caBX') meta.hasC2pa = true;
      if (type === 'IEND') break;
      i = data + len + 4;
    }
  } else if (kind === 'webp') {
    let i = 12;
    const dv = new DataView(buf);
    while (i + 8 <= b.length) {
      const type = latin1(b, i, i + 4);
      const len = dv.getUint32(i + 4, true);
      const data = i + 8;
      if (len > b.length) break;
      if (type === 'EXIF') Object.assign(meta.exif, readExif(b, data + (latin1(b, data, data + 6) === 'Exif\0\0' ? 6 : 0)));
      if (type === 'XMP ') meta.hasXmp = true;
      i = data + len + (len & 1);
    }
  }

  // Generator fingerprints anywhere in the first/last slice of the file.
  const scan = (latin1(b, 0, Math.min(b.length, 300000)) +
    latin1(b, Math.max(0, b.length - 80000), b.length)).toLowerCase();
  meta.hasC2pa ||= scan.includes('c2pa') || scan.includes('contentcredentials');
  meta.hasXmp ||= scan.includes('ns.adobe.com/xap');
  meta.generators = [...new Set(AI_TOKENS.filter(([t]) => scan.includes(t)).map(([, n]) => n))];
  meta.editors = [...new Set(EDITOR_TOKENS.filter((t) => scan.includes(t)))];
  return meta;
}

/* ---------------------------------- pixel statistics ---------------------------------- */

function pixelStats(data, w, h) {
  const px = (x, y, c) => data[(y * w + x) * 4 + c];
  const lum = new Float32Array(w * h);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) lum[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];

  // Laplacian residual per channel — isolates high-frequency content (sensor noise).
  const res = [0, 1, 2].map((c) => {
    const r = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++)
        r[y * w + x] = 4 * px(x, y, c) - px(x - 1, y, c) - px(x + 1, y, c) - px(x, y - 1, c) - px(x, y + 1, c);
    return r;
  });

  // Block variance, so noise is measured only where the image is flat.
  const bw = Math.floor(w / 8), bh = Math.floor(h / 8);
  const blocks = [];
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      let s = 0, s2 = 0;
      for (let y = by * 8; y < by * 8 + 8; y++)
        for (let x = bx * 8; x < bx * 8 + 8; x++) { const v = lum[y * w + x]; s += v; s2 += v * v; }
      blocks.push({ bx, by, v: s2 / 64 - (s / 64) ** 2 });
    }
  }
  blocks.sort((a, b2) => a.v - b2.v);
  const flat = blocks.slice(Math.floor(blocks.length * 0.05), Math.max(8, Math.floor(blocks.length * 0.3)));

  const sigmaOf = (r) => {
    const vals = [];
    for (const bk of flat)
      for (let y = bk.by * 8 + 1; y < bk.by * 8 + 7; y++)
        for (let x = bk.bx * 8 + 1; x < bk.bx * 8 + 7; x++) vals.push(Math.abs(r[y * w + x]));
    if (!vals.length) return 0;
    vals.sort((a, b2) => a - b2);
    return (vals[vals.length >> 1] * 1.4826) / Math.sqrt(20);
  };
  const sigmas = res.map(sigmaOf);
  const noise = sigmas[1];
  const nz = sigmas.filter((s) => s > 0.01);
  const balance = nz.length === 3 ? Math.max(...sigmas) / Math.min(...sigmas) : 1;

  // JPEG 8x8 blocking: edge strength on block borders vs inside them.
  let onEdge = 0, onEdgeN = 0, inner = 0, innerN = 0;
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const d = Math.abs(lum[y * w + x] - lum[y * w + x - 1]);
      if (x % 8 === 0) { onEdge += d; onEdgeN++; } else { inner += d; innerN++; }
    }
  const blockiness = innerN && onEdgeN ? (onEdge / onEdgeN) / Math.max(0.2, inner / innerN) : 1;

  // Periodic grid from upsampling layers: residual autocorrelation at small lags.
  const ac = (lag) => {
    let num = 0, den = 0;
    for (let y = 1; y < h - 1; y += 2)
      for (let x = 1; x < w - 1 - lag; x += 1) {
        const a = res[1][y * w + x], b2 = res[1][y * w + x + lag];
        num += a * b2; den += a * a;
      }
    return den ? num / den : 0;
  };
  const lags = [2, 4, 8, 16].map((l) => Math.abs(ac(l)));
  const gridPeak = Math.max(...lags) / Math.max(0.004, lags.reduce((a, b2) => a + b2, 0) / lags.length);

  // Focus falloff: real lenses leave some tiles sharp and others soft.
  const tiles = [];
  for (let ty = 0; ty + 32 <= h; ty += 32)
    for (let tx = 0; tx + 32 <= w; tx += 32) {
      let s = 0;
      for (let y = ty + 1; y < ty + 31; y++) for (let x = tx + 1; x < tx + 31; x++) s += Math.abs(res[1][y * w + x]);
      tiles.push(s / 900);
    }
  const tMean = tiles.reduce((a, b2) => a + b2, 0) / (tiles.length || 1);
  const tSd = Math.sqrt(tiles.reduce((a, b2) => a + (b2 - tMean) ** 2, 0) / (tiles.length || 1));
  const edgeCv = tMean > 0.05 ? tSd / tMean : 0;

  // Colour: generators lean saturated and rarely clip.
  let sat = 0, clipped = 0, n = 0;
  for (let p = 0; p < data.length; p += 4 * 7) {
    const r = data[p], g = data[p + 1], b2 = data[p + 2];
    const mx = Math.max(r, g, b2), mn = Math.min(r, g, b2);
    sat += mx ? (mx - mn) / mx : 0;
    if (mx === 255 || mn === 0) clipped++;
    n++;
  }
  return { noise, balance, blockiness, gridPeak, edgeCv, sat: sat / n, clipped: clipped / n };
}

/* ---------------------------------- scoring ---------------------------------- */

const sig = (label, verdict, strength, weight, detail) => ({ label, verdict, strength, weight, detail });

function score(meta, st, w, h) {
  const S = [];
  const e = meta.exif;
  const hasCam = !!(e.Make || e.Model);
  const hasShot = e.ExposureTime != null || e.FNumber != null || e.ISO != null;

  if (meta.generators.length)
    S.push(sig('Generator fingerprint in file', 'ai', 1, 6, `Found: ${meta.generators.join(', ')}`));

  const promptKey = Object.keys(meta.text).find((k) => /^(parameters|prompt|workflow|sd-metadata|dream)$/i.test(k));
  if (promptKey)
    S.push(sig('Generation prompt embedded', 'ai', 1, 6, `PNG text chunk "${promptKey}" carries generator settings.`));

  if (hasCam && hasShot)
    S.push(sig('Camera EXIF present', 'real', 1, 3, `${[e.Make, e.Model].filter(Boolean).join(' ')} with exposure data — hard to fake accidentally.`));
  else if (hasCam)
    S.push(sig('Camera make/model only', 'real', 0.55, 2.2, `${[e.Make, e.Model].filter(Boolean).join(' ')}, but no exposure settings.`));

  if (e.GPS) S.push(sig('GPS coordinates', 'real', 0.8, 1.5, 'Location was recorded at capture.'));
  if (e.LensModel) S.push(sig('Lens recorded', 'real', 0.7, 1.2, String(e.LensModel)));

  if (meta.hasC2pa && !meta.generators.length)
    S.push(sig('Content Credentials attached', 'neutral', 0, 0.3, 'C2PA manifest found — open it at contentcredentials.org/verify for the real provenance.'));

  if (!hasCam && !meta.generators.length && !promptKey)
    S.push(sig('No camera metadata', 'ai', 0.35, 1.2, 'Absent in AI output — but Etsy, WhatsApp and most CDNs also strip it from real photos.'));

  if (meta.editors.length && !hasCam)
    S.push(sig('Editor signature', 'neutral', 0, 0.4, `Saved by ${meta.editors.join(', ')} — says nothing about origin.`));

  const div64 = w % 64 === 0 && h % 64 === 0;
  if (div64 && AI_DIMS.has(w) && AI_DIMS.has(h))
    S.push(sig('Native generator dimensions', 'ai', 0.7, 1.8, `${w}×${h} is a standard diffusion output size.`));
  else if (div64)
    S.push(sig('Both sides divisible by 64', 'ai', 0.35, 0.9, `${w}×${h} — common for generators, uncommon for cameras.`));
  else if (w % 8 !== 0 || h % 8 !== 0)
    S.push(sig('Irregular dimensions', 'real', 0.3, 0.8, `${w}×${h} looks cropped or camera-native.`));

  const compressed = st.blockiness > 1.18;
  const nw = compressed ? 1.0 : 2.0;
  if (st.noise < 0.35)
    S.push(sig('No sensor noise', 'ai', 0.9, nw, `Flat-area noise σ≈${st.noise.toFixed(2)}. Real sensors leave a grain floor.`));
  else if (st.noise < 0.8)
    S.push(sig('Very low sensor noise', 'ai', 0.5, nw, `σ≈${st.noise.toFixed(2)} — low for a photo, typical after denoising or generation.`));
  else if (st.noise > 1.6)
    S.push(sig('Sensor-like noise floor', 'real', 0.6, nw, `σ≈${st.noise.toFixed(2)} across flat regions.`));

  if (st.balance > 1.35)
    S.push(sig('Per-channel noise imbalance', 'real', 0.7, 1.2, `R/G/B noise ratio ${st.balance.toFixed(2)} — the signature of Bayer demosaicing.`));
  else if (st.balance < 1.06 && st.noise > 0.05)
    S.push(sig('Identical noise in all channels', 'ai', 0.6, 1.2, `Ratio ${st.balance.toFixed(2)} — no demosaicing stage.`));

  if (st.gridPeak > 1.3)
    S.push(sig('Periodic grid artefact', 'ai', 0.6, 1.0, `Autocorrelation peak ${st.gridPeak.toFixed(2)} at a power-of-two lag — upsampling layers leave this.`));

  if (st.edgeCv < 0.45 && st.edgeCv > 0)
    S.push(sig('Uniform sharpness', 'ai', 0.4, 0.7, 'Detail is evenly spread, with no depth-of-field falloff.'));
  else if (st.edgeCv > 0.95)
    S.push(sig('Focus falloff', 'real', 0.35, 0.7, 'Sharpness varies across the frame like an optical lens.'));

  if (st.sat > 0.45 && st.clipped < 0.002)
    S.push(sig('Saturated but never clipping', 'ai', 0.3, 0.6, `Mean saturation ${(st.sat * 100) | 0}% with almost no blown pixels.`));

  if (compressed)
    S.push(sig('Recompression detected', 'neutral', 0, 0.3, `8×8 blocking ratio ${st.blockiness.toFixed(2)} — heavy JPEG weakens every pixel test below.`));

  const z = S.reduce((a, s) => a + s.weight * s.strength * (s.verdict === 'ai' ? 1 : s.verdict === 'real' ? -1 : 0), 0);
  const decisive = S.reduce((a, s) => a + (s.verdict === 'neutral' ? 0 : s.weight * s.strength), 0);
  const confidence = decisive >= 5 ? 'high' : decisive >= 2.4 ? 'medium' : 'low';

  // Thin evidence must land near 50, not at a confident-looking number, and pixel
  // statistics on their own are never strong enough to justify the extremes.
  let aiScore = Math.round(100 / (1 + Math.exp(-z * 0.85 * Math.min(1, decisive / 4))));
  if (!meta.generators.length && !promptKey && !hasCam) aiScore = Math.min(92, Math.max(8, aiScore));

  S.sort((a, b) => b.weight * b.strength - a.weight * a.strength);
  return { aiScore, confidence, signals: S };
}

/* ---------------------------------- entry point ---------------------------------- */

export async function analyzeImage(file) {
  const buf = await file.arrayBuffer();
  const meta = readMeta(buf);
  if (meta.kind === 'unknown' || meta.kind === 'heif/avif') {
    if (meta.kind === 'heif/avif') throw new Error('HEIC/AVIF cannot be read here. Export as JPEG or PNG and try again.');
    throw new Error('Not a JPEG, PNG, WebP or GIF file.');
  }

  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error('This browser could not decode the image.'); }
  const w = bmp.width, h = bmp.height;

  // Pixel tests need native resolution — scaling destroys noise. Crop the centre instead.
  const cw = Math.min(w, 900), ch = Math.min(h, 900);
  const cv = new OffscreenCanvas(cw, ch);
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, (w - cw) >> 1, (h - ch) >> 1, cw, ch, 0, 0, cw, ch);
  const st = pixelStats(ctx.getImageData(0, 0, cw, ch).data, cw, ch);

  // A small preview for the UI.
  const pw = Math.min(w, 420), scale = pw / w;
  const pv = new OffscreenCanvas(pw, Math.max(1, Math.round(h * scale)));
  pv.getContext('2d').drawImage(bmp, 0, 0, pv.width, pv.height);
  const preview = URL.createObjectURL(await pv.convertToBlob({ type: 'image/jpeg', quality: 0.8 }));
  bmp.close();

  return { ...score(meta, st, w, h), meta, stats: st, width: w, height: h, preview, name: file.name, size: file.size };
}
