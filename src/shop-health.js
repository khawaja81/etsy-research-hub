// Shop health check + "which niche should I focus on" for the seller's own (connected) shop.
// Everything here is computed from PUBLIC Etsy data (active listings, views, favorites, reviews).
// Private numbers — orders, revenue, visits, conversion rate — need the seller to log in with Etsy
// (OAuth), which this app does not do; the checks below are the ones that public data can answer.
import { EtsyPolicy } from '../public/js/builder/policy.js';

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
const median = (arr) => {
  const v = arr.filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b);
  return v.length ? v[Math.floor(v.length / 2)] : null;
};
const round1 = (n) => Math.round(n * 10) / 10;
const GENERIC_TAG = /\b(gifts?|christmas|birthday|anniversary|valentines?|mothers? day|fathers? day|for (her|him|mom|dad|women|men))\b/;

// Error-level rule problems in a listing's title and tags (trademarks, banned claims, off-Etsy contact…).
function policyErrors(l) {
  try {
    const ctx = { itemType: l.is_digital ? 'digital' : 'handmade', itemTypeLabel: l.is_digital ? 'Digital download' : 'Handmade', aiDesign: false, shopName: '' };
    const issues = [...EtsyPolicy.checkTitle(l.title, ctx), ...EtsyPolicy.checkTags(l.tags, ctx, l.title)];
    return [...new Set(issues.filter((i) => i.level === 'error').map((i) => i.message))];
  } catch {
    return [];
  }
}

const groupOf = (l) => {
  const parts = String(l.category || '').split(' › ').filter(Boolean);
  return parts.length ? parts.slice(0, 2).join(' › ') : 'Other';
};

/**
 * @param shop      normalizeShop() result
 * @param listings  normalizeListing(..., { withDescription: true }) rows of the shop's active listings
 * @param reviews   reviewStats() result (with per_listing)
 */
