/*
 * Design Studio ↔ Claude assistant — shared by the browser page and the server (no DOM code here).
 *
 * The seller writes the idea and direction; Claude drafts only the WORDS for the template's own text
 * fields (and can suggest colours / fonts / a page decoration). The layout stays the app's fixed code,
 * the seller edits everything, and the result is disclosed as AI-assisted in the listing.
 *
 * Etsy rules enforced (Creativity Standards, 22 Oct 2026 update — see ai-product.js):
 *   - no AI-written patterns, recipes, how-to guides / instructions, or prompt bundles (even disclosed)
 *   - AI is allowed only with the seller's own creative direction + disclosure, never "handmade"
 *   - no invented facts (dates, prices, ingredients, origin, warranty terms…)
 */
import { PALETTES, FONTS, DECOR } from './studio-core.js';
import { bannedReason, POLICY_DATE } from './ai-product.js';

export { POLICY_DATE };

// Templates whose words are facts, safety info or functional instructions — AI must not write them.
export const AI_BLOCKED = {
  recipe: 'Etsy bans AI-written recipes, even with disclosure. Type your own recipe, or sell the card blank.',
  carecard: 'Care instructions are a how-to guide and must match your real product — write them yourself.',
  label: 'Ingredient / product labels must list your real ingredients and warnings — AI must not invent them.',
  workout: 'A ready-made workout plan is a functional guide (and health advice). Sell the planner blank.',
  meal: 'A ready-made meal plan is a functional guide. Sell the meal planner blank for buyers to fill in.',
  warranty: 'Warranty and authenticity terms are your own legal promise — write them yourself.',
  origin: 'Origin claims (Made in …) must be true facts about your product — write them yourself.',
};

const clip = (v, n) => String(v ?? '').replace(/\r/g, '').slice(0, n);

/** Keeps only safe fields. fields: [{ id, label, type, value }] from the template form (text / textarea only). */
export function cleanStudioInput(raw = {}) {
  const fields = (Array.isArray(raw.fields) ? raw.fields : []).slice(0, 24).map((f) => ({
    id: clip(f?.id, 30).replace(/[^\w-]/g, ''),
    label: clip(f?.label, 80),
    type: f?.type === 'textarea' ? 'textarea' : 'text',
    value: clip(f?.value, f?.type === 'textarea' ? 4000 : 240),
  })).filter((f) => f.id);
  const settings = (Array.isArray(raw.settings) ? raw.settings : []).slice(0, 12).map((s) => `${clip(s?.label, 60)}: ${clip(s?.value, 60)}`);
  return {
    product: clip(raw.product, 30).replace(/[^\w-]/g, ''),
    label: clip(raw.label, 80),
    note: clip(raw.note, 200),
    direction: clip(raw.direction, 2500).trim(),
    tone: clip(raw.tone, 60).trim() || 'Warm and friendly',
    language: clip(raw.language, 40).trim() || 'English',
    look: Boolean(raw.look),
    fields,
    settings,
  };
}

/** { message } when Claude must not write this, else null. */
export function studioBanned(input) {
  if (AI_BLOCKED[input.product]) return { message: AI_BLOCKED[input.product] };
  const b = bannedReason(input.label, input.direction);
  return b ? { message: b.message } : null;
}

export const STUDIO_SYSTEM = `You help a small Etsy seller fill in the TEXT of a printable template in their design app. The layout is fixed code; you only draft words for the template's text fields, and optionally suggest a colour palette, fonts and a page decoration. The seller gives the creative direction, then reviews and edits everything before selling. The seller will disclose AI assistance in the listing.

Rules:
- Follow the seller's direction closely. Their own ideas and wording come first; keep every item they wrote.
- Return a value only for fields you were given. Keep each field's format: if the label says "one per line", put one item per line; if it says "comma separated", use commas.
- Never invent facts: names, dates, times, addresses, prices, phone numbers, ingredients, measurements, origin or warranty claims. If the seller did not give such a fact, keep the field's current value unchanged.
- Never write patterns, recipes, step-by-step how-to guides, tutorials, instructions, AI prompts, or diet / workout / medical / legal / financial advice. If the request needs any of these, return no fields and explain in "notes".
- Never use brands, trademarks, characters, celebrities, sports teams, song lyrics, film lines, quotes from real people or books, or scripture quotations. Common greetings (e.g. "Eid Mubarak", "Merry Christmas") are fine.
- Everything must be original, simple, warm and useful. No emoji unless the seller asks. Do not number items.
- Write in the language the seller asks for.
- "notes": one or two short sentences for the seller (what you changed, what they should personalise).`;

