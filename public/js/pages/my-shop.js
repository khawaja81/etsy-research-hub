import { $, esc, api, loading, errorBox, runPool, compact, fmt, fmtInt, store, toast } from '../ui.js';
import { icons } from '../icons.js';
import { scoreRing } from '../seo-rules.js';

/*
 * My Shop — the seller connects their own Etsy shop by name. The app then runs a health check
 * and says which niche to focus on, using the shop's own public numbers plus a live market check.
 * Public data only: orders, revenue and visits are private to the seller's Etsy account.
 */

const KEY = 'my-shop';
const ICON = { good: '✅', warn: '⚠️', bad: '🛑' };
const winLabel = (w) => (w == null ? ['No data', ''] : w >= 44 ? ['Strong', 'good'] : w >= 38 ? ['Good', 'good'] : w >= 32 ? ['Fair', 'warn'] : ['Hard', 'bad']);
const winBadge = (w) => `<span class="badge ${winLabel(w)[1]}">${winLabel(w)[0]}${w == null ? '' : ` · ${w}`}</span>`;
const research = (c) => `#/${c.type === 'digital' ? 'digital' : 'handmade'}?q=${encodeURIComponent(c.q)}`;

export const connectedShop = () => store.get(KEY, null)?.name || null;

export async function render(view, ctx) {
  const saved = store.get(KEY, null);
  const head = `<div class="page-head"><div>
      <h1>My Shop</h1>
      <p>Connect your Etsy shop once. The app checks its health, shows exactly which listings to fix, and tells you which niche to focus on now — from your shop’s own numbers and the live market.</p>
      <p class="muted small">Roman Urdu: Apna Etsy store ek dafa connect karein — app store ki health check karega, batayega kaun si listings theek karni hain aur ab kis niche par focus karna chahiye.</p>
    </div></div>`;

  if (!saved?.name) {
    view.innerHTML = `${head}
      <form class="card stack" id="ms-form" autocomplete="off" style="gap:12px">
        <div><h3>Connect your shop</h3><p class="muted small">Type your shop name or paste your shop link (etsy.com/shop/<b>YourShopName</b>). No Etsy password is needed — the app reads only what is public on your shop page.</p></div>
        <div class="search-bar"><input class="input" name="name" placeholder="YourShopName or https://www.etsy.com/shop/YourShopName" required>
          <button class="btn" type="submit">${icons.shop} Connect &amp; check health</button></div>
        <div id="ms-err"></div>
      </form>
      <div class="notice" style="margin-top:14px"><div class="icon">🔒</div><div><h3>What “connect” means here</h3>
        <p>The app remembers your shop in this browser and reads its public data through the official Etsy API: active listings, views, favorites, tags, photos and reviews. It cannot see or change anything private — orders, revenue, visits and messages stay in your Etsy account. It never posts to Etsy.</p>
        <p class="muted small" style="margin-top:6px">No shop yet? Start with the <a href="#/finder">Winner Finder</a> to choose a niche, then come back here after your first listings.</p></div></div>`;
    $('#ms-form', view).addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = e.target.name.value.trim();
      const err = $('#ms-err', view);
      err.innerHTML = loading('Looking for your shop…');
      try {
        const data = await api('/api/myshop', { name });
        if (!ctx.alive()) return;
        store.set(KEY, { name: data.shop.name, id: data.shop.id, connected: new Date().toISOString() });
        toast(`Connected to ${data.shop.name}`);
        ctx.refreshStatus();
        show(data);
      } catch (ex) {
        if (ctx.alive()) err.innerHTML = errorBox(ex);
      }
    });
    return;
  }

  view.innerHTML = `${head}<div id="ms-out">${loading(`Checking ${saved.name}…`)}</div>`;
  try {
    const data = await api('/api/myshop', { name: saved.id || saved.name });
    if (!ctx.alive()) return;
    ctx.refreshStatus();
    show(data);
  } catch (ex) {
    if (!ctx.alive()) return;
    $('#ms-out', view).innerHTML = `${errorBox(ex)}<div class="row" style="margin-top:12px"><button class="btn secondary" id="ms-disc">Disconnect ${esc(saved.name)}</button></div>`;
    $('#ms-disc', view).addEventListener('click', disconnect);
  }

  function disconnect() {
    store.set(KEY, null);
    render(view, ctx);
  }

  function show(data) {
    const s = data.shop;
    const h = data.health;
    const best = h.niches[0];
    const weak = h.niches.length > 1 ? h.niches.filter((g) => g !== best && g.listings >= 2 && !g.recent_reviews && g.views_per_day_per_listing < best.views_per_day_per_listing * 0.3) : [];
    const todo = h.checks.filter((c) => c.status !== 'good');

    view.innerHTML = `${head}
      <div class="card">
        <div class="shop-head">
          ${s.icon ? `<img src="${esc(s.icon)}" alt="">` : `<div class="brand-mark" style="width:64px;height:64px;font-size:28px">${esc((s.name || '?')[0])}</div>`}
          <div style="min-width:0;flex:1">
            <div class="row" style="gap:8px"><h2 style="font-size:22px">${esc(s.name)}</h2><span class="badge good">Connected</span>${s.is_vacation ? '<span class="badge bad">Vacation mode</span>' : ''}</div>
            ${s.title ? `<div class="muted">${esc(s.title)}</div>` : ''}
            <div class="row small muted" style="margin-top:4px;gap:12px">
              <span>${fmtInt(s.sales)} sales</span><span>${fmtInt(s.active_listings)} active listings</span>
              <span>${s.rating != null ? `${s.rating}★ (${fmtInt(s.reviews)})` : 'No reviews yet'}</span>
              ${s.age_days != null ? `<span>Open ${s.age_days < 60 ? `${s.age_days} days` : `${Math.round(s.age_days / 30)} months`}</span>` : ''}
              <span>${data.reviews.last_30_days} review${data.reviews.last_30_days === 1 ? '' : 's'} in 30 days</span>
            </div>
          </div>
          <div class="row"><button class="btn secondary sm" id="ms-refresh">↻ Check again</button><a class="btn secondary sm" href="${esc(s.url)}" target="_blank" rel="noopener">Open on Etsy ↗</a>
            <a class="btn secondary sm" href="#/shop?name=${encodeURIComponent(s.name)}">Full analysis</a><button class="btn ghost sm" id="ms-disc">Disconnect</button></div>
        </div>
      </div>

      <div class="grid" style="grid-template-columns:minmax(0,300px) minmax(0,1fr);margin-top:16px;align-items:start" id="ms-top">
        <div class="card" style="text-align:center">
          <div style="display:flex;justify-content:center">${scoreRing(h.score)}</div>
          <h3 style="margin-top:10px">Shop health: ${h.score}/100</h3>
          <p class="muted">${esc(h.grade)}</p>
          <p class="muted small" style="margin-top:8px">${todo.length ? `${todo.length} thing${todo.length > 1 ? 's' : ''} to improve, worst first →` : 'Everything checked is in good shape.'}</p>
          <p class="muted small" style="margin-top:8px">Checked ${data.analyzed} listing${data.analyzed === 1 ? '' : 's'} · ${new Date(data.generated_at).toLocaleString()}</p>
        </div>
        <div class="card"><div class="card-head"><div><h3>Health check</h3><p>Worst first. Each line says what to do and opens the right tool.</p></div></div>
          <div class="stack" style="gap:10px">${h.checks.map((c) => `<div class="row" style="gap:10px;align-items:flex-start;flex-wrap:nowrap">
            <div style="font-size:16px;line-height:1.3">${ICON[c.status]}</div>
            <div style="min-width:0;flex:1"><b>${esc(c.title)}</b> <span class="muted small">${fmt(c.points, c.points % 1 ? 1 : 0)}/${c.max}</span>
              <div class="small">${esc(c.detail)}</div>${c.fix ? `<div class="muted small">${esc(c.fix)}</div>` : ''}</div>
            ${c.fix && c.link ? `<a class="btn secondary xs" href="#${c.link}" style="white-space:nowrap">Fix →</a>` : ''}</div>`).join('')}</div>
        </div>
      </div>

      <div class="section-title"><h2>Which niche should you focus on now?</h2></div>
      <div id="ms-niche">${nicheAdvice(h, best, weak)}</div>

      ${h.niches.length ? `<div class="card" style="margin-top:16px"><div class="card-head"><div><h3>Your niches, best first</h3><p>Grouped by Etsy category. “Views per listing per day” shows where buyers already find you.</p></div></div>
        <div class="table-wrap"><table class="data"><thead><tr><th>Niche</th><th class="num">Listings</th><th class="num">Share of your views</th><th class="num">Views / listing / day</th><th class="num" title="Favorites ÷ views — how much visitors like what they see">Fav rate</th><th class="num">Recent reviews</th><th>Best listing</th></tr></thead>
        <tbody>${h.niches.map((g, i) => `<tr><td><b>${esc(g.name)}</b> ${i === 0 && h.niches.length > 1 ? '<span class="badge good">best</span>' : weak.includes(g) ? '<span class="badge bad">weak</span>' : ''}<div class="muted small">${g.type === 'digital' ? '📄 Digital' : '🧵 Physical'}</div></td>
          <td class="num">${g.listings}</td><td class="num">${g.view_share}%</td><td class="num">${fmt(g.views_per_day_per_listing, 2)}</td><td class="num">${g.fav_rate != null ? `${g.fav_rate}%` : '—'}</td><td class="num">${g.recent_reviews}</td>
          <td class="small">${g.best[0] ? `<a href="#/listing?id=${g.best[0].id}">${esc(g.best[0].title.slice(0, 60))}</a>` : '—'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}

      ${h.fix_list.length ? `<div class="card" style="margin-top:16px"><div class="card-head"><div><h3>Listings to fix (${h.fix_list.length})</h3><p>Rule problems first, then the listings with the most issues.</p></div></div>
        <div class="table-wrap"><table class="data"><thead><tr><th>Listing</th><th class="num">Views</th><th class="num">Favs</th><th>What to fix</th><th></th></tr></thead>
        <tbody>${h.fix_list.map((a) => `<tr><td style="max-width:280px"><a href="#/listing?id=${a.id}">${esc(a.title.slice(0, 70))}</a><div class="muted small">${a.age_days != null ? `${a.age_days} days old` : ''}</div></td>
          <td class="num">${compact(a.views)}</td><td class="num">${compact(a.favorites)}</td>
          <td class="small"><ul style="margin:0;padding-left:16px">${a.problems.map((p) => `<li${p.kind === 'policy' ? ' style="color:var(--critical-ink)"' : ''}>${esc(p.text)}</li>`).join('')}</ul></td>
          <td style="white-space:nowrap"><a class="btn secondary xs" href="${esc(a.url)}" target="_blank" rel="noopener">Etsy ↗</a></td></tr>`).join('')}</tbody></table></div></div>` : ''}

      <p class="muted small" style="margin-top:12px">Based on public Etsy data for your active listings (up to 200). Orders, revenue, visits and conversion rate are private to your Etsy account — compare this page with Shop Manager → Stats. Health score and niche advice are our own estimates, not Etsy ratings.</p>`;

    $('#ms-disc', view).addEventListener('click', () => { if (confirm(`Disconnect ${s.name}? You can connect again any time.`)) disconnect(); });
    $('#ms-refresh', view).addEventListener('click', () => render(view, ctx));
    if (matchMedia('(max-width: 900px)').matches) $('#ms-top', view).style.gridTemplateColumns = 'minmax(0,1fr)';
    marketCheck(h, best);
  }

  function nicheAdvice(h, best, weak) {
    if (h.stage === 'empty') {
      return `<div class="notice warn"><div class="icon">🧭</div><div><h3>No active listings yet — choose your niche from the market</h3>
        <p>Your shop has nothing to measure yet. Use the Winner Finder to scan Sialkot, handmade and digital ideas and start with a “Strong” or “Good” one.</p>
        <div class="row" style="margin-top:8px"><a class="btn sm" href="#/finder">Open Winner Finder</a><a class="btn secondary sm" href="#/one-shop">Digital + handmade in one shop</a></div></div></div>`;
    }
    const intro = h.stage === 'new'
      ? `<div class="notice warn" style="margin-bottom:12px"><div class="icon">🌱</div><div><h3>Your shop is too new to judge from its own numbers</h3>
          <p>With few listings and views, one lucky listing can look like a “best niche”. Treat the result below as a first signal, and trust the market check more. Aim for 10–15 listings in ONE niche before judging.</p></div></div>`
      : '';
    const share = Math.round((best.listings / Math.max(1, h.niches.reduce((a, g) => a + g.listings, 0))) * 100);
    const why = [
      `${fmt(best.views_per_day_per_listing, 2)} views per listing per day${h.niches.length > 1 ? ' — the highest in your shop' : ''}`,
      h.niches.length > 1 ? `${best.view_share}% of all your views come from ${share}% of your listings` : null,
      best.recent_reviews ? `${best.recent_reviews} recent review${best.recent_reviews > 1 ? 's' : ''} — buyers are really ordering here` : null,
    ].filter(Boolean);
    return `${intro}<div class="card" style="border-color:var(--accent)">
      <div class="row"><span class="badge accent">Your strongest niche</span><span class="spacer"></span><span class="muted small">${best.type === 'digital' ? '📄 Digital' : '🧵 Physical'}</span></div>
      <h2 style="font-size:20px;margin-top:6px">${esc(best.name)}</h2>
      <ul style="margin:8px 0 0;padding-left:18px">${why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>
      ${best.best.length ? `<p class="small" style="margin-top:8px"><b>Make more like:</b> ${best.best.map((l) => `<a href="#/listing?id=${l.id}">${esc(l.title.slice(0, 50))}</a>`).join(' · ')}</p>` : ''}
      ${weak.length ? `<p class="small muted" style="margin-top:8px"><b>Stop adding to:</b> ${weak.map((g) => esc(g.name)).join(', ')} — these get under a third of the attention per listing and no recent reviews. Improve the best ones or let them expire.</p>` : ''}
      <div id="ms-market" style="margin-top:12px">${h.candidates.length ? loading('Checking this niche against the live Etsy market…') : ''}</div>
    </div>`;
  }

  // Scores the shop's own best keywords with the same "win score" as the Winner Finder.
  async function marketCheck(h, best) {
    const box = $('#ms-market', view);
    if (!box || !h.candidates.length) return;
    const rows = [];
    try {
      await runPool(h.candidates, 3, async (c) => { rows.push({ ...c, ...(await api('/api/scout', { q: c.q, type: c.type })) }); });
    } catch (ex) {
      if (ctx.alive() && box.isConnected) box.innerHTML = `<p class="muted small">${esc(ex.message)}</p>`;
      return;
    }
    if (!ctx.alive() || !box.isConnected) return;
    ctx.refreshStatus();
    if (!rows.length) { box.innerHTML = '<p class="muted small">Etsy did not answer the market check — press “Check again”.</p>'; return; }
    rows.sort((a, b) => (b.win ?? -1) - (a.win ?? -1));
    const top = rows[0];
    const inBest = rows.filter((r) => r.niche === best.name);
    const avg = inBest.length ? Math.round(inBest.reduce((a, r) => a + (r.win ?? 0), 0) / inBest.length) : null;
    const verdict = avg == null ? ''
      : avg >= 38 ? `<div class="notice good" style="padding:10px 14px"><div class="icon">✅</div><div><b>The market agrees.</b> Keywords in “${esc(best.name)}” average a win score of ${avg} — good odds for more listings. Next step: add 5–10 listings around <a href="${research(top)}"><b>${esc(top.q)}</b></a>.</div></div>`
      : avg >= 32 ? `<div class="notice warn" style="padding:10px 14px"><div class="icon">⚠️</div><div><b>Workable, but crowded.</b> Keywords in “${esc(best.name)}” average a win score of ${avg}. Stay in this niche but go narrower — open <a href="#/finder">Winner Finder</a> and use “Easier sub-niches” on <b>${esc(top.q)}</b>.</div></div>`
      : best.recent_reviews ? `<div class="notice warn" style="padding:10px 14px"><div class="icon">⚠️</div><div><b>Crowded market — but you are already selling in it.</b> Keywords in “${esc(best.name)}” average a win score of ${avg}, which is hard for a newcomer; your reviews show you have a foothold. Keep building here, and aim new listings at narrower searches — use “Easier sub-niches” in the <a href="#/finder">Winner Finder</a> on <b>${esc(top.q)}</b>.</div></div>`
      : `<div class="notice bad" style="padding:10px 14px"><div class="icon">🛑</div><div><b>Hard market.</b> Your best niche is where your shop does best, but its keywords average only ${avg}. Keep the listings that sell, and test a second niche from the <a href="#/finder">Winner Finder</a> next to it.</div></div>`;
    box.innerHTML = `${verdict}
      <div class="table-wrap" style="margin-top:10px"><table class="data"><thead><tr><th>Your keyword</th><th>From niche</th><th>Market win score</th><th class="num">Listings</th><th class="num">New winners</th><th></th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td><b>${esc(r.q)}</b></td><td class="muted small">${esc(r.niche)}</td><td>${winBadge(r.win)}</td><td class="num">${compact(r.count)}</td><td class="num">${r.sample ? `${r.new_winners}/${r.sample}` : '—'}</td>
        <td><a class="btn secondary xs" href="${research(r)}">Research →</a></td></tr>`).join('')}</tbody></table></div>
      <p class="muted small" style="margin-top:6px">Win score is the same estimate the Winner Finder uses (buyer interest, competition, new listings winning).</p>`;
  }
}
