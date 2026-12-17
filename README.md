# Etsy Research Hub

An Etsy research website: keyword research, keyword ideas, competitor listing & shop analysis, SEO grading, profit calculator and a seasonal calendar. Live data comes from the **official Etsy Open API v3**, so it works on Railway without scraping or getting blocked.

## Features

| Tool | What it does | Needs Etsy key |
|---|---|---|
| **Listing Builder** | Reads **live Etsy search data** for your keyword (competition, demand, price sweet spot, most-used tags & title phrases, fastest-growing listings) and writes a unique listing — 3 titles, 13 tags, description, materials, photo alt text — with the built-in writer or the optional AI writer. Every listing is policy-checked (score, auto-fix) and compared with your saved listings for uniqueness. **Bulk mode** writes many products in one run (≈2 Etsy calls each) with CSV export | For live data (works without, from your details only) |
| **Policy Checker** | Paste any listing: title/tag limits, trademarks, medical claims, off-Etsy contact info, "vintage"/"handmade" claims, AI disclosure — with auto-fix | No |
| **Keyword Research** | **eRank-style keyword metrics** (estimated average monthly searches with a range, average clicks, average CTR, keyword difficulty / KD with grade, long-tail score, 12-month search-interest trend with peak month and "list by" date), total active listings (competition), opportunity / demand / competition scores, price distribution and "sweet spot", top competitor tags, title words and 2–3-word phrases, listing age, top shops, categories, materials, a full listings table with CSV export. Filters: price, category, shop location, sort, 100–300 listings | Yes |
| **Keyword Ideas** | Long-tail ideas from Google autocomplete, "etsy …" searches, and Amazon autocomplete. Modes: basic, Etsy buyer modifiers, A–Z, and intent words. One click fills in estimated monthly searches, clicks, CTR, competition, KD and trend for each keyword (1 Etsy call each) | Only for the metrics check |
| **Compare Keywords** | Up to 5 keywords side by side — estimated searches, clicks, CTR, KD, long-tail score and trend plus competition, prices and tags — with the best value in each row highlighted | Yes |
| **Listing Analyzer** | Any listing's tags, views, favorites, favorite rate, reviews per month, SEO audit, and a **rank checker** that finds where the listing ranks for each of its tags | Yes |
| **Shop Analyzer** | Sales, sales per day, estimated revenue, rating, best sellers inferred from recent reviews, review momentum, tags and prices used across the shop | Yes |
| **Title & Tag Grader** | Live SEO score for title, 13 tags and description. "Get tag ideas" pulls tags from top competitors | Only for tag ideas |
| **Profit Calculator** | Etsy listing, transaction, processing, offsite ads, regulatory and conversion fees; profit, margin, break-even price and the price needed for a target margin | No |
| **Seasonal Calendar** | Upcoming shopping events with All / Digital / Handmade views: "list by" dates, and for handmade the making time and last safe order date | No |
| **My Shop** | Connect your own shop by name (public data, no Etsy login): health score with fixes, listings to fix, your strongest niche checked against the live market | Yes |
| **Sialkot view** | In Winner Finder and on the Handmade / Digital research pages: what is left per sale after Etsy fees and shipping from Pakistan (your own courier rates), plus how many Pakistani shops already sell in the niche and what they charge | Yes |
| **Winner Finder** | Scans built-in Sialkot / handmade / digital / seasonal ideas (or your own list) in one click and ranks them by a "win score" for a new shop, with estimated monthly searches and KD per idea; drills into easier long-tail sub-niches | Yes |
| **AI Product Maker** | Seller's idea → AI drafts the words of a printable → seller edits → print-ready PDF, with Etsy AI-policy guard rails (banned types refused, edit meter, disclosure text, creation record) | No (AI key optional — a copy-prompt mode works with any AI chat) |
| **Design Studio** | 66 printable templates (incl. Etsy bestsellers: savings challenges, word searches, shower games, tracing worksheets, wall art in all frame sizes, finance / reading / travel / baby trackers, planner stickers, year calendars, classroom cards) with a Canva-style editor: element library (original graphics, frames, dividers), text styles, uploads, page backgrounds, pages & layers panels, drag / resize / rotate with snap guides, keyboard shortcuts, 23 looks, 32 open-license fonts, page decorations. Export print-ready PDF or 300 DPI PNG/JPG. Optional **Claude assistant** drafts the words of the text fields from the seller's own direction (Etsy-banned content and fact-based templates refused; disclosure tracked). **Research autopilot:** one click ranks all templates by live Etsy data + season ("Deep scan" also finds the best narrower niche inside each template — about 7 Etsy calls per template, saved in the browser); every template gets an automatic research card (verdict, price to charge, season, how to sell, easier niches checked for real digital demand) and **Write my listing automatically** fills and runs the Listing Builder | Research: yes. Claude assistant: `ANTHROPIC_API_KEY`, or the free copy-prompt mode with claude.ai |
| **Listing Video Maker** | Drop your own product photos in and get a captioned listing video. Each photo is measured in the browser (sharpness, exposure, contrast, background, resolution, where the product sits in the frame) with a quality score and fix-it notes; the shot type is guessed (studio / close-up / in use / making it / packaging) and captions are written around quality, how the piece is made, or gift use. **Photo set match** scores how well the whole set agrees on colour, white balance, exposure, contrast and crop, then corrects every photo to one reference. **Etsy policy gate** runs the AI Image Checker on each photo and the shop's policy rules on every on-screen line — captions, title and spec cards, and the shop and price chips burned into every frame — and refuses to record while anything there would break Etsy's rules: a handmade or "real photo" claim over an AI image, a missing AI disclosure, an unconfirmed mockup, a trademark, contact details, or a running time outside Etsy's 5–15s window. Captions are written to fit the item type, so a digital or print-on-demand listing is never given hand-made wording. Discount, delivery-time and price claims are warned about rather than blocked, because only the seller knows whether they are true. Ken Burns move, crossfades, title card, disclosure card, spec card, shop and price chips, three looks, square / vertical / wide, length checked against Etsy's 5–15s rule | No |
| **AI Image Checker** | Drop an image to estimate how likely it is AI-generated: EXIF, generator tags, Content Credentials plus pixel forensics (sensor noise, demosaicing, compression, upsampling) — all in the browser | No |
| **Digital + Handmade Shop** | Guide to selling both from one Etsy shop | No |
| **Saved Keywords** | Your shortlist with estimated monthly searches, CTR and KD, notes, refresh and CSV export (saved in the browser) | Only for refresh |

