import { esc, store, compact, money, runPool, errorBox } from './ui.js';
import { winLabel, winBadge, winReasons, scout, startPrice, findSubNiches, keywordTitle, digitalIntent } from './research-core.js';
import { TRENDING } from './studio-bestsellers.js';
import { PAPERS } from './studio-core.js';

/*
 * Design Studio research autopilot.
 *  - scanAll: checks every template's Etsy search with live data (1 API call each, cached 1 h on the server)
 *    and ranks what to make first (win score + a small boost when the product is in season).
 *  - mountResearch: per-template card that loads by itself — verdict, price to charge, season,
 *    easier sub-niches buyers really search, and a one-click hand-over to the Listing Builder.
 * Scores are estimates from public Etsy data, not a sales forecast.
 */

const SCAN_KEY = 'studio-scan';
const RES_KEY = 'studio-research';
const DAY = 24 * 60 * 60 * 1000;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const loadScan = () => store.get(SCAN_KEY, null);
const loadRes = () => store.get(RES_KEY, {});
// Only the fields the page shows — research for 66 templates must not crowd out saved templates in browser storage.
const FIELDS = ['q', 'type', 'win', 'count', 'competition', 'median_favorites', 'median_price_usd', 'new_winners', 'sample', 'shops', 'brand_share', 'match_share'];
const slim = (r) => (r ? Object.fromEntries(FIELDS.filter((f) => r[f] !== undefined).map((f) => [f, r[f]])) : r);
function saveRes(key, patch) {
  const all = loadRes();
  const p = { ...patch };
  if (p.main) p.main = slim(p.main);
  if (p.subs) p.subs = p.subs.map(slim);
  all[key] = { ...(all[key] || {}), ...p };
  store.set(RES_KEY, all);
  return all[key];
}
const ago = (t) => {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 2 ? 'just now' : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
};

// ---------- season ----------
export function season(key) {
  const m = new Date().getMonth();
  const months = Object.entries(TRENDING).filter(([, list]) => list.includes(key)).map(([i]) => Number(i));
  return { now: months.includes(m), next: months.includes((m + 1) % 12), months };
}
const seasonChip = (key) => {
  const s = season(key);
  return s.now ? '<span class="badge accent" title="Usually sells well this month">🔥 in season</span>' : s.next ? '<span class="badge blue" title="Demand usually starts next month — list it now">📅 list now for next month</span>' : '';
};
// The best keyword found for a template: its main search or, after a deep scan, its strongest sub-niche.
const bestOf = (r) => (r?.best && (r.best.win ?? -1) > (r.win ?? -1) ? r.best : r);
const pickScore = (key, r) => { const b = bestOf(r); return b?.win == null ? null : b.win + (season(key).now ? 4 : season(key).next ? 2 : 0); };

// ---------- how buyers expect to receive it ----------
const PERSONAL_GROUPS = new Set(['Wedding', 'Cards & invitations', 'Handmade maker tools']);
export function sellHow(key, prod) {
  return PERSONAL_GROUPS.has(prod.group) || ['bizcard', 'menu', 'voucher', 'orderthanks'].includes(key)
    ? { mode: 'personal', tag: 'personalized', text: 'Buyers usually want their own names / shop details on this — offer personalization (they send their details, you make the PDF here) or sell a blank fill-in version.' }
    : { mode: 'instant', tag: 'instant download', text: 'Sell it as an instant download — buyers print it at home.' };
}

// ---------- scan every template ----------
/** deep = also find and check the sub-niches of every template (≈7 Etsy calls per template instead of 1). */
export async function scanAll(products, onProgress, { deep = false } = {}) {
  const keys = Object.keys(products);
  const rows = {};
  const res = loadRes();
  let failed = 0;
  await runPool(keys, deep ? 2 : 3, async (k) => {
    try {
      const main = slim({ q: products[k].query, type: 'digital', ...(await scout(products[k].query)) });
      const now = Date.now();
      res[k] = { ...(res[k] || {}), main, mainAt: now };
      if (deep) {
        const subs = await findSubNiches(products[k].query, { max: 6 }).catch(() => null);
        if (subs) res[k] = { ...res[k], subs: subs.map(slim), subsAt: now };
      }
      const subs = res[k].subs || [];
      const top = subs.find((s) => s.win != null && digitalIntent(s));
      rows[k] = top ? { ...main, best: slim(top) } : main;
    } catch (err) {
      failed++;
      throw err;
    }
  }, onProgress);
  const scan = { at: Date.now(), deep, rows };
  store.set(SCAN_KEY, scan);
  store.set(RES_KEY, res);
  return { scan, failed };
}

