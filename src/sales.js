// Sales signals: Etsy's API does not publish per-listing sales, but every review is left by a buyer
// shortly after an order. Review dates therefore show WHEN a listing sold (recently, in the past, or
// not at all), and review counts scaled by a typical review rate give a rough sales estimate.
// Everything here is an estimate and is labelled as one in the UI.

const DAY = 86400000;
// Share of Etsy orders that end in a review. Seller reports put it around 1 in 8 to 1 in 12.
const REVIEW_RATE = Math.min(1, Math.max(0.02, Number(process.env.SALES_REVIEW_RATE) || 0.1));
const FETCH_LIMIT = 100; // reviews per listing the API returns in one call

const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const isNum = (n) => typeof n === 'number' && Number.isFinite(n);

function reviewTimes(reviews) {
  return (reviews || [])
    .map((r) => (r.created_timestamp || r.create_timestamp || 0) * 1000)
    .filter((t) => t > 0)
    .sort((a, b) => b - a);
}

const TREND_POINTS = { Rising: 100, New: 70, Steady: 60, Slowing: 25, 'No data': 30 };

// Merges the listing's own reviews with the shop's recent reviews for that listing (Etsy's per-listing
// endpoint often returns nothing even when the shop feed shows reviews for it), without duplicates.
export function mergeReviews(listingId, listingReviews, shopReviews) {
  const seen = new Set();
  const out = [];
  for (const r of [...(listingReviews || []), ...(shopReviews || []).filter((x) => x.listing_id === listingId)]) {
    const key = `${r.created_timestamp || r.create_timestamp}|${r.buyer_user_id ?? ''}|${(r.review || '').slice(0, 40)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}

// How far back a shop's review feed reaches. The API returns the newest 100 only, so for a busy shop
// the feed may cover just a few days — a listing with no review in it is then "not visible", not unsold.
export function shopWindow(shopReviews, now = Date.now()) {
  const times = reviewTimes(shopReviews);
  if (times.length < FETCH_LIMIT) return { days: Infinity, monthly_sales: Math.round(times.filter((t) => now - t < 30 * DAY).length / REVIEW_RATE) };
  const days = Math.max(1, (now - times[times.length - 1]) / DAY);
  const in30 = times.filter((t) => now - t < 30 * DAY).length;
  return { days, monthly_sales: Math.round((days < 30 ? (in30 * 30) / days : in30) / REVIEW_RATE) };
}

// One listing: its reviews plus the normalized listing row (for favs/views/age).
// windowDays: how far back the reviews reach (Infinity = full history the API gave).
// shopMonthlySales: the shop's estimated monthly sales, used when the listing itself is not visible.
export function listingSales(listing, reviews, { windowDays = Infinity, shopMonthlySales = null, now = Date.now() } = {}) {
  const times = reviewTimes(reviews);
  const within = (from, to) => times.filter((t) => now - t >= from * DAY && now - t < to * DAY).length;
  const r30 = within(0, 30);
  const r90 = within(0, 90);
  const prev90 = within(90, 180);
  const r365 = within(0, 365);
  const capped = times.length >= FETCH_LIMIT; // more reviews exist than were fetched
  const last = times[0] || null;
  const daysSinceLast = last ? Math.round((now - last) / DAY) : null;
  const age = listing?.age_days ?? null;

  // Recent reviews per month, leaning on the last 30 days but smoothed with the 90-day pace.
  const reviewsPerMonth = 0.5 * r30 + 0.5 * (r90 / 3);
  const est_monthly_sales = Math.round(reviewsPerMonth / REVIEW_RATE);
  const est_total_sales = Math.round(times.length / REVIEW_RATE);

  let status;
  if (r30 > 0) status = 'selling_now';
  else if (r90 > 0) status = 'recent';
  else if (times.length) status = 'sold_before';
  else if (windowDays < 90) status = 'not_visible';
  else status = 'no_signal';

  let trend;
  if (!times.length) trend = 'No data';
  else if (age != null && age < 180 && r90 > 0) trend = 'New';
  else if (r90 === 0) trend = 'Slowing';
  else if (r90 >= 2 && r90 > prev90 * 1.25) trend = 'Rising';
  else if (prev90 >= 2 && r90 < prev90 * 0.75) trend = 'Slowing';
  else trend = 'Steady';

  // Chance of selling in the next 30 days (0–100): recent sales pace, how fresh the last sale is,
  // buyer engagement (favorites & views per day) and the direction of the trend.
  const velocity = clamp(45 * Math.log10(1 + est_monthly_sales));
  const recency =
    daysSinceLast == null ? 0 : daysSinceLast <= 14 ? 100 : daysSinceLast <= 30 ? 80 : daysSinceLast <= 90 ? 50 : daysSinceLast <= 180 ? 25 : 5;
  const eParts = [];
  if (isNum(listing?.favs_per_day)) eParts.push(clamp(50 * Math.log10(1 + listing.favs_per_day * 10)));
  if (isNum(listing?.views_per_day)) eParts.push(clamp(40 * Math.log10(1 + listing.views_per_day * 2)));
  const engagement = eParts.length ? eParts.reduce((a, b) => a + b, 0) / eParts.length : 0;
  const shopPart = isNum(shopMonthlySales) ? clamp(30 * Math.log10(1 + shopMonthlySales)) : 0;
  const chance = Math.round(
    status === 'not_visible'
      ? 0.55 * engagement + 0.45 * shopPart // listing's own orders hidden in a busy shop's feed
      : 0.4 * velocity + 0.25 * recency + 0.25 * engagement + 0.1 * TREND_POINTS[trend]
  );
  const chance_label = chance >= 65 ? 'High' : chance >= 40 ? 'Medium' : 'Low';

  return {
    id: listing?.id ?? null,
    reviews_fetched: times.length,
    reviews_capped: capped,
    reviews_30d: r30,
    reviews_90d: r90,
    reviews_prev_90d: prev90,
    reviews_365d: r365,
    last_review: last ? new Date(last).toISOString() : null,
    days_since_last: daysSinceLast,
    est_monthly_sales,
    est_total_sales,
    est_total_capped: capped,
    window_days: Number.isFinite(windowDays) ? Math.round(windowDays) : null,
    shop_monthly_sales: shopMonthlySales,
    status,
    trend,
    chance,
    chance_label,
    times, // dropped before sending; used for the niche-wide monthly chart
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// The whole set of checked listings: how much of the niche is selling right now, the 12-month
// sales pattern, and how realistic it is for a new listing to get sales.
export function marketSales(rows, listings, now = Date.now()) {
  const visible = rows.filter((r) => r.status !== 'not_visible');
  const n = visible.length;
  const pctOf = (fn) => (n ? Math.round((visible.filter(fn).length / n) * 1000) / 10 : 0);
  const byId = new Map((listings || []).map((l) => [l.id, l]));

  const monthStart = new Date(now);
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const by_month = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() - i, 1));
    by_month.push({ key: d.toISOString().slice(0, 7), label: MONTHS[d.getUTCMonth()], year: d.getUTCFullYear(), reviews: 0, est_sales: 0 });
  }
  const idx = new Map(by_month.map((m, i) => [m.key, i]));
  for (const r of rows) {
    for (const t of r.times) {
      const i = idx.get(new Date(t).toISOString().slice(0, 7));
      if (i != null) by_month[i].reviews += 1;
    }
  }
  for (const m of by_month) m.est_sales = Math.round(m.reviews / REVIEW_RATE);
  by_month[by_month.length - 1].partial = true; // current month is still running

  const sum = (fn) => rows.reduce((a, r) => a + fn(r), 0);
  const r90 = sum((r) => r.reviews_90d);
  const prev90 = sum((r) => r.reviews_prev_90d);
  const trend = r90 + prev90 < 3 ? 'No data' : r90 > prev90 * 1.2 ? 'Rising' : r90 < prev90 * 0.8 ? 'Slowing' : 'Steady';
  const trend_change = prev90 ? Math.round(((r90 - prev90) / prev90) * 100) : null;

  const monthly = rows.map((r) => r.est_monthly_sales).sort((a, b) => a - b);
  const young = visible.filter((r) => (byId.get(r.id)?.age_days ?? Infinity) <= 180);
  const youngSelling = young.filter((r) => r.reviews_90d > 0).length;
  const new_listing_selling_pct = young.length ? Math.round((youngSelling / young.length) * 1000) / 10 : null;

  const sellingNow = pctOf((r) => r.status === 'selling_now');
  const sellingAny90 = pctOf((r) => r.reviews_90d > 0);
  // How likely a NEW, well-made listing is to get sales here (0–100).
  const newPart = new_listing_selling_pct != null && young.length >= 3 ? new_listing_selling_pct : sellingAny90 * 0.6;
  const opportunity = Math.round(clamp(0.4 * sellingNow + 0.3 * newPart + 0.3 * TREND_POINTS[trend === 'No data' ? 'No data' : trend]));
  const opportunity_label = opportunity >= 65 ? 'High' : opportunity >= 40 ? 'Medium' : 'Low';

  const verdict =
    n === 0
      ? 'These listings belong to very busy shops whose review feeds only cover the last few days, so individual sales could not be read.'
      : sellingNow >= 50
      ? 'Buyers are actively purchasing in this niche right now — most top listings got orders in the last month.'
      : sellingAny90 >= 40
      ? 'Steady demand: a good share of top listings sold in the last 3 months, but sales are concentrated in fewer listings.'
      : sum((r) => r.est_monthly_sales) >= 100
      ? `Real demand, but concentrated: a few listings take most orders (best ≈ ${monthly[monthly.length - 1]} sales/month). To win here you must beat those leaders on photos, price or a narrower angle.`
      : pctOf((r) => r.reviews_fetched > 0) >= 40
      ? 'Listings here sold in the past but recent orders are thin — check the monthly chart for seasonality before investing.'
      : 'Very few sales signals — buyers look but rarely buy, or the niche is too new to judge.';

  return {
    checked: rows.length,
    visible: n,
    review_rate: REVIEW_RATE,
    selling_now_pct: sellingNow,
    sold_last_90d_pct: sellingAny90,
    sold_before_pct: pctOf((r) => r.status === 'sold_before'),
    no_signal_pct: pctOf((r) => r.status === 'no_signal'),
    counts: {
      selling_now: rows.filter((r) => r.status === 'selling_now').length,
      recent: rows.filter((r) => r.status === 'recent').length,
      sold_before: rows.filter((r) => r.status === 'sold_before').length,
      no_signal: rows.filter((r) => r.status === 'no_signal').length,
      not_visible: rows.filter((r) => r.status === 'not_visible').length,
    },
    est_monthly_sales_total: sum((r) => r.est_monthly_sales),
    est_monthly_sales_median: monthly.length ? monthly[Math.floor(monthly.length / 2)] : null,
    trend,
    trend_change,
    young_checked: young.length,
    new_listing_selling_pct,
    opportunity,
    opportunity_label,
    verdict,
    by_month,
  };
}
