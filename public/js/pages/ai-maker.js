import { $, $$, esc, api, send, store, toast, copyText } from '../ui.js';
import { icons } from '../icons.js';
import { PALETTES, FONTS, sheetDoc, pagesToBody, chunk, col, head, sec, ruled, table } from '../studio-core.js';
import { saveTemplate } from '../studio-templates.js';
import { EtsyPolicy } from '../builder/policy.js';
import { KINDS, LAYOUTS, TONES, POLICY_DATE, bannedReason, cleanInput, manualPrompt, parseDraft, normalizeDraft, editStats } from '../ai-product.js';

/*
 * AI Product Maker — the seller directs, AI drafts the words, the seller edits, the app lays it out.
 * Built around Etsy's AI rules: the seller's own direction is required, banned product types are
 * refused, edits are measured, and the disclosure text + a creation record are produced at the end.
 */

const KEY = 'ai-maker';
const MIN_IDEAS = 40;

// ---------- page layouts (same print system as the Design Studio) ----------
const tick = (t) => `<div style="display:flex;gap:9px;align-items:center;height:.42in;border-bottom:1px solid var(--line);font-size:12.5px"><span class="chk"></span><span>${esc(t)}</span></div>`;
const RENDER = {
  checklist(p) {
    const groups = chunk(p.items.length ? p.items : Array.from({ length: 16 }, () => ''), 18);
    return groups.map((g, i) => col(head(p.heading + (i ? ' (continued)' : ''), esc(p.note))
      + `<div class="box" style="padding:.06in .2in .12in">${g.map(tick).join('')}</div>` + (g.length <= 13 ? sec('Notes', ruled, 1) : '')));
  },
  prompts(p) {
    return chunk(p.items.length ? p.items : [''], 5).map((g) => col(head(p.heading, esc(p.note))
      + g.map((q) => `<div style="flex:1;min-height:0;display:flex;flex-direction:column"><div class="h" style="font-size:14px;margin-bottom:2px">${esc(q) || '&nbsp;'}</div>${ruled}</div>`).join('')));
  },
  table(p) {
    const cols = (p.columns.length ? p.columns : ['Item', 'Notes']).map(esc);
    const rows = p.items.length ? p.items : Array.from({ length: 14 }, () => '');
    return chunk(rows, 16).map((g) => col(head(p.heading, esc(p.note))
      + `<div>${table(cols, g.map((r) => [r ? `<b>${esc(r)}</b>` : '']), { rowH: '.44in', widths: [cols.length > 2 ? '30%' : '45%'], fs: 11 })}</div>` + (g.length <= 12 ? sec('Notes', ruled, 1) : '')));
  },
  cards(p) {
    return chunk(p.items.length ? p.items : Array.from({ length: 8 }, () => ''), 8).map((g) => col(head(p.heading, esc(p.note) || 'Cut along the dashed lines')
      + `<div style="display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:2.02in;gap:.16in;align-content:start">${g.map((t) => `<div class="box soft" style="border-style:dashed;border-width:2px;border-radius:14px;padding:.18in;text-align:center;display:flex;align-items:center;justify-content:center">
          <div class="h" style="font-size:${t.length > 60 ? 14 : 17}px;line-height:1.25">${esc(t) || '&nbsp;'}</div></div>`).join('')}</div>`));
  },
  notes(p) {
    return [col(head(p.heading, esc(p.note)) + (p.items.length ? p.items : ['Notes']).slice(0, 5).map((t) => sec(t, ruled)).join(''))];
  },
};
const cover = (d) => `<div style="height:100%;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center" class="box">
  <h1 class="h" style="font-size:50px;line-height:1.1;margin:.2in .5in">${esc(d.title)}</h1><div class="rule"></div>
  <p style="font-size:17px;margin:.1in .7in 0;line-height:1.4">${esc(d.subtitle)}</p></div>`;
const buildPages = (d) => [...(d.cover !== false ? [cover(d)] : []), ...d.pages.flatMap((p) => (RENDER[p.layout] || RENDER.checklist)(p))];

// One-line-per-item text <-> array
const toLines = (arr) => (arr || []).join('\n');
const fromLines = (s, keepBlank) => String(s || '').split('\n').map((x) => x.trim()).filter((x) => keepBlank || x);

