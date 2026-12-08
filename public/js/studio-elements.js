/*
 * Design Studio element library: shapes, icons, decorations, text styles and page backgrounds.
 * Every graphic here is drawn in code for this app (simple geometric SVG), so it is original and
 * safe to use inside products you sell. Icons use currentColor, so the text-colour picker recolours them,
 * and var(--acc)/var(--soft) so they follow the palette.
 */

const S = (inner, vb = '0 0 100 100') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="100%" height="100%" fill="currentColor">${inner}</svg>`;
const ST = (inner, w = 5) => S(`<g fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${inner}</g>`);
const soft = 'style="fill:var(--soft)"';
const rays = (n, r1, r2, w = 6) => Array.from({ length: n }, (_, i) => `<rect x="${50 - w / 2}" y="${50 - r2}" width="${w}" height="${r2 - r1}" rx="${w / 2}" transform="rotate(${(360 / n) * i} 50 50)"/>`).join('');
const petals = (n, rx, ry, d) => Array.from({ length: n }, (_, i) => `<ellipse cx="50" cy="${50 - d}" rx="${rx}" ry="${ry}" transform="rotate(${(360 / n) * i} 50 50)"/>`).join('');
const starPts = (cx, cy, R, r, n = 5) => Array.from({ length: n * 2 }, (_, i) => { const a = (Math.PI / n) * i - Math.PI / 2; const q = i % 2 ? r : R; return `${(cx + q * Math.cos(a)).toFixed(1)},${(cy + q * Math.sin(a)).toFixed(1)}`; }).join(' ');
const sparkle = (x, y, r) => `<path d="M${x} ${y - r}C${x + r * 0.12} ${y - r * 0.12} ${x + r * 0.12} ${y - r * 0.12} ${x + r} ${y}C${x + r * 0.12} ${y + r * 0.12} ${x + r * 0.12} ${y + r * 0.12} ${x} ${y + r}C${x - r * 0.12} ${y + r * 0.12} ${x - r * 0.12} ${y + r * 0.12} ${x - r} ${y}C${x - r * 0.12} ${y - r * 0.12} ${x - r * 0.12} ${y - r * 0.12} ${x} ${y - r}Z"/>`;

// [id, name, svg, default size in inches [w, h]]
export const ICONS = [
  ['heart', 'Heart', S('<path d="M50 88C20 66 6 50 6 32 6 18 17 8 30 8c9 0 16 5 20 12 4-7 11-12 20-12 13 0 24 10 24 24 0 18-14 34-44 56Z"/>')],
  ['star', 'Star', S(`<polygon points="${starPts(50, 52, 46, 19)}"/>`)],
  ['sparkle', 'Sparkle', S(sparkle(50, 50, 48))],
  ['sparkles', 'Sparkles', S(sparkle(40, 55, 36) + sparkle(80, 20, 15) + sparkle(82, 78, 10))],
  ['moon', 'Crescent moon', S('<path d="M60 6A45 45 0 1 0 95 72 37 37 0 1 1 60 6Z"/>')],
  ['moonstar', 'Moon & star', S(`<path d="M52 8A42 42 0 1 0 88 72 34 34 0 1 1 52 8Z"/><polygon points="${starPts(74, 36, 14, 6)}"/>`)],
  ['lantern', 'Lantern', S('<rect x="46" y="2" width="8" height="10" rx="3"/><path d="M30 22h40l-6-10H36Z"/><path d="M28 24h44v8c8 10 8 40 0 52v4H28v-4c-8-12-8-42 0-52Z"/><path d="M50 38c-7 6-9 14-9 22s4 14 9 16c5-2 9-8 9-16s-2-16-9-22Z" style="fill:var(--soft)"/><rect x="34" y="90" width="32" height="6" rx="3"/>')],
  ['dome', 'Dome & arch', S('<path d="M50 6c4 6 3 10 0 12-3-2-4-6 0-12Z"/><path d="M50 20c-22 6-30 22-30 36h60c0-14-8-30-30-36Z"/><rect x="16" y="56" width="68" height="40"/><path d="M40 96V74a10 10 0 0 1 20 0v22Z" style="fill:var(--soft)"/><rect x="4" y="40" width="7" height="56"/><rect x="89" y="40" width="7" height="56"/><path d="M7.5 28l4 12h-8Z M92.5 28l4 12h-8Z"/>')],
  ['sun', 'Sun', S(`<circle cx="50" cy="50" r="21"/>${rays(10, 30, 46)}`)],
  ['flower', 'Flower', S(`${petals(6, 13, 20, 24)}<circle cx="50" cy="50" r="13" ${soft}/>`)],
  ['daisy', 'Daisy', S(`${petals(12, 6, 18, 26)}<circle cx="50" cy="50" r="12" ${soft}/>`)],
  ['leaf', 'Leaf sprig', S('<path d="M50 96V30" fill="none" stroke="currentColor" stroke-width="3"/>' + [[36, 78, -35], [64, 66, 35], [36, 54, -35], [64, 42, 35], [40, 30, -30], [60, 20, 30]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="15" ry="6.5" transform="rotate(${r} ${x} ${y})"/>`).join('') + '<ellipse cx="50" cy="10" rx="5" ry="9"/>')],
  ['branch', 'Olive branch', S('<path d="M6 80Q50 70 94 20" fill="none" stroke="currentColor" stroke-width="2.5"/>' + [[22, 74, -60], [26, 82, 30], [40, 66, -55], [44, 74, 35], [58, 54, -50], [64, 60, 40], [74, 40, -45], [82, 44, 45]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="3.6" transform="rotate(${r} ${x} ${y})"/>`).join(''))],
  ['laurel', 'Laurel wreath', S([0, 1].map((m) => `<g transform="${m ? 'translate(100 0) scale(-1 1)' : ''}"><path d="M46 92Q12 76 16 30" fill="none" stroke="currentColor" stroke-width="2.4"/>${[[18, 36, -20], [16, 50, -5], [20, 64, 15], [28, 76, 35], [38, 86, 55]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="4" ry="9" transform="rotate(${r} ${x} ${y})"/>`).join('')}</g>`).join(''))],
  ['cloud', 'Cloud', S('<path d="M24 78h54a18 18 0 0 0 0-36 26 26 0 0 0-50-4 20 20 0 0 0-4 40Z"/>')],
  ['rainbow', 'Rainbow', ST('<path d="M10 80a40 40 0 0 1 80 0"/><path d="M22 80a28 28 0 0 1 56 0" stroke="var(--soft)" style="stroke:var(--soft)"/><path d="M34 80a16 16 0 0 1 32 0"/>', 9)],
  ['balloon', 'Balloon', S('<ellipse cx="50" cy="38" rx="26" ry="32"/><path d="M46 70h8l-4 7Z"/><path d="M50 76q-8 8 0 14t0 10" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="40" cy="26" rx="5" ry="9" style="fill:var(--soft)" opacity=".7"/>')],
  ['gift', 'Gift box', S('<rect x="12" y="40" width="76" height="54" rx="4"/><rect x="8" y="28" width="84" height="16" rx="3"/><rect x="45" y="28" width="10" height="66" style="fill:var(--soft)"/><path d="M50 28c-6-14-28-20-28-8 0 6 12 8 28 8Zm0 0c6-14 28-20 28-8 0 6-12 8-28 8Z"/>')],
  ['cake', 'Cake', S('<rect x="47" y="8" width="6" height="16" rx="3"/><path d="M50 2c3 3 3 6 0 7-3-1-3-4 0-7Z"/><rect x="24" y="28" width="52" height="24" rx="5"/><rect x="14" y="54" width="72" height="34" rx="6"/><path d="M14 64q9 6 18 0t18 0 18 0 18 0" fill="none" stroke="var(--soft)" style="stroke:var(--soft)" stroke-width="4"/><rect x="8" y="88" width="84" height="6" rx="3"/>')],
  ['ring', 'Ring', S('<circle cx="50" cy="62" r="28" fill="none" stroke="currentColor" stroke-width="7"/><path d="M38 22l6-12h12l6 12-12 14Z"/>')],
  ['rings', 'Wedding rings', ST('<circle cx="38" cy="58" r="24"/><circle cx="62" cy="58" r="24"/><path d="M58 22l4-8h8l4 8-8 9Z" fill="currentColor"/>', 5)],
  ['bow', 'Bow', S('<path d="M50 50C36 30 10 26 10 40s26 18 40 10Zm0 0c14-20 40-24 40-10S64 58 50 50Z"/><path d="M46 52 34 90l10-6 6 10Zm8 0 12 38-10-6-6 10Z"/><circle cx="50" cy="50" r="7" style="fill:var(--soft)"/>')],
  ['crown', 'Crown', S('<path d="M10 78 6 30l24 20L50 18l20 32 24-20-4 48Z"/><rect x="10" y="82" width="80" height="8" rx="3"/><circle cx="6" cy="28" r="5"/><circle cx="50" cy="16" r="5"/><circle cx="94" cy="28" r="5"/>')],
  ['butterfly', 'Butterfly', S('<ellipse cx="30" cy="36" rx="22" ry="26" transform="rotate(-20 30 36)"/><ellipse cx="70" cy="36" rx="22" ry="26" transform="rotate(20 70 36)"/><ellipse cx="34" cy="72" rx="15" ry="18" transform="rotate(25 34 72)" style="fill:var(--soft)"/><ellipse cx="66" cy="72" rx="15" ry="18" transform="rotate(-25 66 72)" style="fill:var(--soft)"/><rect x="47" y="24" width="6" height="64" rx="3"/>')],
  ['snowflake', 'Snowflake', ST([0, 60, 120].map((r) => `<g transform="rotate(${r} 50 50)"><path d="M50 6v88M50 18l-9-9M50 18l9-9M50 82l-9 9M50 82l9 9"/></g>`).join(''), 4.5)],
  ['tree', 'Christmas tree', S(`<polygon points="${starPts(50, 12, 10, 4)}"/><path d="M50 18 26 46h12L20 68h14L14 88h72L66 68h14L62 46h12Z"/><rect x="44" y="88" width="12" height="10"/>`)],
  ['bunting', 'Bunting flags', S('<path d="M2 14Q50 34 98 14" fill="none" stroke="currentColor" stroke-width="2.5"/>' + [8, 28, 50, 72, 92].map((x, i) => { const y = 14 + Math.sin((x / 100) * Math.PI) * 14; return `<path d="M${x - 9} ${y - 2}h18l-9 ${26}Z" ${i % 2 ? soft : ''}/>`; }).join(''))],
  ['confetti', 'Confetti burst', S(Array.from({ length: 14 }, (_, i) => { const a = (Math.PI * 2 * i) / 14; const r = i % 2 ? 38 : 26; const x = 50 + r * Math.cos(a), y = 50 + r * Math.sin(a); return i % 3 ? `<rect x="${(x - 3).toFixed(1)}" y="${(y - 6).toFixed(1)}" width="6" height="12" rx="2" transform="rotate(${i * 40} ${x.toFixed(1)} ${y.toFixed(1)})" ${i % 2 ? soft : ''}/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`; }).join(''))],
  ['paw', 'Paw print', S('<ellipse cx="50" cy="68" rx="20" ry="17"/><ellipse cx="24" cy="44" rx="9" ry="12" transform="rotate(-20 24 44)"/><ellipse cx="40" cy="28" rx="9" ry="12"/><ellipse cx="60" cy="28" rx="9" ry="12"/><ellipse cx="76" cy="44" rx="9" ry="12" transform="rotate(20 76 44)"/>')],
  ['check', 'Check circle', S('<circle cx="50" cy="50" r="46"/><path d="M28 52l15 15 30-32" fill="none" stroke="var(--soft)" style="stroke:var(--bg)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>')],
  ['arrow', 'Curvy arrow', ST('<path d="M10 70Q30 20 80 36"/><path d="M66 22l16 14-18 10"/>', 5)],
  ['pin', 'Location pin', S('<path d="M50 96S16 60 16 36a34 34 0 0 1 68 0c0 24-34 60-34 60Z"/><circle cx="50" cy="36" r="13" style="fill:var(--soft)"/>')],
  ['clock', 'Clock', S('<circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="36" style="fill:var(--soft)"/><path d="M50 26v26l16 10" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>')],
  ['coin', 'Coin / money', S('<circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="35" fill="none" style="stroke:var(--soft)" stroke-width="3"/><text x="50" y="66" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="46" style="fill:var(--soft)">$</text>')],
  ['drop', 'Water drop', S('<path d="M50 6C36 28 22 44 22 62a28 28 0 0 0 56 0C78 44 64 28 50 6Z"/><path d="M36 64a14 14 0 0 0 12 14" fill="none" style="stroke:var(--soft)" stroke-width="5" stroke-linecap="round"/>')],
  ['book', 'Open book', S('<path d="M50 24C38 14 20 12 6 16v66c14-4 32-2 44 8Z"/><path d="M50 24c12-10 30-12 44-8v66c-14-4-32-2-44 8Z" style="fill:var(--soft)"/><path d="M50 24v66" stroke="currentColor" stroke-width="2"/>')],
  ['pencil', 'Pencil', S('<g transform="rotate(45 50 50)"><rect x="40" y="4" width="20" height="14" rx="3" style="fill:var(--soft)"/><rect x="40" y="18" width="20" height="56"/><path d="M40 74h20L50 96Z" style="fill:var(--soft)"/><path d="M46 88h8l-4 8Z"/></g>')],
  ['cup', 'Coffee cup', S('<path d="M14 36h58v26a26 26 0 0 1-26 26h-6a26 26 0 0 1-26-26Z"/><path d="M72 44h6a12 12 0 0 1 0 24h-8" fill="none" stroke="currentColor" stroke-width="6"/><path d="M32 8q-6 8 0 16t0 16M46 8q-6 8 0 16" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".6"/><rect x="8" y="90" width="72" height="6" rx="3"/>')],
  ['house', 'House', S('<path d="M50 8 4 48h12v44h68V48h12Z"/><rect x="40" y="62" width="20" height="30" style="fill:var(--soft)"/><rect x="22" y="54" width="12" height="12" style="fill:var(--soft)"/><rect x="66" y="54" width="12" height="12" style="fill:var(--soft)"/>')],
  ['stroller', 'Baby carriage', S('<path d="M14 20h4l10 34h52a26 26 0 0 0-26-26V50H32L24 20" /><path d="M54 24a30 30 0 0 1 30 30H54Z" style="fill:var(--soft)"/><circle cx="32" cy="80" r="10"/><circle cx="74" cy="80" r="10"/><rect x="26" y="54" width="56" height="10" rx="5"/>')],
  ['teddy', 'Teddy bear', S('<circle cx="26" cy="22" r="11"/><circle cx="74" cy="22" r="11"/><circle cx="50" cy="38" r="26"/><ellipse cx="50" cy="78" rx="28" ry="20"/><ellipse cx="50" cy="46" rx="10" ry="7" style="fill:var(--soft)"/><circle cx="40" cy="34" r="3.5" style="fill:var(--bg)"/><circle cx="60" cy="34" r="3.5" style="fill:var(--bg)"/>')],
  ['scissors', 'Cut line scissors', ST('<circle cx="22" cy="30" r="12"/><circle cx="22" cy="70" r="12"/><path d="M32 36 94 70M32 64 94 30"/>', 5)],
];

export const SHAPES = [
  ['rect', 'Square', 'width:1.4in;height:1.4in;background:var(--soft);border:0 solid var(--acc)'],
  ['rounded', 'Rounded box', 'width:2in;height:1.2in;background:var(--soft);border:2px solid var(--acc);border-radius:16px'],
  ['circle', 'Circle', 'width:1.4in;height:1.4in;background:var(--soft);border:2px solid var(--acc);border-radius:50%'],
  ['pill', 'Pill / label', 'width:2.4in;height:.6in;background:var(--acc);border-radius:999px'],
  ['outline', 'Outline frame', 'width:2.4in;height:3in;background:transparent;border:2px solid var(--acc)'],
  ['double', 'Double frame', 'width:2.4in;height:3in;background:transparent;border:5px double var(--acc)'],
  ['arch', 'Arch', 'width:2in;height:2.8in;background:var(--soft);border:2px solid var(--acc);border-radius:1in 1in 0 0'],
  ['blob', 'Soft blob', 'width:2in;height:1.7in;background:var(--soft);border-radius:58% 42% 53% 47% / 46% 56% 44% 54%'],
  ['line', 'Line', 'width:2.4in;height:0;border-top:2px solid var(--acc)', true],
  ['dashed', 'Dashed line', 'width:2.4in;height:0;border-top:2px dashed var(--acc)', true],
  ['dots', 'Dotted line', 'width:2.4in;height:0;border-top:3px dotted var(--acc)', true],
  ['writeline', 'Writing line', 'width:3in;height:0;border-top:1.2px solid var(--line)', true],
];

// Decorative dividers / frames as SVG (stretch to any width)
export const DIVIDERS = [
  ['divdot', 'Line • line', S('<path d="M2 10h40M58 10h40" stroke="currentColor" stroke-width="1.4"/><circle cx="50" cy="10" r="3"/>', '0 0 100 20'), [2.4, 0.3]],
  ['divdiamond', 'Diamond divider', S('<path d="M2 10h36M62 10h36" stroke="currentColor" stroke-width="1.2"/><path d="M50 3l7 7-7 7-7-7Z"/><circle cx="40" cy="10" r="1.6"/><circle cx="60" cy="10" r="1.6"/>', '0 0 100 20'), [2.4, 0.3]],
  ['divwave', 'Wave line', S('<path d="M2 10q6-7 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0" fill="none" stroke="currentColor" stroke-width="1.6"/>', '0 0 100 20'), [2.6, 0.26]],
  ['divleaf', 'Leaf divider', S('<path d="M4 10h92" stroke="currentColor" stroke-width="1"/><ellipse cx="44" cy="10" rx="6" ry="2.6" transform="rotate(-25 44 10)"/><ellipse cx="56" cy="10" rx="6" ry="2.6" transform="rotate(25 56 10)"/><circle cx="50" cy="10" r="2"/>', '0 0 100 20'), [2.4, 0.3]],
  ['divstars', 'Three stars', S([30, 50, 70].map((x, i) => `<polygon points="${starPts(x, 10, i === 1 ? 8 : 5, i === 1 ? 3.4 : 2.2)}"/>`).join(''), '0 0 100 20'), [1.8, 0.36]],
  ['banner', 'Ribbon banner', S('<path d="M14 6h72v26H14Z"/><path d="M14 12H2l7 10-7 10h12Z M86 12h12l-7 10 7 10H86Z" style="fill:var(--soft)" opacity=".9"/>', '0 0 100 38'), [3.2, 1.2]],
  ['seal', 'Badge / seal', S(`<polygon points="${starPts(50, 50, 48, 42, 24)}"/><circle cx="50" cy="50" r="34" fill="none" style="stroke:var(--soft)" stroke-width="2"/>`), [1.6, 1.6]],
  ['tag', 'Tag shape', S('<path d="M30 6h64v88H30L6 50Z"/><circle cx="26" cy="50" r="6" style="fill:var(--bg)"/>'), [2.2, 1.3]],
  ['bubble', 'Speech bubble', S('<path d="M10 8h80a6 6 0 0 1 6 6v50a6 6 0 0 1-6 6H40L22 90V70H10a6 6 0 0 1-6-6V14a6 6 0 0 1 6-6Z"/>'), [2, 1.6]],
  ['archframe', 'Arch outline', S('<path d="M8 96V44a42 42 0 0 1 84 0v52Z" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="M13 92V44a37 37 0 0 1 74 0v48Z" fill="none" stroke="currentColor" stroke-width=".8" vector-effect="non-scaling-stroke"/>').replace('<svg ', '<svg preserveAspectRatio="none" '), [2.6, 3.4]],
  ['circleframe', 'Circle frame', S('<circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="50" cy="50" r="41" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="2 3"/>'), [2.4, 2.4]],
  ['cornerset', 'Fancy corner', S('<path d="M6 94V30Q6 6 30 6h64" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 94V34Q14 14 34 14h60" fill="none" stroke="currentColor" stroke-width="1"/><path d="M20 40q10-12 22-8-10 6-22 8Zm20-20q-12 10-8 22 6-10 8-22Z"/>'), [1.2, 1.2]],
];

// Text styles. {text} is replaced; font 'head' / 'body' mean the current theme fonts.
export const TEXTS = [
  ['heading', 'Add a heading', { font: 'head', size: 44, weight: 700, color: 'var(--acc)' }, 'Your Heading'],
  ['subheading', 'Add a subheading', { font: 'body', size: 18, weight: 600, spacing: '.22em', upper: true }, 'A short subheading'],
  ['body', 'Add body text', { font: 'body', size: 14, width: 4 }, 'Write a short paragraph here. Click to edit, drag to move.'],
  ['script', 'Script accent', { font: 'Great Vibes', size: 54, color: 'var(--acc)' }, 'with love'],
  ['label', 'Small caps label', { font: 'body', size: 11, weight: 600, spacing: '.35em', upper: true }, 'PRINTABLE · PERSONAL USE'],
  ['big', 'Big number / date', { font: 'head', size: 96, weight: 700, color: 'var(--acc)', width: 2.4 }, '2027'],
  ['quote', 'Elegant quote', { font: 'Cormorant Garamond', size: 30, italic: true, width: 5 }, '“Write your own words here”'],
  ['display', 'Bold display', { font: 'Bebas Neue', size: 64, spacing: '.06em', width: 5 }, 'BIG BOLD TITLE'],
  ['kids', 'Kids rounded', { font: 'Fredoka', size: 40, weight: 600, color: 'var(--acc)' }, 'Fun Time!'],
  ['hand', 'Handwritten note', { font: 'Caveat', size: 30 }, 'a little note…'],
];
// Ready-made text combinations (several text boxes at once). Offsets in inches.
export const COMBOS = [
  ['combo-title', 'Title + script + line', [
    { y: 0, html: 'THE', s: { font: 'body', size: 14, spacing: '.5em', upper: true, weight: 600 } },
    { y: 0.25, html: 'Big Day', s: { font: 'Great Vibes', size: 68, color: 'var(--acc)' } },
    { y: 1.25, html: 'SATURDAY · JUNE 12 · 2027', s: { font: 'body', size: 12, spacing: '.3em', upper: true } },
  ]],
  ['combo-sale', 'Header + subheader', [
    { y: 0, html: 'Weekly Planner', s: { font: 'head', size: 46, weight: 700, color: 'var(--acc)' } },
    { y: 0.8, html: 'PLAN · FOCUS · ACHIEVE', s: { font: 'body', size: 13, spacing: '.4em', upper: true, weight: 600 } },
  ]],
  ['combo-kids', 'Kids name + age', [
    { y: 0, html: 'Ava', s: { font: 'Fredoka', size: 72, weight: 600, color: 'var(--acc)' } },
    { y: 1.05, html: 'is turning five!', s: { font: 'Caveat', size: 32 } },
  ]],
];

// Page backgrounds: solid tints and CSS patterns that follow the palette.
export const BACKGROUNDS = [
  ['plain', 'Paper', 'background-image:none;background-color:var(--bg)'],
  ['softbg', 'Soft tint', 'background-image:none;background-color:var(--soft)'],
  ['white', 'White', 'background-image:none;background-color:#ffffff'],
  ['dark', 'Dark ink', 'background-image:none;background-color:var(--ink)'],
  ['dots', 'Polka dots', 'background-image:radial-gradient(var(--soft) 18%,transparent 19%);background-size:.4in .4in;background-color:var(--bg)'],
  ['tinydots', 'Dot grid', 'background-image:radial-gradient(var(--line) 1px,transparent 1.5px);background-size:.2in .2in;background-color:var(--bg)'],
  ['gridbg', 'Grid', 'background-image:linear-gradient(var(--soft) 1px,transparent 1px),linear-gradient(90deg,var(--soft) 1px,transparent 1px);background-size:.25in .25in;background-color:var(--bg)'],
  ['lined', 'Lined paper', 'background-image:linear-gradient(transparent calc(.3in - 1px),var(--soft) calc(.3in - 1px));background-size:100% .3in;background-color:var(--bg)'],
  ['stripes', 'Stripes', 'background-image:linear-gradient(90deg,var(--soft) 50%,transparent 50%);background-size:.5in 100%;background-color:var(--bg)'],
  ['diag', 'Diagonal stripes', 'background-image:repeating-linear-gradient(45deg,var(--soft) 0 .12in,transparent .12in .24in);background-color:var(--bg)'],
  ['gingham', 'Gingham', 'background-image:linear-gradient(90deg,color-mix(in srgb,var(--soft) 70%,transparent) 50%,transparent 50%),linear-gradient(color-mix(in srgb,var(--soft) 70%,transparent) 50%,transparent 50%);background-size:.36in .36in;background-color:var(--bg)'],
  ['halfsoft', 'Half & half', 'background-image:linear-gradient(var(--soft) 50%,var(--bg) 50%)'],
  ['fade', 'Soft fade', 'background-image:linear-gradient(160deg,var(--soft),var(--bg) 70%)'],
];

export const NEUTRALS = ['#ffffff', '#faf7f2', '#f3ede4', '#e9e4dc', '#d9d4cc', '#8c8279', '#4a4540', '#1a1a1a'];
