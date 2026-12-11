import { esc, tile, fmt, fmtInt, compact, money, pct, scoreColor, columnChart, tipAttr } from './ui.js';

const KIND_CLS = { 'Must-use': 'good', Strong: 'good', 'Long-tail gem': 'warn', Optional: '' };

const CONF_LABEL = {
  high: 'High confidence — the top listings publish enough traffic data',
  medium: 'Medium confidence — part of the top listings hide their traffic',
  low: 'Low confidence — traffic data was thin or extreme, so this leans on the number of competing listings',
  none: 'No estimate — too few listings match this phrase',
};
const CONF_CLS = { high: 'good', medium: 'warn', low: 'bad', none: '' };

const SOURCE_NOTE =
  'Etsy does not publish search volume, clicks or click-through rate. These are modelled from what Etsy does publish: how many listings compete for the phrase, and how many views and favorites the top listings get per day. Use them to rank keywords against each other, not as exact counts.';

// eRank-style keyword metrics: estimated average searches, clicks, CTR, difficulty and trend.
export function erankSection(e) {
  if (!e) return '';
  const hasVol = e.avg_searches != null;
  const trend = e.trend || {};
  const months = (trend.points || []).map((p) => ({
    label: p.label,
    value: p.searches != null ? p.searches : p.index,
    tip: `<b>${esc(p.label)} ${p.year}</b><br>${p.searches != null ? `≈ ${fmtInt(p.searches)} searches` : `Interest index ${p.index}/100`}<br>${p.multiplier}× the yearly average`,
  }));
  const trendCls = trend.direction === 'Rising' ? 'good' : trend.direction === 'Falling' ? 'bad' : '';

  const row = [
    ['Keyword', `<b>${esc(e.keyword)}</b>`],
    ['Characters', e.characters],
    ['Words', e.words],
    ['Avg searches / mo', hasVol ? `<b>${fmtInt(e.avg_searches)}</b>` : '—'],
    ['Avg clicks / mo', hasVol ? fmtInt(e.avg_clicks) : '—'],
    ['Avg CTR', e.ctr != null ? `${fmt(e.ctr, 1)}%` : '—'],
    ['Etsy competition', compact(e.listings)],
    ['Searches per listing', e.searches_per_listing != null ? fmt(e.searches_per_listing, 2) : '—'],
    ['Difficulty', e.difficulty != null ? `${e.difficulty} <span class="badge ${e.difficulty < 50 ? 'good' : e.difficulty < 70 ? 'warn' : 'bad'}">${esc(e.difficulty_label)}</span>` : '—'],
    ['Long tail', `${e.long_tail_score} <span class="muted small">${esc(e.long_tail_label)}</span>`],
    ['Exact title match', pct(e.exact_title_match)],
    ['Tag occurrence', pct(e.tag_occurrence)],
    ['Avg price', money(e.avg_price, e.price_currency || 'USD')],
    ['Trend', `${esc(trend.direction || '—')}${trend.season ? ` <span class="muted small">${esc(trend.season)}</span>` : ''}`],
  ];

  return `
    <div class="section-title"><h2>Keyword metrics</h2></div>
    <div class="tiles">
      ${tile('Avg searches / month', hasVol ? compact(e.avg_searches) : '—', hasVol ? `Range ${compact(e.searches_low)}–${compact(e.searches_high)} · ${esc(e.searches_band)}` : esc(e.note || 'Not enough data'), {
        info: `Estimated Etsy searches per month for this exact phrase. ${SOURCE_NOTE}`,
      })}
      ${tile('Avg clicks / month', hasVol ? compact(e.avg_clicks) : '—', e.ctr != null ? `at ${fmt(e.ctr, 1)}% click-through rate` : '', {
        info: 'Estimated listing clicks the whole search generates each month = searches × CTR. Spread across every listing that ranks, not just yours.',
      })}
      ${tile('Avg CTR', e.ctr != null ? `${fmt(e.ctr, 1)}%` : '—', 'clicks per 100 searches', {
        meter: e.ctr, meterColor: scoreColor(e.ctr),
        info: 'Modelled click-through rate: specific multi-word phrases are shopped (high CTR), one-word phrases are browsed (low CTR). Adjusted by how often buyers favorite the listings they open.',
      })}
      ${tile('Keyword difficulty (KD)', e.difficulty != null ? `${e.difficulty}<span class="muted" style="font-size:14px">/100</span>` : '—', `${esc(e.difficulty_label)} to rank · grade ${esc(e.difficulty_grade)}`, {
        meter: e.difficulty, meterColor: scoreColor(e.difficulty, true),
        info: 'How hard it is to reach page 1: number of competing listings, how many top listings already target the phrase, how strong (favorited) they are, and how big their shops are. Lower = easier.',
      })}
      ${tile('Long-tail score', `${e.long_tail_score}<span class="muted" style="font-size:14px">/100</span>`, esc(e.long_tail_label), {
        meter: e.long_tail_score, meterColor: scoreColor(e.long_tail_score),
        info: 'Rewards a specific phrase with room to rank that still has enough searches to be worth a listing (sweet spot ≈ 1,200 searches/month).',
      })}
      ${tile('Search trend', esc(trend.direction || '—'), trend.season ? `Seasonal: ${esc(trend.season)}` : 'No strong season detected', {
        info: 'Where demand is heading over the next 3 months, from this keyword’s seasonal pattern and whether young listings are already ranking for it.',
      })}
    </div>

    <div class="notice ${trendCls}" style="margin-top:12px"><div class="icon">📅</div><div>
      <h3>${esc(trend.direction || 'Trend')}: peak ${esc(trend.peak_month || '—')}</h3>
      <p>${esc(trend.direction_note || '')} Etsy needs a few weeks to start ranking a new listing, so get yours live and indexed <b>${esc(trend.list_by || '—')}</b>.</p></div></div>

    <div class="card" style="margin-top:12px">
      <div class="card-head"><div><h3>Search interest, next 12 months</h3>
        <p>${hasVol ? 'Estimated searches per month' : 'Relative interest (0–100)'} · peak ${esc(trend.peak_month || '—')}</p></div>
        <span class="badge ${CONF_CLS[e.confidence] || ''}" ${tipAttr(CONF_LABEL[e.confidence] || '')}>${esc((e.confidence || 'none').replace(/^./, (c) => c.toUpperCase()))} confidence</span>
      </div>
      ${columnChart(months, { height: 170 })}
      <p class="muted small" style="margin-top:8px">The shape comes from this keyword’s season (${esc(trend.season || 'none detected')}) plus Etsy’s own Q4 peak; the level comes from the search-volume estimate.</p>
    </div>

    <div class="card" style="margin-top:12px">
      <div class="card-head"><div><h3>At a glance</h3><p>Every metric for this keyword in one row</p></div></div>
      <div class="table-wrap"><table class="data">
        <thead><tr>${row.map(([l]) => `<th class="nowrap">${esc(l)}</th>`).join('')}</tr></thead>
        <tbody><tr>${row.map(([, v]) => `<td class="nowrap">${v}</td>`).join('')}</tr></tbody>
      </table></div>
      <p class="muted small" style="margin-top:8px">${esc(SOURCE_NOTE)}</p>
    </div>`;
}

