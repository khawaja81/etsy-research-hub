import { esc, api, store, compact, money, tile } from './ui.js';

/*
 * Research from a Sialkot (Pakistan) seller's point of view.
 *  - Shipping: every physical order travels from Pakistan to the US / UK / EU, so parcel size decides
 *    whether a niche is worth it. The seller enters their own courier rates once.
 *  - Local competition: Etsy search can be limited to shops located in Pakistan, which shows how many
 *    Pakistani sellers are already in a niche and what they charge.
 * Shipping rates below are EXAMPLES only — the seller must replace them with real quotes.
 */

const KEY = 'sialkot-ship';
export const SHIP_CLASSES = {
  light: { label: 'Small & light', eg: 'wallet, keychain, patch, tweezers (up to ~250 g)', def: 9 },
  medium: { label: 'Medium', eg: 'gloves, belt, journal cover, manicure set (up to ~1 kg)', def: 18 },
  heavy: { label: 'Bulky / heavy', eg: 'football, jacket, boxing gloves, bag (1–3 kg)', def: 32 },
};

export function shipRates() {
  const saved = store.get(KEY, {});
  return Object.fromEntries(Object.entries(SHIP_CLASSES).map(([k, c]) => [k, Number.isFinite(Number(saved[k])) && saved[k] !== '' && saved[k] != null ? Math.max(0, Number(saved[k])) : c.def]));
}
export const saveShipRates = (rates) => store.set(KEY, rates);
export const ratesAreExamples = () => !Object.keys(store.get(KEY, {})).length;

const HEAVY = /\b(ball|balls|football|jacket|coat|bat|boxing|mma|punching|bag|tote|backpack|duffle|saddle|tack|uniform|gi|karate|cutlery set|knife set|shin|helmet|boots?)\b/;
const MEDIUM = /\b(gloves?|belt|journal|notebook|planner cover|quran cover|cover|grooming kit|manicure|pedicure|jersey|collar|knife|scissors?|portfolio|toiletry|cap|jewelry roll|guest book|pencil case|cuff)\b/;
const LIGHT = /\b(wallet|keychain|key fob|key ring|patch|patches|badge|tweezers?|bookmark|bracelet|card holder|strap|cufflink|pouch|tasbih|earrings?|necklace|ring)\b/;

/** Parcel size for a keyword: 'none' for digital, else light / medium / heavy (medium when unknown). */
export function shipClass(q, type) {
  if (type === 'digital') return 'none';
  const s = String(q || '').toLowerCase();
  if (HEAVY.test(s)) return 'heavy';
  if (LIGHT.test(s) && !/\bgloves?\b/.test(s)) return 'light';
  if (MEDIUM.test(s)) return 'medium';
  return 'medium';
}

// Etsy fees on one sale: $0.20 listing + 6.5% transaction + payment processing (3% + $0.25 used as the estimate).
export const etsyFees = (price) => 0.2 + price * 0.065 + price * 0.03 + 0.25;

/**
 * What is left from one sale at `price` after Etsy fees and shipping from Pakistan —
 * before materials, labour and packaging. Assumes shipping is included in the price ("free shipping").
 */
export function landed(price, cls, rates = shipRates()) {
  if (price == null) return null;
  const ship = cls === 'none' ? 0 : rates[cls] ?? rates.medium;
  const left = price - etsyFees(price) - ship;
  return { ship, fees: etsyFees(price), left: Math.round(left * 100) / 100, pct: price > 0 ? Math.round((left / price) * 100) : 0 };
}

/** Win score seen from Sialkot: shipping that eats the price lowers it; an open field among Pakistani sellers lifts it. */
export function sialkotScore(r, rates = shipRates()) {
  if (r.win == null) return null;
  const cls = shipClass(r.q || r.keyword, r.type);
  const l = landed(r.median_price_usd, cls, rates);
  let f = 1;
  if (cls === 'none') f = 1.08; // nothing to ship, no customs, no delivery risk
  else if (l) f = l.pct >= 60 ? 1.1 : l.pct >= 45 ? 1 : l.pct >= 30 ? 0.85 : l.pct >= 15 ? 0.7 : 0.5;
  let bonus = 0;
  if (r.pk) {
    if (r.pk.share < 2 && r.pk.winners >= 1) bonus += 3; // proven from Pakistan, still few sellers
    if (r.pk.share >= 10) bonus -= 4; // many local sellers: price war
  }
  return Math.max(0, Math.min(100, Math.round(r.win * f + bonus)));
}

