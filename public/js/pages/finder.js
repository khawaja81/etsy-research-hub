import { $, esc, api, runPool, compact, money, store, toast, saveKeyword, isSaved } from '../ui.js';
import { icons } from '../icons.js';
import { SIALKOT, NICHES as HANDMADE_NICHES } from './handmade.js';
import { NICHES as DIGITAL_NICHES } from './digital.js';
import { seasonalIdeas } from './calendar.js';
import { SHIP_CLASSES, shipRates, saveShipRates, ratesAreExamples, sialkotScore, sialkotNotes } from '../sialkot.js';

/*
 * Winner Finder — research in one click. Scans a list of product ideas with live Etsy data
 * (1 API call per idea) and ranks them by how realistic it is for a NEW shop to get orders.
 * It ranks odds; it cannot promise sales — Etsy does not publish search volume or sales per listing.
 */

const KEY = 'finder';
const flat = (groups, type, filter = () => true) => groups.flatMap((g) => g.items.filter(filter).map(([name, q]) => ({ q, name, type, source: g.group.replace(/^🇵🇰\s*/, '') })));

const SOURCES = [
  { id: 'sialkot', label: '🇵🇰 Sialkot products', note: 'Leather, sports goods, grooming tools, badges (brand-heavy markets left out)', ideas: () => flat(SIALKOT, 'handmade', (it) => it[4] !== 'careful') },
  { id: 'handmade', label: '🧵 Handmade niches', note: 'Jewelry, candles, crochet, wood, gifts', ideas: () => flat(HANDMADE_NICHES, 'handmade') },
  { id: 'digital', label: '📄 Digital niches', note: 'Planners, templates, printables', ideas: () => flat(DIGITAL_NICHES, 'digital') },
  { id: 'seasonal', label: '📅 Seasonal — list now', note: 'Ideas for events you should be listing for in the next ~60 days', ideas: () => seasonalIdeas().map((x) => ({ ...x, name: x.q })) },
  { id: 'saved', label: '★ My saved keywords', note: 'Keywords you saved from other pages', ideas: () => store.get('saved', []).map((s) => ({ q: s.keyword, name: s.keyword, type: 'any', source: 'Saved' })) },
];

// Thresholds calibrated against live scans (Nov 2026): raw relevancy-ranked results score 25–50.
const LABEL = (w) => (w == null ? ['No data', ''] : w >= 44 ? ['Strong', 'good'] : w >= 38 ? ['Good', 'good'] : w >= 32 ? ['Fair', 'warn'] : ['Hard', 'bad']);
const winBadge = (w) => `<span class="badge ${LABEL(w)[1]}">${LABEL(w)[0]}${w == null ? '' : ` · ${w}`}</span>`;
const TYPE = { handmade: '🧵 Handmade', digital: '📄 Digital', any: 'Any' };
const deepLink = (r) => `#/${r.type === 'digital' ? 'digital' : r.type === 'handmade' ? 'handmade' : 'keyword'}?q=${encodeURIComponent(r.q)}`;

// Plain-language reasons behind the score.
function reasons(r) {
  const good = [];
  const bad = [];
  // Favorites here come from Etsy's relevancy-ranked search sample, where medians are small (0–15 is normal).
  if (r.median_favorites >= 10) good.push(`buyers clearly engage here (typical top listing has ${r.median_favorites}+ favorites)`);
  else if (r.median_favorites >= 3) good.push(`real buyer interest (typical top listing has ${r.median_favorites} favorites)`);
  else bad.push('little buyer engagement on typical top listings — demand may be thin');
  if (r.count < 10000) good.push(`few competitors (${compact(r.count)} listings)`);
  else if (r.count >= 100000) bad.push(`very crowded (${compact(r.count)} listings) — use a narrower sub-niche`);
  if (r.new_winners >= 4) good.push(`${r.new_winners} of the top ${r.sample} listings are under 6 months old and already getting favorites — new shops break in here`);
  else if (r.new_winners === 0) bad.push('no young listing with traction in the top results — breaking in will be slow');
  if (r.sample && r.shops / r.sample < 0.6) bad.push('a few big shops own the first page');
  if (r.brand_share >= 15) bad.push(`${Math.round(r.brand_share)}% of top listings use brand names you cannot use`);
  if (r.type !== 'any' && r.match_share < 35) bad.push(`only ${r.match_share}% of results are ${r.type} — buyers may want something else under this search`);
  return { good, bad };
}