const disclosure = (shop) => `HOW THIS WAS MADE\nI planned this printable myself — the idea, what goes on each page and the design. I used an AI tool to help draft some of the wording, then I reviewed, rewrote and arranged every page${shop ? ` for ${shop}` : ''}. It is an original design by this shop, not a handmade or hand-drawn item.`;

export async function render(view, ctx) {
  const saved = store.get(KEY, {});
  const common = store.get('studio-common', {});
  const style = { palette: common.palette || 'sage', head: common.head || 'Playfair Display', body: common.body || 'Poppins', paper: common.paper || 'letter', shop: common.shop || '', license: common.license ?? 'Personal use only · Not for resale' };
  const S = {
    input: { kind: 'checklist', topic: '', audience: '', ideas: '', tone: TONES[0], pages: 5, language: 'English', ...(saved.input || {}) },
    ai: saved.ai || null, // the AI's untouched draft (kept as proof and to measure edits)
    draft: saved.draft || null, // what the seller is editing
    meta: saved.meta || null, // { source, model, created }
    checks: saved.checks || {},
  };
  const persist = () => store.set(KEY, { input: S.input, ai: S.ai, draft: S.draft, meta: S.meta, checks: S.checks });
  const opt = (map, cur) => Object.entries(map).map(([k, v]) => `<option value="${esc(k)}" ${k === cur ? 'selected' : ''}>${esc(v.name || k)}</option>`).join('');

  let aiReady = false;
  let aiName = '';
  try {
    const st = await api('/api/builder/status');
    aiReady = Boolean(st.ai);
    aiName = st.model || '';
  } catch { /* offline: the copy-prompt path still works */ }
  if (!ctx.alive()) return;

  view.innerHTML = `
    <div class="page-head"><div>
      <h1>AI Product Maker</h1>
      <p>Make a printable digital product in minutes: <b>you</b> give the idea, AI drafts the words, you edit them, and the app turns it into a print-ready PDF — built to follow Etsy’s AI rules (${POLICY_DATE} update).</p>
      <p class="muted small">Roman Urdu: Aap apna idea likhein → AI draft banata hai → aap edit karte hain → PDF tayyar. Etsy ki AI policy ke mutabiq.</p>
    </div></div>

    <div class="notice accent" style="margin-bottom:14px"><div class="icon">🛡️</div><div><h3>What Etsy allows — and what this tool will not make</h3>
      <p><b>Allowed with AI:</b> checklists, trackers, planners, journal prompts, card decks, party games, coupons — when the idea and direction are yours, you edit the result, and you disclose AI in the listing.</p>
      <p style="margin-top:4px"><b>Banned by Etsy even with disclosure:</b> AI-written patterns, recipes, how-to guides / tutorials, and AI prompt bundles. Listings made fully by a bot with no person involved are also removed. This tool refuses those.</p></div></div>

    <div class="card stack" id="am-step1">
      <div><h3>1 · Your idea and direction</h3><p class="muted small">This is your creative role. The more of your own ideas you write, the more the product is yours — and the less it looks like everyone else’s.</p></div>
      <div><div class="muted small" style="font-weight:600;margin-bottom:6px">Product type</div>
        <div class="chips" id="am-kinds">${KINDS.map((k) => `<button type="button" class="chip" data-kind="${k.id}" title="${esc(k.hint)}">${k.emoji} ${esc(k.label)}</button>`).join('')}</div>
        <p class="muted small" id="am-kind-hint" style="margin-top:6px"></p></div>
      <div class="field-row" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
        <label class="field">What is it about?<input class="input" data-i="topic" maxlength="160" value="${esc(S.input.topic)}"></label>
        <label class="field">Who is it for?<input class="input" data-i="audience" maxlength="160" placeholder="e.g. busy mums, students, brides" value="${esc(S.input.audience)}"></label>
      </div>
      <label class="field"><span class="row">Your own ideas — what must be in it <span class="spacer"></span><span class="counter" id="am-count"></span></span>
        <textarea class="input" data-i="ideas" rows="6" maxlength="3000" placeholder="Write in your own words, one idea per line. Example:&#10;A page for documents (passport, visa, tickets)&#10;A page for kids’ things — I always forget snacks and a small toy&#10;A table to plan each day&#10;Last page: things to do before leaving home">${esc(S.input.ideas)}</textarea></label>
      <div class="field-row">
        <label class="field">Tone<select class="input" data-i="tone">${TONES.map((t) => `<option ${t === S.input.tone ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
        <label class="field">Content pages (1–10)<input class="input" data-i="pages" type="number" min="1" max="10" value="${esc(S.input.pages)}"></label>
        <label class="field">Language<input class="input" data-i="language" maxlength="40" value="${esc(S.input.language)}"></label>
      </div>
      <div id="am-warn"></div>
      <div class="row">
        ${aiReady ? `<button class="btn" id="am-gen">${icons.sparkle} Draft with AI</button>` : ''}
        <button class="btn ${aiReady ? 'secondary' : ''}" id="am-copy">Copy prompt for a free AI chat</button>
        <a class="btn secondary" id="am-research" href="#/digital">Research this niche first</a>
        <span class="muted small" id="am-status">${aiReady ? `Using ${esc(aiName)}` : 'No AI key on the server — the copy-prompt way works with any free AI chat (Gemini, ChatGPT, Claude).'}</span>
      </div>
      <details id="am-paste" ${aiReady ? '' : 'open'}><summary style="cursor:pointer;font-weight:600">Paste an answer from an AI chat</summary>
        <p class="muted small" style="margin:8px 0">1) Press “Copy prompt” · 2) paste it into the AI chat · 3) copy the whole answer and paste it here.</p>
        <textarea class="input" id="am-pasted" rows="5" placeholder='{"title": "…", "pages": [ … ]}'></textarea>
        <div class="row" style="margin-top:8px"><button class="btn secondary sm" id="am-use">Use this answer</button></div></details>
    </div>

    <div id="am-work" style="margin-top:16px"></div>`;

  // ---------- step 1 ----------
  const kindHint = $('#am-kind-hint', view);
  const warn = $('#am-warn', view);
  const paintStep1 = () => {
    const k = KINDS.find((x) => x.id === S.input.kind) || KINDS[0];
    $$('#am-kinds .chip', view).forEach((c) => c.classList.toggle('accent', c.dataset.kind === k.id));
    kindHint.textContent = `${k.hint}.`;
    $('[data-i=topic]', view).placeholder = `e.g. ${k.eg}`;
    const n = S.input.ideas.trim().length;
    $('#am-count', view).textContent = n < MIN_IDEAS ? `${MIN_IDEAS - n} more characters needed` : 'Good — the more, the better';
    $('#am-count', view).classList.toggle('over', n < MIN_IDEAS);
    const ban = bannedReason(S.input.topic, S.input.ideas);
    warn.innerHTML = ban ? `<div class="notice bad"><div class="icon">🛑</div><div><h3>Etsy does not allow AI for this (${esc(ban.type)})</h3><p>${esc(ban.message)}</p></div></div>` : '';
    $('#am-research', view).href = `#/digital${S.input.topic ? `?q=${encodeURIComponent(S.input.topic)}` : ''}`;
    return ban;
  };
  const ready = () => {
    if (!S.input.topic.trim()) { toast('Write what the product is about'); $('[data-i=topic]', view).focus(); return false; }
    if (S.input.ideas.trim().length < MIN_IDEAS) { toast('Write your own ideas first — that is your creative role'); $('[data-i=ideas]', view).focus(); return false; }
    if (paintStep1()) { warn.scrollIntoView({ behavior: 'smooth', block: 'center' }); return false; }
    return true;
  };
  $('#am-step1', view).addEventListener('input', (e) => {
    const k = e.target.dataset?.i;
    if (!k) return;
    S.input[k] = e.target.value;
    persist();
    paintStep1();
  });
  $('#am-kinds', view).addEventListener('click', (e) => {
    const b = e.target.closest('[data-kind]');
    if (!b) return;
    S.input.kind = b.dataset.kind;
    persist();
    paintStep1();
  });

  const accept = (draft, source, model) => {
    if (S.draft && !confirm('Replace the product you are editing with this new draft?')) return;
    S.ai = normalizeDraft(draft);
    S.draft = { ...normalizeDraft(draft), cover: true };
    S.meta = { source, model: model || '', created: new Date().toISOString(), input: cleanInput(S.input) };
    S.checks = {};
    persist();
    renderWork();
    $('#am-work', view).scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  $('#am-gen', view)?.addEventListener('click', async (e) => {
    if (!ready()) return;
    const btn = e.currentTarget;
    const status = $('#am-status', view);
    btn.disabled = true;
    status.textContent = 'AI is drafting… (up to a minute)';
    try {
      const r = await send('POST', '/api/product/generate', { input: S.input });
      if (!ctx.alive()) return;
      status.textContent = `Using ${aiName}`;
      accept(r.draft, 'This app’s AI writer', r.model);
    } catch (err) {
      if (ctx.alive()) status.innerHTML = `<span style="color:var(--critical-ink)">${esc(err.message)}</span>`;
    } finally {
      btn.disabled = false;
    }
  });
  $('#am-copy', view).addEventListener('click', () => {
    if (!ready()) return;
    copyText(manualPrompt(S.input));
    $('#am-paste', view).open = true;
    $('#am-pasted', view).focus();
  });
  $('#am-use', view).addEventListener('click', () => {
    if (!ready()) return;
    try {
      accept(parseDraft($('#am-pasted', view).value), 'An AI chat (prompt copied from this app)', '');
      $('#am-pasted', view).value = '';
    } catch (err) {
      toast(err.message);
      alert(err.message);
    }
  });

  // ---------- step 2 + 3 ----------
  const work = $('#am-work', view);
  const allText = () => [S.draft.title, S.draft.subtitle, ...S.draft.pages.flatMap((p) => [p.heading, p.note, ...p.columns, ...p.items])].join('\n');
  const docOpts = () => ({ ...style, title: S.draft.title || 'Printable' });

  function pageEditor(p, i, n) {
    return `<div class="card" data-page="${i}" style="padding:12px">
      <div class="row" style="gap:6px"><b class="muted small">Page ${i + 1}</b><span class="spacer"></span>
        <button type="button" class="btn ghost xs" data-mv="-1" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button>
        <button type="button" class="btn ghost xs" data-mv="1" ${i === n - 1 ? 'disabled' : ''} title="Move down">↓</button>
        <button type="button" class="btn ghost xs" data-del title="Delete page">✕</button></div>
      <div class="field-row" style="margin-top:6px">
        <label class="field">Heading<input class="input" data-p="heading" value="${esc(p.heading)}"></label>
        <label class="field">Layout<select class="input" data-p="layout">${Object.entries(LAYOUTS).map(([k, l]) => `<option value="${k}" ${k === p.layout ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
      </div>
      <label class="field" style="margin-top:8px">Line under the heading (optional)<input class="input" data-p="note" value="${esc(p.note)}"></label>
      ${p.layout === 'table' ? `<label class="field" style="margin-top:8px">Columns (comma separated — the first is the row-label column)<input class="input" data-p="columns" value="${esc(p.columns.join(', '))}"></label>` : ''}
      <label class="field" style="margin-top:8px">${p.layout === 'table' ? 'Rows (one per line; leave lines blank for empty rows)' : p.layout === 'notes' ? 'Box titles (one per line)' : 'Items (one per line)'}
        <textarea class="input" data-p="items" rows="${Math.max(4, Math.min(12, p.items.length + 1))}">${esc(toLines(p.items))}</textarea></label>
    </div>`;
  }

  function renderWork() {
    if (!S.draft) { work.innerHTML = ''; return; }
    const d = S.draft;
    work.innerHTML = `
      <div class="grid split-wide">
        <div class="stack" style="gap:12px">
          <div class="card stack" style="gap:10px">
            <div><h3>2 · Edit it and make it yours</h3><p class="muted small">Rewrite lines in your own words, delete what you don’t like, add your own items, move pages. Check every line is true and useful — you are the author, the AI only drafted.</p></div>
            <div id="am-meter"></div>
            <div class="field-row" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
              <label class="field">Title<input class="input" data-d="title" value="${esc(d.title)}"></label>
              <label class="field">Subtitle<input class="input" data-d="subtitle" value="${esc(d.subtitle)}"></label>
            </div>
            <label class="row small" style="gap:6px"><input type="checkbox" id="am-cover" ${d.cover !== false ? 'checked' : ''}> Add a cover page</label>
          </div>
          <div id="am-pages" class="stack" style="gap:12px"></div>
          <div class="row"><button type="button" class="btn secondary sm" id="am-add">+ Add my own page</button>
            <button type="button" class="btn ghost sm" id="am-reset">Start over</button></div>
        </div>
        <div class="stack" style="gap:12px;position:sticky;top:12px">
          <div class="card"><div class="card-head"><div><h3>Preview</h3><p>Updates as you type</p></div></div>
            <div class="field-row" style="margin-bottom:10px">
              <label class="field">Colors<select class="input" data-s="palette">${opt(PALETTES, style.palette)}</select></label>
              <label class="field">Heading font<select class="input" data-s="head">${opt(FONTS, style.head)}</select></label>
              <label class="field">Body font<select class="input" data-s="body">${opt(FONTS, style.body)}</select></label>
              <label class="field">Paper<select class="input" data-s="paper"><option value="letter" ${style.paper === 'letter' ? 'selected' : ''}>US Letter</option><option value="A4" ${style.paper === 'A4' ? 'selected' : ''}>A4</option></select></label>
              <label class="field">Shop name (footer)<input class="input" data-s="shop" value="${esc(style.shop)}"></label>
            </div>
            <iframe id="am-prev" title="Preview" style="width:100%;height:62vh;border:1px solid var(--border);border-radius:10px;background:#e8e6e2"></iframe></div>
        </div>
      </div>

      <div class="card stack" style="margin-top:16px;gap:12px">
        <div><h3>3 · Finish and list it the right way</h3><p class="muted small">Tick each line when it is true. These are the points Etsy’s AI policy looks at.</p></div>
        <div id="am-scan"></div>
        <div class="stack" style="gap:8px" id="am-checks">${CHECKS.map(([id, t, s]) => `<label class="row" style="gap:10px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-check="${id}" ${S.checks[id] ? 'checked' : ''} style="margin-top:4px"><span><b>${esc(t)}</b><br><span class="muted small">${esc(s)}</span></span></label>`).join('')}</div>
        <div><div class="row"><b>AI disclosure for your listing description</b><span class="spacer"></span><button type="button" class="btn secondary sm" id="am-copy-disc">Copy</button></div>
          <pre id="am-disc" style="white-space:pre-wrap;font:inherit;margin:8px 0 0;padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2)"></pre>
          <p class="muted small" style="margin-top:6px">Paste it into the description, and in Etsy’s listing form choose the option that says the item was made with the help of AI. Never write “handmade”, “hand-drawn” or the AI tool’s name in the title or tags.</p></div>
        <div class="row">
          <button type="button" class="btn" id="am-print">🖨 Save as PDF / Print</button>
          <button type="button" class="btn secondary" id="am-save">${icons.brush} Open in Design Studio (move, restyle, add images)</button>
          <button type="button" class="btn secondary" id="am-record">⬇ Download creation record</button>
          <a class="btn secondary" href="#/builder">${icons.sparkle} Write the listing</a>
          <a class="btn secondary" href="#/policy">${icons.shield} Check the listing</a>
        </div>
        <p class="muted small" id="am-gate"></p>
        <p class="muted small">In the print window choose <b>Save as PDF</b>, the matching paper size, margins <b>None</b>, and tick <b>Background graphics</b>. The creation record is a small text file with your direction, the AI draft and your final version — keep it. If Etsy ever removes the listing, it supports your appeal on the Policy violations page.</p>
      </div>`;
    paintPages();
    paintMeter();
    paintFinish();
    draw();
  }

  const CHECKS = [
    ['direction', 'The idea and direction are mine', 'I chose the topic, the pages and what goes in them — the AI did not decide the product.'],
    ['edited', 'I read and edited every page', 'I rewrote, removed and added lines in my own words. Nothing is raw AI output.'],
    ['facts', 'Nothing is wrong, copied or protected', 'No brands, characters, lyrics or quotes; no facts I have not checked; no health, legal or money advice.'],
    ['notguide', 'It is not a pattern, recipe or how-to guide', 'Etsy bans those when AI wrote them, even with disclosure.'],
    ['photos', 'My listing photos will show the real file', 'Mockups show exactly these pages. Include at least one plain, unedited image of the actual pages (or a photo of them printed).'],
    ['disclose', 'I will disclose AI in the listing', 'I will paste the disclosure below and pick the AI option in Etsy’s listing form.'],
  ];

  function paintPages() {
    const n = S.draft.pages.length;
    $('#am-pages', work).innerHTML = S.draft.pages.map((p, i) => pageEditor(p, i, n)).join('') || '<p class="muted small">No pages yet — add one.</p>';
  }
  function paintMeter() {
    const st = editStats(S.ai, S.draft);
    const cls = st.pct >= 30 ? 'good' : st.pct >= 10 ? 'warn' : 'bad';
    const msg = st.pct >= 30 ? 'Good — this is clearly your own edit of the draft.' : st.pct >= 10 ? 'Keep going — change more lines, add your own items.' : 'This is still almost the raw AI draft. Etsy expects real creative input from you — edit it.';
    $('#am-meter', work).innerHTML = `<div class="notice ${cls}" style="padding:10px 14px"><div class="icon">✍️</div><div><b>${st.own} of ${st.total} lines are your own or rewritten (${st.pct}%)</b>${st.removed ? ` · ${st.removed} AI lines removed` : ''}<br><span class="small">${msg}</span></div></div>`;
    return st;
  }
  function paintFinish() {
    $('#am-disc', work).textContent = disclosure(style.shop);
    const text = allText();
    const ban = bannedReason(S.draft.title);
    const issues = [...EtsyPolicy.contentChecks(text, 'description', null).filter((x) => x.level === 'error').map((x) => x.message), ...(ban ? [ban.message] : [])];
    $('#am-scan', work).innerHTML = issues.length
      ? `<div class="notice bad"><div class="icon">🛑</div><div><h3>Fix before you sell</h3><ul style="margin:6px 0 0;padding-left:18px">${[...new Set(issues)].slice(0, 8).map((m) => `<li>${esc(m)}</li>`).join('')}</ul></div></div>`
      : '<div class="notice good" style="padding:10px 14px"><div class="icon">✅</div><div>No trademarks, banned claims or banned product types found in the text. (An automatic check — still read every page yourself.)</div></div>';
    const left = CHECKS.filter(([id]) => !S.checks[id]).length;
    $('#am-gate', work).innerHTML = left ? `<b>${left} point${left > 1 ? 's' : ''} above not ticked yet.</b> You can still print a test copy, but don’t list it until all are true.` : '<b>All points ticked — ready to list.</b>';
  }

  const frameOf = () => $('#am-prev', work);
  let timer;
  function draw() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const f = frameOf();
      if (!f) return;
      const y = f.contentWindow?.scrollY || 0;
      f.addEventListener('load', () => f.contentWindow?.scrollTo(0, y), { once: true });
      // fit the page width to the preview column
      const zoom = Math.max(0.3, Math.min(0.62, (f.clientWidth - 36) / (style.paper === 'A4' ? 794 : 816)));
      try { f.srcdoc = sheetDoc({ pages: buildPages(S.draft), o: { ...docOpts(), zoom }, preview: true }); } catch (e) { f.srcdoc = `<p style="font:14px sans-serif;padding:20px">${esc(e.message)}</p>`; }
    }, 200);
  }
  const changed = () => { persist(); paintMeter(); paintFinish(); draw(); };

  work.addEventListener('input', (e) => {
    const t = e.target;
    if (!S.draft) return;
    if (t.dataset.d) { S.draft[t.dataset.d] = t.value; return changed(); }
    if (t.dataset.s) {
      style[t.dataset.s] = t.value;
      store.set('studio-common', { ...store.get('studio-common', {}), ...style });
      paintFinish();
      return draw();
    }
    if (t.id === 'am-cover') { S.draft.cover = t.checked; return changed(); }
    if (t.dataset.check) { S.checks[t.dataset.check] = t.checked; persist(); return paintFinish(); }
    const card = t.closest('[data-page]');
    if (card && t.dataset.p) {
      const p = S.draft.pages[Number(card.dataset.page)];
      const k = t.dataset.p;
      if (k === 'items') p.items = fromLines(t.value, p.layout === 'table');
      else if (k === 'columns') p.columns = t.value.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 7);
      else if (k === 'layout') {
        p.layout = t.value;
        if (p.layout === 'table' && !p.columns.length) p.columns = ['Item', 'Done', 'Notes'];
        paintPages(); // the fields differ per layout
      } else p[k] = t.value;
      changed();
    }
  });

  work.addEventListener('click', (e) => {
    if (!S.draft) return;
    const card = e.target.closest('[data-page]');
    const mv = e.target.closest('[data-mv]');
    if (card && mv) {
      const i = Number(card.dataset.page);
      const j = i + Number(mv.dataset.mv);
      const pg = S.draft.pages;
      if (j >= 0 && j < pg.length) { [pg[i], pg[j]] = [pg[j], pg[i]]; paintPages(); changed(); }
      return;
    }
    if (card && e.target.closest('[data-del]')) {
      if (!confirm('Delete this page?')) return;
      S.draft.pages.splice(Number(card.dataset.page), 1);
      paintPages();
      return changed();
    }
    const id = e.target.closest('button')?.id;
    if (id === 'am-add') {
      S.draft.pages.push({ heading: 'My page', note: '', layout: 'checklist', columns: [], items: [] });
      paintPages();
      changed();
      $('#am-pages', work).lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (id === 'am-reset') {
      if (!confirm('Delete this product and start over? (Download the creation record first if you want to keep it.)')) return;
      S.ai = S.draft = S.meta = null;
      S.checks = {};
      persist();
      renderWork();
    } else if (id === 'am-copy-disc') copyText(disclosure(style.shop));
    else if (id === 'am-print') {
      const w = window.open('', '_blank');
      if (!w) { toast('Allow pop-ups for this site, then try again'); return; }
      w.document.open();
      w.document.write(sheetDoc({ pages: buildPages(S.draft), o: docOpts(), preview: false }));
      w.document.close();
      const go = () => setTimeout(() => w.print(), 400);
      (w.document.fonts?.ready || Promise.resolve()).then(go, go);
    } else if (id === 'am-save') {
      const name = (S.draft.title || 'AI-assisted printable').slice(0, 70);
      const r = saveTemplate({ name: `${name} (AI-assisted)`, product: '', state: { palette: style.palette, head: style.head, body: style.body, paper: style.paper }, fonts: [], html: pagesToBody(buildPages(S.draft), docOpts()) });
      if (!r.ok) { alert(r.error); return; }
      toast('Saved — open it under “My templates” in the Design Studio');
      ctx.go('/studio');
    } else if (id === 'am-record') downloadRecord();
  });

  function downloadRecord() {
    const st = editStats(S.ai, S.draft);
    const show = (d) => [`Title: ${d.title}`, `Subtitle: ${d.subtitle}`, ...d.pages.map((p, i) => `\n[Page ${i + 1}] ${p.heading} (${p.layout})${p.note ? `\n  ${p.note}` : ''}${p.columns.length ? `\n  Columns: ${p.columns.join(' | ')}` : ''}\n${p.items.map((x) => `  - ${x}`).join('\n')}`)].join('\n');
    const m = S.meta || {};
    const inp = m.input || cleanInput(S.input);
    const txt = [
      'CREATION RECORD — keep this file as proof of how the product was made',
      `Shop: ${style.shop || '(not set)'}`,
      `Draft created: ${m.created || ''}`,
      `Record saved: ${new Date().toISOString()}`,
      `AI used for: a first draft of the wording only (${m.source || 'AI'}${m.model ? `, ${m.model}` : ''})`,
      `Layout and design: built in Etsy Research Hub with coded layouts and open-licence fonts (no AI images)`,
      `Seller edits: ${st.own} of ${st.total} final lines are the seller's own or rewritten (${st.pct}%); ${st.removed} AI lines removed`,
      `Checklist ticked: ${CHECKS.filter(([id]) => S.checks[id]).map(([, t]) => t).join('; ') || 'none yet'}`,
      '', '=== 1. THE SELLER\'S OWN DIRECTION ===',
      `Product type: ${inp.kind}`, `Topic: ${inp.topic}`, `Audience: ${inp.audience}`, `Tone: ${inp.tone}`, `Language: ${inp.language}`, 'Ideas:', inp.ideas,
      '', '=== 2. THE AI\'S FIRST DRAFT (unedited) ===', show(S.ai),
      '', '=== 3. THE FINAL VERSION AFTER THE SELLER\'S EDITS ===', show(S.draft),
      '', '=== 4. DISCLOSURE USED IN THE LISTING ===', disclosure(style.shop), '',
    ].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' }));
    a.download = `creation-record-${(S.draft.title || 'printable').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  paintStep1();
  renderWork();
}
