import { esc } from '../ui.js';
import { icons } from '../icons.js';

/*
 * Guide: selling digital downloads and handmade items from ONE Etsy shop.
 * Plain editorial guidance — Etsy changes its forms and rules, so the page links to the official pages.
 */

const SETUP = [
  ['Listing type', 'Physical item', 'Digital files'],
  ['“Who made it”', 'I did / a member of my shop (or “designed by me” + production partner if a workshop makes your design)', 'I did — you designed the file'],
  ['AI', 'Not used. Photos are real photos of the item', 'Only if true: choose the AI option and disclose it in the description'],
  ['What the buyer gets', 'A parcel', 'An instant download (up to 5 files, 20 MB each)'],
  ['Shipping', 'Shipping profile, processing time, tracking', 'None — nothing is shipped'],
  ['Returns', 'Your return policy applies', 'Digital items are not returnable — say so in the description'],
  ['Photos', 'Real photos of the real item, at least one plain and unedited', 'Images of the actual pages / a photo of them printed. Mockups must show what is really in the file'],
  ['Stock', 'Limited by what you can make', 'Unlimited — set quantity high and renew automatically'],
  ['Words to use', '“Handmade”, “hand-stitched” — only when true', 'Never “handmade” or “hand-drawn”. Say “digital download”, “printable”, “no physical item will be shipped”'],
];

const PAIRS = [
  ['Leather journal / planner cover', 'Printable planner inserts sized to fit that cover', '/studio?p=weekly'],
  ['Personalized leather wallet or keychain', 'Printable gift card: “Your handmade gift is on its way” for late orders', '/studio?p=voucher'],
  ['Leather Quran cover', 'Ramadan planner and tracker printable', '/studio?p=ramadan'],
  ['Custom soccer ball / team gear', 'Printable team roster, match schedule and coach planner', '/ai-maker'],
  ['Manicure or grooming set', 'Self-care tracker or gift-set checklist printable', '/studio?p=habit'],
  ['Any gift item', 'Printable gift tags and thank-you cards in the same style', '/studio?p=tags'],
  ['Wedding / groomsmen leather gifts', 'Wedding checklist and timeline printables', '/studio?p=checklist'],
];

const STEPS = [
  ['Open one shop — no second account needed', 'Etsy allows physical and digital listings side by side in the same shop. Each single listing must be one or the other: you choose “Physical item” or “Digital files” when you create it.'],
  ['Make two shop sections', 'For example “Handmade leather goods” and “Printables & planners” (add seasonal sections like “Ramadan & Eid”). Buyers then see at once what ships and what downloads.'],
  ['Keep one clear theme', 'A shop that sells leather goods plus random wall art looks unfocused. Sell printables that belong to your handmade products — same buyer, same occasion. See the pairs below.'],
  ['Write policies for both', 'Shop announcement and FAQ: processing and delivery times for handmade orders; “digital items download instantly after payment and cannot be returned”.'],
  ['Mark every listing honestly', 'Handmade listings: real photos, real materials, who made it. Digital listings: what files are included, sizes, and AI disclosure only where AI was actually used. One wrong “handmade” on a digital file can cost the listing.'],
  ['Cross-link inside Etsy', 'In a handmade listing mention “matching printable gift tags are in our shop”, and the other way round. Never link outside Etsy.'],
  ['Use digital to cover the gaps', 'When the last safe order date for a holiday has passed, handmade can no longer arrive — but printables still sell until the day itself. The Seasonal Calendar shows that date for every event.'],
];

const MISTAKES = [
  'Putting a physical item and a digital file in the same listing as one product — make two listings.',
  'Calling a printable “handmade”, or using AI pictures as photos of a handmade product.',
  'Copy-pasting the AI disclosure into handmade listings where no AI was used — disclose only where it is true.',
  'Forgetting “no physical item will be shipped” on digital listings (buyers open cases when nothing arrives).',
  'Listing AI-written patterns, recipes or how-to guides — banned on Etsy even with disclosure.',
  'Opening a second Etsy shop to “separate” them without need — one well-organized shop builds reviews and sales faster.',
];

