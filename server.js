import 'dotenv/config';
import express from 'express';
import compression from 'compression';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as etsy from './src/etsy.js';
import { EtsyError } from './src/etsy.js';
import * as ebay from './src/ebay.js';
import { EbayError } from './src/ebay.js';
import { mountAuthRoutes, requireLogin, requireAdmin } from './src/auth.js';
import { getUsdRates } from './src/fx.js';
import { suggest, MODIFIERS } from './src/suggest.js';
import { writeListing, writeProduct, writeStudio, isAiConfigured, aiModel, aiProvider, AiError } from './src/listing-ai.js';
import { bannedReason, cleanInput as cleanProductInput } from './public/js/ai-product.js';
import { cleanStudioInput, studioBanned } from './public/js/studio-ai.js';
import { shopHealth } from './src/shop-health.js';
import { EtsyPolicy } from './public/js/builder/policy.js';
import {
  normalizeListing,
  normalizeShop,
  summarize,
  keywordScores,
  seoMetrics,
  flattenTaxonomy,
  reviewStats,
  competitionLabel,
} from './src/analyze.js';
import { erankMetrics } from './src/erank.js';
import { listingSales, marketSales, mergeReviews, shopWindow } from './src/sales.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '200kb' }));

app.get('/healthz', (_req, res) => res.json({ ok: true }));

// Accounts: login / sign up / admin API, then everything else needs a logged-in user.
mountAuthRoutes(app);
app.use(requireLogin);

app.use(
  express.static(path.join(__dirname, 'public'), {
    extensions: ['html'],
    setHeaders: (res, file) => {
      if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  })
);

// ---------- helpers ----------

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    let status = err instanceof EtsyError || err instanceof EbayError || err instanceof AiError ? err.status : 500;
    // An upstream 401 (rejected Etsy/eBay key) must not look like an expired login to the browser.
    if (status === 401) status = 502;
    const code = err.code || 'SERVER_ERROR';
    if (status >= 500 && !/NOT_CONFIGURED$/.test(code)) console.error(`[${req.method} ${req.originalUrl}]`, err);
    res.status(status).json({ error: err.message || 'Something went wrong', code });
  });