const FIRST_ORDER = [
  ['Pick 1 niche, list 10–15 products in it', 'One listing is a lottery ticket. Etsy shows shops that look serious about one thing. Choose a “Strong / Good” idea and make variations (color, size, personalization).'],
  ['Go narrow, not broad', 'A new shop cannot rank for “leather wallet”. It can rank for “personalized leather wallet for dad”. Press “Easier sub-niches” on any row.'],
  ['First photo decides the click', 'Bright, real photo of the real product on a plain background, product filling the frame. Compare with the first row of Etsy search before you publish.'],
  ['Price inside the market range', 'Start near the lower-middle of the median price until you have reviews — never below your cost. Check it in Handmade Pricing / Profit Calculator.'],
  ['Use all 13 tags and a clear title', 'Use the Listing Builder so the title and tags match what buyers type, then run the Policy Checker.'],
  ['Fast, honest delivery', 'Short processing time, tracked shipping, real delivery estimate. Late or missing parcels kill a new shop’s reviews.'],
  ['Bring your first visitors yourself', 'Share listings with people you know, on WhatsApp, Instagram and Pinterest; a small Etsy Ads budget (US$1–3/day) on your best 2–3 listings helps Etsy learn who buys.'],
  ['Review after 30 days', 'Views but no favorites → fix photo and price. No views → fix title and tags, or pick a narrower keyword. Keep what works, replace what does not.'],
];