export async function render(view) {
  view.innerHTML = `
    <div class="page-head"><div>
      <h1>Digital + Handmade in One Shop</h1>
      <p>Yes — one Etsy shop can sell handmade products and digital downloads together. Here is how to set it up so both follow Etsy’s rules and help each other sell.</p>
      <p class="muted small">Roman Urdu: Ek hi shop mein dono bik sakte hain — har listing ya “Physical” hoti hai ya “Digital”. Neeche poora tareeqa hai.</p>
    </div></div>

    <div class="card">
      <div class="card-head"><div><h3>How to do it, step by step</h3></div></div>
      <ol class="stack" style="gap:10px;padding-left:20px;margin:0">${STEPS.map(([t, d]) => `<li><b>${esc(t)}.</b> <span class="muted">${esc(d)}</span></li>`).join('')}</ol>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><div><h3>What changes between the two listing types</h3><p>Fees are the same for both: $0.20 per listing plus Etsy’s transaction and payment fees — see the <a href="#/fees">Profit Calculator</a>.</p></div></div>
      <div class="table-wrap"><table class="data"><thead><tr><th></th><th>🧵 Handmade listing</th><th>📄 Digital listing</th></tr></thead>
        <tbody>${SETUP.map(([k, a, b]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>
    </div>

    <div class="card" style="margin-top:16px">
      <div class="card-head"><div><h3>Pairs that sell together</h3><p>A printable that matches a handmade product reaches the same buyer twice — and costs nothing to deliver.</p></div></div>
      <div class="table-wrap"><table class="data"><thead><tr><th>Your handmade product</th><th>Matching digital product</th><th></th></tr></thead>
        <tbody>${PAIRS.map(([a, b, link]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td><td><a href="#${link}">Make it →</a></td></tr>`).join('')}</tbody></table></div>
    </div>

    <div class="grid grid-2" style="margin-top:16px">
      <div class="card"><div class="card-head"><h3>🛑 Mistakes that get listings removed</h3></div>
        <ul style="margin:0;padding-left:18px" class="stack">${MISTAKES.map((m) => `<li style="margin-bottom:6px">${esc(m)}</li>`).join('')}</ul></div>
      <div class="card stack" style="gap:10px"><div class="card-head"><h3>Your tools for each side</h3></div>
        <div><b>🧵 Handmade</b><div class="row" style="margin-top:6px"><a class="btn secondary sm" href="#/handmade">${icons.shop} Research niches</a><a class="btn secondary sm" href="#/pricing">${icons.calc} Price it</a><a class="btn secondary sm" href="#/calendar?type=handmade">${icons.calendar} Handmade calendar</a></div></div>
        <div><b>📄 Digital</b><div class="row" style="margin-top:6px"><a class="btn secondary sm" href="#/digital">${icons.folder} Research niches</a><a class="btn secondary sm" href="#/studio">${icons.brush} Design Studio (Canva-style)</a><a class="btn secondary sm" href="#/ai-maker">${icons.sparkle} AI Product Maker</a><a class="btn secondary sm" href="#/calendar?type=digital">${icons.calendar} Digital calendar</a></div></div>
        <div><b>Both</b><div class="row" style="margin-top:6px"><a class="btn secondary sm" href="#/builder">${icons.sparkle} Listing Builder</a><a class="btn secondary sm" href="#/policy">${icons.shield} Policy Checker</a></div></div>
      </div>
    </div>
    <p class="muted small" style="margin-top:12px">This is our own guidance, not legal advice. Etsy changes its listing form and rules — re-check <a href="https://www.etsy.com/legal/creativity-standards" target="_blank" rel="noopener">Etsy’s Creativity Standards ↗</a> and <a href="https://www.etsy.com/legal/sellers/" target="_blank" rel="noopener">Seller Policy ↗</a>.</p>`;
}