// "SEO & traffic estimates" block shared by Keyword Research and Digital Products.
export function seoSection(seo, n, erank = null) {
  if (!seo) return '';
  return `
    ${erankSection(erank)}
    <div class="section-title"><h2>SEO &amp; traffic estimates</h2></div>
    <div class="tiles">
      ${tile('SEO ease', `${seo.ease}<span class="muted" style="font-size:14px">/100</span>`, `${esc(seo.difficulty_label)} to rank (difficulty ${seo.difficulty})`, {
        meter: seo.ease, meterColor: scoreColor(seo.ease),
        info: 'Estimated keyword difficulty: 35% number of competing listings, 25% strength (favorites) of top listings, 20% how many already target this exact phrase, 20% size of the shops ranking. Higher ease = easier to rank.',
      })}
      ${tile('Search interest', esc(seo.search_interest), 'estimated, not a search count', {
        info: 'Etsy does not publish search volume. This is derived from how many favorites and views the top listings get per day.',
      })}
      ${tile('Avg views / day', fmt(seo.avg_views_per_day, 1), `Top-48 combined ≈ ${compact(seo.monthly_views_top)} views/month`, {
        info: 'Etsy listing views = clicks from search or browse to the listing page. Computed from each top listing’s total views ÷ its age. Etsy does not publish true search click-through rate.',
      })}
      ${tile('Buyer interest (CTR proxy)', seo.fav_rate != null ? `${fmt(seo.fav_rate, 1)}%` : '—', 'favorites ÷ views, median', {
        info: 'Real CTR is private to each shop. The share of viewers who favorite a listing is the best public signal of how well the listing converts attention into interest.',
      })}
      ${tile('Exact title match', pct(seo.exact_title_match), `${pct(seo.tag_match)} also use it in a tag`, {
        info: 'Share of the top 48 listings whose title contains your exact phrase. High = everyone already targets it.',
      })}
      ${tile('Big-shop share', pct(seo.big_shop_share), `Median shop: ${compact(seo.median_shop_sales)} sales`, {
        info: 'Share of top listings from shops with 10,000+ sales. High = established shops dominate.',
      })}
    </div>
    <div class="notice ${seo.ease >= 50 ? 'good' : seo.ease >= 30 ? 'warn' : 'bad'}" style="margin-top:12px"><div class="icon">🎯</div><div>
      <h3>How to rank: ${esc(seo.difficulty_label.toLowerCase())}</h3><p>${esc(seo.tip)}</p></div></div>
    <div class="card" style="margin-top:12px">
      <div class="card-head"><div><h3>Tag picks</h3><p>Which tags to use, based on the ${n} listings analyzed</p></div></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Tag</th><th>Verdict</th><th class="num">Used by</th><th class="num">Avg favorites</th></tr></thead>
      <tbody>${seo.tags
        .map((t) => `<tr><td>${esc(t.term)}</td><td><span class="badge ${KIND_CLS[t.kind] || ''}" ${tipAttr(t.kind === 'Long-tail gem' ? 'Used by fewer listings, but those listings get above-median favorites — less competition for the same buyers.' : t.kind === 'Must-use' ? 'Used by 40%+ of top listings.' : t.kind === 'Strong' ? 'Used by 15%+ of top listings.' : 'Low overlap with winners.')}>${esc(t.kind)}</span></td>
          <td class="num">${t.pct}%</td><td class="num">${fmtInt(t.avg_favorites)}</td></tr>`)
        .join('')}</tbody></table></div>
    </div>
    <p class="muted small">Etsy does not publish search volume, click-through rate or per-listing sales. These figures are estimates built from public listing data — use them to compare keywords against each other, not as exact numbers.</p>`;
}
