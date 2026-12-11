// eRank-style keyword metrics for Etsy: estimated average monthly searches, clicks,
// click-through rate, a 12-month search-trend curve and a long-tail score.
//
// IMPORTANT: Etsy's Open API does not expose search volume, clicks or click-through rate — eRank
// licenses/derives that separately. Everything in this file is therefore a MODEL built from data
// Etsy DOES publish (listing views, favorites, creation date, titles, tags, listing counts). The
// numbers are for comparing one keyword against another, not exact counts, and the UI labels them
// as estimates.
//
// How the model works
//   1. SUPPLY ANCHOR. On a marketplace, sellers pile into what sells, so the number of active
//      listings competing for a phrase is the most stable public proxy for its demand. Monthly
//      searches scale sub-linearly with that count: searches ≈ a × listings^b (fitted so that a
//      ~2,000-listing micro-niche lands near 100/month and a multi-million-listing head term lands
//      in the high tens of thousands).
//   2. ENGAGEMENT CORRECTION. Two phrases with the same number of listings are not equally busy, so
//      the anchor is multiplied by how much traffic the top listings actually get — views/day and
//      favorites/day, taken as an interquartile mean so a single 3-million-view outlier (or a page
//      full of dead listings) cannot move the number. The multiplier is deliberately bounded
//      (engMin…engMax): Etsy's published view counts are sparse and its API ordering is not the
//      website's ranking, so engagement tunes the estimate instead of driving it.
//   3. CLICKS & CTR. CTR (clicks ÷ searches) is modelled from query specificity — a 5-word phrase is
//      shopped, one word is browsed — and from how strongly buyers react to the results (favorites
//      per view). Clicks = searches × CTR.
//
// Every constant that steers the model lives in CAL, so it can be re-tuned in one place.
import { decode, stat } from './analyze.js';

export const CAL = {
  slots: 48, // listings on an Etsy search results page = the sample the estimate is built from
  supplyA: 0.4, // searches/month ≈ supplyA × listings^supplyB
  supplyB: 0.82,
  refViewsPerDay: 2.5, // views/day a healthy page-1 listing shows
  refFavsPerDay: 0.06, // favorites/day a healthy page-1 listing shows
  engExponent: 0.35, // how hard engagement is allowed to bend the supply anchor
  engMin: 0.5,
  engMax: 2.2,
  ctrOneWord: 30, // % of searches that end in a listing click, for a 1-word query
  ctrPerExtraWord: 8, // each extra word = more specific intent = more clicks per search
  ctrPerFavPoint: 2.5, // per point of favorites/views above 1% (results buyers react to)
  ctrMin: 12,
  ctrMax: 85,
  rangeFactor: 1.9, // low/high band around the estimate (÷ and ×)
  minSampleForEstimate: 8, // top listings needed before any estimate is shown
  seasonWeight: 0.75, // how much a detected season overrides the marketplace baseline
  growthTilt: 0.25, // maximum ± tilt across the year from "young listings already rank"
};

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const round1 = (n) => (isNum(n) ? Math.round(n * 10) / 10 : null);

// Rounds to 2 significant figures (1,837 -> 1,800) so an estimate never reads like a measurement.
export function roundSig(n, digits = 2) {
  if (!isNum(n) || n <= 0) return 0;
  const pow = 10 ** (Math.floor(Math.log10(n)) - (digits - 1));
  return Math.round(n / pow) * pow;
}