const num = (v) => {
  if (v === undefined || v === null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

let taxonomyMap = null;
async function getTaxonomyMap() {
  if (taxonomyMap) return taxonomyMap;
  try {
    const body = await etsy.getSellerTaxonomy();
    const flat = flattenTaxonomy(body.results || []);
    taxonomyMap = new Map(flat.map((n) => [n.id, n]));
    return taxonomyMap;
  } catch {
    return new Map();
  }
}

function searchParams(q) {
  const sort = ['score', 'created', 'price', 'updated'].includes(q.sort) ? q.sort : 'score';
  return {
    keywords: String(q.q || q.keywords || '').trim().slice(0, 200),
    sort_on: sort,
    sort_order: q.order === 'asc' ? 'asc' : 'desc',
    min_price: num(q.min_price),
    max_price: num(q.max_price),
    taxonomy_id: num(q.taxonomy_id),
    shop_location: q.shop_location ? String(q.shop_location).slice(0, 60) : undefined,
  };
}

// Etsy refuses deep offsets for API-key-only apps ("Offset exceeds the maximum allowed for anonymous
// requests"). Past the first page that just means "no more results": keep what was already fetched.
async function nextPage(offset, load) {
  try {
    return await load();
  } catch (err) {
    if (offset > 0 && err instanceof EtsyError && err.code === 'OFFSET_LIMIT') return null;
    throw err;
  }
}

async function fetchSearch(params, depth) {
  const pages = Math.max(1, Math.min(3, Math.ceil(depth / 100)));
  let count = 0;
  const raw = [];
  for (let p = 0; p < pages; p++) {
    const body = await nextPage(p * 100, () => etsy.searchListings({ ...params, limit: 100, offset: p * 100 }));
    if (!body) break;
    count = body.count ?? count;
    raw.push(...(body.results || []));
    if ((body.results || []).length < 100) break;
  }
  return { count, raw: raw.slice(0, depth) };
}

// Adds images + shop data to search results, keeping the original ranking.
async function enrich(raw, opts = {}) {
  const ids = raw.map((l) => l.listing_id);
  const [detailed, rates, taxonomy] = await Promise.all([
    ids.length ? etsy.getListingsBatch(ids).catch(() => []) : [],
    getUsdRates(),
    getTaxonomyMap(),
  ]);
  const byId = new Map(detailed.map((l) => [l.listing_id, l]));
  return raw.map((l, i) =>
    normalizeListing({ ...l, ...(byId.get(l.listing_id) || {}) }, { rates, taxonomy, rank: i + 1, ...opts })
  );
}

function parseListingId(input) {
  const s = String(input || '').trim();
  const m = s.match(/listing\/(\d+)/) || s.match(/^(\d{5,})$/);
  return m ? m[1] : null;
}

function parseShopName(input) {
  const s = String(input || '').trim();
  const m = s.match(/etsy\.com\/(?:[a-z-]+\/)?shop\/([A-Za-z0-9_-]+)/i) || s.match(/^https?:\/\/([A-Za-z0-9-]+)\.etsy\.com/i);
  return (m ? m[1] : s).replace(/[^A-Za-z0-9_-]/g, '');
}

// ---------- API ----------

app.get(
  '/api/status',
  wrap(async (_req, res) => {
    res.json({ configured: etsy.isConfigured(), usage: etsy.getUsage(), ebay: ebay.getStatus() });
  })
);

app.get(
  '/api/ebay/test-connection',
  requireAdmin,
  wrap(async (_req, res) => {
    await ebay.ping();
    res.json({ ok: true, status: ebay.getStatus() });
  })
);

app.get(
  '/api/test-connection',
  requireAdmin,
  wrap(async (_req, res) => {
    await etsy.ping();
    res.json({ ok: true, usage: etsy.getUsage() });
  })
);

app.get(
  '/api/keyword',
  wrap(async (req, res) => {
    const params = searchParams(req.query);
    if (!params.keywords) return res.status(400).json({ error: 'Enter a keyword', code: 'BAD_REQUEST' });
    const depth = Math.max(25, Math.min(300, num(req.query.depth) || 100));
    const { count, raw } = await fetchSearch(params, depth);
    const listings = await enrich(raw);
    const summary = summarize(listings);
    const scores = keywordScores(count, listings);
    const seo = seoMetrics(params.keywords, count, listings, summary);
    res.json({
      query: params.keywords,
      params: { ...params, depth },
      total_count: count,
      scores,
      seo,
      erank: erankMetrics({
        query: params.keywords,
        totalCount: count,
        listings,
        summary,
        seo,
        newShare: scores.new_listing_share,
      }),
      summary,
      listings,
      generated_at: new Date().toISOString(),
    });
  })
);

// Digital-products research: same analysis as /api/keyword, but only listings that are digital downloads.
// Etsy's search API has no "digital only" filter, so the search is biased with "digital download" and
// the results are filtered by listing_type === 'download'.
const DIGITAL_WORDS = /\b(digital|printable|download|template|svg|pdf|png|instant|planner|spreadsheet|clipart|clip art)\b/i;
app.get(
  '/api/digital',
  wrap(async (req, res) => {
    const params = searchParams(req.query);
    if (!params.keywords) return res.status(400).json({ error: 'Enter a keyword', code: 'BAD_REQUEST' });
    const query_used = DIGITAL_WORDS.test(params.keywords) ? params.keywords : `${params.keywords} digital download`.slice(0, 200);
    const depth = Math.max(50, Math.min(300, num(req.query.depth) || 200));
    const { count, raw } = await fetchSearch({ ...params, keywords: query_used }, depth);
    const all = await enrich(raw);
    const listings = all.filter((l) => l.is_digital);
    const summary = summarize(listings);
    const scores = keywordScores(count, listings);
    const seo = seoMetrics(params.keywords, count, listings, summary);
    res.json({
      query: params.keywords,
      query_used,
      total_count: count,
      sample_size: all.length,
      digital_share: all.length ? Math.round((listings.length / all.length) * 1000) / 10 : 0,
      scores,
      seo,
      erank: erankMetrics({
        query: params.keywords,
        totalCount: count,
        listings,
        summary,
        seo,
        newShare: scores.new_listing_share,
      }),
      summary,
      listings,
      generated_at: new Date().toISOString(),
    });
  })
);

// How many top listings lean on a protected brand / character name (words an unbranded seller cannot use).
function brandStats(listings) {
  const counts = new Map();
  let hit = 0;
  for (const l of listings) {
    const found = EtsyPolicy.findTerms(`${l.title} ${(l.tags || []).join(' ')}`, EtsyPolicy.TRADEMARKS_BLOCK);
    if (found.length) hit += 1;
    for (const t of new Set(found)) counts.set(t, (counts.get(t) || 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([term, count]) => ({ term, count }));
  return { share: listings.length ? Math.round((hit / listings.length) * 1000) / 10 : 0, listings_with_brand: hit, top };
}

// Handmade-products research: same analysis as /api/keyword, restricted to physical items made by the
// seller or a shop member (who_made = i_did / collective). Adds handmade-specific stats.
app.get(
  '/api/handmade',
  wrap(async (req, res) => {
    const params = searchParams(req.query);
    if (!params.keywords) return res.status(400).json({ error: 'Enter a keyword', code: 'BAD_REQUEST' });
    const depth = Math.max(50, Math.min(300, num(req.query.depth) || 200));
    const { count, raw } = await fetchSearch(params, depth);
    const all = await enrich(raw);
    const listings = all.filter((l) => !l.is_digital && (l.who_made === 'i_did' || l.who_made === 'collective'));
    const summary = summarize(listings);
    const share = (fn) => (all.length ? Math.round((all.filter(fn).length / all.length) * 1000) / 10 : 0);
    const proc = listings.map((l) => (l.processing_min != null && l.processing_max != null ? (l.processing_min + l.processing_max) / 2 : null)).filter((n) => n != null).sort((a, b) => a - b);
    const handmadeScores = keywordScores(count, listings);
    const handmadeSeo = seoMetrics(params.keywords, count, listings, summary);
    res.json({
      query: params.keywords,
      total_count: count,
      sample_size: all.length,
      brands: brandStats(listings),
      handmade_share: share((l) => !l.is_digital && (l.who_made === 'i_did' || l.who_made === 'collective')),
      mix: {
        digital: share((l) => l.is_digital),
        made_by_seller: share((l) => l.who_made === 'i_did'),
        shop_member: share((l) => l.who_made === 'collective'),
        someone_else: share((l) => l.who_made === 'someone_else'),
        personalizable: listings.length ? Math.round((listings.filter((l) => l.is_personalizable).length / listings.length) * 1000) / 10 : 0,
      },
      processing_median_days: proc.length ? proc[Math.floor(proc.length / 2)] : null,
      scores: handmadeScores,
      seo: handmadeSeo,
      erank: erankMetrics({
        query: params.keywords,
        totalCount: count,
        listings,
        summary,
        seo: handmadeSeo,
        newShare: handmadeScores.new_listing_share,
      }),
      summary,
      listings,
      generated_at: new Date().toISOString(),
    });
  })
);

// Lightweight keyword row (one Etsy call): competition plus the eRank-style estimates — average
// monthly searches, clicks, CTR, difficulty and the 12-month trend. Used by Keyword Ideas and
// Saved Keywords, where one API call per keyword is the budget.
app.get(
  '/api/count',
  wrap(async (req, res) => {
    const params = searchParams(req.query);
    if (!params.keywords) return res.status(400).json({ error: 'Enter a keyword', code: 'BAD_REQUEST' });
    // limit=100 so the call shares cache with keyword analysis / rank checks
    const [body, rates] = await Promise.all([
      etsy.searchListings({ ...params, limit: 100, offset: 0 }),
      getUsdRates().catch(() => null),
    ]);
    const count = body.count ?? 0;
    const listings = (body.results || []).map((l, i) => normalizeListing(l, { rates, rank: i + 1 }));
    const top = listings.slice(0, 48);
    const favs = top.map((l) => l.favorites).filter((n) => typeof n === 'number').sort((a, b) => a - b);
    const seo = seoMetrics(params.keywords, count, listings, null);
    res.json({
      keyword: params.keywords,
      count,
      competition: competitionLabel(count),
      median_favorites: favs.length ? favs[Math.floor(favs.length / 2)] : null,
      erank: erankMetrics({ query: params.keywords, totalCount: count, listings, seo }),
    });
  })
);

// Winner Finder: one search call per idea (no extra lookups), scored for how realistic it is for a NEW shop
// to get traction: buyer interest, crowding, whether young listings are already winning, how spread out
// the top shops are, and how much the niche leans on brand names an unbranded seller cannot use.
app.get(
  '/api/scout',
  wrap(async (req, res) => {
    const params = searchParams(req.query);
    if (!params.keywords) return res.status(400).json({ error: 'Enter a keyword', code: 'BAD_REQUEST' });
    const type = ['handmade', 'digital'].includes(req.query.type) ? req.query.type : 'any';
    // raw=1: search exactly what the buyer types (no "digital download" bias), so match_share shows whether
    // buyers of this phrase really want a digital item — used to check sub-niches from autocomplete.
    const query_used = type === 'digital' && !req.query.raw && !DIGITAL_WORDS.test(params.keywords) ? `${params.keywords} digital download`.slice(0, 200) : params.keywords;
    // limit=100 so the call shares cache with keyword analysis / rank checks
    const body = await etsy.searchListings({ ...params, keywords: query_used, limit: 100, offset: 0 });
    const rates = await getUsdRates();
    const all = (body.results || []).map((l, i) => normalizeListing(l, { rates, rank: i + 1 }));
    const listings =
      type === 'handmade' ? all.filter((l) => !l.is_digital && (l.who_made === 'i_did' || l.who_made === 'collective'))
      : type === 'digital' ? all.filter((l) => l.is_digital)
      : all;
    const top = listings.slice(0, 48);
    const count = body.count ?? 0;
    const scores = keywordScores(count, listings);
    const median = (arr) => {
      const v = arr.filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b);
      return v.length ? v[Math.floor(v.length / 2)] : null;
    };
    // Young listings (≤ 6 months) that buyers already favorite: proof a newcomer can break in.
    const newWinners = top.filter((l) => l.age_days != null && l.age_days <= 180 && (l.favorites ?? 0) >= 10).length;
    const shops = new Set(top.map((l) => l.shop_id)).size;
    const brands = brandStats(top);
    let win = null;
    if (top.length >= 8 && scores.demand != null) {
      const fresh = Math.min(100, (newWinners / top.length) * 300);
      const spread = (shops / top.length) * 100;
      win = Math.round(0.35 * scores.demand + 0.25 * (100 - scores.competition) + 0.25 * fresh + 0.1 * spread + 0.05 * (100 - brands.share));
    }
    // pk=1: the same search limited to shops located in Pakistan (one more API call) — how many local
    // sellers are already here, what they charge, and whether any of them gets traction.
    let pk = null;
    if (req.query.pk) {
      const pkBody = await etsy.searchListings({ ...params, keywords: query_used, shop_location: 'Pakistan', limit: 100, offset: 0 });
      const pkAll = (pkBody.results || []).map((l, i) => normalizeListing(l, { rates, rank: i + 1 }));
      const pkList = (type === 'handmade' ? pkAll.filter((l) => !l.is_digital) : type === 'digital' ? pkAll.filter((l) => l.is_digital) : pkAll).slice(0, 48);
      const pkCount = pkBody.count ?? 0;
      pk = {
        count: pkCount,
        share: count ? Math.min(100, Math.round((pkCount / count) * 1000) / 10) : 0,
        sample: pkList.length,
        median_price_usd: median(pkList.map((l) => l.price_usd)),
        median_favorites: median(pkList.map((l) => l.favorites)),
        winners: pkList.filter((l) => (l.favorites ?? 0) >= 10).length,
      };
    }
    const scoutSeo = seoMetrics(params.keywords, count, listings, null);
    const scoutErank = erankMetrics({ query: params.keywords, totalCount: count, listings, seo: scoutSeo });
    res.json({
      keyword: params.keywords,
      query_used,
      type,
      count,
      competition: scores.competition_label,
      sample: top.length,
      searches: scoutErank.avg_searches,
      clicks: scoutErank.avg_clicks,
      ctr: scoutErank.ctr,
      difficulty: scoutErank.difficulty,
      difficulty_label: scoutErank.difficulty_label,
      trend: scoutErank.trend.direction,
      season: scoutErank.trend.season,
      match_share: all.length ? Math.round((listings.length / all.length) * 100) : 0,
      demand: scores.demand,
      median_favorites: median(top.map((l) => l.favorites)),
      median_price_usd: median(top.map((l) => l.price_usd)),
      new_winners: newWinners,
      shops,
      brand_share: brands.share,
      win,
      pk,
    });
  })
);

app.get(
  '/api/suggest',
  wrap(async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 100);
    if (!q) return res.status(400).json({ error: 'Enter a seed keyword', code: 'BAD_REQUEST' });
    const expand = ['none', 'alphabet', 'modifiers', 'questions'].includes(req.query.expand) ? req.query.expand : 'none';
    const gl = /^[a-z]{2}$/i.test(req.query.country || '') ? req.query.country.toLowerCase() : 'us';
    res.json(await suggest(q, { expand, gl }));
  })
);

app.get('/api/modifiers', (_req, res) => res.json({ modifiers: MODIFIERS }));

app.get(
  '/api/listing',
  wrap(async (req, res) => {
    const id = parseListingId(req.query.id || req.query.url);
    if (!id) return res.status(400).json({ error: 'Paste an Etsy listing URL or listing ID', code: 'BAD_REQUEST' });
    const [raw, rates, taxonomy] = await Promise.all([etsy.getListing(id), getUsdRates(), getTaxonomyMap()]);
    const listing = normalizeListing(raw, { rates, taxonomy, withDescription: true });
    let reviews = null;
    try {
      reviews = reviewStats((await etsy.getListingReviews(id)).results || []);
    } catch {
      reviews = null;
    }
    res.json({ listing, reviews });
  })
);

// Sales signals for a set of listings (the top results of a research page): which are selling now,
// which sold before, estimated monthly sales and the chance of future sales. One review call per
// listing, so the browser asks for the top results only (max 48) and the calls are cached.
app.get(
  '/api/sales-signals',
  wrap(async (req, res) => {
    const ids = [...new Set(String(req.query.ids || '').split(',').map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 48);
    if (!ids.length) return res.status(400).json({ error: 'ids are required', code: 'BAD_REQUEST' });
    const [detailed, rates] = await Promise.all([etsy.getListingsBatch(ids).catch(() => []), getUsdRates().catch(() => null)]);
    const byId = new Map(detailed.map((l) => [l.listing_id, normalizeListing(l, { rates })]));
    const soft = (p) =>
      p.catch((err) => {
        if (err.code === 'NOT_CONFIGURED' || err.code === 'AUTH') throw err;
        return null;
      });
    // Etsy's per-listing review endpoint often comes back empty, so each shop's newest reviews are
    // fetched too and matched by listing_id. One call per shop, shared by its listings.
    const shopIds = [...new Set([...byId.values()].map((l) => l.shop_id).filter(Boolean))];
    const shopFeeds = new Map(
      await Promise.all(shopIds.map(async (sid) => [sid, (await soft(etsy.getShopReviews(sid)))?.results || null]))
    );
    const results = await Promise.all(
      ids.map(async (id) => {
        const listing = byId.get(id) || { id };
        const own = await soft(etsy.getListingReviews(id));
        const feed = shopFeeds.get(listing.shop_id) || null;
        const failed = !own && !feed;
        const win = feed ? shopWindow(feed) : { days: Infinity, monthly_sales: null };
        const reviews = mergeReviews(id, own?.results, feed);
        // Without the shop feed the listing endpoint alone is all we have: treat its history as complete.
        return { ...listingSales(listing, reviews, { windowDays: win.days, shopMonthlySales: win.monthly_sales }), id, failed };
      })
    );
    const ok = results.filter((r) => !r.failed);
    const market = marketSales(ok, [...byId.values()]);
    res.json({
      market,
      listings: results.map(({ times, ...r }) => r),
      failed: results.length - ok.length,
      generated_at: new Date().toISOString(),
    });
  })
);

// Where does a listing rank for a keyword (top N results, relevance sort)?
app.get(
  '/api/rank',
  wrap(async (req, res) => {
    const id = Number(parseListingId(req.query.listing_id));
    const params = searchParams(req.query);
    if (!id || !params.keywords) return res.status(400).json({ error: 'listing_id and q are required', code: 'BAD_REQUEST' });
    const depth = Math.max(100, Math.min(300, num(req.query.depth) || 100));
    const { count, raw } = await fetchSearch({ ...params, sort_on: 'score', sort_order: 'desc' }, depth);
    const idx = raw.findIndex((l) => l.listing_id === id);
    res.json({
      keyword: params.keywords,
      count,
      checked: raw.length,
      position: idx >= 0 ? idx + 1 : null,
      page: idx >= 0 ? Math.floor(idx / 48) + 1 : null,
    });
  })
);

app.get(
  '/api/shop',
  wrap(async (req, res) => {
    const input = String(req.query.name || '').trim();
    if (!input) return res.status(400).json({ error: 'Enter a shop name or shop URL', code: 'BAD_REQUEST' });
    let shopRaw;
    if (/^\d+$/.test(input)) {
      shopRaw = await etsy.getShop(input);
    } else {
      const name = parseShopName(input);
      const found = await etsy.findShops(name);
      const list = found.results || [];
      shopRaw = list.find((s) => s.shop_name?.toLowerCase() === name.toLowerCase()) || list[0];
      if (!shopRaw) return res.status(404).json({ error: `No shop found for "${name}"`, code: 'NOT_FOUND' });
    }
    const shop = normalizeShop(shopRaw);
    const depth = Math.max(25, Math.min(300, num(req.query.depth) || 100));
    const sort = ['created', 'price', 'updated', 'score'].includes(req.query.sort) ? req.query.sort : 'created';

    const raw = [];
    for (let offset = 0; offset < depth; offset += 100) {
      const body = await nextPage(offset, () => etsy.getShopListings(shop.id, { limit: 100, offset, sort_on: sort }));
      if (!body) break;
      raw.push(...(body.results || []));
      if ((body.results || []).length < 100) break;
    }
    const [listings, reviewsRaw] = await Promise.all([
      enrich(raw.slice(0, depth)),
      etsy.getShopReviews(shop.id).catch(() => ({ results: [] })),
    ]);
    const reviews = reviewStats(reviewsRaw.results || []);
    const summary = summarize(listings);
    const medianPrice = summary.price.median;
    shop.est_revenue =
      shop.sales != null && medianPrice != null ? Math.round(shop.sales * medianPrice) : null;
    shop.est_revenue_currency = summary.price_currency;

    const byId = new Map(listings.map((l) => [l.id, l]));
    const best_sellers = Object.entries(reviews.per_listing)
      .map(([id, count]) => ({ id: Number(id), recent_reviews: count, listing: byId.get(Number(id)) || null }))
      .sort((a, b) => b.recent_reviews - a.recent_reviews)
      .slice(0, 12);
    delete reviews.per_listing;

    res.json({ shop, summary, listings, reviews, best_sellers, generated_at: new Date().toISOString() });
  })
);

// My Shop: health check + niche advice for the seller's own shop, from public Etsy data only.
app.get(
  '/api/myshop',
  wrap(async (req, res) => {
    const input = String(req.query.name || '').trim();
    if (!input) return res.status(400).json({ error: 'Enter your shop name or shop URL', code: 'BAD_REQUEST' });
    let shopRaw;
    if (/^\d+$/.test(input)) {
      shopRaw = await etsy.getShop(input);
    } else {
      const name = parseShopName(input);
      if (!name) return res.status(400).json({ error: 'Enter your shop name or shop URL', code: 'BAD_REQUEST' });
      const found = await etsy.findShops(name);
      // Exact name only: this page is for the seller's own shop, so a "closest match" would mislead.
      shopRaw = (found.results || []).find((s) => s.shop_name?.toLowerCase() === name.toLowerCase());
      if (!shopRaw) return res.status(404).json({ error: `No Etsy shop is named "${name}". Copy the name from your shop link: etsy.com/shop/YourShopName`, code: 'NOT_FOUND' });
    }
    const shop = normalizeShop(shopRaw);
    const raw = [];
    for (let offset = 0; offset < 200; offset += 100) {
      const body = await nextPage(offset, () => etsy.getShopListings(shop.id, { limit: 100, offset, sort_on: 'created' }));
      if (!body) break;
      raw.push(...(body.results || []));
      if ((body.results || []).length < 100) break;
    }
    const ids = raw.map((l) => l.listing_id);
    const [detailed, rates, taxonomy, reviewsRaw] = await Promise.all([
      ids.length ? etsy.getListingsBatch(ids).catch(() => []) : [],
      getUsdRates(),
      getTaxonomyMap(),
      etsy.getShopReviews(shop.id).catch(() => ({ results: [] })),
    ]);
    const byId = new Map(detailed.map((l) => [l.listing_id, l]));
    const listings = raw.map((l, i) => {
      const d = byId.get(l.listing_id);
      const row = normalizeListing({ ...l, ...(d || {}) }, { rates, taxonomy, rank: i + 1, withDescription: true });
      if (!d || !Array.isArray(d.images)) row.images = null; // photo count unknown, don't report "0 photos"
      return row;
    });
    const reviews = reviewStats(reviewsRaw.results || []);
    const health = shopHealth({ shop, listings, reviews });
    const summary = summarize(listings);
    delete reviews.per_listing;
    res.json({
      shop,
      health,
      reviews: { last_30_days: reviews.last_30_days, last_90_days: reviews.last_90_days, last_365_days: reviews.last_365_days, fetched: reviews.fetched },
      summary: { price: summary.price, price_currency: summary.price_currency, sample_size: summary.sample_size },
      analyzed: listings.length,
      generated_at: new Date().toISOString(),
    });
  })
);

app.get(
  '/api/categories',
  wrap(async (_req, res) => {
    const map = await getTaxonomyMap();
    if (!map.size) {
      // surface the real reason (e.g. missing key) instead of an empty list
      await etsy.getSellerTaxonomy();
    }
    res.json({ categories: [...map.values()] });
  })
);

// ---------- Listing Builder ----------
// Writes Etsy listings from live Etsy search data (the same read-only analysis as Keyword Research).
// Nothing is posted to Etsy: the seller reviews the result and pastes it in.

app.get('/api/builder/status', (_req, res) => res.json({ etsy: etsy.isConfigured(), ai: isAiConfigured(), provider: aiProvider(), model: aiModel() }));

app.post(
  '/api/builder/generate',
  wrap(async (req, res) => {
    const { input, research, avoid_titles } = req.body || {};
    if (!input || typeof input !== 'object' || !String(input.productType || '').trim()) {
      return res.status(400).json({ error: 'Product type is required', code: 'BAD_REQUEST' });
    }
    if (!isAiConfigured()) {
      return res.status(503).json({ error: 'AI is not set up. Add a free GEMINI_API_KEY (or ANTHROPIC_API_KEY) to the environment.', code: 'AI_NOT_CONFIGURED' });
    }
    // Market data for the prompt: aggregates only (served from cache when the page just loaded it).
    let market = null;
    const params = searchParams(research || {});
    if (params.keywords && etsy.isConfigured()) {
      const depth = Math.max(25, Math.min(300, num(research.depth) || 100));
      const { count, raw } = await fetchSearch(params, depth);
      const listings = await enrich(raw);
      market = { query: params.keywords, total_count: count, summary: summarize(listings), scores: keywordScores(count, listings) };
    }
    const avoid = Array.isArray(avoid_titles) ? avoid_titles.filter((t) => typeof t === 'string') : [];
    const listing = await writeListing(input, market, avoid);
    res.json({ listing, used_market_data: Boolean(market?.summary?.sample_size) });
  })
);

// ---------- AI Product Maker ----------
// Drafts the words of a printable from the seller's own creative direction. Requests for content
// Etsy bans when AI-generated (patterns, recipes, how-to guides, prompt bundles) are refused here.

app.post(
  '/api/product/generate',
  wrap(async (req, res) => {
    const input = cleanProductInput(req.body?.input);
    if (!input.topic) return res.status(400).json({ error: 'Tell the AI what the product is about.', code: 'BAD_REQUEST' });
    if (input.ideas.length < 40) {
      return res.status(400).json({ error: 'Write your own ideas first (at least a few lines). Etsy allows AI only with your own creative direction.', code: 'NEEDS_DIRECTION' });
    }
    const banned = bannedReason(input.topic, input.ideas);
    if (banned) return res.status(422).json({ error: banned.message, code: 'ETSY_AI_BANNED' });
    if (!isAiConfigured()) {
      return res.status(503).json({ error: 'AI is not set up on the server. Use “Copy prompt” and paste it into any free AI chat instead.', code: 'AI_NOT_CONFIGURED' });
    }
    const draft = await writeProduct(input);
    if (!draft.pages.length) return res.status(422).json({ error: draft.subtitle || 'The AI could not draft this product. Try a different topic.', code: 'AI_REFUSAL' });
    res.json({ draft, model: aiModel() });
  })
);

// ---------- Design Studio assistant ----------
// Claude drafts only the words of a template's text fields, from the seller's own direction.
// Blocked templates (recipes, care instructions, ingredient labels…) and Etsy-banned requests are refused here.

app.post(
  '/api/studio/assist',
  wrap(async (req, res) => {
    const input = cleanStudioInput(req.body?.input);
    if (!input.fields.length) return res.status(400).json({ error: 'This template has no text fields for the AI to fill.', code: 'BAD_REQUEST' });
    if (input.direction.length < 25) {
      return res.status(400).json({ error: 'Write your own idea and direction first (a sentence or two). Etsy allows AI only with your own creative direction.', code: 'NEEDS_DIRECTION' });
    }
    const banned = studioBanned(input);
    if (banned) return res.status(422).json({ error: banned.message, code: 'ETSY_AI_BANNED' });
    if (!isAiConfigured()) {
      return res.status(503).json({ error: 'AI is not set up on the server. Use “Copy prompt for claude.ai” instead.', code: 'AI_NOT_CONFIGURED' });
    }
    const result = await writeStudio(input);
    if (!Object.keys(result.fields).length && !result.look) {
      return res.status(422).json({ error: result.notes || 'The AI could not fill this template. Try different directions.', code: 'AI_REFUSAL' });
    }
    res.json({ ...result, model: aiModel() });
  })
);

// ---------- eBay ----------

function ebaySearchParams(q) {
  const marketplace = ebay.marketplaceOf(q.marketplace);
  const seller = q.seller ? String(q.seller).trim().replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64) : '';
  return {
    q: String(q.q || '').trim().slice(0, 200),
    marketplace,
    sort: ['best', 'price', '-price', 'newly', 'ending'].includes(q.sort) ? q.sort : 'best',
    category_ids: /^\d+$/.test(q.category_id || '') ? q.category_id : undefined,
    filter: ebay.buildFilter({
      min_price: num(q.min_price),
      max_price: num(q.max_price),
      currency: ebay.MARKETPLACES[marketplace].currency,
      buying: q.buying,
      condition: q.condition,
      seller,
      location: /^[A-Z]{2}$/i.test(q.location || '') ? q.location.toUpperCase() : undefined,
    }),
  };
}

function parseEbayItemId(input) {
  const s = String(input || '').trim();
  const m = s.match(/\/itm\/(?:[^/?#]+\/)?(\d{9,15})/) || s.match(/[?&]item=(\d{9,15})/) || s.match(/^(\d{9,15})$/) || s.match(/^v1\|(\d{9,15})\|/);
  return m ? m[1] : null;
}

// How many top results get a full item lookup (for eBay's estimated sold quantity).
const EBAY_DETAIL_TOP = 60;

app.get(
  '/api/ebay/search',
  wrap(async (req, res) => {
    const params = ebaySearchParams(req.query);
    if (!params.q) return res.status(400).json({ error: 'Enter a keyword', code: 'BAD_REQUEST' });
    const depth = Math.max(50, Math.min(400, num(req.query.depth) || 100));

    let total = 0;
    let refinement = {};
    const raw = [];
    for (let offset = 0; offset < depth; offset += 200) {
      const limit = Math.min(200, depth - offset);
      const body = await ebay.searchItems({ ...params, limit, offset });
      if (offset === 0) {
        total = body.total ?? 0;
        refinement = body.refinement || {};
      }
      raw.push(...(body.itemSummaries || []));
      if ((body.itemSummaries || []).length < limit) break;
    }

    const rows = raw.map((it, i) => ebay.normalizeItem(it, { rank: i + 1 }));
    const detailed = await ebay
      .getItemsBatch(rows.slice(0, EBAY_DETAIL_TOP).map((r) => r.id), params.marketplace)
      .catch(() => []);
    const byId = new Map(detailed.map((it) => [it.itemId, ebay.normalizeItem(it)]));
    for (const r of rows) {
      const d = byId.get(r.id);
      if (d) Object.assign(r, { sold: d.sold, available: d.available, sold_per_day: d.sold_per_day, created: r.created || d.created, age_days: r.age_days ?? d.age_days });
    }

    res.json({
      query: params.q,
      marketplace: params.marketplace,
      marketplace_label: ebay.MARKETPLACES[params.marketplace].label,
      params: { ...req.query, depth },
      total_count: total,
      detail_checked: Math.min(EBAY_DETAIL_TOP, rows.length),
      scores: ebay.itemScores(total, rows),
      summary: ebay.summarizeItems(rows, refinement),
      items: rows,
      generated_at: new Date().toISOString(),
    });
  })
);

app.get(
  '/api/ebay/item',
  wrap(async (req, res) => {
    const id = parseEbayItemId(req.query.id || req.query.url);
    if (!id) return res.status(400).json({ error: 'Paste an eBay item URL or item number', code: 'BAD_REQUEST' });
    const marketplace = ebay.marketplaceOf(req.query.marketplace);
    const raw = await ebay.getItemByLegacyId(id, marketplace);
    const item = ebay.itemDetail(raw);

    // Rough market check: search the item's leading title words and compare prices.
    let market = null;
    try {
      const q = item.title.split(/\s+/).slice(0, 6).join(' ');
      const body = await ebay.searchItems({ q, limit: 100, marketplace });
      const peers = (body.itemSummaries || []).map((it) => ebay.normalizeItem(it)).filter((r) => r.currency === item.currency && r.id !== item.id);
      const prices = peers.map((r) => r.price).filter((n) => n != null).sort((a, b) => a - b);
      const cheaper = item.price != null ? prices.filter((p) => p < item.price).length : null;
      market = {
        query: q,
        total: body.total ?? null,
        compared: prices.length,
        median: prices.length ? prices[Math.floor(prices.length / 2)] : null,
        min: prices[0] ?? null,
        max: prices[prices.length - 1] ?? null,
        percentile: cheaper != null && prices.length ? Math.round((cheaper / prices.length) * 100) : null,
      };
    } catch {
      market = null;
    }
    res.json({ item, market, marketplace, generated_at: new Date().toISOString() });
  })
);

app.get('/api/ebay/marketplaces', (_req, res) =>
  res.json({ default: ebay.DEFAULT_MARKETPLACE, marketplaces: Object.entries(ebay.MARKETPLACES).map(([id, m]) => ({ id, ...m })) })
);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Unknown API route', code: 'NOT_FOUND' }));

// SPA fallback
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, () => {
  console.log(`Etsy Research Hub running on http://localhost:${PORT}`);
  if (!etsy.isConfigured()) console.warn('WARNING: ETSY_API_KEY / ETSY_SHARED_SECRET not set — Etsy data features are disabled.');
  if (!ebay.isConfigured()) console.warn('WARNING: EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not set — eBay data features are disabled.');
  if (isAiConfigured()) console.log(`Listing Builder AI writer: ${aiModel()}`);
  else console.warn('NOTE: no GEMINI_API_KEY / ANTHROPIC_API_KEY — Listing Builder uses its built-in writer (AI writer off).');
});