// Coloured dot on every template chip once a scan exists.
export function decorateChips(root) {
  const scan = loadScan();
  root.querySelectorAll('a.chip[data-key]').forEach((a) => {
    a.querySelector('.st-dot')?.remove();
    const r = scan?.rows?.[a.dataset.key];
    if (!r) return;
    const b = bestOf(r);
    const [label, cls] = winLabel(b.win);
    const color = cls === 'good' ? 'var(--good)' : cls === 'warn' ? 'var(--warn)' : cls === 'bad' ? 'var(--critical)' : 'var(--muted)';
    a.insertAdjacentHTML('beforeend', `<span class="st-dot" title="${esc(label)}${b.win != null ? ` · win score ${b.win}` : ''} · ${compact(b.count)} listings${b !== r ? ` · best niche: ${esc(b.q)}` : ''}" style="color:${color};font-size:10px;margin-left:5px">●</span>`);
  });
}

/** Top-of-page card: "What should I make?" — one-click scan, top 5 picks, full ranking, seasonal chips. */
export function mountAutopilot(el, { products, ctx, chipHtml, onScanned }) {
  let busy = false;
  const month = new Date().toLocaleString('en-US', { month: 'long' });
  const trending = (TRENDING[new Date().getMonth()] || []).filter((k) => products[k]);
  const chips = trending.length ? `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:baseline;margin-top:12px"><b class="small">🔥 Usually sells well in ${month}</b><span class="muted small">list 4–8 weeks early</span></div><div class="chips" style="margin-top:6px">${trending.map(chipHtml).join('')}</div>` : '';

  function draw(progress = '') {
    const scan = loadScan();
    const rows = scan?.rows ? Object.entries(scan.rows).filter(([k]) => products[k]) : [];
    const ranked = rows.map(([k, r]) => ({ k, r, b: bestOf(r), s: pickScore(k, r) })).sort((a, b) => (b.s ?? -1) - (a.s ?? -1));
    const top = ranked.filter((x) => x.s != null).slice(0, 5);
    const n = Object.keys(products).length;
    const buttons = `<div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">
      <button class="btn ${scan?.deep ? 'secondary sm' : ''}" data-scan="deep" ${busy ? 'disabled' : ''} title="Checks every template and the narrower searches inside it — finds the best niche for each (about ${n * 7} Etsy calls)">${busy === 'deep' ? '⏳ Deep scan…' : scan?.deep ? '↻ Deep re-scan' : '🚀 Find my best products'}</button>
      <button class="btn secondary sm" data-scan="quick" ${busy ? 'disabled' : ''} title="Only each template's main search (${n} Etsy calls)">${busy === 'quick' ? '⏳ Scanning…' : 'Quick scan (1 min)'}</button></div>`;
    const head = `<div class="card-head" style="margin-bottom:8px;gap:10px;align-items:flex-start"><div><h3>🏆 What should I make? — research autopilot</h3>
      <p>${scan ? `${scan.deep ? 'Deep' : 'Quick'} live Etsy check of ${rows.length} templates · ${ago(scan.at)} · ranked by the best niche's win score (buyer interest, competition, new shops winning) + season` : 'Let the app do the research: every template — and the narrower searches inside it — is checked against live Etsy data, and the best products to make first are picked for you.'}</p></div>${buttons}</div>`;
    const body = !scan
      ? `<p class="muted small">🚀 Deep scan: about 4 minutes, once a week is enough (results stay saved in this browser). Quick scan: 1 minute, main searches only. Roman Urdu: ek click — app khud har template aur uski chhoti niches ki research kar ke batayega pehle kya banana hai.</p>`
      : `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:10px">${top.map(({ k, r, b }, i) => {
          const p = products[k];
          const why = winReasons(b);
          const sp = startPrice(b.median_price_usd);
          return `<a class="card" href="#/studio?p=${k}" style="padding:12px;display:flex;flex-direction:column;gap:6px;text-decoration:none;color:inherit;border-color:${i === 0 ? 'var(--accent)' : 'var(--border)'}">
            <div class="row" style="gap:6px;flex-wrap:wrap"><span class="badge accent">#${i + 1}</span>${winBadge(b.win)}${seasonChip(k)}</div>
            <b>${p.emoji} ${esc(p.label)}</b>
            ${b !== r ? `<div class="small">🎯 Best niche: <b>${esc(b.q)}</b></div>` : ''}
            <div class="muted small">${esc(why.good[0] || why.bad[0] || '')}</div>
            <div class="small">${compact(b.count)} listings · market ${b.median_price_usd != null ? money(b.median_price_usd, 'USD') : '—'}${sp ? ` · start at <b>${money(sp, 'USD')}</b>` : ''}</div>
            <div class="muted small">🛒 ${esc(sellHow(k, p).tag)}</div>
            <span class="btn sm" style="align-self:flex-start;margin-top:auto">Make it →</span></a>`;
        }).join('') || '<p class="muted small">No results — Etsy did not answer. Try again.</p>'}</div>
        <details style="margin-top:10px"><summary class="small" style="cursor:pointer;font-weight:600">All ${ranked.length} templates ranked</summary>
          <div class="table-wrap" style="margin-top:8px"><table class="data"><thead><tr><th>#</th><th>Template</th><th>Best niche</th><th>Score</th><th class="num">Listings</th><th class="num">Market price</th><th class="num">Start price</th><th>Season</th></tr></thead><tbody>
          ${ranked.map(({ k, r, b }, i) => `<tr><td class="muted">${i + 1}</td><td><a href="#/studio?p=${k}">${products[k].emoji} ${esc(products[k].label)}</a></td><td class="small">${esc(b.q || r.q || '')}</td><td>${winBadge(b.win)}</td><td class="num">${compact(b.count)}</td>
            <td class="num">${b.median_price_usd != null ? money(b.median_price_usd, 'USD') : '—'}</td><td class="num">${startPrice(b.median_price_usd) != null ? money(startPrice(b.median_price_usd), 'USD') : '—'}</td><td>${seasonChip(k)}</td></tr>`).join('')}</tbody></table></div>
          <p class="muted small" style="margin-top:6px">Score = Winner Finder win score from the top Etsy results for the best search of each template (+4 in season, +2 the month before). An estimate to compare ideas — not a sales forecast.</p></details>`;
    el.innerHTML = `<div class="card" style="margin-bottom:12px">${head}${progress}${body}${chips}</div>`;
  }
  el.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-scan]');
    if (!btn || busy) return;
    const deep = btn.dataset.scan === 'deep';
    busy = deep ? 'deep' : 'quick';
    const total = Object.keys(products).length;
    const bar = (done) => `<div style="margin:4px 0 10px"><div class="muted small">${deep ? 'Deep scan' : 'Checking'}: ${done} of ${total} templates done${deep ? ' — each one plus its narrower searches' : ''}…</div><div style="height:6px;border-radius:99px;background:var(--surface-3);overflow:hidden;margin-top:4px"><div style="height:100%;width:${Math.round((done / total) * 100)}%;background:var(--accent)"></div></div></div>`;
    draw(bar(0));
    try {
      const { failed } = await scanAll(products, (done) => { if (ctx.alive()) draw(bar(done)); }, { deep });
      busy = false;
      if (!ctx.alive()) return;
      draw(failed ? `<p class="muted small">${failed} template${failed > 1 ? 's' : ''} could not be checked (Etsy did not answer) — Re-scan to retry.</p>` : '');
      onScanned?.();
    } catch (err) {
      busy = false;
      if (ctx.alive()) draw(errorBox(err));
    }
    ctx.refreshStatus?.();
  });
  draw();
}

