import { api, compact, runPool } from './ui.js';
import { EtsyPolicy } from './builder/policy.js';

/*
 * Shared research helpers (Winner Finder + Design Studio research autopilot).
 * Everything is based on /api/scout: one official Etsy API search per keyword, cached on the server
 * for an hour. Scores are estimates from public data — Etsy publishes no search volume or sales.
 */

// Thresholds calibrated against live scans (Nov 2026): raw relevancy-ranked results score 25–50.
export const winLabel = (w) => (w == null ? ['No data', ''] : w >= 44 ? ['Strong', 'good'] : w >= 38 ? ['Good', 'good'] : w >= 32 ? ['Fair', 'warn'] : ['Hard', 'bad']);
export const winBadge = (w) => `<span class="badge ${winLabel(w)[1]}">${winLabel(w)[0]}${w == null ? '' : ` · ${w}`}</span>`;

// Plain-language reasons behind a scout result.
export function winReasons(r) {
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
  if (r.type && r.type !== 'any' && r.match_share < 35) bad.push(`only ${r.match_share}% of results are ${r.type} — buyers may want something else under this search`);
  return { good, bad };
}

// raw: search the phrase exactly as buyers type it (no "digital download" bias) — see /api/scout.
export const scout = (q, type = 'digital', raw = false) => api('/api/scout', { q, type: type === 'any' ? '' : type, raw: raw ? 1 : '' });

// A sub-niche is only worth targeting when most buyers of that phrase are shown digital items.
export const digitalIntent = (r) => r?.type !== 'digital' || (r.match_share ?? 0) >= 30;

// A sensible starting price for a new shop: a little under the market median, ending in .99.
export function startPrice(median) {
  if (median == null || !Number.isFinite(median)) return null;
  return Math.max(1.99, Math.round(median * 0.85) - 0.01);
}

// Words that describe the file format, not the product — removed to find what buyers really search.
const FORMAT_WORDS = /\b(printables?|templates?|digital|downloads?|instant|pdf|editable|canva|png|svg|jpe?g)\b/g;
export const coreKeyword = (q) => String(q || '').toLowerCase().replace(FORMAT_WORDS, ' ').replace(/\s+/g, ' ').trim();
// Searches with no buying intent (questions, freebies, other marketplaces, look-ups, software).
const JUNK = /\betsy\b|\bnear me\b|\bnearby\b|\bideas\b|\bamazon\b|\bfree\b|\bwalmart\b|\bdollar tree\b|\breddit\b|\bmeaning\b|\bexcel\b|\bgoogle\b|\bapps?\b|\bbest\b|\bsoftware\b|\btools?\b|\bsystem\b|\bexamples?\b|\bdimensions\b|\bsizes?\b|\bclue\b|\bdefinition\b|\bcost\b|\bwholesale\b|\bbulk\b|\bcheap\b|\bvs\b|\bmaker\b|\bvideo\b|\bjobs?\b|\beffects?\b|\bacronym\b|\bframeworks?\b|\bwording\b|\bbrands\b|\bproducts list\b|\biphone\b|^parts of\b|^(do|does|is|are|how|why|what|where|when|who|can|should)\b|\s[a-z]{1,2}$/;
// Other file formats (the studio makes PDF / PNG, not Canva, Word or app files) and brand / character names
// that Etsy's own trademark list does not catch on their own.
const MISMATCH = /\b(canva|powerpoint|notion|shopify|goodnotes|google (docs|slides|sheets)|winnie the pooh|pooh|coach|happy planner|the knot|erin condren|ysl|varilux|dailee|kill grid)\b|\sword$/;
const STOP = new Set(['for', 'and', 'the', 'with', 'your', 'from']);
// "monthly calendar 2026" in December 2026 is already over for buyers: drop phrases whose newest year is past
// (from October on, the current year counts as past too). "2026-2027" stays because 2027 is ahead.
function outdated(k) {
  const years = (k.match(/\b20\d\d\b/g) || []).map(Number);
  if (!years.length) return false;
  const now = new Date();
  return Math.max(...years) < (now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear());
}
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// whole-word match that also accepts the singular / plural form ("games" ↔ "game")
const hasWord = (text, w) => new RegExp(`\\b${reEsc(w.replace(/s$/, ''))}s?\\b`).test(text);

/** Picks the autocomplete phrases worth checking: on-topic (all key words, or all but one for long phrases), with buying intent. */
export function subNicheCandidates(q, results, max = 8) {
  const core = coreKeyword(q) || String(q || '').toLowerCase();
  const words = core.split(' ').filter((w) => w.length > 2 && !STOP.has(w));
  const seen = new Set([core, String(q).toLowerCase()]);
  const out = [];
  for (const s of results || []) {
    const k = String(s.keyword || s || '').trim().toLowerCase();
    if (!k || seen.has(k) || k.length > 60 || k.split(' ').length < 3 || JUNK.test(k) || MISMATCH.test(k) || PHYSICAL.test(k) || outdated(k)) continue;
    const hits = words.filter((w) => hasWord(k, w)).length;
    if (!words.length || hits < (words.length >= 3 ? words.length - 1 : words.length)) continue;
    if (EtsyPolicy.findTerms(k, EtsyPolicy.TRADEMARKS_BLOCK).length) continue;
    seen.add(k);
    out.push(k);
    if (out.length >= max) break;
  }
  return out;
}
// What to ask autocomplete for: the core phrase, or — when that is a single word ("certificate") — the original query.
export const suggestSeed = (q) => {
  const core = coreKeyword(q);
  return core.split(' ').filter((w) => w.length > 2 && !STOP.has(w)).length >= 2 ? core : String(q || '').toLowerCase().replace(/\bprintables?\b/g, ' ').replace(/\s+/g, ' ').trim() || core;
};
// Phrases that name a physical object — buyers want the thing, not a printable.
// (Ambiguous words like "binder", "paper" or "envelope" are left to the live digital-share check.)
const PHYSICAL = /\b(holders?|stands?|acrylic|magnets?|magnetic|wooden|wood|metal|engraved|mugs?|shirts?|tumblers?|necklaces?|bracelets?|keychains?|decals?|vinyl|stamps?|embosser|jars?|baskets?|pillows?|blankets?|boxes|box|machine|cardstock|envelopes|gifts|wallet|bags?|tote|charms?|pins|patch(es)?|ornaments?|tins?|buttons?|pads?|notepads?|printers?|printing|easel|fabric|mirror|jacket|punch|cardboard|applicator|organizer|case|accessories)\b/;

/**
 * Narrower searches buyers really type (Google / "etsy …" / Amazon autocomplete), each checked with live
 * Etsy data. Brand / character names are dropped. Returns scout results, best first.
 */
export async function findSubNiches(q, { type = 'digital', max = 8, onProgress } = {}) {
  const sug = await api('/api/suggest', { q: suggestSeed(q), expand: 'none' });
  const ideas = subNicheCandidates(q, sug.results, max);
  const out = [];
  // raw search: is this phrase really shopped as a digital item? (match_share = digital share of what buyers see)
  await runPool(ideas, 3, async (k) => { out.push({ q: k, type, ...(await scout(k, type, true)) }); }, onProgress);
  // phrases where buyers mostly see physical items go last, whatever their score
  const rank = (x) => (x.win == null ? -2 : digitalIntent(x) ? x.win : x.win - 100);
  return out.sort((a, b) => rank(b) - rank(a));
}

// "100 envelope challenge printable" → "100 Envelope Challenge"
export const keywordTitle = (q) => coreKeyword(q).replace(/\b[a-z]/g, (c) => c.toUpperCase());