export async function render(view, ctx) {
  const saved = store.get(KEY, {});
  const picked = new Set(saved.sources || ['sialkot', 'seasonal']);
  let rows = Array.isArray(saved.rows) ? saved.rows : [];
  let scannedAt = saved.at || null;
  let busy = false;
  // Sialkot view: rank by what is left after shipping from Pakistan, and check local (Pakistani) competition.
  const sk = { on: true, pk: true, ...store.get('finder-sialkot', {}) };
  let rates = shipRates();
  const scoreOf = (r) => (sk.on ? sialkotScore(r, rates) : r.win);
  const whyOf = (r) => {
    const base = reasons(r);
    if (!sk.on) return base;
    const s = sialkotNotes(r, rates);
    return { good: [...s.good, ...base.good], bad: [...s.bad, ...base.bad], landed: s.landed, cls: s.cls };
  };

  view.innerHTML = `
    <div class="page-head"><div>
      <h1>Winner Finder</h1>
      <p>Research in one click. Choose what to scan — the app checks every idea against live Etsy data and ranks where a <b>new shop</b> has the best chance of getting orders, with the reasons in plain words.</p>
      <p class="muted small">Roman Urdu: Ek click mein saari research — app har idea ko live Etsy data se check kar ke batata hai kahan naye shop ko order milne ka chance sab se zyada hai.</p>
    </div></div>

    <div class="notice warn" style="margin-bottom:14px"><div class="icon">⚖️</div><div><h3>Honest note: no tool can guarantee an order</h3>
      <p>Etsy does not share search volume or sales, and photos, price, reviews and delivery decide the sale. What this page does is remove the guesswork: it shows which ideas have real buyer interest, beatable competition and new listings already winning — so you spend your time on the best odds.</p></div></div>

    <div class="card stack" style="gap:12px">
      <div><h3>1 · What should I scan?</h3></div>
      <div class="stack" style="gap:8px" id="fd-sources">${SOURCES.map((s) => `<label class="row" style="gap:10px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" data-src="${s.id}" ${picked.has(s.id) ? 'checked' : ''} style="margin-top:4px">
        <span><b>${esc(s.label)}</b> <span class="badge" data-n="${s.id}"></span><br><span class="muted small">${esc(s.note)}</span></span></label>`).join('')}</div>
      <details ${saved.own ? 'open' : ''}><summary style="cursor:pointer;font-weight:600">+ Add my own product ideas</summary>
        <div class="field-row" style="margin-top:8px;grid-template-columns:minmax(0,1fr) 180px">
          <label class="field">One idea per line<textarea class="input" id="fd-own" rows="4" placeholder="leather watch strap&#10;personalized dog collar&#10;wedding budget planner">${esc(saved.own || '')}</textarea></label>
          <label class="field">These are<select class="input" id="fd-own-type">${Object.entries(TYPE).map(([k, l]) => `<option value="${k}" ${k === (saved.ownType || 'handmade') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div></details>
      <div class="card stack" style="gap:10px;background:var(--surface-2)" id="fd-sk">
        <label class="row" style="gap:10px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="fd-sk-on" ${sk.on ? 'checked' : ''} style="margin-top:4px">
          <span><b>🇵🇰 Rank for a seller in Sialkot, Pakistan</b><br><span class="muted small">Counts what is left from each sale after Etsy fees and shipping from Pakistan, so a bulky product with a low price drops down the list and digital products (nothing to ship) get credit.</span></span></label>
        <label class="row" style="gap:10px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="fd-sk-pk" ${sk.pk ? 'checked' : ''} style="margin-top:4px">
          <span><b>Check sellers from Pakistan in every niche</b> <span class="muted small">(+1 API call per idea)</span><br><span class="muted small">How many Pakistani shops already sell it, what they charge, and whether any of them gets favorites.</span></span></label>
        <div><div class="muted small" style="font-weight:600;margin-bottom:6px">Your shipping cost to the US / UK per parcel (US$) — ask your courier (Pakistan Post, DHL, TCS, Leopards) and enter the real prices</div>
          <div class="field-row">${Object.entries(SHIP_CLASSES).map(([k, c]) => `<label class="field">${esc(c.label)}<input class="input" type="number" min="0" step="0.5" data-rate="${k}" value="${rates[k]}"><span class="muted small">${esc(c.eg)}</span></label>`).join('')}</div>
          <p class="muted small" id="fd-sk-note" style="margin-top:6px"></p></div>
      </div>
      <div class="row"><button class="btn" id="fd-run">${icons.search} Scan</button><span class="muted small" id="fd-cost"></span></div>
      <div id="fd-progress"></div>
    </div>

    <div id="fd-out" class="stack" style="margin-top:16px"></div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><div><h3>What actually gets a new shop its first order</h3><p>The research picks the product. These eight things win the sale.</p></div></div>
      <ol class="stack" style="gap:10px;padding-left:20px;margin:0">${FIRST_ORDER.map(([t, d]) => `<li><b>${esc(t)}.</b> <span class="muted">${esc(d)}</span></li>`).join('')}</ol>
      <div class="row" style="margin-top:14px"><a class="btn secondary sm" href="#/builder">${icons.sparkle} Listing Builder</a><a class="btn secondary sm" href="#/pricing">${icons.calc} Handmade Pricing</a><a class="btn secondary sm" href="#/policy">${icons.shield} Policy Checker</a><a class="btn secondary sm" href="#/calendar">${icons.calendar} Seasonal Calendar</a></div>
    </div>`;

  const out = $('#fd-out', view);
  const ownIdeas = () => {
    const type = $('#fd-own-type', view).value;
    return $('#fd-own', view).value.split('\n').map((x) => x.trim().toLowerCase().slice(0, 100)).filter(Boolean).slice(0, 40).map((q) => ({ q, name: q, type, source: 'My idea' }));
  };
  // One entry per keyword + type.
  const collect = () => {
    const seen = new Set();
    const list = [...SOURCES.filter((s) => picked.has(s.id)).flatMap((s) => s.ideas()), ...ownIdeas()];
    return list.filter((x) => { const k = `${x.type}|${x.q}`; if (seen.has(k)) return false; seen.add(k); return true; });
  };
  const paintCost = () => {
    for (const s of SOURCES) $(`[data-n=${s.id}]`, view).textContent = `${s.ideas().length} ideas`;
    const n = collect().length;
    $('#fd-run', view).disabled = busy || !n;
    $('#fd-sk-note', view).textContent = ratesAreExamples() ? 'These are example numbers, not real quotes — change them to your own.' : 'Saved. Change them any time; the ranking updates without a new scan.';
    $('#fd-cost', view).textContent = n ? `${n} ideas · about ${n * (sk.pk ? 2 : 1)} Etsy API calls (results are cached for 1 hour)` : 'Tick at least one list or add your own ideas.';
  };
  const persist = () => store.set(KEY, { sources: [...picked], own: $('#fd-own', view).value, ownType: $('#fd-own-type', view).value, rows, at: scannedAt });

  const scout = async (idea) => ({ ...idea, ...(await api('/api/scout', { q: idea.q, type: idea.type === 'any' ? '' : idea.type, pk: sk.pk ? 1 : '' })) });
  const byWin = (a, b) => (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1);

  const rowHtml = (r, sub = false) => {
    const why = whyOf(r);
    return `<tr data-row="${esc(r.type)}|${esc(r.q)}">
      <td style="min-width:170px"><a href="${deepLink(r)}"><b>${esc(sub ? r.q : r.name || r.q)}</b></a>${!sub && r.name && r.name !== r.q ? `<div class="muted small">search: ${esc(r.q)}</div>` : ''}
        <div class="muted small">${TYPE[r.type] || ''}${sub ? '' : ` · ${esc(r.source || '')}`}</div></td>
      <td>${winBadge(scoreOf(r))}${sk.on && r.win != null ? `<div class="muted small">market ${r.win}</div>` : ''}</td>
      <td class="num">${compact(r.count)}<div class="muted small">${esc(r.competition)}</div></td>
      <td class="num">${r.median_favorites ?? '—'}</td>
      <td class="num">${r.sample ? `${r.new_winners}/${r.sample}` : '—'}</td>
      <td class="num">${r.median_price_usd != null ? money(r.median_price_usd, 'USD') : '—'}</td>
      ${sk.on ? `<td class="num">${why.cls === 'none' ? '<span class="muted small">no shipping</span>' : why.landed ? `${money(why.landed.left, 'USD')}<div class="muted small">${why.landed.pct}% · ship ${money(why.landed.ship, 'USD')}</div>` : '—'}</td>
      <td class="num">${r.pk ? `${compact(r.pk.count)}<div class="muted small">${r.pk.share}%</div>` : '—'}</td>` : ''}
      <td class="small" style="min-width:220px">${why.good.length ? `<div>✅ ${esc(why.good[0])}</div>` : ''}${why.bad.length ? `<div class="muted">⚠️ ${esc(why.bad[0])}</div>` : ''}</td>
      <td style="white-space:nowrap">${sub ? '' : '<button class="btn secondary xs" data-drill>Easier sub-niches</button> '}<button class="btn ghost xs" data-save>${isSaved(r.q) ? '★' : '☆ Save'}</button></td></tr>`;
  };
  const tableHtml = (list, sub = false) => `<div class="table-wrap"><table class="data"><thead><tr><th>Product idea</th><th>${sk.on ? 'Sialkot score' : 'Win score'}</th><th class="num">Listings</th><th class="num" title="Median favorites of the top listings — buyer interest">Median favs</th><th class="num" title="Top listings under 6 months old with 10+ favorites — proof a newcomer can break in">New winners</th><th class="num">Median price</th>${sk.on ? '<th class="num" title="From one sale at the median price, after Etsy fees and shipping from Pakistan — before materials and labour">Left after fees + shipping</th><th class="num" title="Listings from shops located in Pakistan, and their share of all listings">🇵🇰 listings</th>' : ''}<th>Why</th><th></th></tr></thead>
    <tbody>${list.map((r) => rowHtml(r, sub)).join('')}</tbody></table></div>`;

  function paint() {
    if (!rows.length) { out.innerHTML = ''; return; }
    const sorted = [...rows].sort(byWin);
    const top = sorted.filter((r) => scoreOf(r) != null && scoreOf(r) >= 38).slice(0, 3);
    out.innerHTML = `
      ${top.length ? `<div><div class="section-title"><h2>Start with these</h2></div><div class="grid grid-3" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${top.map((r, i) => {
        const why = whyOf(r);
        return `<div class="card stack" style="gap:8px;border-color:var(--accent)"><div class="row"><span class="badge accent">#${i + 1}</span>${winBadge(scoreOf(r))}<span class="spacer"></span><span class="muted small">${TYPE[r.type] || ''}</span></div>
          <h3>${esc(r.name || r.q)}</h3>
          <ul class="small" style="margin:0;padding-left:18px">${why.good.map((g) => `<li>${esc(g)}</li>`).join('')}${why.bad.map((b) => `<li class="muted">Watch out: ${esc(b)}</li>`).join('')}</ul>
          <div class="muted small">Top sellers charge about <b>${r.median_price_usd != null ? money(r.median_price_usd, 'USD') : '—'}</b></div>
          <div class="row"><a class="btn sm" href="${deepLink(r)}">Full research →</a>${r.type === 'digital' ? '<a class="btn secondary sm" href="#/ai-maker">Make it</a>' : '<a class="btn secondary sm" href="#/pricing">Price it</a>'}<a class="btn secondary sm" href="#/builder">Write listing</a></div></div>`;
      }).join('')}</div></div>` : '<div class="notice warn"><div class="icon">🔎</div><div><h3>No idea scored “Good” or better</h3><p>Use “Easier sub-niches” on the best rows below, or scan another list.</p></div></div>'}
      <div class="card"><div class="card-head"><div><h3>All ${rows.length} ideas, best first</h3><p>${scannedAt ? `Scanned ${new Date(scannedAt).toLocaleString()} · ` : ''}${sk.on ? 'Sialkot score = market win score, adjusted for what is left after shipping from Pakistan and for Pakistani competition · ' : ''}Win score = buyer interest 35% · low competition 25% · new listings winning 25% · many different shops on page one 10% · few brand names 5%</p></div></div>
        ${tableHtml(sorted)}</div>
      <p class="muted small">Win score is our own estimate from public Etsy data for the top results of each search — a way to compare ideas, not a sales forecast.</p>`;
  }

  $('#fd-sk', view).addEventListener('input', (e) => {
    if (e.target.dataset?.rate) {
      rates = { ...rates, [e.target.dataset.rate]: Math.max(0, Number(e.target.value) || 0) };
      saveShipRates(rates);
    } else {
      sk.on = $('#fd-sk-on', view).checked;
      sk.pk = $('#fd-sk-pk', view).checked;
      store.set('finder-sialkot', sk);
    }
    paintCost();
    paint();
  });
  view.addEventListener('change', (e) => {
    if (e.target.closest('#fd-sk')) return;
    if (e.target.dataset?.src) { e.target.checked ? picked.add(e.target.dataset.src) : picked.delete(e.target.dataset.src); }
    persist();
    paintCost();
  });
  $('#fd-own', view).addEventListener('input', () => { persist(); paintCost(); });

  $('#fd-run', view).addEventListener('click', async () => {
    const ideas = collect();
    if (!ideas.length || busy) return;
    busy = true;
    paintCost();
    const prog = $('#fd-progress', view);
    const found = [];
    let failed = 0;
    let fatal = null;
    const bar = (done) => { prog.innerHTML = `<div class="muted small">Checking ${done} of ${ideas.length}…</div><div style="height:6px;border-radius:99px;background:var(--surface-3);overflow:hidden;margin-top:4px"><div style="height:100%;width:${Math.round((done / ideas.length) * 100)}%;background:var(--accent)"></div></div>`; };
    bar(0);
    try {
      await runPool(ideas, 3, async (idea) => {
        try { found.push(await scout(idea)); } catch (err) { failed++; throw err; }
      }, (done) => { if (ctx.alive()) bar(done); });
    } catch (err) {
      fatal = err;
    }
    busy = false;
    if (!ctx.alive()) return;
    prog.innerHTML = fatal
      ? `<div class="notice bad"><div class="icon">⚠️</div><div>${esc(fatal.message)}${fatal.code === 'NOT_CONFIGURED' ? ' <a href="#/setup">Set up the Etsy API key →</a>' : ''}</div></div>`
      : failed ? `<p class="muted small">${failed} idea${failed > 1 ? 's' : ''} could not be checked (Etsy did not answer) — scan again to retry them.</p>` : '';
    if (found.length) {
      rows = found;
      scannedAt = new Date().toISOString();
      persist();
      paint();
      out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    paintCost();
    ctx.refreshStatus();
  });

  out.addEventListener('click', async (e) => {
    const tr = e.target.closest('tr[data-row]');
    if (!tr) return;
    const [type, q] = [tr.dataset.row.slice(0, tr.dataset.row.indexOf('|')), tr.dataset.row.slice(tr.dataset.row.indexOf('|') + 1)];
    if (e.target.closest('[data-save]')) {
      const r = rows.find((x) => x.q === q && x.type === type);
      saveKeyword(q, r ? { count: r.count, median_favorites: r.median_favorites, median_price: r.median_price_usd, currency: 'USD' } : {});
      e.target.closest('[data-save]').textContent = '★';
      toast(`Saved “${q}”`);
      return;
    }
    const btn = e.target.closest('[data-drill]');
    if (!btn) return;
    if (tr.nextElementSibling?.classList.contains('fd-sub')) { tr.nextElementSibling.remove(); return; }
    const cols = tr.children.length;
    const holder = document.createElement('tr');
    holder.className = 'fd-sub';
    holder.innerHTML = `<td colspan="${cols}" style="background:var(--surface-2)"><div class="muted small">Finding what buyers type after “${esc(q)}”…</div></td>`;
    tr.after(holder);
    const cell = holder.firstElementChild;
    btn.disabled = true;
    try {
      const sug = await api('/api/suggest', { q, expand: 'none' });
      const words = q.split(' ').filter((w) => w.length > 2);
      const junk = /\betsy\b|\bnear me\b|\bideas\b|\bamazon\b|^(do|does|is|are|how|why|what|where|can)\b/;
      const ideas = (sug.results || [])
        .filter((s) => s.keyword !== q && s.keyword.split(' ').length >= 3 && !junk.test(s.keyword) && words.some((w) => s.keyword.includes(w)))
        .slice(0, 10)
        .map((s) => ({ q: s.keyword, name: s.keyword, type, source: q }));
      if (!ideas.length) { cell.innerHTML = '<div class="muted small">No longer search phrases found for this idea. Try the <a href="#/ideas?q=' + encodeURIComponent(q) + '">Keyword Ideas</a> page.</div>'; return; }
      cell.innerHTML = `<div class="muted small">Checking ${ideas.length} narrower searches…</div>`;
      const subs = [];
      await runPool(ideas, 3, async (idea) => { subs.push(await scout(idea)); });
      if (!holder.isConnected) return;
      const parent = rows.find((x) => x.q === q && x.type === type);
      const better = subs.filter((s) => s.win != null && parent?.win != null && s.win > parent.win).length;
      cell.innerHTML = subs.length
        ? `<div class="small" style="margin-bottom:6px"><b>Narrower searches buyers really type</b> — ${better ? `${better} score higher than “${esc(q)}”.` : 'none beats the main keyword, but they are easier to rank for when the listing count is lower.'}</div>${tableHtml(subs.sort(byWin), true)}`
        : '<div class="muted small">Etsy did not answer — try again in a moment.</div>';
      ctx.refreshStatus();
    } catch (err) {
      cell.innerHTML = `<div class="muted small">${esc(err.message)}</div>`;
    } finally {
      btn.disabled = false;
    }
  });

  paintCost();
  paint();
}
