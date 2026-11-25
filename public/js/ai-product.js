/*
 * AI Product Maker — shared by the browser page and the server (no DOM code here).
 *
 * What it is for: the seller gives the creative direction, AI drafts the WORDS of a printable
 * (checklists, trackers, journal prompts, cards), the seller edits them, and the app lays them out.
 *
 * Etsy's AI rules (22 Oct 2026 update) this file enforces:
 *   - AI-generated functional guides — patterns, recipes, how-to guides — are banned even if disclosed.
 *   - AI prompt bundles are banned.
 *   - AI-assisted items are allowed only with the seller's own creative direction + disclosure,
 *     and may never be called handmade.
 * Re-check https://www.etsy.com/legal/creativity-standards when Etsy changes the policy.
 */

export const POLICY_DATE = '22 Oct 2026';

export const KINDS = [
  { id: 'checklist', label: 'Checklist pack', emoji: '☑️', hint: 'Packing, moving, wedding, new baby, travel, event prep', eg: 'Umrah packing checklist for families', layouts: 'checklist, notes' },
  { id: 'tracker', label: 'Tracker / log', emoji: '📊', hint: 'Habits, savings, reading, chores, orders, cleaning', eg: 'Reading tracker for kids aged 6–10', layouts: 'table, checklist, notes' },
  { id: 'journal', label: 'Journal prompts', emoji: '📓', hint: 'Gratitude, reflection, new year, pregnancy, travel memories', eg: 'Gratitude journal prompts for new mums', layouts: 'prompts, notes' },
  { id: 'cards', label: 'Card deck', emoji: '🃏', hint: 'Affirmations, conversation starters, date-night ideas, lunchbox notes', eg: 'Lunchbox notes for kids', layouts: 'cards' },
  { id: 'game', label: 'Party game', emoji: '🎉', hint: 'Charades words, scavenger hunt lists, would-you-rather, icebreakers', eg: 'Eid party charades for kids', layouts: 'cards, checklist' },
  { id: 'coupons', label: 'Coupon book', emoji: '🎟️', hint: 'Love coupons, mum / dad coupons, kids reward coupons', eg: 'Father’s Day coupons from kids', layouts: 'cards' },
  { id: 'planner', label: 'Planner pages', emoji: '🗓️', hint: 'Event planner, goal planner, small-business planner, study planner', eg: 'Small craft-business weekly planner', layouts: 'checklist, table, prompts, notes' },
];

export const LAYOUTS = {
  checklist: 'Checklist (tick boxes)',
  prompts: 'Questions with writing lines',
  table: 'Table / tracker grid',
  cards: 'Cut-out cards (8 per page)',
  notes: 'Titled boxes with lines',
};

export const TONES = ['Warm and friendly', 'Simple and clear', 'Playful (for kids)', 'Calm and gentle', 'Elegant', 'Motivating'];

// ---------- what this tool refuses to draft ----------
const BANNED = [
  [/\bpatterns?\b|\bamigurumi\b|\bcross[- ]?stitch chart/i, 'pattern',
    'Etsy bans AI-generated patterns (crochet, knitting, sewing, embroidery…), even with disclosure. Write and test patterns yourself.'],
  [/\brecipes?\b|\bcook ?books?\b/i, 'recipe',
    'Etsy bans AI-generated recipes, even with disclosure. Blank recipe-card templates are fine — make them in the Design Studio (no AI).'],
  [/\bhow[- ]?to\b|\btutorials?\b|\bguides?\b|\binstructions?\b|\be-?books?\b|\bcourses?\b|\bmanuals?\b|\bstep[- ]by[- ]step\b/i, 'how-to guide',
    'Etsy bans AI-generated how-to guides, tutorials and instructions, even with disclosure. Make a checklist, tracker or journal instead.'],
  [/\b(ai|chatgpt|midjourney|gemini|claude)\s+prompts?\b|\bprompt\s+(pack|bundle|library)s?\b/i, 'AI prompt bundle',
    'Etsy bans selling AI prompt bundles.'],
  [/\b(diet|meal|workout|exercise|fitness|training)\s+(plan|program|programme|routine)s?\b/i, 'ready-made plan',
    'A ready-made diet or workout plan is a functional guide (and health advice). Make a blank tracker or log the buyer fills in.'],
  [/\b(medical|legal|tax|financial|investment|health|nutrition)\s+(advice|guidance|tips)\b|\btreatment plans?\b/i, 'advice content',
    'No medical, legal or financial advice content — it must be written and checked by a qualified person, not drafted by AI.'],
];
// The seller's free-text ideas often contain innocent words like "tour guide" or "care instructions",
// so only unmistakable requests are refused there. The AI is also told to refuse the rest.
const BANNED_IDEAS = [
  [/\b(crochet|knit\w*|sewing|embroidery|quilt\w*|cross[- ]?stitch|amigurumi|macram[eé]|woodwork\w*)\s+patterns?\b/i, BANNED[0]],
  [/\bfull recipes?\b|\brecipes? with ingredients\b|\bwrite (the |some |\d+ )?recipes?\b/i, BANNED[1]],
  [/\b(ai|chatgpt|midjourney|gemini|claude)\s+prompts?\b|\bprompt\s+(pack|bundle|library)s?\b/i, BANNED[3]],
];

