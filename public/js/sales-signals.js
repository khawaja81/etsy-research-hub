// "Sales signals" card for research pages: which top listings are selling now, which sold before,
// estimated monthly sales, the 12-month sales pattern and the chance of future sales.
// Loaded after the main results (one review call per listing on the server, cached).
import { $, esc, api, loading, errorBox, tile, fmtInt, compact, pct, scoreColor, columnChart, dataTable, tipAttr, ago } from './ui.js';

const STATUS = {
  selling_now: ['Selling now', 'good', 'Got a review (an order) in the last 30 days'],
  recent: ['Sold recently', 'warn', 'Last order 1–3 months ago'],
  sold_before: ['Sold before', '', 'Has past orders but none in the last 3 months'],
  no_signal: ['No sales yet', 'bad', 'No reviews found — no visible sales'],
  not_visible: ['Not visible', '', 'Busy shop: its review feed only covers the last few days, so this listing’s own orders cannot be read. The chance score uses buyer engagement and the shop’s sales pace instead.'],
};
const TREND_CLS = { Rising: 'good', New: 'blue', Steady: '', Slowing: 'bad', 'No data': '' };
const CHANCE_CLS = { High: 'good', Medium: 'warn', Low: 'bad' };

const NOTE = (rate) =>
  `Etsy does not publish sales per listing. Each review is left by a buyer after an order, so review dates show when a listing sold. Sales are estimated as reviews ÷ ${Math.round(rate * 100)}% (about 1 in ${Math.round(1 / rate)} buyers leaves a review). Use these to compare listings, not as exact counts.`;

export function salesSection() {
  return `<div class="card" id="sales-signals">
    <div class="card-head"><div><h3>Sales signals</h3><p>Which top listings are selling now, which sold before, and the chance of future sales</p></div></div>
    <div data-sales-body>${loading('Checking recent orders on the top listings…')}</div>
  </div>`;
}

