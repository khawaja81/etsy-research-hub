/*
 * Etsy policy gate for the Listing Video Maker.
 *
 * It reads two things together: what the photos look like (the AI Image Checker's
 * score for each one) and what the video actually says (title card, captions,
 * spec card, closing line). When an AI-generated or AI-assisted image is carrying
 * a "handmade" or "this is a real photo" claim, that is the pattern Etsy removes
 * listings for — so the build is blocked until the claim goes or the disclosure
 * is there.
 *
 * Nothing here hides AI use. It only stops the video from claiming the opposite.
 */

import { EtsyPolicy } from './builder/policy.js';

const { findTerms, removeTerm, contentChecks } = EtsyPolicy;

/** Claims that stop being true the moment the image is AI-generated. */
export const HANDMADE_CLAIMS = [
  'handmade', 'hand made', 'handcrafted', 'hand crafted', 'hand-crafted', 'handmade to order',
  'hand painted', 'hand-painted', 'hand drawn', 'hand-drawn', 'hand sewn', 'hand-sewn',
  'hand stitched', 'hand-stitched', 'hand carved', 'hand-carved', 'hand poured', 'hand-poured',
  'hand lettered', 'hand-lettered', 'hand knitted', 'hand-knitted', 'hand woven', 'hand-woven',
  'original painting', 'painted by me', 'drawn by me', 'made by hand', 'by hand', 'handwork',
];

/** Claims about the photograph itself. */
export const PHOTO_CLAIMS = [
  'real photo', 'real photos', 'actual photo', 'actual photos', 'unedited', 'no filter', 'no filters',
  'not retouched', 'no retouching', 'nothing retouched', 'straight out of camera', 'photographed exactly as it arrives',
  'as photographed', 'what you see is what you get', 'no ai', 'ai free', 'ai-free', '100% human',
];

/** Claims that only hold if a human really made each one. */
export const UNIQUE_CLAIMS = ['no two are identical', 'no two come out identical', 'one of a kind', 'one-of-a-kind', 'each one is unique', 'made one at a time'];

/** Discount / urgency wording. Allowed only when the listing really runs that offer. */
export const PROMO_TERMS = [
  'free shipping', 'ships free', 'sale', 'on sale', 'discount', 'discount code', 'coupon', 'coupon code',
  'promo code', 'half price', 'buy one get one', 'bogo', 'clearance', 'today only', 'last chance',
  'hurry', 'while stocks last', 'limited stock', 'only a few left', 'ends tonight',
];

/** Anything that promises a delivery speed the listing's own settings must back up. */
const SHIPPING_PROMISE = /\b(same[- ]day|next[- ]day|overnight|24\s*h(ou)?rs?|\d+\s*[-–]?\s*\d*\s*(business\s+)?(day|days|week|weeks)\b[^.]{0,20}(ship|deliver|arriv|dispatch)|(ship|deliver|arriv|dispatch)\w*[^.]{0,20}\b\d+\s*[-–]?\s*\d*\s*(business\s+)?(day|days|week|weeks))\b/i;

/** Money on screen — fine, but it has to equal the listing price. */
const PRICE_RE = /(^|\s)(?:[$£€₹]|rs\.?|pkr|usd|gbp|eur)\s?\d/i;

export const ETSY_MIN_SECONDS = 5;
export const ETSY_MAX_SECONDS = 15;

export const AI_SCORE_LEAN = 55;   // the AI Image Checker's "leaning AI-generated" band
export const AI_SCORE_WATCH = 45;  // inconclusive, but worth a word

const ITEM_LABELS = {
  handmade: 'Handmade',
  digital: 'Digital download',
  pod: 'Print on demand',
  'supply-resell': 'Craft supply / resold item',
};

export const DISCLOSURES = {
  handmade: 'Designed with AI tools, then made and finished by me',
  digital: 'Digital design created with AI tools',
  pod: 'AI-assisted design, printed to order',
  other: 'Created with the help of AI tools',
};