// Interquartile mean: the average of the middle half, so neither dead listings nor one viral
// outlier decides the result. Etsy's view counts need exactly this kind of robustness.
export function iqMean(values) {
  const v = values.filter((n) => isNum(n)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = v.slice(Math.floor(v.length * 0.25), Math.max(Math.ceil(v.length * 0.75), 1));
  const use = mid.length ? mid : v;
  return use.reduce((a, b) => a + b, 0) / use.length;
}

const QUERY_STOP = new Set(['a', 'an', 'and', 'the', 'for', 'of', 'to', 'in', 'on', 'with', 'by', 'or']);
const stem = (w) => (w.length > 3 ? w.replace(/(ies)$/, 'y').replace(/s$/, '') : w);
const toks = (s) => (decode(s).toLowerCase().match(/[a-z0-9']+/g) || []).filter((w) => !QUERY_STOP.has(w)).map(stem);
const share = (list, fn) => (list.length ? Math.round((list.filter(fn).length / list.length) * 1000) / 10 : 0);

// ---------- competition & difficulty ----------

export function competitionScore(totalCount) {
  // Log scale: 1K listings ≈ 25, 10K ≈ 50, 100K ≈ 75, 1M ≈ 100.
  return Math.round(clamp((Math.log10(Math.max(totalCount || 1, 1)) - 2) * 25));
}

export function difficultyLabel(d) {
  if (d == null) return 'Unknown';
  return d < 30 ? 'Easy' : d < 50 ? 'Moderate' : d < 70 ? 'Hard' : 'Very hard';
}

// Letter grade for the difficulty score, so a seller can read it at a glance.
export function difficultyGrade(d) {
  if (d == null) return '—';
  return d < 20 ? 'A' : d < 35 ? 'B' : d < 50 ? 'C' : d < 65 ? 'D' : d < 80 ? 'E' : 'F';
}

// ---------- searches / clicks / CTR ----------

// query: the phrase · totalCount: active listings · listings: normalized rows in rank order
// exactTitleMatch: % of top listings whose title holds the exact phrase (computed here when absent).
export function trafficEstimate(query, totalCount, listings, { exactTitleMatch = null } = {}) {
  const top = listings.slice(0, CAL.slots);
  const qt = toks(query);
  const words = qt.length || String(query || '').trim().split(/\s+/).filter(Boolean).length;
  const phrase = qt.join(' ');

  const titleMatch =
    exactTitleMatch != null
      ? exactTitleMatch
      : phrase
      ? share(top, (l) => toks(l.title).join(' ').includes(phrase))
      : 0;

  const favRates = top
    .filter((l) => isNum(l.views) && l.views > 50 && isNum(l.favorites))
    .map((l) => (l.favorites / l.views) * 100);
  const favRate = stat(favRates).median;

  // CTR: clicks per search. Specific phrases convert attention into clicks far better than one-word
  // browse queries, and results buyers favorite heavily pull more clicks.
  const ctr = clamp(
    CAL.ctrOneWord + CAL.ctrPerExtraWord * (words - 1) + CAL.ctrPerFavPoint * ((favRate ?? 1) - 1),
    CAL.ctrMin,
    CAL.ctrMax
  );

  // 1. Supply anchor.
  const supply = CAL.supplyA * Math.max(totalCount || 0, 1) ** CAL.supplyB;

  // 2. Engagement correction, from the middle half of the top listings.
  const vpd = iqMean(top.map((l) => l.views_per_day));
  const fpd = iqMean(top.map((l) => l.favs_per_day));
  const ratios = [];
  if (vpd != null) ratios.push(Math.max(vpd / CAL.refViewsPerDay, 0.005));
  if (fpd != null) ratios.push(Math.max(fpd / CAL.refFavsPerDay, 0.005));
  const ratio = ratios.length ? Math.exp(ratios.reduce((a, r) => a + Math.log(r), 0) / ratios.length) : 1;
  const raw = ratio ** CAL.engExponent;
  const engagement = Math.max(CAL.engMin, Math.min(CAL.engMax, raw));
  const clamped = raw < CAL.engMin || raw > CAL.engMax;

  const base = {
    sample: top.length,
    fav_rate: favRate != null ? round1(favRate) : null,
    exact_title_match: titleMatch,
    words,
    supply_searches: roundSig(supply),
    engagement: Math.round(engagement * 100) / 100,
    views_per_day: vpd != null ? Math.round(vpd * 100) / 100 : null,
    favs_per_day: fpd != null ? Math.round(fpd * 1000) / 1000 : null,
  };

  if (!totalCount) {
    return {
      ...base,
      searches: null,
      searches_low: null,
      searches_high: null,
      clicks: null,
      ctr: Math.round(ctr),
      confidence: 'none',
      note: 'No active listings match this phrase, so there is nothing to estimate demand from.',
    };
  }

  // Too small a sample (or a filtered view such as handmade-only) leaves the engagement signal
  // meaningless, so the estimate rests on the supply anchor alone instead of disappearing.
  const thin = top.length < CAL.minSampleForEstimate;
  const searches = thin ? supply : supply * engagement;
  const searchesR = roundSig(searches);
  const clicksR = roundSig(searches * (ctr / 100));
  return {
    ...base,
    searches: searchesR,
    searches_low: roundSig(searches / CAL.rangeFactor),
    searches_high: roundSig(searches * CAL.rangeFactor),
    clicks: clicksR,
    // Keep the displayed CTR consistent with the two rounded figures above.
    ctr: searchesR ? round1((clicksR / searchesR) * 100) : Math.round(ctr),
    // The engagement signal runs on Etsy's own view counts, which are sparse: a full page of
    // listings that report traffic earns "high", a clamped multiplier never better than "low".
    confidence: thin || clamped ? 'low' : top.length >= 40 && vpd != null && fpd != null ? 'high' : 'medium',
    note: thin
      ? 'Few listings here match the phrase, so this comes from the number of competing listings alone.'
      : clamped
      ? 'The top listings report unusually little or unusually heavy traffic, so this leans on the number of competing listings.'
      : null,
  };
}

export function searchesBand(searches) {
  if (searches == null) return 'Unknown';
  if (searches < 100) return 'Very low';
  if (searches < 500) return 'Low';
  if (searches < 2000) return 'Medium';
  if (searches < 10000) return 'High';
  return 'Very high';
}

// ---------- 12-month search trend ----------

// Etsy-wide shopping seasonality (index 0 = January): a quiet spring, a steep Q4.
const BASE_CURVE = [0.85, 0.8, 0.85, 0.88, 0.9, 0.9, 0.9, 0.95, 1.0, 1.15, 1.5, 1.35];

// Keyword themes with a strong calendar. Each curve is relative monthly demand, Jan → Dec.
const SEASONS = [
  { key: 'Christmas', re: /\b(christmas|xmas|santa|advent|noel|nativity|stocking stuffer|elf|reindeer)\b/, curve: [0.25, 0.2, 0.2, 0.2, 0.22, 0.3, 0.4, 0.6, 1.0, 2.0, 3.6, 2.4] },
  { key: 'Halloween', re: /\b(halloween|spooky|pumpkin|ghost|witch|skeleton|haunted)\b/, curve: [0.2, 0.2, 0.2, 0.2, 0.25, 0.35, 0.7, 1.6, 3.0, 3.2, 0.35, 0.2] },
  { key: "Valentine's Day", re: /\b(valentine|valentines|galentine|sweetheart)\b/, curve: [2.2, 3.2, 0.5, 0.35, 0.35, 0.35, 0.35, 0.35, 0.35, 0.4, 0.5, 0.9] },
  { key: "Mother's Day", re: /\b(mothers day|mother's day|mom gift|gift for mom|grandma gift|nana|mama)\b/, curve: [0.5, 0.7, 1.3, 2.4, 2.6, 0.6, 0.5, 0.5, 0.5, 0.5, 0.5, 0.6] },
  { key: "Father's Day", re: /\b(fathers day|father's day|dad gift|gift for dad|grandpa|papa)\b/, curve: [0.45, 0.45, 0.6, 0.8, 1.5, 2.8, 0.7, 0.5, 0.45, 0.45, 0.5, 0.6] },
  { key: 'Easter', re: /\b(easter|bunny|spring basket)\b/, curve: [0.6, 1.0, 2.4, 2.2, 0.7, 0.5, 0.5, 0.5, 0.5, 0.5, 0.55, 0.6] },
  { key: "St Patrick's Day", re: /\b(st patricks|st patrick's|shamrock|leprechaun|irish)\b/, curve: [0.5, 1.4, 3.4, 0.5, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.45, 0.5] },
  { key: 'Thanksgiving', re: /\b(thanksgiving|turkey day|friendsgiving|fall harvest)\b/, curve: [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.35, 0.5, 0.8, 1.6, 3.2, 0.6] },
  { key: 'New Year', re: /\b(new year|planner|calendar|resolution|goal tracker)\b/, curve: [2.6, 1.0, 0.6, 0.5, 0.5, 0.5, 0.5, 0.55, 0.7, 0.9, 1.2, 2.4] },
  { key: 'Wedding season', re: /\b(wedding|bride|bridal|bridesmaid|groom|engagement|save the date)\b/, curve: [0.9, 1.1, 1.3, 1.5, 1.5, 1.4, 1.2, 1.1, 1.0, 0.85, 0.7, 0.6] },
  { key: 'Graduation', re: /\b(graduation|graduate|grad gift|class of)\b/, curve: [0.4, 0.5, 0.8, 1.8, 3.0, 1.6, 0.6, 0.45, 0.45, 0.5, 0.5, 0.5] },
  { key: 'Back to school', re: /\b(back to school|teacher gift|classroom|school supply|lunch box|backpack)\b/, curve: [0.5, 0.5, 0.5, 0.5, 0.6, 1.0, 2.2, 2.8, 1.2, 0.6, 0.5, 0.5] },
  { key: 'Baby shower', re: /\b(baby shower|gender reveal|newborn|nursery|baby gift)\b/, curve: [1.0, 1.0, 1.05, 1.1, 1.1, 1.05, 1.0, 1.0, 1.0, 0.95, 0.95, 0.9] },
  { key: 'Summer', re: /\b(summer|beach|pool|vacation|picnic|bbq|sunflower|tropical)\b/, curve: [0.5, 0.5, 0.8, 1.2, 1.7, 2.0, 2.0, 1.5, 0.9, 0.6, 0.45, 0.45] },
  { key: 'Winter', re: /\b(winter|snow|cozy|knit|scarf|mittens|beanie)\b/, curve: [1.7, 1.4, 0.9, 0.6, 0.45, 0.4, 0.4, 0.5, 0.7, 1.1, 1.6, 1.9] },
  { key: 'Spring', re: /\b(spring|floral|garden|pastel|tulip|daisy)\b/, curve: [0.7, 0.9, 1.4, 1.7, 1.5, 1.1, 0.9, 0.8, 0.8, 0.75, 0.7, 0.75] },
  { key: 'Autumn', re: /\b(autumn|fall decor|maple|cinnamon)\b/, curve: [0.5, 0.5, 0.5, 0.5, 0.5, 0.6, 0.8, 1.4, 2.4, 2.6, 1.2, 0.5] },
];

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function detectSeasons(query) {
  const q = ` ${decode(String(query || '')).toLowerCase()} `;
  return SEASONS.filter((s) => s.re.test(q));
}

// 12 months starting with the current month: the pattern a seller should plan against.
// monthlySearches (optional) turns the relative curve into estimated searches per month.
export function searchTrend(query, monthlySearches = null, { newShare = 0, months = 12, now = new Date() } = {}) {
  const seasons = detectSeasons(query);
  let curve = BASE_CURVE.slice();
  if (seasons.length) {
    const mix = MONTH_NAMES.map((_, i) => seasons.reduce((a, s) => a + s.curve[i], 0) / seasons.length);
    curve = curve.map((b, i) => (1 - CAL.seasonWeight) * b + CAL.seasonWeight * mix[i]);
  }
  const mean = curve.reduce((a, b) => a + b, 0) / curve.length;
  curve = curve.map((v) => v / mean); // mean 1, so the yearly average stays the estimate

  // Young listings already ranking = buyers are finding this phrase more often than a year ago.
  const tilt = clamp((newShare - 35) / 100, -CAL.growthTilt, CAL.growthTilt);

  const y = now.getFullYear();
  const m = now.getMonth();
  const points = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(y, m + i, 1);
    const grow = 1 + tilt * ((i / (months - 1)) * 2 - 1);
    const mult = curve[d.getMonth()] * grow;
    points.push({
      month: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: MONTH_NAMES[d.getMonth()],
      year: d.getFullYear(),
      month_index: d.getMonth(),
      multiplier: Math.round(mult * 100) / 100,
      searches: monthlySearches != null ? roundSig(monthlySearches * mult) : null,
    });
  }

  const max = Math.max(...points.map((p) => p.multiplier));
  points.forEach((p) => (p.index = Math.round((p.multiplier / max) * 100)));
  const peak = points.reduce((a, p) => (p.multiplier > a.multiplier ? p : a), points[0]);
  // Direction compares the 3 months ahead with the 3 months just gone, straight off the seasonal
  // curve: that is what tells a seller whether a season is coming or already passing.
  const win3 = (offset) => [0, 1, 2].reduce((a, k) => a + curve[(((m + offset + k) % 12) + 12) % 12], 0) / 3;
  const next3 = win3(0);
  const prev3 = win3(-3);
  const direction = next3 >= prev3 * 1.15 ? 'Rising' : next3 <= prev3 * 0.85 ? 'Falling' : 'Steady';
  // Buyers shop ahead of the date and Etsy needs weeks to rank a new listing: aim ~2 months early.
  const listBy = new Date(peak.year, peak.month_index - 2, 1);
  const thisMonth = new Date(y, m, 1);
  const listByText = listBy <= thisMonth ? 'right away' : `${MONTH_NAMES[listBy.getMonth()]} ${listBy.getFullYear()}`;

  return {
    season: seasons.length ? seasons.map((s) => s.key).join(' + ') : null,
    seasonal: seasons.length > 0,
    direction,
    direction_note:
      direction === 'Rising'
        ? `Interest climbs over the next 3 months${seasons.length ? ` as ${seasons[0].key.toLowerCase()} approaches` : ''} — list now.`
        : direction === 'Falling'
        ? `The next 3 months are quieter than the last 3${seasons.length ? ` — ${seasons[0].key.toLowerCase()} demand is past its peak` : ''}.`
        : 'Demand stays close to its yearly average over the next 3 months.',
    peak_month: `${peak.label} ${peak.year}`,
    peak_index: peak.index,
    list_by: listByText,
    points,
  };
}

// ---------- long-tail score ----------

// High = specific phrase, room to rank, and still enough searches to be worth a listing.
export function longTailScore({ words, competition, searches }) {
  const specificity = clamp((words - 1) * 24);
  const room = 100 - clamp(competition ?? 50);
  // Sweet spot ≈ 1,200 searches/month: big enough to sell, small enough to rank.
  const volume = searches ? clamp(100 - 55 * Math.abs(Math.log10(searches / 1200))) : 45;
  return Math.round(0.4 * specificity + 0.35 * room + 0.25 * volume);
}

export const longTailLabel = (s) =>
  s == null ? 'Unknown' : s >= 70 ? 'Excellent long-tail' : s >= 55 ? 'Good long-tail' : s >= 40 ? 'Fair' : 'Too broad';

// ---------- the full eRank-style block ----------

// query: phrase · totalCount: active listings · listings: normalized rows in rank order
// summary (optional): output of summarize() · seo (optional): output of seoMetrics()
export function erankMetrics({ query, totalCount, listings = [], summary = null, seo = null, newShare = null } = {}) {
  const top = listings.slice(0, CAL.slots);
  const traffic = trafficEstimate(query, totalCount, listings, { exactTitleMatch: seo?.exact_title_match ?? null });
  const competition = competitionScore(totalCount);
  const difficulty = seo?.difficulty ?? null;

  const young =
    newShare != null
      ? newShare
      : top.length
      ? Math.round((top.filter((l) => isNum(l.age_days) && l.age_days <= 180).length / top.length) * 100)
      : 0;

  const qt = toks(query);
  const phrase = qt.join(' ');
  const tagUse =
    seo?.tag_match ?? (phrase ? share(top, (l) => (l.tags || []).some((t) => toks(t).join(' ').includes(phrase))) : 0);

  const trend = searchTrend(query, traffic.searches, { newShare: young });
  const lt = longTailScore({ words: traffic.words, competition, searches: traffic.searches });
  const priceStat = summary?.price || stat(top.map((l) => (l.price_usd != null ? l.price_usd : l.price)));

  return {
    keyword: String(query || '').trim(),
    characters: String(query || '').trim().length,
    words: traffic.words,

    // demand
    avg_searches: traffic.searches,
    searches_low: traffic.searches_low,
    searches_high: traffic.searches_high,
    searches_band: searchesBand(traffic.searches),
    avg_clicks: traffic.clicks,
    ctr: traffic.ctr,
    confidence: traffic.confidence,
    sample: traffic.sample,
    engagement: traffic.engagement,
    supply_searches: traffic.supply_searches,
    views_per_day: traffic.views_per_day,
    favs_per_day: traffic.favs_per_day,
    fav_rate: traffic.fav_rate,
    note: traffic.note,

    // competition
    listings: totalCount ?? null,
    competition,
    difficulty,
    difficulty_label: difficulty != null ? difficultyLabel(difficulty) : 'Unknown',
    difficulty_grade: difficultyGrade(difficulty),
    ease: difficulty != null ? 100 - difficulty : null,
    exact_title_match: traffic.exact_title_match,
    tag_occurrence: tagUse,

    // worth it?
    long_tail_score: lt,
    long_tail_label: longTailLabel(lt),
    // Searches per competing listing: how much demand there is to share out.
    searches_per_listing:
      traffic.searches != null && totalCount ? Math.round((traffic.searches / Math.max(totalCount, 1)) * 100) / 100 : null,
    avg_price: priceStat?.median ?? null,
    price_currency: summary?.price_currency || 'USD',

    trend,
  };
}