// root: element containing salesSection(); listings: normalized rows from the research API.
export function mountSales(root, listings, ctx, { first = 24 } = {}) {
  const card = $('#sales-signals', root);
  if (!card) return;
  const body = $('[data-sales-body]', card);
  const all = (listings || []).filter((l) => l.id);
  if (!all.length) {
    body.innerHTML = '<p class="muted small">No listings to check.</p>';
    return;
  }
  const byId = new Map(all.map((l) => [l.id, l]));
  let checked = 0;

  const load = async (count) => {
    const ids = all.slice(0, count).map((l) => l.id);
    body.innerHTML = loading(`Checking recent orders on the top ${ids.length} listings…`);
    try {
      const data = await api('/api/sales-signals', { ids: ids.join(',') });
      if (ctx?.alive && !ctx.alive()) return;
      checked = ids.length;
      draw(data);
      ctx?.refreshStatus?.();
    } catch (err) {
      if (!ctx?.alive || ctx.alive()) body.innerHTML = errorBox(err);
    }
  };

  const draw = (data) => {
    const m = data.market;
    const rows = data.listings.filter((r) => !r.failed).map((r) => ({ ...byId.get(r.id), ...r, sales: r }));
    const months = m.by_month.map((b) => ({
      label: b.label,
      value: b.est_sales,
      tip: `<b>${esc(b.label)} ${b.year}</b>${b.partial ? ' (so far)' : ''}<br>${b.reviews} reviews<br>≈ ${fmtInt(b.est_sales)} estimated sales`,
    }));
    const trendSub =
      m.trend_change != null ? `${m.trend_change >= 0 ? '+' : ''}${m.trend_change}% orders vs previous 3 months` : 'last 3 months vs the 3 before';
    const more = checked < Math.min(48, all.length);

    body.innerHTML = `
      <div class="notice ${m.opportunity >= 65 ? 'good' : m.opportunity >= 40 ? 'warn' : 'bad'}" style="margin-bottom:14px">
        <div class="icon">${m.opportunity >= 65 ? '🟢' : m.opportunity >= 40 ? '🟡' : '🔴'}</div>
        <div><h3>Future sales chance: ${esc(m.opportunity_label)} (${m.opportunity}/100)</h3><p>${esc(m.verdict)}</p></div>
      </div>
      <div class="tiles">
        ${tile('Selling now', `${m.counts.selling_now}<span class="muted" style="font-size:14px"> / ${m.visible}</span>`, `${pct(m.selling_now_pct)} got an order in the last 30 days`, {
          meter: m.selling_now_pct, meterColor: scoreColor(m.selling_now_pct),
          info: 'Listings with at least one review in the last 30 days — they are getting orders right now.',
        })}
        ${tile('Sold in last 3 months', pct(m.sold_last_90d_pct), `${m.counts.recent} more sold 1–3 months ago`, {
          info: 'Share of checked listings with at least one review in the last 90 days.',
        })}
        ${tile('Sold before only', `${m.counts.sold_before}`, `${pct(m.sold_before_pct)} had orders, none lately · ${m.counts.no_signal} with no sales`, {
          info: 'Listings that sold in the past but have had no review in the last 3 months — demand moved elsewhere or is seasonal.',
        })}
        ${tile('Est. sales / month', compact(m.est_monthly_sales_total), `across the top ${m.checked} · median ${fmtInt(m.est_monthly_sales_median)} per listing`, {
          info: NOTE(m.review_rate),
        })}
        ${tile('Sales trend', esc(m.trend), trendSub, {
          info: 'Compares the number of reviews (orders) in the last 90 days with the 90 days before that.',
        })}
        ${tile('New listings selling', m.new_listing_selling_pct != null ? pct(m.new_listing_selling_pct) : '—', m.young_checked ? `of ${m.young_checked} listings under 6 months old sold in the last 3 months` : 'no listings under 6 months old', {
          info: 'If young listings are already getting orders, a new shop has a realistic chance here.',
        })}
      </div>
      <div class="divider"></div>
      <h3 style="margin-bottom:4px">Estimated sales per month — last 12 months</h3>
      <p class="muted small" style="margin-bottom:10px">Orders across the top ${m.checked} listings, from review dates. Shows what sold recently, what sold in the past, and seasonal peaks.</p>
      ${columnChart(months)}
      <div class="divider"></div>
      <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
        <div class="tabs" data-sales-tabs>
          <button class="active" data-f="all">All (${rows.length})</button>
          <button data-f="selling_now">Selling now (${m.counts.selling_now})</button>
          <button data-f="recent">Sold recently (${m.counts.recent})</button>
          <button data-f="sold_before">Sold before (${m.counts.sold_before})</button>
          <button data-f="high">High chance (${rows.filter((r) => r.chance_label === 'High').length})</button>
        </div>
        <span class="spacer"></span>
        ${more ? `<button class="btn secondary sm" data-sales-more>Check top ${Math.min(48, all.length)} listings</button>` : ''}
      </div>
      <div data-sales-table></div>
      <p class="muted small" style="margin-top:8px">${esc(NOTE(m.review_rate))}${m.counts.not_visible ? ` ${m.counts.not_visible} listing(s) belong to very busy shops whose recent review feed is too short to read their own orders — marked “Not visible” and left out of the percentages.` : ''}${data.failed ? ` ${data.failed} listing(s) could not be checked.` : ''}</p>`;

    const tableEl = $('[data-sales-table]', body);
    const drawTable = (f) => {
      const list =
        f === 'all' ? rows : f === 'high' ? rows.filter((r) => r.chance_label === 'High') : rows.filter((r) => r.status === f);
      dataTable(tableEl, {
        columns: salesColumns(),
        rows: list,
        sortKey: 'chance',
        sortDir: 'desc',
        pageSize: 12,
        filterKeys: ['title', 'shop_name'],
        csvName: 'etsy-sales-signals.csv',
      });
    };
    drawTable('all');
    $('[data-sales-tabs]', body).addEventListener('click', (e) => {
      const b = e.target.closest('button[data-f]');
      if (!b) return;
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      drawTable(b.dataset.f);
    });
    $('[data-sales-more]', body)?.addEventListener('click', () => load(48));
  };

  load(Math.min(first, all.length));
}