export function shopHealth({ shop, listings, reviews }) {
  const n = listings.length;
  const checks = [];
  const add = (id, title, points, max, detail, fix, link) => {
    const ratio = max ? points / max : 0;
    checks.push({ id, title, points: round1(points), max, status: ratio >= 0.8 ? 'good' : ratio >= 0.45 ? 'warn' : 'bad', detail, fix, link });
  };

  // Per-listing audit (also returned as the "fix list").
  const audit = listings.map((l) => {
    const photos = Array.isArray(l.images) ? l.images.length : null;
    const problems = [];
    const errors = policyErrors(l);
    if (errors.length) problems.push({ kind: 'policy', text: errors[0] });
    if (l.tags.length < 13) problems.push({ kind: 'tags', text: `Only ${l.tags.length} of 13 tags used` });
    if (photos != null && photos < 5) problems.push({ kind: 'photos', text: `Only ${photos} photo${photos === 1 ? '' : 's'} (aim for 5+)` });
    if (l.title.length < 40) problems.push({ kind: 'title', text: `Title is short (${l.title.length} characters) — add what it is, who it is for, material` });
    if ((l.description || '').length < 300) problems.push({ kind: 'description', text: 'Description is very short' });
    const dead = l.age_days != null && l.age_days > 60 && (l.views_per_day ?? 0) < 0.2;
    if (dead) problems.push({ kind: 'dead', text: `Almost no views in ${l.age_days} days — rework the title, tags and first photo, or replace it` });
    return { id: l.id, title: l.title, url: l.url, thumb: l.thumb, age_days: l.age_days, views: l.views, favorites: l.favorites, views_per_day: l.views_per_day, tags: l.tags.length, photos, is_digital: l.is_digital, group: groupOf(l), policy: errors.length > 0, dead, problems };
  });
  const count = (fn) => audit.filter(fn).length;

  // 1 · enough listings
  add('listings', 'Number of listings', n >= 20 ? 12 : n >= 10 ? 8 : n >= 5 ? 5 : n >= 1 ? 2 : 0, 12,
    `${n} active listing${n === 1 ? '' : 's'}.`,
    n >= 20 ? '' : 'Shops with 20+ listings in one niche get found far more often. Add variations (size, color, personalization) of what already gets views.', '/finder');

  if (n) {
    // 2 · tags
    const fullTags = count((a) => a.tags >= 13);
    add('tags', 'All 13 tags used', 12 * (fullTags / n), 12, `${fullTags} of ${n} listings use all 13 tags.`,
      fullTags === n ? '' : 'Every empty tag is a search you cannot appear in. Fill all 13 with phrases buyers type.', '/seo');

    // 3 · titles
    const okTitles = count((a) => a.title.length >= 40 && a.title.length <= 140);
    add('titles', 'Clear, descriptive titles', 8 * (okTitles / n), 8, `${okTitles} of ${n} titles are 40–140 characters.`,
      okTitles === n ? '' : 'Start with what the item is, then who it is for, material and occasion.', '/builder');

    // 4 · photos
    const withPhotos = audit.filter((a) => a.photos != null);
    if (withPhotos.length) {
      const okPhotos = withPhotos.filter((a) => a.photos >= 5).length;
      add('photos', '5+ photos per listing', 10 * (okPhotos / withPhotos.length), 10, `${okPhotos} of ${withPhotos.length} listings have 5 or more photos.`,
        okPhotos === withPhotos.length ? '' : 'Show the item from several angles, in use, with size reference and packaging. At least one plain, unedited photo.', null);
    }

    // 5 · descriptions
    const okDesc = count((a) => !a.problems.some((p) => p.kind === 'description'));
    add('descriptions', 'Useful descriptions', 6 * (okDesc / n), 6, `${okDesc} of ${n} descriptions have real detail.`,
      okDesc === n ? '' : 'Add size, materials, what is included, processing and delivery time.', '/builder');

    // 6 · policy
    const flagged = count((a) => a.policy);
    add('policy', 'No rule problems in titles and tags', flagged === 0 ? 14 : Math.max(0, 14 - flagged * 5), 14,
      flagged ? `${flagged} listing${flagged === 1 ? ' has' : 's have'} words that can get a listing removed (brand names, banned claims, contact details).` : 'No trademark, banned-claim or off-Etsy contact problems found.',
      flagged ? 'Fix these first — one removal can lead to a shop suspension. Open each in the Policy Checker.' : '', '/policy');

    // 7 · freshness
    const newest = Math.min(...listings.map((l) => l.age_days ?? 9999));
    add('fresh', 'New listings added regularly', newest <= 30 ? 8 : newest <= 90 ? 4 : 0, 8,
      newest === 9999 ? 'Listing dates unknown.' : `Newest listing is ${newest} day${newest === 1 ? '' : 's'} old.`,
      newest <= 30 ? '' : 'Add at least 2–4 new listings every month — new listings get a short visibility boost.', '/calendar');

    // 8 · engagement
    const mature = audit.filter((a) => a.age_days != null && a.age_days > 60);
    if (mature.length) {
      const dead = mature.filter((a) => a.dead).length;
      add('engagement', 'Listings are getting views', 12 * (1 - dead / mature.length), 12,
        `${dead} of ${mature.length} listings older than 60 days get almost no views.`,
        dead ? 'Rework or replace dead listings: narrower keyword, better first photo, market price.' : '', '/finder');
    }

    // 11 · focus
    const groups = new Map();
    for (const a of audit) groups.set(a.group, (groups.get(a.group) || 0) + 1);
    const topShare = Math.max(...groups.values()) / n;
    if (n >= 5) {
      add('focus', 'Shop has a clear niche', topShare >= 0.6 ? 5 : topShare >= 0.4 ? 3 : 1, 5,
        `${pct(Math.max(...groups.values()), n)}% of listings are in one category (${groups.size} categories in total).`,
        topShare >= 0.6 ? '' : 'A shop spread over many categories looks unfocused to buyers and to Etsy search. Pick the niche below and build around it.', null);
    }
  }

  // 9 · reviews
  const rc = shop.reviews ?? 0;
  add('reviews', 'Reviews and rating', rc === 0 ? 0 : (shop.rating >= 4.8 ? 5 : shop.rating >= 4.5 ? 3 : 1) + (reviews.last_90_days > 0 ? 3 : 0), 8,
    rc === 0 ? 'No reviews yet.' : `${shop.rating ?? '—'}★ from ${rc} review${rc === 1 ? '' : 's'}; ${reviews.last_90_days} in the last 90 days.`,
    rc === 0 ? 'The first reviews matter most: deliver fast, pack well, add a thank-you card that kindly asks for a review.' : reviews.last_90_days ? '' : 'No recent reviews — sales have slowed. Refresh your best listings and add new ones.', '/studio?p=orderthanks');

  // 10 · shop setup
  const setup = [[shop.title, 'shop title'], [shop.announcement, 'shop announcement'], [shop.icon, 'shop icon'], [!shop.is_vacation, 'not on vacation mode']];
  const missing = setup.filter(([ok]) => !ok).map(([, label]) => label);
  add('setup', 'Shop profile is complete', 5 * ((setup.length - missing.length) / setup.length), 5,
    missing.length ? `Missing: ${missing.join(', ')}.` : 'Title, announcement and icon are set.',
    missing.length ? 'Fill these in Shop Manager → Settings → Info & Appearance. A complete shop looks trustworthy.' : '', null);

  const max = checks.reduce((a, c) => a + c.max, 0);
  const score = max ? Math.round((checks.reduce((a, c) => a + c.points, 0) / max) * 100) : 0;

  // ---------- niches inside the shop ----------
  const shopVpd = median(listings.map((l) => l.views_per_day)) ?? 0;
  const byGroup = new Map();
  for (const l of listings) {
    const g = groupOf(l);
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g).push(l);
  }
  const per = reviews.per_listing || {};
  const ownName = String(shop.name || '').toLowerCase();
  const niches = [...byGroup.entries()].map(([name, list]) => {
    const views = list.reduce((a, l) => a + (l.views || 0), 0);
    const favs = list.reduce((a, l) => a + (l.favorites || 0), 0);
    const vpd = list.reduce((a, l) => a + (l.views_per_day || 0), 0) / list.length;
    // Tags of this group, weighted by how many views each listing gets: what buyers actually find you with.
    const tagScore = new Map();
    // Skipped: the shop's own name and occasion-only tags ("gift for her"), which say nothing about the product.
    for (const l of list) for (const t of l.tags) {
      if (!t.includes(' ') || t.replace(/\s+/g, '') === ownName || GENERIC_TAG.test(t)) continue;
      tagScore.set(t, (tagScore.get(t) || 0) + 1 + (l.views_per_day || 0));
    }
    const digital = list.filter((l) => l.is_digital).length;
    return {
      name,
      listings: list.length,
      type: digital > list.length / 2 ? 'digital' : 'handmade',
      views,
      favorites: favs,
      views_per_day_per_listing: Math.round(vpd * 100) / 100,
      fav_rate: views ? round1((favs / views) * 100) : null,
      recent_reviews: list.reduce((a, l) => a + (per[l.id] || 0), 0),
      best: [...list].sort((a, b) => (b.views_per_day || 0) - (a.views_per_day || 0)).slice(0, 3).map((l) => ({ id: l.id, title: l.title, url: l.url, views_per_day: l.views_per_day, favorites: l.favorites })),
      keywords: [...tagScore.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t]) => t),
    };
  });
  // Rank: attention per listing first, recent reviews (real orders) as a strong bonus.
  const rank = (g) => g.views_per_day_per_listing * (1 + Math.min(g.recent_reviews, 10) * 0.3) * (g.listings >= 2 ? 1 : 0.7);
  niches.sort((a, b) => rank(b) - rank(a));
  const totalViews = niches.reduce((a, g) => a + g.views, 0);
  for (const g of niches) g.view_share = pct(g.views, totalViews);

  const sales = shop.sales ?? 0;
  const stage = n === 0 ? 'empty' : totalViews < 200 || n < 5 ? 'new' : sales < 20 ? 'early' : 'growing';

  return {
    score,
    grade: score >= 80 ? 'Healthy' : score >= 60 ? 'Okay — fix the weak points' : score >= 40 ? 'Needs work' : 'Weak — start with the red items',
    stage,
    checks: checks.sort((a, b) => a.points / a.max - b.points / b.max),
    fix_list: audit.filter((a) => a.problems.length).sort((a, b) => Number(b.policy) - Number(a.policy) || b.problems.length - a.problems.length).slice(0, 40),
    niches,
    shop_median_views_per_day: shopVpd,
    // Keywords of the two best niches, to be checked against the live market (Winner Finder score).
    candidates: niches.slice(0, 2).flatMap((g) => g.keywords.slice(0, 4).map((q) => ({ q, type: g.type, niche: g.name })))
      .filter((c, i, all) => all.findIndex((x) => x.q === c.q) === i).slice(0, 8),
  };
}
