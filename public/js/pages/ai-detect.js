import { $, esc, toast, errorBox } from '../ui.js';
import { analyzeImage } from '../ai-detect.js';

const band = (s) =>
  s >= 75 ? { label: 'Likely AI-generated', color: '#dc2626' }
  : s >= 55 ? { label: 'Leaning AI-generated', color: '#ea580c' }
  : s >= 45 ? { label: 'Inconclusive', color: '#a16207' }
  : s >= 25 ? { label: 'Leaning camera/human-made', color: '#0d9488' }
  : { label: 'Likely camera/human-made', color: '#15803d' };

const CONF = {
  high: 'Several strong signals agree.',
  medium: 'Some signals agree, none conclusive.',
  low: 'Little to go on — most likely the metadata was stripped.',
};

function ring(s, color) {
  const r = 52, c = 2 * Math.PI * r;
  return `<svg viewBox="0 0 120 120" width="128" height="128">
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".12" stroke-width="12"/>
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - s / 100)}" transform="rotate(-90 60 60)"/>
    <text x="60" y="58" text-anchor="middle" font-size="30" font-weight="700" fill="currentColor">${s}%</text>
    <text x="60" y="78" text-anchor="middle" font-size="11" fill="currentColor" opacity=".6">AI</text>
  </svg>`;
}

const MARK = { ai: ['↑', '#dc2626', 'points to AI'], real: ['↓', '#15803d', 'points to camera'], neutral: ['•', '#64748b', 'context only'] };

function renderResult(r) {
  const b = band(r.aiScore);
  const e = r.meta.exif;
  const metaRows = [
    ['File', `${r.name} · ${r.meta.kind.toUpperCase()} · ${(r.size / 1024).toFixed(0)} KB`],
    ['Dimensions', `${r.width} × ${r.height}`],
    ['Camera', [e.Make, e.Model].filter(Boolean).join(' ') || '—'],
    ['Shot settings', [e.ExposureTime && `${e.ExposureTime}s`, e.FNumber && `f/${e.FNumber}`, e.ISO && `ISO ${e.ISO}`].filter(Boolean).join(' · ') || '—'],
    ['Lens', e.LensModel || '—'],
    ['Taken', e.DateTimeOriginal || e.DateTime || '—'],
    ['Software', e.Software || r.meta.editors.join(', ') || '—'],
    ['Content Credentials', r.meta.hasC2pa ? 'Present' : '—'],
  ];
  const textKeys = Object.keys(r.meta.text);

  return `
    <div class="grid split-wide">
      <div class="card stack">
        <div class="row" style="gap:18px;align-items:center">
          <div style="color:${b.color}">${ring(r.aiScore, b.color)}</div>
          <div>
            <h3 style="margin:0">${esc(b.label)}</h3>
            <p class="muted small" style="margin:4px 0 0">Confidence: <strong>${r.confidence}</strong> — ${esc(CONF[r.confidence])}</p>
          </div>
        </div>
        <div>
          <h4 style="margin:0 0 8px">What the file says</h4>
          ${r.signals.length ? r.signals.map((s) => {
            const [glyph, col, tip] = MARK[s.verdict];
            return `<div class="row" style="align-items:flex-start;gap:10px;padding:8px 0;border-top:1px solid rgba(128,128,128,.15)">
              <span title="${tip}" style="color:${col};font-weight:700;min-width:14px">${glyph}</span>
              <div><div><strong>${esc(s.label)}</strong></div>
              <div class="muted small">${esc(s.detail)}</div></div>
              <span class="spacer"></span>
              <span class="muted small" style="white-space:nowrap">weight ${(s.weight * s.strength).toFixed(1)}</span>
            </div>`;
          }).join('') : '<p class="muted small">No usable signals at all.</p>'}
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <img src="${r.preview}" alt="Uploaded image preview" style="width:100%;border-radius:8px;display:block">
        </div>
        <div class="card">
          <h4 style="margin:0 0 8px">Metadata</h4>
          <table class="table small"><tbody>
            ${metaRows.map(([k, v]) => `<tr><td class="muted" style="white-space:nowrap">${esc(k)}</td><td>${esc(String(v))}</td></tr>`).join('')}
          </tbody></table>
          ${textKeys.length ? `<p class="muted small" style="margin-top:10px">Text chunks: ${textKeys.map((k) => `<code>${esc(k)}</code>`).join(' ')}</p>` : ''}
        </div>
        <div class="card">
          <h4 style="margin:0 0 8px">Pixel measurements</h4>
          <table class="table small"><tbody>
            ${[
              ['Noise floor σ', r.stats.noise.toFixed(2), 'Grain left in flat areas. Cameras ≳1.0, generators ≈0.'],
              ['Channel noise ratio', r.stats.balance.toFixed(2), 'Bayer sensors push this above ~1.3.'],
              ['JPEG blocking', r.stats.blockiness.toFixed(2), 'Above 1.2 means heavy recompression.'],
              ['Grid autocorrelation', r.stats.gridPeak.toFixed(2), 'Above 1.3 hints at upsampling layers.'],
              ['Sharpness variation', r.stats.edgeCv.toFixed(2), 'Low means no depth of field.'],
              ['Mean saturation', `${(r.stats.sat * 100) | 0}%`, ''],
            ].map(([k, v, t]) => `<tr><td class="muted" ${t ? `title="${esc(t)}"` : ''}>${esc(k)}</td><td><strong>${esc(v)}</strong></td></tr>`).join('')}
          </tbody></table>
        </div>
      </div>
    </div>`;
}