// ---------- listing hand-over ----------
const CATEGORY = (key, prod) => (key === 'wallart' ? 'art-print' : key === 'stickers' ? 'stickers' : prod.group === 'Wedding' ? 'wedding'
  : prod.group === 'Planners' || ['savings', 'finance', 'reading', 'babylog', 'travel', 'yearcal'].includes(key) ? 'planner' : 'printable');
const OCCASIONS = {
  treatcards: "Valentine's Day, classroom party", babygames: 'baby shower', bridalgames: 'bridal shower', yearcal: 'New Year', monthly: 'New Year',
  ramadan: 'Ramadan, Eid', santa: 'Christmas, office party', nye: "New Year's Eve", bingo: 'Christmas party', tags: 'Christmas',
  coupon: "Mother's Day, Father's Day, Valentine's Day", birthday: 'birthday party', baby: 'baby shower', certificate: 'graduation, awards',
  invite: 'wedding', savedate: 'wedding', rsvp: 'wedding', program: 'wedding', tablenum: 'wedding', place: 'wedding', thanks: 'wedding', welcome: 'wedding', timeline: 'wedding', checklist: 'wedding', seating: 'wedding',
};
const RECIPIENTS = {
  tracing: 'kids, preschool, homeschool', reading: 'book lovers, readers', babylog: 'new parents, new moms', travel: 'travelers, families',
  savings: 'couples, families, savers', finance: 'families, students', treatcards: 'kids, classmates, teachers', chores: 'kids, parents', reward: 'kids, parents',
  student: 'students, teachers', wallart: 'home, new homeowners', stickers: 'planner lovers', coupon: 'mom, dad, partner',
};
export function prefillListing({ key, prod, target, shop, aiUsed, pages, papers }) {
  const kw = target || prod.query;
  const subs = (loadRes()[key]?.subs || []).filter((s) => (s.win ?? 0) >= 32 && digitalIntent(s) && s.q !== kw).slice(0, 2).map((s) => s.q);
  const sizes = (papers || []).map((p) => PAPERS[p]?.name.replace(/\s*\(.*\)/, '')).filter(Boolean).join(', ');
  const personal = sellHow(key, prod).mode === 'personal';
  const details = prod.group === 'Handmade maker tools' || ['bizcard', 'orderthanks'].includes(key)
    ? 'your shop name and the details you want printed' : key === 'menu' ? 'your menu items and event or business name' : key === 'voucher' ? 'your business name, amount and expiry date' : 'names, date, time and place for your design';
  const prev = store.get('builder-form', {});
  store.set('builder-form', {
    ...prev,
    productType: `${keywordTitle(kw) || prod.label} Printable`.slice(0, 80),
    searchKeyword: kw,
    keywords: [...new Set([kw, ...subs])].join(', '),
    itemType: 'digital',
    category: CATEGORY(key, prod),
    size: key === 'wallart' ? `printable files in ${sizes}` : `PDF, ${pages} page${pages === 1 ? '' : 's'}, US Letter and A4`,
    colors: '', // palette names ("Sage & Cream") are not what buyers search — the builder would put them in the title and tags
    materials: '',
    styles: '',
    occasions: OCCASIONS[key] || '',
    recipients: RECIPIENTS[key] || '',
    features: personal ? 'personalized digital file, print at home or at a print shop' : 'instant download, print at home or at a print shop',
    processing: personal ? '1–2 business days (personalized file sent through Etsy)' : 'Instant download',
    personalized: personal,
    personalizationDetails: personal ? `Send ${details}` : '',
    productionPartner: false,
    aiDesign: Boolean(aiUsed),
    shopName: shop || prev.shopName || '',
    extraNotes: '',
    min_price: '',
    max_price: '',
  });
}