/** Plain-language notes for a scouted idea, from the Sialkot point of view. */
export function sialkotNotes(r, rates = shipRates()) {
  const good = [];
  const bad = [];
  const cls = shipClass(r.q || r.keyword, r.type);
  const l = landed(r.median_price_usd, cls, rates);
  if (cls === 'none') good.push('digital: no shipping, customs or delivery delays from Pakistan');
  else if (l) {
    const line = `after Etsy fees and ~${money(l.ship, 'USD')} shipping, about ${money(l.left, 'USD')} is left from a ${money(r.median_price_usd, 'USD')} sale (${l.pct}%)`;
    if (l.pct >= 45) good.push(line);
    else bad.push(l.left <= 0 ? `shipping from Pakistan costs more than the usual price (${money(r.median_price_usd, 'USD')}) — only works as a set, or priced well above the market` : `${line} — shipping eats most of the price; sell sets or a premium version`);
  }
  if (r.pk) {
    if (r.pk.count === 0) good.push('no seller from Pakistan is in this search yet');
    else if (r.pk.share >= 10) bad.push(`${r.pk.share}% of listings are from Pakistan (${compact(r.pk.count)}) — expect a price war; win with branding and photos, not price`);
    else if (r.pk.winners >= 1) good.push(`Pakistani shops already get favorites here (${compact(r.pk.count)} listings, ${r.pk.share}% of the market) — proof it works from Pakistan`);
    if (r.pk.median_price_usd != null && r.median_price_usd && r.pk.median_price_usd < r.median_price_usd * 0.6) bad.push(`Pakistani sellers price at ~${money(r.pk.median_price_usd, 'USD')}, far under the market’s ${money(r.median_price_usd, 'USD')} — don’t join the race to the bottom`);
  }
  return { good, bad, cls, landed: l };
}

/** Card for the Handmade / Digital research pages: loads the Pakistan view of one keyword (2 API calls, cached). */
export async function loadSialkotCard(box, q, type, alive = () => true) {
  box.innerHTML = '<div class="card"><div class="muted small">🇵🇰 Checking this niche from Sialkot’s side…</div></div>';
  let r;
  try {
    r = await api('/api/scout', { q, type, pk: 1 });
  } catch (err) {
    if (alive()) box.innerHTML = `<div class="card"><div class="muted small">🇵🇰 Sialkot view not available: ${esc(err.message)}</div></div>`;
    return;
  }
  if (!alive() || !box.isConnected) return;
  r.q = q;
  const n = sialkotNotes(r);
  const score = sialkotScore(r);
  const pk = r.pk;
  box.innerHTML = `<div class="card" style="border-color:var(--accent)">
    <div class="card-head"><div><h3>🇵🇰 This niche from Sialkot</h3><p>${type === 'digital' ? 'Digital files sell the same from anywhere — the question is only competition.' : 'Shipping from Pakistan and local competition decide if it pays.'}</p></div>
      ${score != null ? `<span class="badge ${score >= 44 ? 'good' : score >= 32 ? 'warn' : 'bad'}">Sialkot score · ${score}</span>` : ''}</div>
    <div class="tiles">
      ${n.landed && n.cls !== 'none' ? `${tile(`Left per sale after fees + shipping`, `${money(n.landed.left, 'USD')}`, `${n.landed.pct}% of the ${money(r.median_price_usd, 'USD')} median · ${esc(SHIP_CLASSES[n.cls].label.toLowerCase())} parcel ~${money(n.landed.ship, 'USD')}`)}` : ''}
      ${pk ? `${tile(`Listings from Pakistan`, `${compact(pk.count)}`, `${pk.share}% of ${compact(r.count)} listings`)}
      ${tile(`Pakistani sellers’ median price`, `${pk.median_price_usd != null ? money(pk.median_price_usd, 'USD') : '—'}`, `market median ${r.median_price_usd != null ? money(r.median_price_usd, 'USD') : '—'}`)}
      ${tile(`Pakistani listings with 10+ favorites`, `${pk.winners}`, `of the top ${pk.sample} from Pakistan`)}` : ''}
    </div>
    <ul class="small" style="margin:12px 0 0;padding-left:18px">${n.good.map((g) => `<li>✅ ${esc(g)}</li>`).join('')}${n.bad.map((b) => `<li>⚠️ ${esc(b)}</li>`).join('')}</ul>
    <div class="row" style="margin-top:12px">
      ${pk?.count ? `<a class="btn secondary sm" href="#/keyword?q=${encodeURIComponent(q)}&shop_location=Pakistan">See the Pakistani listings</a>` : ''}
      <a class="btn secondary sm" href="#/finder">Compare with other ideas</a>${type === 'digital' ? '' : '<a class="btn secondary sm" href="#/finder">Set my shipping rates</a>'}</div>
    ${type !== 'digital' && ratesAreExamples() ? '<p class="muted small" style="margin-top:8px">Shipping uses example rates — enter your courier’s real prices in the Winner Finder.</p>' : ''}
    <p class="muted small" style="margin-top:6px">“Left per sale” is before materials, labour and packaging, with shipping included in the price. Etsy fees estimated at 6.5% + 3% + US$0.45.</p></div>`;
}