/**
 * Returns { type, message } when the request is something Etsy does not allow AI to write, else null.
 * `topic` is checked strictly; `ideas` (optional) only for unmistakable requests.
 */
export function bannedReason(topic, ideas = '') {
  const s = String(topic || '');
  for (const [re, type, message] of BANNED) if (re.test(s)) return { type, message };
  for (const [re, [, type, message]] of BANNED_IDEAS) if (re.test(String(ideas))) return { type, message };
  return null;
}

// ---------- prompt ----------
export const SYSTEM = `You draft the TEXT CONTENT of a printable digital product (a PDF) for a small Etsy seller. The seller gives the creative direction, then reviews, rewrites and lays out your draft before selling it. You produce a first draft of the words only.

Follow the seller's direction closely. Their own ideas come first: include every item they wrote, keep their wording, and build the rest around it.

You may write only fill-in organisers and light content: checklists, trackers, planner pages, journal and reflection questions, affirmation / conversation / game cards, coupons, party-game word lists.

You must never write (Etsy bans these when AI-generated, even if disclosed):
- patterns of any kind (crochet, knitting, sewing, embroidery, woodworking), recipes, step-by-step how-to guides, tutorials, lessons, courses, or AI prompts
- ready-made diet, workout, medical, legal, tax or financial plans or advice; no health claims
If the request needs any of these, return "pages": [] and explain why in one sentence in "subtitle".

Also never include: brands, characters, celebrities, sports teams, song lyrics, quotes from real people, books, films or scripture, trivia or statistics that would need fact-checking, or anything copied from an existing product. Everything must be original, plain and useful.

Layouts — choose the best one for each page:
- "checklist": items are short tasks with a tick box (8–18 items, each under 60 characters).
- "prompts": items are questions the buyer answers on writing lines (3–5 items, each under 110 characters).
- "table": "columns" are 2–6 short column headers (the first is the row-label column); items are row labels (6–14; use "" for blank rows the buyer fills in).
- "cards": items are short texts printed on cut-out cards, 8 per page (give 8 or 16 items, each under 90 characters).
- "notes": items are 1–4 short titles for boxes with blank lines.
"columns" is [] for every layout except "table". "note" is a short line under the heading (or "").

Write in the language the seller asks for (default English). Keep headings short. Do not number items. No emoji.`;

export const SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Product title for the cover page' },
    subtitle: { type: 'string', description: 'Short line under the title' },
    pages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          heading: { type: 'string' },
          note: { type: 'string' },
          layout: { type: 'string', enum: Object.keys(LAYOUTS) },
          columns: { type: 'array', items: { type: 'string' } },
          items: { type: 'array', items: { type: 'string' } },
        },
        required: ['heading', 'note', 'layout', 'columns', 'items'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'subtitle', 'pages'],
  additionalProperties: false,
};

const clip = (v, n) => String(v ?? '').replace(/\s+$/g, '').slice(0, n);