// ---------- per-template research card ----------
/**
 * opts: { key, prod, ctx, hasTitle, setTitle(text), getListingInfo() → { shop, aiUsed, pages, papers, palette } }
 */
export function mountResearch(el, opts) {
  const { key, prod, ctx } = opts;
  let entry = loadRes()[key] || {};
  let subsBusy = false;
  let error = null;
  const target = () => entry.target || prod.query;

  function draw() {
    const r = entry.main;
    const head = `<div class="row" style="gap:8px;align-items:center"><b>🔍 Market research</b><span class="muted small">done for you · live Etsy data${entry.mainAt ? ` · ${ago(entry.mainAt)}` : ''}</span><span class="spacer"></span>
      <button type="button" class="btn ghost xs" data-rs="refresh" title="Check Etsy again">↻ Refresh</button></div>`;
    if (error) { el.innerHTML = `${head}<div style="margin-top:8px">${errorBox(error)}</div>`; return; }
    if (!r) { el.innerHTML = `${head}<p class="muted small" style="margin:8px 0 0">⏳ Checking “${esc(prod.query)}” on Etsy…</p>`; return; }
    const [label, cls] = winLabel(r.win);
    const verdict = r.win == null ? ['🤷', 'Not enough Etsy data for this search yet — try one of the niches below.']
      : cls === 'good' ? ['✅', 'Make it — a new shop has a real chance here.']
      : cls === 'warn' ? ['⚠️', 'Worth making — target one of the easier niches below in your title and tags.']
      : ['🛑', 'Crowded — make it only for an easier niche below.'];
    const why = winReasons(r);
    const sp = startPrice(r.median_price_usd);
    const s = season(key);
    const seasonLine = s.now ? '🔥 <b>In season now</b> — list it this week.' : s.next ? '📅 <b>Demand starts next month</b> — list it now so it ranks in time.'
      : s.months.length ? `📅 Usually sells best in <b>${s.months.map((m) => MON[m]).join(', ')}</b> — list 4–8 weeks before.` : '📅 Sells all year.';
    const stat = (t, v, sub) => `<div style="flex:1;min-width:120px;border:1px solid var(--border);border-radius:9px;padding:7px 9px;background:var(--surface)"><div class="muted small">${t}</div><div style="font-weight:700;font-size:16px">${v}</div><div class="muted small">${sub}</div></div>`;
    const subs = entry.subs || [];
    const subRow = (x) => {
      const on = x.q === target();
      const digital = digitalIntent(x);
      const share = x.match_share != null ? ` · ${x.match_share}% digital` : '';
      if (!digital || x.win == null) {
        return `<div class="row" style="gap:8px;align-items:center;flex-wrap:nowrap;padding:5px 8px;opacity:.7">
          <span class="badge ${digital ? '' : 'bad'}">${digital ? 'Too few results' : 'Mostly physical'}</span><span style="flex:1;min-width:0"><b>${esc(x.q)}</b><span class="muted small"> · ${compact(x.count)} listings${share}${digital ? '' : ' — buyers of this phrase mostly want a physical item'}</span></span></div>`;
      }
      return `<div class="row" style="gap:8px;align-items:center;flex-wrap:nowrap;padding:5px 8px;border-radius:8px;${on ? 'background:var(--accent-soft);' : ''}">
        ${winBadge(x.win)}<span style="flex:1;min-width:0"><b>${esc(x.q)}</b><span class="muted small"> · ${compact(x.count)} listings${x.median_price_usd != null ? ` · ${money(x.median_price_usd, 'USD')}` : ''}${x.new_winners ? ` · ${x.new_winners} new winners` : ''}${share}</span></span>
        ${on ? '<span class="badge accent">🎯 target</span>' : `<button type="button" class="btn secondary xs" data-rs="target" data-q="${esc(x.q)}">🎯 Target this</button>`}
        ${opts.hasTitle ? `<button type="button" class="btn ghost xs" data-rs="title" data-q="${esc(x.q)}" title="Put this phrase in the template title">Aa title</button>` : ''}</div>`;
    };
    el.innerHTML = `${head}
      <div class="notice ${cls || 'warn'}" style="margin:8px 0;padding:10px 12px"><div class="icon">${verdict[0]}</div><div><h3 style="font-size:15px">${esc(label)}${r.win != null ? ` · win score ${r.win}` : ''}</h3><p class="small" style="margin:2px 0 0">${verdict[1]}</p></div></div>
      <div class="row" style="gap:8px;flex-wrap:wrap">
        ${stat('Competition', compact(r.count), `${esc(r.competition || '')} · listings`)}
        ${stat('Buyer interest', r.median_favorites ?? '—', 'favorites on a typical top listing')}
        ${stat('New shops winning', r.sample ? `${r.new_winners}/${r.sample}` : '—', 'young top listings with favorites')}
        ${stat('Price to charge', sp ? money(sp, 'USD') : '—', r.median_price_usd != null ? `market median ${money(r.median_price_usd, 'USD')}` : 'no price data')}
      </div>
      <p class="small" style="margin:8px 0 4px">${seasonLine}${r.median_price_usd != null && r.median_price_usd < 3 ? ' · Prices here are low — sell a bundle (more pages, Letter + A4, colour versions) to charge more.' : ''}</p>
      <p class="small" style="margin:0 0 4px">🛒 <b>How to sell:</b> ${esc(sellHow(key, prod).text)}</p>
      <ul class="small" style="margin:0 0 6px;padding-left:18px">${why.good.slice(0, 2).map((g) => `<li>✅ ${esc(g)}</li>`).join('')}${why.bad.slice(0, 2).map((b) => `<li class="muted">⚠️ ${esc(b)}</li>`).join('')}</ul>
      <div style="border-top:1px solid var(--border);padding-top:8px;margin-top:4px">
        <div class="small" style="font-weight:600;margin-bottom:4px">🎯 Easier niches buyers search <span class="muted" style="font-weight:400">— pick one as your target keyword (used in your title, tags and listing)</span></div>
        ${subsBusy ? '<p class="muted small">⏳ Finding narrower searches and checking each on Etsy (about 8 quick checks)…</p>'
          : subs.length ? `<div class="stack" style="gap:2px">${subs.slice(0, 6).map(subRow).join('')}</div>`
          : '<p class="muted small">No narrower searches found — the main keyword is your target.</p>'}
        <p class="small" style="margin:6px 0 0">Your target keyword: <b>${esc(target())}</b>${entry.target ? ' <button type="button" class="btn ghost xs" data-rs="untarget">reset</button>' : ''}</p>
      </div>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
        <button type="button" class="btn sm" data-rs="listing">📝 Write my listing automatically</button>
        <a class="btn secondary sm" href="#/digital?q=${encodeURIComponent(target())}">Full research →</a>
      </div>`;
  }

  async function load(force = false) {
    error = null;
    try {
      if (force || !entry.main || Date.now() - (entry.mainAt || 0) > DAY) {
        entry = { ...entry, main: null };
        draw();
        entry = saveRes(key, { main: { q: prod.query, type: 'digital', ...(await scout(prod.query)) }, mainAt: Date.now() });
        if (!el.isConnected) return;
      }
      draw();
      if (force || !entry.subs || Date.now() - (entry.subsAt || 0) > DAY) {
        subsBusy = true;
        draw();
        const subs = await findSubNiches(prod.query, { max: 8 });
        subsBusy = false;
        entry = saveRes(key, { subs, subsAt: Date.now() });
        if (!el.isConnected) return;
        draw();
      }
      ctx.refreshStatus?.();
    } catch (err) {
      subsBusy = false;
      error = err;
      if (el.isConnected) draw();
    }
  }

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rs]');
    if (!b) return;
    const act = b.dataset.rs;
    if (act === 'refresh') load(true);
    else if (act === 'target') { entry = saveRes(key, { target: b.dataset.q }); draw(); }
    else if (act === 'untarget') { entry = saveRes(key, { target: null }); draw(); }
    else if (act === 'title') opts.setTitle?.(keywordTitle(b.dataset.q));
    else if (act === 'listing') {
      prefillListing({ key, prod, target: entry.target, ...opts.getListingInfo() });
      location.hash = '#/builder?auto=1';
    }
  });
  draw();
  load(false);
}