> Etsy does not publish search volume, clicks, click-through rate or per-listing sales. Average searches / clicks / CTR, demand, opportunity and difficulty are **estimates** built from what Etsy does publish (listing counts, views, favorites, listing age, titles and tags) — see [How the eRank-style numbers are worked out](#how-the-erank-style-numbers-are-worked-out). Best sellers are inferred from recent reviews.

## How the eRank-style numbers are worked out

eRank licenses Etsy search data; the Etsy Open API does not expose it. So `src/erank.js` models it from public data, and every constant it uses sits in one `CAL` object at the top of that file.

| Metric | How it is produced |
|---|---|
| **Avg searches / month** | A **supply anchor** — sellers pile into what sells, so monthly searches scale sub-linearly with the number of active listings competing for the phrase (`0.4 x listings^0.82`) — multiplied by an **engagement correction**: how much traffic the top 48 listings actually get (views/day and favorites/day), taken as an *interquartile mean* so one 3-million-view outlier or a page of dead listings cannot move the number. The correction is bounded (0.5x-2.2x), because Etsy's view counts are sparse and the API's ordering is not the website's ranking. Shown rounded to 2 significant figures with a low-high range. |
| **Avg clicks / month** | Searches x CTR — the clicks the whole search sends to listings each month, shared by every listing that ranks. |
| **Avg CTR** | Modelled: 30% for a one-word query, +8 points per extra word (specific phrases are shopped, one word is browsed), adjusted by the median favorites-per-view of the top listings. |
| **Keyword difficulty (KD)** | 35% number of competing listings, 25% strength (favorites) of the top listings, 20% how many already target the exact phrase in their titles and tags, 20% size of the shops ranking. On the cheap one-call paths the shop term is unavailable, so the other three weights are rescaled and the same keyword scores the same KD everywhere. Grades A-F. |
| **Search trend (12 months)** | Etsy's own Q4 shopping curve, blended 25/75 with a seasonal curve when the keyword matches one of 17 themes (Christmas, Halloween, Valentine's, Mother's/Father's Day, Easter, wedding, graduation, back to school, summer, winter...), then tilted up or down by how many young listings already rank. Direction compares the 3 months ahead with the 3 months just gone, so a season reads as *rising* before its peak and *falling* after it. |
| **Long-tail score** | 40% specificity (word count), 35% room to rank, 25% whether the volume sits near the sweet spot of ~1,200 searches/month. |
| **Confidence** | `high` when a full page of listings reported traffic, `low` when the engagement correction had to be clamped — i.e. the figure is resting on listing counts alone. |

