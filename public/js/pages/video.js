import { $, esc, toast, store, errorBox } from '../ui.js';
import { loadShot, analyzeShot, buildScript, captionFor, totalDuration, recordVideo, playPreview, pickMime, supported, PRESETS, STYLES, ROLES } from '../video-maker.js';
import { analyzeImage } from '../ai-detect.js';
import { setReport, setTarget, harmonize } from '../photo-set.js';
import { guardVideo, dropTerm, saysAi, DISCLOSURES, AI_SCORE_LEAN } from '../listing-guard.js';

/*
 * Listing Video Maker — drop the product photos in, the page reads each one
 * (sharpness, exposure, background, where the product sits, and how likely it is
 * to be AI-generated), matches the whole set to one look, checks every caption
 * against Etsy's rules, and records a finished listing video on a canvas.
 * Nothing leaves the browser.
 */

const FOCUS = { quality: 'Quality & finish', production: 'How it is made', gift: 'Gift / everyday use' };

const ITEM_TYPES = {
  handmade: 'Handmade — I make it myself',
  digital: 'Digital download / printable',
  pod: 'Print on demand (production partner)',
  'supply-resell': 'Craft supply or resold item',
};

const DEFAULTS = {
  product: '', material: '', place: '', shop: '', price: '', cta: 'Now on Etsy', ship: 'ships in 1–2 days',
  specs: ['', '', ''],
  preset: 'square', style: 'clean', focus: 'quality', shotDur: 2.6, intro: true, outro: true,
  itemType: 'handmade', disclose: false, disclosureText: '', matchRef: '',
  forEtsy: true, confirmReal: false,
};

let shots = [];
let stopPreview = null;
let lastUrl = null;

function cleanup() {
  stopPreview?.();
  stopPreview = null;
  shots.forEach((s) => URL.revokeObjectURL(s.url));
  shots = [];
  if (lastUrl) URL.revokeObjectURL(lastUrl);
  lastUrl = null;
}

const qColor = (q) => (q >= 75 ? '#15803d' : q >= 55 ? '#a16207' : '#dc2626');
const LEVEL = { error: ['#dc2626', '✕'], warn: ['#b45309', '!'], info: ['#0d9488', 'i'] };

function aiBadge(s) {
  if (!s.ai) return '';
  const n = s.ai.aiScore;
  const col = n >= AI_SCORE_LEAN ? '#dc2626' : n >= 45 ? '#a16207' : '#15803d';
  const label = n >= 75 ? 'Likely AI' : n >= AI_SCORE_LEAN ? 'Leaning AI' : n >= 45 ? 'Unclear' : 'Camera-like';
  return `<span class="small" style="color:${col};font-weight:700" title="AI Image Checker: ${n}%, ${esc(s.ai.confidence)} confidence">${label} ${n}%</span>`;
}

function shotCard(s, i, n, row) {
  return `<div class="card stack" data-shot="${s.id}" style="gap:10px">
    <div class="row" style="gap:12px;align-items:flex-start">
      <img src="${s.url}" alt="" style="width:92px;height:92px;object-fit:cover;border-radius:8px;flex:none">
      <div style="flex:1;min-width:0">
        <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
          <strong style="font-size:13px">Scene ${i + 1}</strong>
          ${aiBadge(s)}
          <span class="spacer"></span>
          <span class="small" style="color:${qColor(s.quality)};font-weight:700">Quality ${s.quality}%</span>
          ${row ? `<span class="small" style="color:${qColor(row.match)};font-weight:700" title="How close this photo sits to the rest of the set">Match ${row.match}%</span>` : ''}
        </div>
        <div class="muted small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.name)} · ${s.width}×${s.height}${s.matched ? ' · colour-matched' : ''}</div>
        <div class="row" style="gap:6px;margin-top:8px">
          <button class="btn ghost xs" data-move="-1" ${i === 0 ? 'disabled' : ''} title="Move earlier">↑</button>
          <button class="btn ghost xs" data-move="1" ${i === n - 1 ? 'disabled' : ''} title="Move later">↓</button>
          <button class="btn ghost xs" data-ref="1" title="Match the other photos to this one">Use as reference</button>
          <button class="btn ghost xs" data-del="1" title="Remove">✕</button>
        </div>
      </div>
    </div>
    <label class="field">Shot type<select class="input" data-role>
      ${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${k === s.role ? 'selected' : ''}>${esc(v)}</option>`).join('')}
    </select></label>
    <label class="field">Caption on screen<input class="input" data-caption value="${esc(s.caption ?? '')}" placeholder="caption"></label>
    <div class="muted small">${s.qualityParts.map((p) => `<span title="${esc(p.note)}">${esc(p.k)} ${p.v}%</span>`).join(' · ')}</div>
    ${row && row.flags.length ? `<ul class="muted small" style="margin:0;padding-left:16px">${row.flags.map((f) => `<li>${esc(f.text)}</li>`).join('')}</ul>` : ''}
    ${s.tips.length ? `<ul class="muted small" style="margin:0;padding-left:16px">${s.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
  </div>`;
}