/** Keeps only the fields the prompt uses, with length limits. */
export function cleanInput(raw = {}) {
  const kind = KINDS.find((k) => k.id === raw.kind) || KINDS[0];
  return {
    kind: kind.id,
    topic: clip(raw.topic, 160).trim(),
    audience: clip(raw.audience, 160).trim(),
    ideas: clip(raw.ideas, 3000).trim(),
    tone: clip(raw.tone, 60).trim() || TONES[0],
    pages: Math.max(1, Math.min(10, Math.round(Number(raw.pages)) || 5)),
    language: clip(raw.language, 40).trim() || 'English',
  };
}

export function userPrompt(raw) {
  const i = cleanInput(raw);
  const kind = KINDS.find((k) => k.id === i.kind);
  return `Draft a printable product.

Product type: ${kind.label} (suitable layouts: ${kind.layouts})
Topic: ${i.topic}
Who it is for: ${i.audience || 'not specified'}
Tone: ${i.tone}
Number of content pages: ${i.pages}
Language: ${i.language}

THE SELLER'S OWN IDEAS AND CREATIVE DIRECTION (use all of it, keep their wording):
${i.ideas}`;
}

/** One prompt the seller can paste into any AI chat when no API key is set up. */
export function manualPrompt(raw) {
  return `${SYSTEM}

${userPrompt(raw)}

Answer with ONLY one JSON object (no explanation, no markdown) in exactly this shape:
{"title":"…","subtitle":"…","pages":[{"heading":"…","note":"…","layout":"checklist | prompts | table | cards | notes","columns":[],"items":["…","…"]}]}`;
}

// ---------- reading the AI's answer ----------
const str = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n) : '');

/** Makes any AI answer safe to use: known layouts only, strings only, sane sizes. */
export function normalizeDraft(obj) {
  const o = obj && typeof obj === 'object' ? obj : {};
  const pages = (Array.isArray(o.pages) ? o.pages : []).slice(0, 14).map((p) => {
    const q = p && typeof p === 'object' ? p : {};
    const layout = LAYOUTS[q.layout] ? q.layout : 'checklist';
    const items = (Array.isArray(q.items) ? q.items : []).slice(0, 60).map((x) => str(x, 160));
    return {
      heading: str(q.heading, 80),
      note: str(q.note, 140),
      layout,
      columns: layout === 'table' ? (Array.isArray(q.columns) ? q.columns : []).slice(0, 7).map((x) => str(x, 30)).filter(Boolean) : [],
      items: layout === 'table' ? items : items.filter(Boolean),
    };
  });
  return { title: str(o.title, 90), subtitle: str(o.subtitle, 200), pages };
}

/** Finds the JSON object inside text pasted from an AI chat. Throws a friendly error when there is none. */
export function parseDraft(text) {
  const s = String(text || '').replace(/[“”]/g, '"');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('No JSON found. Copy the AI’s whole answer — it starts with { and ends with }.');
  let obj;
  try {
    obj = JSON.parse(s.slice(a, b + 1));
  } catch {
    throw new Error('The answer is not valid JSON. Ask the AI: “Send only the JSON again, nothing else.”');
  }
  const d = normalizeDraft(obj);
  if (!d.pages.length) throw new Error(d.subtitle ? `The AI did not write this: ${d.subtitle}` : 'The answer has no pages.');
  return d;
}

/** Every line of text in a draft (used to measure how much the seller changed). */
export function draftLines(d) {
  const out = [d.title, d.subtitle];
  for (const p of d.pages || []) out.push(p.heading, p.note, ...(p.columns || []), ...(p.items || []));
  return out.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean);
}

/** Share of the current lines that are not word-for-word from the AI draft, plus whether pages were re-ordered / added / removed. */
export function editStats(ai, cur) {
  const before = new Set(draftLines(ai));
  const now = draftLines(cur);
  const own = now.filter((x) => !before.has(x)).length;
  const removed = [...before].filter((x) => !now.includes(x)).length;
  return { total: now.length, own, removed, pct: now.length ? Math.round((own / now.length) * 100) : 0 };
}