Use these to rank keywords **against each other**. They are modelled comparisons, not measured counts, and the UI labels them that way.

## Sales signals (Keyword, Digital and Handmade research)

Below the keyword metrics, every research page checks the top 24 listings (48 on request) for real order activity. Each Etsy review is left by a buyer after an order, so review dates show **when** a listing sold. `src/sales.js` merges each listing's own reviews with its shop's newest 100 reviews (Etsy's per-listing endpoint often comes back empty), then reports:

| Signal | How |
|---|---|
| **Sales status** | *Selling now* (review in the last 30 days), *Sold recently* (30–90 days), *Sold before* (older only), *No sales yet*, or *Not visible* — a very busy shop whose 100-review feed covers under 90 days, so the listing's own orders can't be read (left out of the percentages). |
| **Est. sales / month & total** | Reviews ÷ review rate (`SALES_REVIEW_RATE`, default 0.10 ≈ 1 in 10 buyers reviews). Monthly = half last-30-day pace + half 90-day pace. |
| **Trend** | Reviews in the last 90 days vs the 90 before: Rising / Steady / Slowing, or New for listings under 6 months that already sell. |
| **Future sales chance** (per listing, 0–100) | 40% sales pace, 25% how recent the last sale is, 25% favorites & views per day, 10% trend. *Not visible* listings use engagement + the shop's sales pace. |
| **Niche sales chance** (0–100) | 40% share of listings selling now, 30% share of listings under 6 months old that sold in the last 3 months, 30% niche trend. Plus a 12-month estimated-sales chart for seasonality. |

Costs one review call per listing plus one per shop (cached like everything else) — about 30–50 calls per research, loaded after the main results.

---

## 1) Get an Etsy API key (free)

1. Log in to Etsy, then open **https://www.etsy.com/developers/register** and create an app.
2. Open **https://www.etsy.com/developers/your-apps** and copy the **Keystring** and the **Shared secret**.

## 2) Run locally

```bash
npm install
cp .env.example .env        # on Windows: copy .env.example .env
# paste ETSY_API_KEY and ETSY_SHARED_SECRET into .env
npm start
```

Then open http://localhost:3000.

## 3) Deploy on Railway

**Option A: from GitHub (easiest)**
1. Push this folder to a GitHub repository. `.env` and `node_modules` are already git-ignored.
2. In Railway, choose **New Project → Deploy from GitHub repo** and select the repository.
3. In the service, open **Variables** and add:
   - `ETSY_API_KEY` = your keystring
   - `ETSY_SHARED_SECRET` = your shared secret
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD` = your admin login
   - `SESSION_SECRET` = any long random text (keeps people logged in across redeploys)
4. Accounts are saved in a file, and Railway's disk is wiped on every deploy. Add a **Volume** to the service (mount path e.g. `/data`) and set `DATA_DIR=/data` so users are not lost.
5. Open **Settings → Networking → Generate Domain** to get a public URL.

**Option B: Railway CLI**
```bash
npm i -g @railway/cli
railway login
railway init
railway up
railway variables --set "ETSY_API_KEY=xxx" --set "ETSY_SHARED_SECRET=yyy"
railway domain
```

Railway detects Node automatically. `railway.json` sets the start command and a `/healthz` health check. The app listens on Railway's `PORT`.

## Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `ETSY_API_KEY` | yes | — | Etsy app keystring. `keystring:secret` in one value also works |
| `ETSY_SHARED_SECRET` | yes | — | Etsy app shared secret. Etsy requires the `keystring:shared_secret` format, which the app builds for you |
| `ADMIN_USERNAME` | no | `admin` | Admin login name |
| `ADMIN_PASSWORD` | yes | random | Admin password. If unset, a temporary one is printed in the server log on each start |
| `SESSION_SECRET` | yes | random | Signs login cookies. If unset, everyone is logged out whenever the server restarts |
| `DATA_DIR` | no | `./data` | Where `users.json` (accounts, scrypt-hashed passwords) is stored. Point it at a Railway volume |
| `ETSY_QPS` | no | `4` | Max Etsy requests per second |
| `SALES_REVIEW_RATE` | no | `0.1` | Share of orders assumed to get a review, used to turn reviews into estimated sales |
| `CACHE_TTL_MINUTES` | no | `60` | Etsy responses are cached in memory to save your daily quota. Capped at 360 (Etsy API terms: listing data ≤ 6 hours old) |
| `GEMINI_API_KEY` | no | — | **Free** AI writer for the Listing Builder (Google AI Studio key, no card). Free tier has daily limits; Google may use free-tier prompts to improve its products |
| `GEMINI_MODEL` | no | `gemini-3.8-flash` | Gemini model; falls back to `gemini-2.5-flash` if unavailable or rate-limited |
| `ANTHROPIC_API_KEY` | no | — | Paid alternative AI writer (Claude) — also powers the Design Studio's Claude assistant and the AI Product Maker. If both keys are set Gemini is used, unless `AI_PROVIDER=anthropic`. With no key the built-in writer is used (and the studio offers copy-prompt mode for claude.ai) |
| `CLAUDE_MODEL` | no | `claude-opus-5-5` | Model for the AI writer |

## Listing Builder — how it keeps your Etsy shop safe

- Uses only Etsy's **official Open API v3**, read-only (active listing search + listing images). No scraping, no shop login (OAuth), so it can't post, edit or delete anything — you paste the listing into Etsy yourself.
- Throttled (`ETSY_QPS`) and cached for at most 6 hours, and shows Etsy's required "not endorsed or certified by Etsy" notice.
- Nothing is copied from other sellers: the generator and the AI only use **aggregate** keyword statistics (tag/phrase frequencies, price range, competition). Trademarked or risky market terms are filtered out before the AI sees them.
- Market tags are added automatically only when every word matches your own product details; other popular tags are shown as suggestions for you to choose.
- Every listing is checked against Etsy's rules: 140-char titles, max 3 ALL-CAPS words, banned characters, 13 tags × 20 chars, trademarks/characters/celebrities, "inspired by/dupe/replica", medical claims, emails/links/WhatsApp, unverifiable claims, "vintage" (20+ years) and "handmade" claims, AI disclosure — plus a near-duplicate warning against your saved listings.

## Accounts

Every page needs a login. Visitors see the **Log in / Sign up** screen at `/login`.
- The **admin** logs in with `ADMIN_USERNAME` / `ADMIN_PASSWORD` and gets two extra pages: **Users** and **API Setup**.
- On **Users** the admin can approve, disable, delete or reset the password of any account, add users, and choose who may sign up: *Open* (default), *Approval* (new accounts wait for the admin) or *Closed*.
- Everyone, including the admin, can change their own password under **My Account**. The admin's new password is saved in `users.json` and keeps working after restarts.
- **Forgot the admin password?** Change `ADMIN_PASSWORD` in Railway Variables (or `.env`) and restart. The new value becomes the admin password.
- Passwords are hashed with scrypt, sessions are signed HttpOnly cookies (30 days), and repeated wrong passwords lock that login for 15 minutes.

## API usage

Etsy apps have a daily request limit, shown on the **API Setup** page.
- Keyword analysis costs about 2 calls per 100 listings.
- A keyword metrics / competition check (Keyword Ideas, Saved Keywords) costs 1 call.
- A shop analysis costs about 4 calls.
- A rank check costs 1–3 calls per keyword.

Repeat searches within the cache window are free.

## Project structure

```
server.js            Express server + REST API (/api/*)
src/etsy.js          Etsy API client (auth, rate limit, retries, cache, usage tracking)
src/analyze.js       Statistics: prices, tags, n-grams, shops, scores, SEO difficulty, reviews
src/erank.js         eRank-style estimates: avg searches, clicks, CTR, KD, 12-month trend, long-tail score
src/suggest.js       Keyword ideas (Google / "etsy …" / Amazon autocomplete)
src/auth.js          Login, sign up, sessions and admin user management
src/fx.js            Currency conversion to USD (open.er-api.com, cached 12h)
src/listing-ai.js    Optional Claude writer for the Listing Builder (aggregate market data only)
public/js/builder/   Etsy policy rules & checker, listing generator, shared builder helpers
public/js/video-maker.js  Photo analysis, caption script, canvas renderer and MediaRecorder encoding
public/js/photo-set.js    Set consistency report and colour / exposure matching across photos
public/js/listing-guard.js  Etsy policy gate for the video: AI disclosure and claim checks
public/js/ai-detect.js    In-browser AI-image forensics (metadata + pixel statistics)
public/              Front-end (vanilla JS single-page app, no build step)
```

---

### Roman Urdu mein short guide

1. Etsy developer account se **Keystring** aur **Shared secret** lein (upar step 1).
2. Code GitHub pe push karein, phir Railway pe "Deploy from GitHub repo" karein.
3. Railway → Variables mein `ETSY_API_KEY` aur `ETSY_SHARED_SECRET` daalein. Login ke liye `ADMIN_USERNAME`, `ADMIN_PASSWORD` aur `SESSION_SECRET` bhi daalein. Users save rakhne ke liye Railway pe Volume lagayen (`/data`) aur `DATA_DIR=/data` set karein.
4. Settings → Networking → Generate Domain. Aapki website live ho jayegi.
5. Admin se login karein. Doosre log **Sign up** se account bana sakte hain; admin **Users** page se unhein approve / disable / delete kar sakta hai.
6. Website khol kar **API Setup → Test connection** dabayen. "Connected" aaye to sab tools use karein.

**Listing Builder (listing banane ka tool):**

1. Sidebar mein **Create → Listing Builder** kholein.
2. **One listing:** product ki details likhein → **Research Etsy & write listing**. Tool live Etsy data (top tags, title phrases, prices, favorites) dekh kar 3 titles, 13 tags aur description bana deta hai.
3. **Bulk:** ek line mein ek product likhein (`product | search keyword | keywords | ...`) → **Research & write all**. Sab listings ek saath ban jayengi; **Save all** ya **Export CSV**.
4. Score 100 ke qareeb ho; red/yellow items ho to **Auto-fix**. Phir **Copy** kar ke Etsy mein khud paste karein.
5. **Free AI writer:** aistudio.google.com/apikey se Google account se free key banayein aur `.env` mein `GEMINI_API_KEY=...` daal kar server restart karein (optional). Tool aap ki shop mein login nahi karta aur kuch post nahi karta — is liye account safe hai.

**Listing Video Maker (apni images se video):**

1. Sidebar mein **Create → Listing Video Maker** kholein.
2. Apne product ki 3–8 photos drag kar ke drop karein. Har photo browser mein hi check hoti hai — sharpness, roshni, contrast, background aur resolution — aur **Photo quality %** ke saath batata hai kis photo ko theek karna chahiye.
3. **Product** box mein naam, material, "Made in", shop name aur price likhein. Spec card ke teen points (size, material, shipping) bhi likh sakte hain.
4. Har scene ka **Shot type** (studio / close-up / banate hue / use mein / packing) select karein — caption usi hisaab se likha jata hai. **Caption angle** se tay karein ke video quality dikhaye, banane ka tareeqa (production) dikhaye, ya gift wala angle le. Caption khud bhi edit kar sakte hain, ya **Rewrite captions** dabayen.
5. **Format** chunein (Square = Etsy listing video, Vertical = Reels/TikTok/Pinterest), phir **Preview** dekh kar **Build video** dabayen. Recording asli waqt mein hoti hai, is liye tab saamne rakhein.
6. Etsy sirf **5–15 second** ka video leta hai — page khud length check kar ke batata hai. Download MP4 aaye to seedha Etsy pe upload karein; agar browser WebM deta hai to pehle CapCut/VLC se MP4 bana lein (Instagram/TikTok/Pinterest WebM bhi le lete hain).
7. Koi photo upload nahi hoti aur koi API call nahi hoti — sab kuch aap ke browser mein hota hai.

**Photo set match (sab images ka color/quality barabar karna):**

1. Jab 2 ya zyada photos ho, **Photo set match** card khul jata hai: poore set ka **consistency %** aur har photo ke liye exposure, white balance, saturation aur contrast ka farq dikhta hai.
2. Reference chunein — "set median" (sab se safe) ya koi ek photo (**Use as reference** button).
3. **Match all photos** dabayen: white balance, exposure (gamma se, is liye highlights nahi jalte), contrast aur saturation sab photos par barabar ho jata hai. Aap ki asli files waise hi rehti hain; **Undo match** se wapas aa jata hai.
4. **Download matched photos** se theek ki hui JPEG files mil jati hain — wahi Etsy pe listing images ke taur pe bhi lagayen taake poora strip ek shoot jaisa lage.
5. Agar sizes mukhtalif hain to page batata hai — sab 2000×2000 pe export karna behtar hai.

**Etsy policy gate (AI aur galat claims se bachao):**

1. Har photo pe wahi AI check chalta hai jo **AI Image Checker** mein hai, aur scene pe badge lagta hai (Likely AI / Leaning AI / Unclear / Camera-like).
2. Agar koi photo AI-generated nikle to: captions apne aap "handmade/by hand" wali lines chhod kar honest lines pe chali jati hain, aur **AI disclosure card** on ho jata hai.
3. **Etsy policy check** card har on-screen line check karta hai — title card, captions, spec card, closing line **aur dono chips (shop name + price)**, kyunke chips har frame pe hote hain. Jo cheezein pakdi jati hain: handmade claims, "real photo / unedited / no AI" claims, trademark names, medical claims, email/link/phone/social handle, resale aur dropship/factory wording, "vintage", superlatives ("best seller", "#1"), discount/urgency wording ("free shipping", "today only", "sale"), delivery promises, aur video mein likha hua price.
4. **Item type** ke mutabiq captions khud safe rehti hain: digital aur print-on-demand pe "handmade / by hand" wali lines likhi hi nahi jatin, supply/resold pe "maine banaya" wali nahi.
5. **Length gate:** "This is for an Etsy listing" tick ho (default on) to 5–15 second se bahar video **build nahi hoti**. Instagram/TikTok ke liye tick hata dein, pabandi hat jati hai.
6. **AI photos pe do cheezein lazmi hain:** disclosure card, aur ek confirmation ke ye photos wahi item dikhate hain jo buyer ko milega (Etsy ka misleading-mockup rule). Nayi photo add karne pe confirmation dobara maangi jati hai.
7. Jab tak koi **error** hai, **Build video** band rehta hai. Har error ke saath ek button hota hai jo wo lafz nikaal deta hai, disclosure laga deta hai, ya confirmation le leta hai. Warnings build rokti nahi — wo faisla aap ka hai (misal: "free shipping" tab theek hai jab waqai offer chal raha ho).
8. **Yaad rahe:** disclosure sirf video mein kaafi nahi — wahi line listing description aur Etsy ke "how it's made" fields mein bhi likhni hai.
9. Is tool mein AI image ko "insaani" dikhane wala (fake grain/noise) option **nahi** hai. Color/exposure match karna normal editing hai, lekin detector ko dhoka dene wala kaam Etsy ki deception policy ke khilaf hai aur usi se shop band hoti hai. Etsy AI ko mana nahi karta — chhupane ko mana karta hai.