export function studioSchema(fieldIds) {
  return {
    type: 'object',
    properties: {
      fields: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'string', enum: fieldIds.length ? fieldIds : ['none'] }, value: { type: 'string' } },
          required: ['id', 'value'],
          additionalProperties: false,
        },
      },
      palette: { type: 'string', enum: ['none', ...Object.keys(PALETTES)] },
      head: { type: 'string', enum: ['none', ...Object.keys(FONTS)] },
      body: { type: 'string', enum: ['none', ...Object.keys(FONTS)] },
      decor: { type: 'string', enum: ['none', ...Object.keys(DECOR)] },
      notes: { type: 'string' },
    },
    required: ['fields', 'palette', 'head', 'body', 'decor', 'notes'],
    additionalProperties: false,
  };
}

export function studioPrompt(raw) {
  const i = cleanStudioInput(raw);
  const looks = i.look
    ? `\nAlso suggest a look: "palette" (one of: ${Object.entries(PALETTES).map(([k, p]) => `${k} = ${p.name}`).join('; ')}), "head" and "body" fonts (from: ${Object.keys(FONTS).join(', ')}), and "decor" (one of: ${Object.keys(DECOR).join(', ')}). Pick what suits the product and audience.`
    : '\nDo not suggest a look: return "none" for palette, head, body and decor.';
  return `Template: ${i.label}${i.note ? ` — ${i.note}` : ''}
Tone: ${i.tone}
Language: ${i.language}
${i.settings.length ? `Other settings (not editable by you): ${i.settings.join(' · ')}\n` : ''}
TEXT FIELDS (id — label — current value):
${i.fields.map((f) => `- ${f.id} — ${f.label}${f.type === 'textarea' ? ' (multi-line)' : ''} — ${JSON.stringify(f.value)}`).join('\n')}

THE SELLER'S OWN IDEA AND CREATIVE DIRECTION (follow it, keep their wording):
${i.direction}
${looks}`;
}

/** One prompt the seller can paste into claude.ai (free) when no API key is set on the server. */
export function studioManualPrompt(raw) {
  return `${STUDIO_SYSTEM}

${studioPrompt(raw)}

Answer with ONLY one JSON object (no explanation, no markdown) in exactly this shape:
{"fields":[{"id":"…","value":"…"}],"palette":"none","head":"none","body":"none","decor":"none","notes":"…"}`;
}

/** Makes any answer safe: only known field ids, strings only, sane sizes, valid look values. */
export function normalizeStudio(obj, raw) {
  const i = cleanStudioInput(raw);
  const o = obj && typeof obj === 'object' ? obj : {};
  const allowed = new Map(i.fields.map((f) => [f.id, f]));
  const fields = {};
  for (const f of Array.isArray(o.fields) ? o.fields : []) {
    const def = allowed.get(String(f?.id || ''));
    if (!def || (typeof f.value !== 'string' && typeof f.value !== 'number')) continue;
    fields[def.id] = String(f.value).replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, def.type === 'textarea' ? 4000 : 240);
  }
  const pick = (v, map) => (typeof v === 'string' && map[v] ? v : '');
  const look = { palette: pick(o.palette, PALETTES), head: pick(o.head, FONTS), body: pick(o.body, FONTS), decor: pick(o.decor, DECOR) };
  return { fields, look: Object.values(look).some(Boolean) ? look : null, notes: String(o.notes || '').slice(0, 400) };
}

/** Reads JSON pasted back from claude.ai. Throws a friendly error when there is none. */
export function parseStudioAnswer(text, raw) {
  const s = String(text || '').replace(/[“”]/g, '"');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error('No JSON found. Copy Claude’s whole answer — it starts with { and ends with }.');
  let obj;
  try { obj = JSON.parse(s.slice(a, b + 1)); } catch { throw new Error('The answer is not valid JSON. Ask Claude: “Send only the JSON again, nothing else.”'); }
  const r = normalizeStudio(obj, raw);
  if (!Object.keys(r.fields).length && !r.look) throw new Error(r.notes ? `Claude did not fill this: ${r.notes}` : 'The answer has no fields for this template.');
  return r;
}

export const studioDisclosure = (shop) => `HOW THIS WAS MADE\nI designed this printable myself in my own design tool — the idea, layout choices, colours and final wording are mine. I used an AI tool (Claude) to help draft some of the text, then reviewed and edited every word${shop ? ` for ${shop}` : ''}. It is an original digital design by this shop, not a handmade or hand-drawn item.`;