export async function render(view) {
  view.innerHTML = `
    <div class="page-head"><div>
      <h1>AI Image Checker</h1>
      <p>Drop an image to estimate how likely it is to be AI-generated. It reads the file's metadata and measures pixel-level forensics — sensor noise, demosaicing, compression and upsampling artefacts — entirely in your browser. Nothing is uploaded.</p>
    </div></div>

    <div class="card" id="d-drop" style="border:2px dashed rgba(128,128,128,.4);text-align:center;padding:36px;cursor:pointer">
      <p style="margin:0 0 6px"><strong>Drop an image here</strong> or click to choose</p>
      <p class="muted small" style="margin:0">JPEG, PNG, WebP or GIF · stays on your device</p>
      <input type="file" id="d-file" accept="image/*" multiple hidden>
    </div>

    <div id="d-out" style="margin-top:18px"></div>

    <div class="card" style="margin-top:18px">
      <h4 style="margin:0 0 8px">How far to trust this</h4>
      <ul class="muted small" style="margin:0;padding-left:18px;line-height:1.7">
        <li>Metadata is the only near-certain evidence here. When a generator tag or a camera EXIF block survives, the answer is solid.</li>
        <li>Etsy, Instagram, WhatsApp and most CDNs strip metadata on upload. A re-saved real photo and an AI image can look identical to every test above — that is what a <em>low confidence</em> result means.</li>
        <li>Pixel forensics degrade with JPEG compression, denoising, upscaling and screenshots. Heavily edited real photos routinely score as AI.</li>
        <li>No detector is reliable enough to accuse anyone, and none of them is what Etsy actually uses. Treat the number as a prompt to look closer, not as proof.</li>
      </ul>
    </div>

    <div class="card" style="margin-top:18px">
      <h4 style="margin:0 0 8px">Selling AI-assisted work on Etsy</h4>
      <p class="muted small" style="margin:0 0 8px">Etsy does not ban AI. It requires that you describe your process honestly — AI-assisted work belongs under "Designed by" with the role of AI stated in the listing, and it must still be made or finished by you.</p>
      <p class="muted small" style="margin:0">Disclosing costs you a line of copy. Being caught hiding it costs the shop, because reinstatement after a deception suspension is rare. Run the <a href="#/policy">Policy Checker</a> on the listing text to see what wording Etsy expects.</p>
    </div>`;

  const out = $('#d-out', view), drop = $('#d-drop', view), input = $('#d-file', view);

  async function run(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return toast('No image files found');
    out.innerHTML = '<div class="card"><p class="muted">Analysing…</p></div>';
    const parts = [];
    for (const f of list) {
      try {
        parts.push(renderResult(await analyzeImage(f)));
      } catch (err) {
        parts.push(`<div class="card"><strong>${esc(f.name)}</strong>${errorBox(err)}</div>`);
      }
    }
    out.innerHTML = parts.join('<div style="height:18px"></div>');
  }

  drop.addEventListener('click', () => input.click());
  input.addEventListener('change', () => run(input.files));
  drop.addEventListener('dragover', (ev) => { ev.preventDefault(); drop.style.borderColor = 'var(--accent, #6366f1)'; });
  drop.addEventListener('dragleave', () => { drop.style.borderColor = ''; });
  drop.addEventListener('drop', (ev) => {
    ev.preventDefault();
    drop.style.borderColor = '';
    run(ev.dataTransfer.files);
  });
}