export async function render(view) {
  const v = { ...DEFAULTS, ...store.get('video-maker', {}) };
  if (!Array.isArray(v.specs)) v.specs = [...DEFAULTS.specs];
  window.addEventListener('hashchange', cleanup, { once: true });

  const mime = pickMime();
  const can = supported();

  view.innerHTML = `
    <div class="page-head"><div>
      <h1>Listing Video Maker</h1>
      <p>Drop your own product photos in. Each one is measured in the browser — sharpness, exposure, colour, background, and how likely it is to be AI-generated — then the whole set is matched to one look, every caption is checked against Etsy's rules, and the video is recorded on a canvas. No upload, no API.</p>
    </div></div>

    ${can ? '' : '<div class="notice bad"><div>⚠️</div><div>This browser cannot record a canvas video. Use Chrome or Edge on a desktop.</div></div>'}

    <div class="card" id="v-drop" style="border:2px dashed rgba(128,128,128,.4);text-align:center;padding:30px;cursor:pointer">
      <p style="margin:0 0 6px"><strong>Drop product photos here</strong> or click to choose</p>
      <p class="muted small" style="margin:0">3–8 photos works best · they stay on your device</p>
      <input type="file" id="v-file" accept="image/*" multiple hidden>
    </div>

    <div class="grid split-wide" style="margin-top:18px">
      <div class="stack">
        <div class="card stack">
          <h3 style="margin:0">Product</h3>
          <div class="field-row">
            <label class="field">Product name (title card)<input class="input" data-k="product" value="${esc(v.product)}" placeholder="Hand-poured soy candle"></label>
            <label class="field">What this item is<select class="input" data-k="itemType">${Object.entries(ITEM_TYPES).map(([k, l]) => `<option value="${k}" ${k === v.itemType ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
            <label class="field">Material<input class="input" data-k="material" value="${esc(v.material)}" placeholder="soy wax &amp; cotton wick"></label>
            <label class="field">Made in<input class="input" data-k="place" value="${esc(v.place)}" placeholder="Sialkot, Pakistan"></label>
            <label class="field">Shop name (corner chip)<input class="input" data-k="shop" value="${esc(v.shop)}" placeholder="MyShop"></label>
            <label class="field">Price chip<input class="input" data-k="price" value="${esc(v.price)}" placeholder="$28"></label>
            <label class="field">Closing line<input class="input" data-k="cta" value="${esc(v.cta)}"></label>
          </div>
          <div>
            <div class="muted small" style="margin-bottom:6px">Spec card — up to three facts buyers ask for (size, material, shipping). Leave blank to skip the card.</div>
            <div class="stack" style="gap:6px">
              ${v.specs.map((s, i) => `<input class="input" data-spec="${i}" value="${esc(s)}" placeholder="${['Made to order, not mass produced', '20 cm × 12 cm, 400 g', 'Ships worldwide in 1–2 days'][i]}">`).join('')}
            </div>
          </div>
        </div>

        <div class="card stack">
          <h3 style="margin:0">Video</h3>
          <div class="field-row">
            <label class="field">Format<select class="input" data-k="preset">${Object.entries(PRESETS).map(([k, p]) => `<option value="${k}" ${k === v.preset ? 'selected' : ''}>${esc(p.label)} — ${esc(p.note)}</option>`).join('')}</select></label>
            <label class="field">Look<select class="input" data-k="style">${Object.entries(STYLES).map(([k, s]) => `<option value="${k}" ${k === v.style ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
            <label class="field">Caption angle<select class="input" data-k="focus">${Object.entries(FOCUS).map(([k, l]) => `<option value="${k}" ${k === v.focus ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
            <label class="field">Seconds per photo<input class="input" type="number" min="1.2" max="5" step="0.2" data-k="shotDur" value="${esc(v.shotDur)}"></label>
          </div>
          <div class="row" style="gap:16px;flex-wrap:wrap">
            <label class="row" style="gap:6px"><input type="checkbox" data-k="intro" ${v.intro ? 'checked' : ''}> <span>Title card at the start</span></label>
            <label class="row" style="gap:6px"><input type="checkbox" data-k="outro" ${v.outro ? 'checked' : ''}> <span>Shop card at the end</span></label>
            <label class="row" style="gap:6px" title="Turn off only if this video is for Instagram, TikTok or Pinterest instead of an Etsy listing"><input type="checkbox" data-k="forEtsy" ${v.forEtsy ? 'checked' : ''}> <span>This is for an Etsy listing</span></label>
            <button class="btn ghost sm" id="v-rewrite" type="button">Rewrite captions</button>
          </div>
          <div id="v-length" class="muted small"></div>
          <div class="row" style="gap:8px;flex-wrap:wrap">
            <button class="btn secondary" id="v-preview" type="button">Preview</button>
            <button class="btn" id="v-build" type="button" ${can ? '' : 'disabled'}>Build video</button>
            <span class="spacer"></span>
            <span class="muted small">${mime ? `records as <code>${esc(mime.split(';')[0])}</code>` : ''}</span>
          </div>
          <div id="v-progress"></div>
        </div>

        <div class="card stack" id="v-match">
          <h3 style="margin:0">Photo set match</h3>
          <p class="muted small" style="margin:0">Buyers see all the photos in one strip, so one warm shot or one dark shot makes the whole shop look careless. This compares colour, white balance, exposure, contrast and crop across the set and can correct them to one reference.</p>
          <div id="v-match-body"></div>
        </div>

        <div class="card stack" id="v-policy">
          <h3 style="margin:0">Etsy policy check</h3>
          <div id="v-policy-body"></div>
        </div>

        <div class="card">
          <h4 style="margin:0 0 8px">Scenes</h4>
          <div id="v-shots" class="stack"><p class="muted small" style="margin:0">No photos yet.</p></div>
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <h4 style="margin:0 0 10px">Preview</h4>
          <canvas id="v-canvas" style="width:100%;max-width:420px;border-radius:10px;display:block;background:#111;margin:0 auto"></canvas>
          <p class="muted small" style="margin:10px 0 0">The preview loops at screen refresh rate. The recorded file runs at 30fps and looks the same.</p>
        </div>
        <div class="card" id="v-out"></div>
        <div class="card">
          <h4 style="margin:0 0 8px">What Etsy accepts</h4>
          <ul class="muted small" style="margin:0;padding-left:18px;line-height:1.7">
            <li>One video per listing, <strong>5 to 15 seconds</strong>, no sound — Etsy mutes it anyway, so captions do the talking.</li>
            <li>Square or vertical both work; square matches the listing thumbnails.</li>
            <li>Etsy takes <code>.mp4</code> and <code>.mov</code>. ${mime && mime.startsWith('video/mp4') ? 'Your browser records MP4 directly, so the file uploads as-is.' : 'Your browser only records <code>.webm</code> — convert it to MP4 (CapCut, VLC, HandBrake) before uploading to Etsy. It uploads straight to Instagram, TikTok and Pinterest as-is.'}</li>
            <li>Show the product in use and one making/detail shot — that pair is what lifts conversion, not effects.</li>
          </ul>
        </div>
        <div class="card">
          <h4 style="margin:0 0 8px">Why there is no "make it look human" button</h4>
          <p class="muted small" style="margin:0 0 8px">This page will match colour, exposure and crop across a set, because that is ordinary photo correction. It will not add fake grain, sensor noise or artefacts to make an AI image read as a camera photo — that only exists to defeat a detector, and the thing it hides is exactly what Etsy requires you to disclose.</p>
          <p class="muted small" style="margin:0">Etsy does not ban AI. It bans passing AI work off as handmade or as a real photograph of the item. Disclosed AI stays listed; a deception suspension is rarely reversed. See the <a href="#/policy">Policy Checker</a> and the <a href="#/ai-detect">AI Image Checker</a>.</p>
        </div>
      </div>
    </div>`;

  const out = $('#v-out', view), canvas = $('#v-canvas', view), prog = $('#v-progress', view);
  const save = () => store.set('video-maker', v);

  const info = () => ({
    product: v.product.trim() || 'Handmade',
    material: v.material.trim(),
    place: v.place.trim(),
    shop: v.shop.trim(),
    price: v.price.trim(),
    cta: v.cta.trim(),
    ship: v.ship,
    specs: v.specs.map((s) => s.trim()).filter(Boolean),
  });

  const anyAi = () => shots.some((s) => s.aiLikely);
  const disclosureText = () => (v.disclosureText || '').trim() || DISCLOSURES[v.itemType] || DISCLOSURES.other;

  const scenes = () =>
    buildScript(shots, info(), {
      focus: v.focus,
      shotDur: Number(v.shotDur) || 2.6,
      intro: v.intro,
      outro: v.outro,
      aiSafe: anyAi(),
      itemType: v.itemType,
      disclosure: v.disclose && anyAi() ? disclosureText() : '',
    });

  const guard = () => {
    const sc = scenes();
    return guardVideo({
      shots,
      info: info(),
      scenes: sc,
      itemType: v.itemType,
      disclosed: v.disclose && anyAi() && saysAi(disclosureText()),
      seconds: shots.length ? totalDuration(sc) : null,
      forEtsy: v.forEtsy,
      confirmedReal: v.confirmReal,
    });
  };

  let report = null; // photo-set report, recomputed on every paint

  /* ---------------------------------------------------------- painting */

  function paintLength() {
    const el = $('#v-length', view);
    if (!shots.length) return (el.innerHTML = 'Add photos to see the length.');
    const t = totalDuration(scenes());
    const ok = t >= 5 && t <= 15;
    el.innerHTML = `Length <strong>${t.toFixed(1)}s</strong> · ${shots.length} photo${shots.length > 1 ? 's' : ''} · ${PRESETS[v.preset].w}×${PRESETS[v.preset].h}
      ${ok ? '<span style="color:#15803d">— inside Etsy’s 5–15s window</span>'
        : `<span style="color:#b45309">— Etsy wants 5–15s. ${t > 15 ? 'Drop a photo or shorten each one.' : 'Add a photo or lengthen each one.'}</span>`}`;
  }

  function paintMatch() {
    const box = $('#v-match-body', view);
    if (shots.length < 2) {
      report = null;
      box.innerHTML = '<p class="muted small" style="margin:0">Add two or more photos to compare the set.</p>';
      return;
    }
    report = setReport(shots, v.matchRef || null);
    const col = qColor(report.score);
    box.innerHTML = `
      <div class="row" style="gap:12px;align-items:center;flex-wrap:wrap">
        <div><span style="font-size:26px;font-weight:700;color:${col}">${report.score}%</span>
          <span class="muted small"> set consistency</span></div>
        <span class="spacer"></span>
        <label class="field" style="margin:0;min-width:200px">Match everything to
          <select class="input" data-k="matchRef">
            <option value="" ${v.matchRef ? '' : 'selected'}>the set median (safest)</option>
            ${shots.map((s, i) => `<option value="${s.id}" ${v.matchRef === s.id ? 'selected' : ''}>photo ${i + 1} — ${esc(s.name)}</option>`).join('')}
          </select></label>
      </div>
      ${report.notes.length ? `<ul class="muted small" style="margin:8px 0 0;padding-left:18px">${report.notes.map((nq) => `<li>${esc(nq)}</li>`).join('')}</ul>` : ''}
      <table class="table small" style="margin-top:10px"><thead><tr><th>Photo</th><th>Match</th><th>Exposure</th><th>White balance</th><th>Saturation</th><th>Contrast</th></tr></thead><tbody>
        ${report.rows.map((r) => {
          const d = r.deltas, pc = (x) => (Math.abs(x) < 0.02 ? '—' : `${x > 0 ? '+' : ''}${Math.round(x * 100)}%`);
          return `<tr><td>${r.i + 1}</td><td style="color:${qColor(r.match)};font-weight:700">${r.match}%</td>
            <td>${pc(d.exposure)}</td><td>${Math.abs(d.warm) < 0.02 ? '—' : `${d.warm > 0 ? 'warmer' : 'cooler'} ${Math.abs(Math.round(d.warm * 100))}%`}</td>
            <td>${pc(d.sat)}</td><td>${pc(d.contrast)}</td></tr>`;
        }).join('')}
      </tbody></table>
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn secondary sm" id="v-harmonize" type="button">Match all photos</button>
        ${shots.some((s) => s.matched) ? '<button class="btn ghost sm" id="v-revert" type="button">Undo match</button>' : ''}
        ${shots.some((s) => s.matched) ? '<button class="btn ghost sm" id="v-dl-photos" type="button">Download matched photos</button>' : ''}
        <span class="muted small">Corrects white balance, exposure (as gamma, so nothing clips), contrast and saturation. Your original files are untouched.</span>
      </div>`;
  }

  function paintPolicy() {
    const g = guard();
    const box = $('#v-policy-body', view);
    const counts = { error: 0, warn: 0, info: 0 };
    g.issues.forEach((i) => counts[i.level] !== undefined && counts[i.level]++);
    box.innerHTML = `
      <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap">
        <strong style="color:${g.blocked ? '#dc2626' : counts.warn ? '#b45309' : '#15803d'}">
          ${g.blocked ? `${counts.error} thing${counts.error > 1 ? 's' : ''} to fix before this can be built` : counts.warn ? 'Clear, with warnings' : 'Clear'}
        </strong>
        <span class="muted small">${g.checked} line${g.checked === 1 ? '' : 's'} of on-screen text checked${g.aiShots.length ? ` · ${g.aiShots.length} photo${g.aiShots.length > 1 ? 's' : ''} reading as AI` : ''}</span>
      </div>
      ${anyAi() ? `<div class="stack" style="gap:6px;margin-top:10px;padding:10px;border-radius:8px;background:rgba(128,128,128,.08)">
        <label class="row" style="gap:6px"><input type="checkbox" data-k="disclose" ${v.disclose ? 'checked' : ''}> <span><strong>Show an AI disclosure card in the video</strong></span></label>
        <input class="input" data-k="disclosureText" value="${esc(v.disclosureText || DISCLOSURES[v.itemType] || '')}" placeholder="${esc(DISCLOSURES[v.itemType] || '')}">
        <span class="muted small">This is also the wording to put in the listing description and Etsy's "how it's made" fields. It must say AI was used — the check does not pass on a line that avoids the word.</span>
      </div>` : ''}
      ${g.issues.length ? `<div class="stack" style="gap:0;margin-top:10px">${g.issues.map((is, k) => {
        const [c, glyph] = LEVEL[is.level] || LEVEL.info;
        return `<div class="row" style="align-items:flex-start;gap:10px;padding:8px 0;border-top:1px solid rgba(128,128,128,.15)">
          <span style="color:${c};font-weight:700;min-width:14px">${glyph}</span>
          <div style="flex:1">${esc(is.message)}</div>
          ${is.fix ? `<button class="btn ghost xs" data-fix="${k}" style="white-space:nowrap">${
            is.fix.type === 'disclose' ? 'Add disclosure'
            : is.fix.type === 'confirmReal' ? 'Yes — this is what ships'
            : `Remove “${esc(is.fix.term)}”`}</button>` : ''}
        </div>`;
      }).join('')}</div>` : '<p class="muted small" style="margin:10px 0 0">Nothing to flag.</p>'}`;
    const btn = $('#v-build', view);
    if (btn) {
      btn.disabled = !can || g.blocked;
      btn.title = g.blocked ? 'Fix the policy errors above first' : '';
    }
    return g;
  }

  function paintShots() {
    const box = $('#v-shots', view);
    box.innerHTML = shots.length
      ? shots.map((s, i) => shotCard(s, i, shots.length, report && report.rows.find((r) => r.id === s.id))).join('')
      : '<p class="muted small" style="margin:0">No photos yet.</p>';
  }

  function paintAll() {
    paintMatch();
    paintShots();
    paintLength();
    paintPolicy();
  }

  function restartPreview() {
    stopPreview?.();
    stopPreview = null;
    if (!shots.length) {
      const c = canvas.getContext('2d');
      canvas.width = 400;
      canvas.height = 400;
      c.fillStyle = '#111';
      c.fillRect(0, 0, 400, 400);
      return;
    }
    stopPreview = playPreview(canvas, { scenes: scenes(), preset: v.preset, style: v.style, info: info() });
  }

  const refresh = () => {
    paintAll();
    restartPreview();
  };

  function rewrite() {
    const opts = { aiSafe: anyAi(), itemType: v.itemType };
    shots.forEach((s, i) => { s.caption = captionFor(s, info(), v.focus, i, opts); });
    refresh();
  }

  /* ------------------------------------------------------------- loading */

  async function add(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return toast('No image files found');
    $('#v-shots', view).innerHTML = '<p class="muted small" style="margin:0">Reading photos…</p>';
    const errs = [];
    const wasAi = anyAi();
    v.confirmReal = false; // new photos, so the "this is what ships" confirmation starts again
    for (const f of list) {
      try {
        const s = analyzeShot(await loadShot(f));
        s.file = f;
        try {
          const a = await analyzeImage(f); // same forensics as the AI Image Checker page
          s.ai = { aiScore: a.aiScore, confidence: a.confidence };
          s.aiLikely = a.aiScore >= AI_SCORE_LEAN;
        } catch {
          s.ai = null;
        }
        s.caption = captionFor(s, info(), v.focus, shots.length, { aiSafe: anyAi() || s.aiLikely, itemType: v.itemType });
        shots.push(s);
      } catch (err) {
        errs.push(`${f.name}: ${err.message}`);
      }
    }
    if (anyAi() && !wasAi) {
      // the set has just become AI-assisted: default to disclosing and drop any
      // handmade wording the earlier captions were written with
      if (!v.disclose) {
        v.disclose = true;
        save();
      }
      shots.forEach((s, i) => { s.caption = captionFor(s, info(), v.focus, i, { aiSafe: true, itemType: v.itemType }); });
      toast('AI-generated photo found — captions reset and disclosure turned on');
    }
    refresh();
    if (errs.length) toast(errs[0]);
  }

  /* --------------------------------------------------------------- fixes */

  function applyFix(fix) {
    if (!fix) return;
    if (fix.type === 'disclose') {
      v.disclose = true;
      if (!saysAi(disclosureText())) v.disclosureText = DISCLOSURES[v.itemType] || DISCLOSURES.other;
      save();
      return refresh();
    }
    if (fix.type === 'confirmReal') {
      v.confirmReal = true;
      save();
      return refresh();
    }
    if (fix.type !== 'removeTerm') return;
    const { ref, term } = fix;
    if (!ref) return;
    if (ref.k === 'caption') {
      const s = shots.find((x) => x.id === ref.id);
      if (s) s.caption = dropTerm(s.caption, term);
      if (ref.note) v.disclosureText = dropTerm(disclosureText(), term);
    } else if (ref.k === 'spec') {
      v.specs[ref.i] = dropTerm(v.specs[ref.i], term);
    } else if (ref.k === 'product') v.product = dropTerm(v.product, term);
    else if (ref.k === 'material') v.material = dropTerm(v.material, term);
    else if (ref.k === 'shop') v.shop = dropTerm(v.shop, term);
    else if (ref.k === 'cta') v.cta = dropTerm(v.cta, term);
    save();
    // the form fields hold their own values, so repaint them from state
    $(`[data-k="product"]`, view).value = v.product;
    $(`[data-k="material"]`, view).value = v.material;
    $(`[data-k="shop"]`, view).value = v.shop;
    $(`[data-k="cta"]`, view).value = v.cta;
    v.specs.forEach((sp, i) => { const el = $(`[data-spec="${i}"]`, view); if (el) el.value = sp; });
    refresh();
  }

  /* ----------------------------------------------------------- matching */

  async function runHarmonize() {
    if (shots.length < 2) return toast('Add two or more photos first');
    const btn = $('#v-harmonize', view);
    if (btn) { btn.disabled = true; btn.textContent = 'Matching…'; }
    const target = setTarget(shots, v.matchRef || null);
    try {
      for (const s of shots) {
        if (v.matchRef && s.id === v.matchRef) continue;
        const h = await harmonize(s, target);
        const re = analyzeShot({ ...s, img: h.img, width: h.width, height: h.height });
        if (!s.matched) s.originalName = s.name;
        URL.revokeObjectURL(s.url);
        Object.assign(s, {
          img: h.img, url: h.url, width: h.width, height: h.height,
          stats: re.stats, quality: re.quality, qualityParts: re.qualityParts, tips: re.tips,
          matched: { blob: h.blob, applied: h.applied },
        });
      }
      toast('Set matched — originals untouched');
    } catch (err) {
      toast(err.message);
    } finally {
      refresh();
    }
  }

  async function revertMatch() {
    for (const s of shots) {
      if (!s.matched || !s.file) continue;
      try {
        const fresh = analyzeShot(await loadShot(s.file));
        URL.revokeObjectURL(s.url);
        Object.assign(s, {
          img: fresh.img, url: fresh.url, width: fresh.width, height: fresh.height,
          stats: fresh.stats, quality: fresh.quality, qualityParts: fresh.qualityParts, tips: fresh.tips,
          matched: null,
        });
      } catch (err) {
        toast(err.message);
      }
    }
    refresh();
  }

  function downloadMatched() {
    shots.forEach((s, i) => {
      if (!s.matched) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(s.matched.blob);
      a.download = `${String(i + 1).padStart(2, '0')}-matched-${(s.originalName || s.name).replace(/\.[^.]+$/, '')}.jpg`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 20000);
    });
  }

  /* --------------------------------------------------------------- events */

  view.addEventListener('input', (e) => {
    const k = e.target.dataset.k, sp = e.target.dataset.spec;
    if (k) {
      v[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      save();
      if (k === 'focus' || k === 'itemType') return rewrite();
      return refresh();
    }
    if (sp != null) {
      v.specs[Number(sp)] = e.target.value;
      save();
      return refresh();
    }
    const card = e.target.closest('[data-shot]');
    if (!card) return;
    const s = shots.find((x) => x.id === card.dataset.shot);
    if (s && 'caption' in e.target.dataset) {
      s.caption = e.target.value;
      paintLength();
      paintPolicy();
      restartPreview();
    }
  });

  view.addEventListener('change', (e) => {
    if (e.target.dataset.k === 'matchRef') return; // handled by the input listener
    const card = e.target.closest('[data-shot]');
    if (!card || !('role' in e.target.dataset)) return;
    const s = shots.find((x) => x.id === card.dataset.shot);
    if (!s) return;
    s.role = e.target.value;
    s.caption = captionFor(s, info(), v.focus, shots.indexOf(s), { aiSafe: anyAi(), itemType: v.itemType });
    refresh();
  });

  view.addEventListener('click', (e) => {
    const fix = e.target.closest('[data-fix]');
    if (fix) return applyFix(guard().issues[Number(fix.dataset.fix)]?.fix);
    if (e.target.closest('#v-harmonize')) return runHarmonize();
    if (e.target.closest('#v-revert')) return revertMatch();
    if (e.target.closest('#v-dl-photos')) return downloadMatched();

    const card = e.target.closest('[data-shot]');
    if (!card) return;
    const i = shots.findIndex((x) => x.id === card.dataset.shot);
    if (i < 0) return;
    const mv = e.target.closest('[data-move]');
    if (mv) {
      const j = i + Number(mv.dataset.move);
      if (j < 0 || j >= shots.length) return;
      [shots[i], shots[j]] = [shots[j], shots[i]];
      return refresh();
    }
    if (e.target.closest('[data-ref]')) {
      v.matchRef = shots[i].id;
      save();
      return refresh();
    }
    if (e.target.closest('[data-del]')) {
      URL.revokeObjectURL(shots[i].url);
      if (v.matchRef === shots[i].id) v.matchRef = '';
      shots.splice(i, 1);
      return refresh();
    }
  });

  $('#v-rewrite', view).addEventListener('click', () => (shots.length ? rewrite() : toast('Add photos first')));
  $('#v-preview', view).addEventListener('click', () => (shots.length ? restartPreview() : toast('Add photos first')));

  const drop = $('#v-drop', view), input = $('#v-file', view);
  drop.addEventListener('click', () => input.click());
  input.addEventListener('change', () => { add(input.files); input.value = ''; });
  drop.addEventListener('dragover', (ev) => { ev.preventDefault(); drop.style.borderColor = 'var(--accent, #6366f1)'; });
  drop.addEventListener('dragleave', () => { drop.style.borderColor = ''; });
  drop.addEventListener('drop', (ev) => { ev.preventDefault(); drop.style.borderColor = ''; add(ev.dataTransfer.files); });

  /* ---------------------------------------------------------------- build */

  $('#v-build', view).addEventListener('click', async () => {
    if (!shots.length) return toast('Add photos first');
    const g = paintPolicy();
    if (g.blocked) return toast('Fix the policy errors first');
    const btn = $('#v-build', view);
    btn.disabled = true;
    stopPreview?.();
    stopPreview = null;
    out.innerHTML = '';
    const secs = totalDuration(scenes());
    prog.innerHTML = `<div class="muted small" style="margin-top:8px">Recording in real time — about ${secs.toFixed(0)}s. Keep this tab in front.</div>
      <div style="height:8px;border-radius:4px;background:rgba(128,128,128,.2);overflow:hidden;margin-top:6px"><div id="v-bar" style="height:100%;width:0;background:var(--accent,#6366f1)"></div></div>`;
    try {
      const res = await recordVideo({
        scenes: scenes(), preset: v.preset, style: v.style, info: info(), canvas,
        onProgress: (p) => { const b = $('#v-bar', view); if (b) b.style.width = `${Math.round(p * 100)}%`; },
      });
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(res.blob);
      const base = (info().product || 'listing').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'listing';
      const name = `${base}-${PRESETS[v.preset].w}x${PRESETS[v.preset].h}.${res.ext}`;
      prog.innerHTML = '';
      out.innerHTML = `<h4 style="margin:0 0 10px">Your video</h4>
        <video src="${lastUrl}" controls loop playsinline style="width:100%;max-width:420px;border-radius:10px;display:block;margin:0 auto"></video>
        <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">
          <a class="btn" href="${lastUrl}" download="${esc(name)}">Download ${esc(res.ext.toUpperCase())}</a>
          <span class="muted small">${(res.blob.size / 1048576).toFixed(1)} MB · ${res.seconds.toFixed(1)}s · ${PRESETS[v.preset].w}×${PRESETS[v.preset].h}</span>
        </div>
        ${v.disclose && anyAi() ? `<p class="muted small" style="margin:10px 0 0">The disclosure card is in the video. Put the same line in the listing description and Etsy's "how it's made" fields — the video alone is not the disclosure.</p>` : ''}
        ${res.ext === 'webm' ? '<p class="muted small" style="margin:10px 0 0">Etsy only takes MP4 or MOV — run this file through CapCut, VLC or HandBrake first. Instagram, TikTok and Pinterest accept the WebM as it is.</p>' : ''}`;
      restartPreview();
    } catch (err) {
      prog.innerHTML = '';
      out.innerHTML = errorBox(err);
    } finally {
      btn.disabled = false;
      paintPolicy();
    }
  });

  paintAll();
  restartPreview();
}