const issue = (level, message, fix = null) => ({ level, message, fix });

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** True when the term appears only after a negation ("not mass produced", "never AI"). */
function negated(text, term) {
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc(term)}(?=$|[^\\p{L}\\p{N}])`, 'giu');
  let m, all = 0, neg = 0;
  while ((m = re.exec(text)) !== null) {
    all++;
    if (/\b(not|never|no|without|zero)\s+[\w'-]*\s*$/i.test(text.slice(0, m.index + m[1].length))) neg++;
  }
  return all > 0 && neg === all;
}

/**
 * Every line of text the video shows: [label, text, ref], where ref says which
 * field to edit so a fix can be applied straight back to the form.
 */
export function videoText(info, scenes) {
  const parts = [['Title card', info.product || '', { k: 'product' }]];
  // the chips are burned into every frame, so they are checked even when the
  // closing card is switched off
  if (info.shop) parts.push(['Shop chip', info.shop, { k: 'shop' }]);
  if (info.price) parts.push(['Price chip', info.price, { k: 'price' }]);
  let n = 0;
  (scenes || []).forEach((s) => {
    if ((s.kind === 'shot' || s.kind === 'note') && s.caption) parts.push([`Caption ${++n}`, s.caption, { k: 'caption', id: s.shot && s.shot.id, note: s.kind === 'note' }]);
    if (s.kind === 'specs') (s.specs || []).forEach((t, k) => parts.push([`Spec ${k + 1}`, t, { k: 'spec', i: k }]));
    if (s.kind === 'outro') {
      if (s.title && s.title !== info.shop) parts.push(['Closing card', s.title, { k: 'shop' }]);
      if (s.sub) parts.push(['Closing line', s.sub, { k: 'cta' }]);
    }
  });
  if (info.material) parts.push(['Material', info.material, { k: 'material' }]);
  return parts.filter(([, t]) => t && t.trim());
}

/**
 * The gate. Returns { issues, blocked, aiShots, disclosureNeeded, disclosure }.
 * `blocked` is true when there is at least one error — the page refuses to record then.
 */
export function guardVideo({ shots = [], info = {}, scenes = [], itemType = 'handmade', disclosed = false, seconds = null, forEtsy = true, confirmedReal = false }) {
  const issues = [];
  const aiShots = shots.filter((s) => s.ai && s.ai.aiScore >= AI_SCORE_LEAN);
  const greyShots = shots.filter((s) => s.ai && s.ai.aiScore >= AI_SCORE_WATCH && s.ai.aiScore < AI_SCORE_LEAN);
  const text = videoText(info, scenes);
  const aiPresent = aiShots.length > 0;

  // 1. what the photos look like
  aiShots.forEach((s) => {
    const i = shots.indexOf(s) + 1;
    issues.push(issue('warn', `Photo ${i} (${s.name}) reads as AI-generated — ${s.ai.aiScore}% with ${s.ai.confidence} confidence. If it is, Etsy needs that disclosed and the item still has to be made or designed by you.`));
  });
  greyShots.forEach((s) => {
    const i = shots.indexOf(s) + 1;
    issues.push(issue('info', `Photo ${i} (${s.name}) is inconclusive (${s.ai.aiScore}%). Heavily edited real photos land here too — you know which it is.`));
  });

  // 2. what the video says, against what the photos are
  for (const [field, t, ref] of text) {
    const seen = new Set(); // terms already reported for this field, so the shared
    const cut = (term) => {  // policy checker below doesn't say the same thing twice
      seen.add(term.toLowerCase());
      return { type: 'removeTerm', field, term, ref };
    };
    for (const term of findTerms(t, HANDMADE_CLAIMS)) {
      if (aiPresent)
        issues.push(issue('error', `${field} says "${term}" while photo ${shots.indexOf(aiShots[0]) + 1} reads as AI-generated. Calling AI-assisted work handmade is misleading under Etsy's Creativity Standards and is a common reason for removal.`, cut(term)));
      else if (itemType === 'digital')
        issues.push(issue('warn', `${field} says "${term}", but a digital file is not handmade — Etsy expects "designed by" or "original design".`, cut(term)));
      else if (itemType === 'pod')
        issues.push(issue('error', `${field} says "${term}" on a print-on-demand item. Etsy counts that as misleading — say "designed by me, printed by my production partner".`, cut(term)));
    }
    // claims the video cannot keep on its own — they have to match the live listing
    for (const term of findTerms(t, PROMO_TERMS)) {
      if (negated(t, term)) continue;
      issues.push(issue('warn', `${field} says "${term}". A video is saved once and the offer is not: only put this on screen while the listing really runs it, and take the video down when it ends. Etsy treats a stale discount or urgency claim as misleading.`, cut(term)));
    }
    if (SHIPPING_PROMISE.test(t))
      issues.push(issue('warn', `${field} promises a delivery or processing time. It must match the processing time and delivery estimate set on the listing — buyers hold you to what the video said.`));
    if (field !== 'Price chip' && PRICE_RE.test(t))
      issues.push(issue('warn', `${field} shows a price. If it ever differs from the live listing price it reads as misleading, and a video is easy to forget when you reprice.`));

    if (aiPresent) {
      for (const term of findTerms(t, PHOTO_CLAIMS))
        issues.push(issue('error', `${field} claims "${term}" over an image that reads as AI-generated. That is a direct false statement about the photo.`, cut(term)));
      for (const term of findTerms(t, UNIQUE_CLAIMS))
        issues.push(issue('warn', `${field} says "${term}". That only holds if each piece really is made separately — an AI render of one design is not.`, cut(term)));
    }
    // the shop's usual text checks: trademarks, medical claims, off-Etsy contact,
    // prohibited and resale items, safety claims, dropship / factory wording, "vintage"
    const ctx = { itemType, itemTypeLabel: ITEM_LABELS[itemType] || itemType, aiDesign: aiPresent || disclosed };
    for (const c of contentChecks(t, field, ctx)) {
      const fixTerm = c.fix && c.fix.term;
      // some shared checks only name the phrase in the message, so read it from there
      const term = fixTerm || (c.message.match(/^["“]([^"”]+)["”]/) || [])[1];
      if (term && seen.has(term.toLowerCase())) continue;
      if (term && negated(t, term)) continue; // "not mass produced" is not a factory claim
      if (!term && /handmade/i.test(c.message) && [...seen].some((x) => x.startsWith('hand') || x.includes('made by'))) continue;
      issues.push(issue(c.level, `${field}: ${c.message}`, fixTerm ? { type: 'removeTerm', field, term: fixTerm, ref } : null));
    }
  }

  // 3. disclosure
  const disclosureNeeded = aiPresent && !disclosed;
  if (disclosureNeeded)
    issues.push(issue('error', 'An AI-generated photo is in the video with no AI disclosure. Add the disclosure card, or take the photo out.', { type: 'disclose' }));

  // 4. the mockup rule — the one thing no checker can measure for you
  if (aiPresent && !confirmedReal)
    issues.push(issue('error', 'Etsy requires the images to show the actual item the buyer receives. An AI render that flatters the real product is a misleading mockup even when AI use is disclosed — confirm these photos show what ships.', { type: 'confirmReal' }));
  else if (aiPresent)
    issues.push(issue('info', 'You confirmed these photos show what ships. Keep your source files and drafts — Etsy can ask you to show how the item was made.'));

  // 5. the hard limits of an Etsy listing video
  if (forEtsy && seconds != null) {
    if (seconds > ETSY_MAX_SECONDS)
      issues.push(issue('error', `The video is ${seconds.toFixed(1)}s. An Etsy listing video has to be ${ETSY_MIN_SECONDS}–${ETSY_MAX_SECONDS} seconds — drop a photo or shorten each one.`));
    else if (seconds < ETSY_MIN_SECONDS)
      issues.push(issue('error', `The video is ${seconds.toFixed(1)}s. An Etsy listing video has to be at least ${ETSY_MIN_SECONDS} seconds — add a photo or lengthen each one.`));
  }
  if (info.price)
    issues.push(issue('info', `The price chip shows "${info.price}" on every frame. It has to equal the live listing price — rebuild the video whenever you reprice, or clear the chip and let the listing carry the price.`));
  if (forEtsy)
    issues.push(issue('info', 'Etsy plays listing videos without sound and loops them, so everything the buyer needs is on screen. One video per listing, and it must show the item being sold — not a mood reel.'));

  if (!shots.length) issues.push(issue('info', 'Add photos and the policy check runs on every caption, card and chip.'));

  return {
    issues,
    blocked: issues.some((i) => i.level === 'error'),
    aiShots,
    disclosureNeeded,
    disclosure: DISCLOSURES[itemType] || DISCLOSURES.other,
    checked: text.length,
  };
}

/** Applies a {type:'removeTerm'} fix to one string. */
export const dropTerm = (text, term) => removeTerm(text || '', term);

/** True when this text already discloses AI use. */
export const saysAi = (text) => /\b(ai|a\.i\.|artificial intelligence|midjourney|dall[- ]?e|stable diffusion|generated with|ai[- ]assisted|ai[- ]generated)\b/i.test(text || '');