function salesColumns() {
  return [
    { key: 'rank', label: '#', num: true, render: (r) => `<span class="muted">${r.rank ?? ''}</span>` },
    {
      key: 'thumb', label: '', sortable: false, csv: false,
      render: (r) => (r.thumb ? `<img class="thumb" loading="lazy" src="${esc(r.thumb)}" alt="">` : '<div class="thumb"></div>'),
    },
    {
      key: 'title', label: 'Listing', cls: 'title-cell',
      render: (r) => `<a href="${esc(r.url || `https://www.etsy.com/listing/${r.id}`)}" target="_blank" rel="noopener">${esc(r.title || `Listing #${r.id}`)}</a>
        <div class="row small muted" style="gap:8px;margin-top:3px">
          ${r.shop_name ? `<a class="muted" href="#/shop?name=${encodeURIComponent(r.shop_name)}">${esc(r.shop_name)}</a>` : ''}
          <a class="small" href="#/listing?id=${r.id}">Analyze</a>
        </div>`,
    },
    {
      key: 'status', label: 'Sales status', sortValue: (r) => ['no_signal', 'not_visible', 'sold_before', 'recent', 'selling_now'].indexOf(r.status),
      render: (r) => {
        const [label, cls, tip] = STATUS[r.status] || STATUS.no_signal;
        return `<span class="badge ${cls}" ${tipAttr(tip)}>${label}</span>`;
      },
      csv: (r) => (STATUS[r.status] || STATUS.no_signal)[0],
    },
    {
      key: 'days_since_last', label: 'Last sale', num: true, sortValue: (r) => r.days_since_last ?? 1e9,
      render: (r) => (r.days_since_last == null ? `<span class="muted">${r.status === 'not_visible' && r.shop_monthly_sales != null ? `shop ≈ ${compact(r.shop_monthly_sales)}/mo` : '—'}</span>` : `<span ${tipAttr('Last review ' + new Date(r.last_review).toLocaleDateString())}>${r.days_since_last <= 1 ? 'today' : ago(r.days_since_last) + ' ago'}</span>`),
      csv: (r) => r.last_review || '',
    },
    { key: 'reviews_30d', label: 'Orders 30d', num: true, render: (r) => fmtInt(r.reviews_30d), info: 'Reviews in the last 30 days' },
    { key: 'reviews_90d', label: 'Orders 90d', num: true, render: (r) => fmtInt(r.reviews_90d) },
    { key: 'est_monthly_sales', label: 'Est. sales/mo', num: true, render: (r) => `≈ ${fmtInt(r.est_monthly_sales)}` },
    { key: 'est_total_sales', label: 'Est. total sales', num: true, render: (r) => `${r.est_total_capped ? '' : '≈ '}${compact(r.est_total_sales)}${r.est_total_capped ? '+' : ''}` },
    {
      key: 'trend', label: 'Trend', sortValue: (r) => ['No data', 'Slowing', 'Steady', 'New', 'Rising'].indexOf(r.trend),
      render: (r) => `<span class="badge ${TREND_CLS[r.trend] || ''}" ${tipAttr(`Last 90 days: ${r.reviews_90d} reviews · previous 90: ${r.reviews_prev_90d}`)}>${esc(r.trend)}</span>`,
      csv: (r) => r.trend,
    },
    {
      key: 'chance', label: 'Future sales chance', num: true,
      render: (r) => `<span class="badge ${CHANCE_CLS[r.chance_label]}" ${tipAttr('Chance of selling in the next 30 days: recent sales pace, how fresh the last sale is, favorites & views per day, and the trend')}>${esc(r.chance_label)} · ${r.chance}</span>`,
    },
  ];
}
