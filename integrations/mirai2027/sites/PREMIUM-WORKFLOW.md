# Premium website workflow (MiraiStack)

This is the process for building concept sites that are worth R5,000+ to a South African small business. It replaces the round-2 approach, which the owner rejected on 11 Dec 2026 as "generic, no picture overlays, not premium".

It is built from the 20 repos the owner chose (cloned at `C:\Users\user\design-repos\`), with one digest per repo in `_digests/`. The group syntheses it draws on are `GROUP-taste.md`, `GROUP-systems.md`, `GROUP-tools.md` and `GROUP-motion.md`. Read those before a build, not the raw repos.

---

## 1. What went wrong in round 2

- **Photos were small and secondary.** Most heroes were type-led, with the photo as a side column or absent. Premium sites in every repo lead with big photography: the hero photo is the largest thing on screen.
- **No picture overlays.** Our old rule banned type over photos. The owner wants image-led heroes. (Memory updated: `no-dark-overlay-on-hero-images.md`.)
- **Concept over craft.** Each site had a clever metaphor (tape measure, felt letterboard, flash sheet), but the finish was thin:
  - small type
  - flat sections with no visual mass
  - low-resolution photos stretched large
  - CSS imitations of materials, which impeccable calls "the single most reliable mark of machine-made design"
- **Same skeleton underneath.** Every site followed the same order: header, hero, form, list, dark band, visit, footer.

## 2. Stack decision: stay static and build a premium kit

All four group reviews reached the same verdict. Next.js, shadcn or Magic UI would not fix "generic": their defaults *are* the generic SaaS look, and they add React weight on SA mobile data. Instead:

- Keep the Node builder. Static HTML/CSS/JS on Vercel, which clients can host anywhere.
- Build **`src/site/kit/`** once (about half a day). It is a vanilla library every site draws on:
  - **Tokens:** type scale, 4px spacing scale, a palette generated from the brand colour (OKLCH steps, Astryx method), and motion tokens with spring `linear()` easings baked by the builder.
  - **Hero variants** (section 4).
  - **Image pipeline:** AVIF and WebP with `srcset` at 640/960/1440/1920, one shared photo grade per site, a progressive-blur edge, film grain only from a real texture photo, and backlight.
  - **Sections:**
    - asymmetric photo gallery (bento / mixed, never 3 equal cards)
    - inline-image headline
    - before/after slider
    - real-review rail with a pause button
    - `<dialog>` video player for the client's own video
    - credentials strip (real only)
    - service list with photo hover preview
    - visit block with a static map image
    - sticky conversion dock
  - **Motion:** CSS first, plus a self-hosted Motion mini kit (`animate`/`scroll`/`inView`, about 8 kB). GSAP only for one signature pinned story per site.
  - **Lint:** our `check.js` plus the merged ban list (section 7), run on every build.
- Revisit the stack (Astro, not Next.js) only if we start selling a CMS, bookings or e-commerce.

### The kit as built (11 Dec 2026)

Turn it on with `"kit": true` in `sites/worlds/<slug>/world.json`. The builder then copies `kit.css` (linked before `world.css`) and `kit.js`, empties the asset folder before staging, and writes `assets/CREDITS.txt`.

**world.json**
- `grade`: one shared photo grade for the site, e.g. `{ "saturation": 1.04, "contrast": 1.03 }`. Also takes `brightness`, `hue`, `lightness` and `gamma`. An image can opt out with `"grade": false`.
- Each image: `name`, `src` (URL or a project path such as `sites/assets/stock/x.jpg`), `alt`, `sizes`, and optionally `max` (default 1920), `crop`, `focus` (object-position) and `priority` (the LCP image: eager, `fetchpriority=high`).
- Mood stock also needs `"mood": true` and `credit: { what, by, licence, licenceUrl, page, via }`.
- Each image is staged as AVIF + WebP at 480/768/1080/1440/1920/2400, capped at the source width.

**Videos** (`src/site/kit/video.js`): world.json `videos: [{ name, src, start, duration, fade, width, focus, mobile: { aspect, width, x, focus }, alt, priority, mood, credit }]`. The builder cuts a seamless crossfaded loop with ffmpeg, encodes MP4 + WebM for desktop and a separate phone crop, makes AVIF/WebP posters from the loop's first frame, and caches both the download and the encodes in `sites/assets/.video-cache/` (gitignored). Put `{{video:name}}` inside a `.k-bg`.

**Placeholders in site.html**
- `{{pic:name}}` gives a `<picture>` with srcset, sizes, width/height, alt and lazy loading. Add extra attributes after the name: `{{pic:name class="x"}}`.
- `{{credits}}` gives the "Mood photography, not of <client>" line. The lint fails without it when mood images exist.

**kit.css classes**
- `.k-wrap`: content width plus gutters.
- `.k-poster`: holds `.k-bg` (the photo) and `.k-scrim`, plus the content. `data-scrim` takes `left`, `right`, `bottom`, `top` or `none`.
- Poster variables:
  - `--ink`: the scrim colour. Use a light colour for dark type on a pale sky.
  - `--scrim`: strength, 0 to 1.
  - `--k-scrim-end`: where the scrim fades out.
  - `--k-poster-h`: the hero height.
- Motion:
  - `.k-settle` (P1)
  - `[data-enter] style="--d:90"` (P2)
  - `.k-curtain` (P3): the clip goes on the img, never on the observed box. An element clipped to nothing never intersects, so it never reveals.
  - `.k-window` (P4)
  - `.k-drift` (P5)
  - `.k-wipe` (P6)
  - `.k-press` (P7)
- Easing tokens: `--k-out`, `--k-inout`, `--k-drawer`.
- Duration tokens: `--k-press`, `--k-ui`, `--k-reveal`, `--k-hero`.

**Tools**
- `node src/site/kit/lint.js <slug>` checks the section 7 ban list:
  - fonts, arrows, middle dots, em dashes, exclamation marks, hype words
  - infinite or ease-in motion
  - images without width/height or alt
  - mood-image credits, and alt text that names the client
  - hero over 180 KB at 768 px
  - tel:, wa.me and the form
- `node src/site/kit/stock.js <scratch-dir> "<query>"` searches Wikimedia Commons (keyless) for photos ≥1600 px under CC0, PD, CC BY or CC BY-SA, and writes a numbered contact sheet with a JSON file of licences.
  - Download originals from `upload.wikimedia.org/wikipedia/commons/<a>/<ab>/<File>`. Arbitrary thumbnail widths are refused.
  - Downscale to 2400 px and save to `sites/assets/stock/`.
  - Unsplash's internal search endpoint is off limits (the auto-mode classifier blocks it). Openverse works, but its thumbnails rate-limit.
- `shoot.js` now scrolls the page before full-page shots, so lazy images and reveal-once effects show.

**Detector false positives** (impeccable `detect`):
- "cramped padding" on full-bleed sections: it doesn't read `.k-wrap` gutters.
- "low contrast" on type over a photo: it sees the page background, not the photo. Give a photo section a dark `background-color` fallback, which also satisfies axe.

**Pilot results** (live, 11 Dec 2026). Both pilots:
- LCP under 0.4 s, CLS 0
- axe: 0 violations
- hero AVIF 8 to 56 KB
- call, WhatsApp and Book visible and tappable in the 390×760 first screen

The two pilots:
- **Isle of Capri** (Poster, dark type in a pale sky): the client's own whale-tail photo, with the departures board rising over its bottom edge.
- **Da Beauty Palace** (Poster, light type on dark): mood brushes, with the real team photo set into the corner.

## 3. The pipeline (seven stages, each with a gate)

### S1 Research (per client, about 30 min)
- **Client site extraction** with Playwright / agent-browser at 390, 1440 and 1920:
  - logo file, brand colours from the logo and computed CSS
  - fonts actually loaded
  - every image's `currentSrc` at its largest size, verifying real MIME type and pixel size ("a .png URL may return AVIF")
  - every fact (services, prices, hours, phones, credentials, reviews with dates)
  - record all of this in `sites/<slug>.json` with its source URL
- **Evidence of today's site** for the review tab: before screenshots, `agent-browser vitals` (LCP, CLS) and an `a11y` audit, run on the client's live site.
- **Sector research:** the top ~10 sites in that trade, plus the client's socials. Socials often hold their best photos.
- **Industry must-haves** from ui-ux-pro-max `ui-reasoning.csv`. Examples:
  - dentist, salon: before/after
  - trades: emergency contact and a plain phone number
  - legal: credentials
- **Decision maker:** who receives the proposal (standing rule).
- **Gate:** every fact has a source, and anything unknown is marked unknown.

### S2 Asset gate (stop here)
- Grade every photo:
  - **hero-grade:** ≥1600 px wide, sharp, well lit, with a calm area for type
  - **section-grade:** ≥900 px
  - **detail-only:** smaller
  - **unusable:** stock, watermarked, or AI
- Write `assets/prospects/<slug>/ASSET-REQUEST.md` saying exactly what is missing (e.g. "one wide, bright photo of the dining room; 3 plated dishes; the shopfront in daylight").
- Premium lives or dies on photography. A site cannot be premium with 800 px phone snaps, and stretching them was a main cause of "not premium".
- Per image slot, choose (owner decision 2, section 10):
  - **the client's photo**, if it is graded high enough for the slot; or
  - **mood stock or AI imagery**: atmosphere or detail only, never shown as their premises, team, food, products or work; source and licence recorded; or
  - **no photo**.
- **Gate:** the hero has a hero-grade image (the client's own, or mood imagery that does not pretend to be them), and every image has a recorded source.

### S3 Direction (per site, about 20 min, before any code)
1. **Five-line direction** (unslop):
   - Product: what they sell, to whom
   - Character: three adjectives; "clean, modern, sleek, minimal, premium" are banned
   - World: the trade's real materials, places and objects
   - Moments: the 2–3 things a visitor must feel or do
   - Signature: the one memorable thing
2. **Impeccable seed:** run PRODUCT.md and `concept-seed`, then write seven grounded worlds and build the assigned index (as in round 2).
3. **Three directions that differ on two or more non-colour axes** (layout, type, image treatment, motion). Use three or more real references per section; take structure from them, never their style (21st rules). Choose one.
4. **Hero variant** chosen from the photo, not from habit (section 4).
5. **Motion:** pick 3–5 patterns from section 6 and write down why each one exists.
6. **Swap test:** put a competitor's name on the plan. If nothing becomes false, revise.
- **Gate:** DIRECTION.md written, and the swap test passed.

### S4 Build (per site, 1–2 h)
- Build the world on the kit: shared pieces first (nav, buttons, type scale), then sections.
- Follow the copy rules (section 5). Every fact comes from the pack.
- Run `node src/site/build.js`, then `shoot.js`, then `build.js` again (as now).

### S5 QA (per site, about 30 min)

**Hard gates** (fail means fix):
- `check.js`: facts, review targets, the concept bar and noindex.
- impeccable `detect`: no anti-patterns other than the concept-bar note.
- Merged ban-list lint (section 7), including the motion tells.
- `agent-browser`:
  - `vitals`: LCP < 2.5 s and CLS ≤ 0.1 on Slow 4G
  - `a11y`: 0 serious failures
  - no console errors or 404s
- On a 390 px phone, call, WhatsApp and the form are visible in the first screen and actually clickable. A "covered by" error is a fail.
- Contrast of hero type is measured on the rendered screenshot pixels, ≥ 4.5:1, not taken from the CSS.
- Reduced motion on: the page is complete and nothing is hidden.

**Look test:**
- Read every screenshot at 390, 1440 and 1920.
- **First-viewport memory test:** what would a visitor describe an hour later? If the answer is a mood, it hasn't committed.
- **Price test:** does it look like a site someone paid R5,000+ for? Compare it side by side with the best sector reference from S1.
- `agent-browser diff url` of the live site against the concept, for the review tab and proposal.

### S6 Polish (per site, about 20 min)
- impeccable `/polish` checklist:
  - focus states
  - hover only on `(hover: hover)` devices
  - image `fetchpriority` and `srcset`
  - hero under 180 KB on mobile
  - font loading with `size-adjust`
  - interrupting each animation mid-run
- Remove one accessory (Chanel).

### S7 Ship
- `deploy.js` to the same `<slug>-preview` project; re-run S5's gates on the live URL.
- Proposal `.docx` via `to-proposal.js` + `intro-proposal.js`. Commit and push to Mirai2027.

## 4. Hero variants (the "picture overlay" answer)

Pick one by looking at the photo. Every variant keeps call, WhatsApp and the main action in the first screen.

| Variant | When | How |
|---|---|---|
| **Poster** (default) | A hero-grade photo with a calm area (sky, wall, table, water). | Full-bleed photo, 75–90svh. Type sits on the calm area over a **one-sided scrim** in the brand's darkest ink: 35–65% at the text edge, fading to 0 by about 55% of the width. Never a uniform wash. The H1, one true fact and the buttons sit on the photo. The photo settles from scale 1.06 to 1 over 2.2 s (P1). |
| **Plate** | A good photo, but busy everywhere. | Full-bleed photo, with the type on a solid brand-colour plate that overlaps the photo's bottom-left corner and bleeds into the next section. |
| **Layered** | Several good mid-size photos, none hero-grade. | 2–3 real photos overlap in offset frames, one breaking into the next section. The headline sits in its own clear zone and may carry small inline photos. |
| **Window** | One great wide photo (venues, restaurants, showrooms). | Starts as an inset rounded window and opens to full-bleed on scroll (P4). |
| **Place** | A photo with no calm area that must not be covered (food, a shopfront). | Full-bleed photo with nothing on it. The words go on the ground directly below, overlapping the photo's bottom edge by one line of the H1. |
| **Type** | No usable photo, and the owner has approved this fallback. | A typographic hero in the brand colour (the round-2 approach, done larger). |

Banned: the 95% dark blanket, centred white type on a busy frame, a split hero with the photo one side and text the other, and a centred headline over a row of cards.

## 5. Type, colour, space and copy (house numbers)

- **Type:**
  - A display face plus a text face, at most four font files, self-hosted where possible.
  - H1 56–96 px desktop and 38–48 px mobile, line height 1.0–1.08, tracking no tighter than −0.04em. Section headings 48 px+ ("under 40 px is the most common reason a page looks unfinished").
  - Body 17–19 px, 65–75ch, line height 1.55–1.7.
- **Banned faces:** Inter, Roboto, Poppins, Montserrat, Open Sans, Lato, Space Grotesk, DM Sans, Outfit, Plus Jakarta, IBM Plex, Fraunces, Playfair, Cormorant, Lora, Newsreader, Syne, Instrument. Also no font already used on another live concept.
- **Colour:**
  - Generated from the client's real brand colour (from the logo file, verified).
  - The brand colour is either the single accent or a committed field; never both.
  - Neutrals are tinted toward the brand colour. No pure black. Saturation under 80%.
  - Never cream + serif + terracotta, near-black + acid accent, or purple-blue gradients.
- **Space:**
  - 4 px base (4/8/12/16/24/32/48/64/96/128), content width about 1280–1400 px.
  - Section gaps of 96–176 px, deliberately varied.
  - Every section has mass: a 360 px+ photo, a real set, or a big statement.
- **Copy:**
  - The H1 names the category and the place.
  - The first screen carries one hard, true fact.
  - Headline ≤ 7 words where possible, about 80 words per screen.
  - Buttons are verb + object ("Book a table", "Call 031 …").
  - No hype words, no em dashes, no exclamation marks, no "Learn more".
  - Write it the way the owner would say it across the counter.

## 6. Motion system (from GROUP-motion)

- **Curves:**
  - ease-out `cubic-bezier(0.23,1,0.32,1)`
  - ease-in-out `cubic-bezier(0.77,0,0.175,1)`
  - drawer `cubic-bezier(0.32,0.72,0,1)`
  - never `ease-in` on UI
- **Durations:** press 160 ms, UI 220 ms, reveal 900 ms, hero 2.2 s.
- **Patterns** (pick 3–5):
  - P1 Hero Settle
  - P2 Editorial Entrance: the H1 leads, with varied gaps of 90 then 70 ms; everything settles in ≤ 900 ms
  - P3 Curtain Reveal (2–3 images only)
  - P4 Window Expand
  - P5 Depth Drift (one layer, native scroll timeline only)
  - P6 Before/After Wipe
  - P7 Press and Hover Craft
  - P8 Signature Line
  - P9 Menu Sheet
  - P10 Page Crossfade (View Transitions)
  - P11 Pinned Story (GSAP, desktop, one per site)
  - P12 Live Loop (the client's own video, desktop only, ≤ 1.5 MB)
  - P12b Background Loop: a looped video from the client's own trade behind the hero (owner decision 5). `{{video:name}}`, see section 2.
  - P13 Story Reel: 3–6 of the client's OWN photos cross-fade behind the hero with a slow push (people and work first: the team, the owner at work, finished jobs). Two passes while on screen, then it rests on the first photo; pause button and stories-style progress bar are added by kit.js. Markup: `<div class="k-bg k-reel" data-k-reel>{{pic:a}}{{pic:b sizes="100vw" data-pos-m="40% 30%"}}…</div>`. The first picture is the priority image. `data-pos-m` is the phone crop. Do not combine with `k-settle`.
  - P14 Phone Stage: add `k-stage` to the `.k-poster` hero. On phones the media (reel or video) fills the top ~40svh and a solid brand card overlaps it with the H1, a `.k-proof` row of 2–3 true facts (chips) and both actions. Tokens: `--k-stage-media`, `--k-stage-bg`, `--k-stage-ink`, `--k-stage-overlap`, `--k-stage-radius`.

**Phone first screen (owner request 29 Dec 2026: "the mobile view is not converting; make it visually engaging, add video or motion"):** every site, on a 390×760 phone:
  1. **Motion in the hero:** a P12b background video of the trade where a clean, licensed clip exists (Commons is keyless; no faces or brands mid-frame), otherwise a P13 reel of the client's own photos. Never a still photo alone.
  2. **Type on a solid card, never over a busy photo** (P14). H1 38–46 px, at most two lines of supporting text, or drop the supporting paragraph on phones and let the proof chips carry it.
  3. **Proof before the button:** 2–3 `.k-proof` chips of verifiable facts (years trading, qualifications, branches, a real Google rating with its count). Invented numbers stay banned.
  4. **Both actions inside the first screen:** primary (book, quote, appointment) full width, then Call and WhatsApp (when the pack has one). The dock carries them once the hero scrolls away.
  5. Check with qa.js plus frames over time (`node <scratchpad>/mobile/frames.js <slug> <outdir>` writes a 4-frame contact sheet at 0.6 s, 4.2 s, 7 s and 12.5 s) to prove the motion runs on a phone.
- **Personality by sector:**
  - legal, medical, finance: crisp and still, no overshoot
  - food, beauty, venues: softer, 400–600 ms
  - trades: direct and functional
- **Budget:** motion JS ≤ 8 kB (55 kB with GSAP), total JS ≤ 60 kB, hero image ≤ 180 KB on mobile, LCP ≤ 2.5 s, honour Save-Data.
- **Background video budget:** desktop file ≤ 2.5 MB, phone file ≤ 1 MB (a separate small crop), 8–12 s loops. The poster is the LCP image; the video loads after the page, plays only while on screen, has a pause button, and never loads under reduced motion, Save-Data or 2G/3G.
- **Reduced motion** is "gentler, not zero": keep short fades and drop movement.

## 7. Merged ban list (lint and look test)

**Layout:**
- hero + three icon cards + CTA
- identical rounded cards with soft shadow
- cards inside cards
- 3-equal-column rows
- a generic stats band
- an email sign-up as the last section
- the split hero
- a centred headline over cards

**Type and chrome:**
- tracked-caps eyebrows
- one italic or coloured word in a headline
- `A · B · C` meta strings
- `→` on buttons
- 01/02/03 on non-sequences
- emoji icons
- gradient text
- glass as decoration
- CSS-faked materials (paper, bevels, grain)

**Colour:** purple-blue gradients, glows and blobs; cream + serif + terracotta; near-black + neon.

**Motion:**
- fade-up on every section
- a uniform stagger
- one duration for everything
- overshoot on content
- hover-lift on every card
- ambient loops
- typewriter headlines
- count-ups
- filler marquees
- scroll-jacking
- content that re-hides
- preloaders
- infinite Ken Burns
- (a P12b background video is not an "ambient loop": it shows the trade itself, is pausable and stays within budget)
- (a P13 reel is not "infinite Ken Burns": the client's own photos, two passes, then it rests; pausable)

**Honesty:** invented hours, prices, reviews, stats, staff or credentials; AI or stock imagery passed off as the client's premises, team, food or work.

## 8. Tools

Install after the owner's go-ahead:

- **agent-browser** (free, Apache-2.0): `npm i -g agent-browser && agent-browser install`. Used for vitals, a11y, CTA click checks and live-vs-concept diffs.
- **Skills to copy into `.claude/skills/`**, after reading each in full, since they are third-party prompt files:
  - `hallmark` (craft, imagery, anatomy)
  - `unslop`
  - `emilkowalski` (animation rules and review)
  - `gsap` (ScrollTrigger, SplitText)
  - impeccable's skill (already used through its CLI)
  - `frontend-design` is already installed
- **Optional, needs a key the owner supplies:** Firecrawl (`FIRECRAWL_API_KEY`) for brand extraction. Try its free keyless tier on 2–3 prospects before paying.
- **Skip:**
  - 21st Magic MCP: paid and generic by nature
  - Figma MCP: only if a client sends Figma
  - the AI website cloner's 1:1 copying: it would reproduce the dated design we sell against. Its inspection checklist is in S1.
  - OpenMotion: a cloud account or a 400 MB local stack
  - Hairline: an accent only, for a few trades (repairs, DStv/fibre, security)

## 9. Rollout

1. **Build the kit** (about half a day), then **pilot two sites** end to end with the best photography we have. Candidates: Da Beauty Palace (many real salon photos) and Isle of Capri (boats and whales).
2. The owner reviews the two pilots against the "R5k" bar before any rollout.
3. Roll out to the other 18 in batches of 4–5 with agents, each briefed with this file. I review every screenshot.
4. Redeploy to the same URLs; the proposals already link there.

## 10. Owner decisions (11 Dec 2026)

1. **Default hero: text over the photo** (Poster; Plate when the photo is busy). The other variants are fallbacks chosen by the photo.
2. **Weak client photos:**
   - Licensed stock and AI-generated images are allowed **for mood only**: atmosphere, detail and texture (the sea, hands, fabric, light).
   - They are never presented as the client's premises, staff, food, products or work. Captions and alt text never claim them as the client's.
   - Stock comes from licences that allow commercial use (Unsplash, Pexels, Wikimedia with credit). Record source and licence per image in `world.json`.
   - The S2 asset gate no longer stops for the owner's images. It decides per slot: client photo, mood stock/AI, or no photo.
3. **Installs approved:** agent-browser (global npm) plus the five skills copied into `.claude/skills/` after review.
4. **Pilot:** Da Beauty Palace and Isle of Capri Cruises.

5. **Background videos (13 Dec 2026):** hero backgrounds are looped videos from the client's own field, e.g. a needle stitching for a sewing-machine shop. Rules:
   - Mood footage only, like mood photos: never shown as the client's premises, staff, products or work; no visible competitor brands; no identifiable faces.
   - Licence must allow commercial use: Pexels, Pixabay, Coverr, or Wikimedia Commons (CC0 / CC BY / CC BY-SA, credited). **Not** Mixkit "Restricted" clips (most of its sewing footage), which exclude marketing a business.
   - Record `mood: true` and a full `credit` per video in world.json; the credits line then reads "Mood video and photography, not of <client>".
   - Prefer 1080p+ sources: 720p looks soft full-bleed on desktop.
   - Pilot: Saito Sewing Machines (Commons, CC BY 3.0, 720p).

### Original questions

1. **"Picture overlays":** text over the photo (Poster/Plate), or photos layered over photos and sections (Layered)? Section 4 supports both. Which should be the default?
2. **Photography when the client's own photos are weak:**
   - (a) the owner supplies better images per client;
   - (b) licensed stock for atmosphere and detail only, never presented as the client's premises, team or work;
   - (c) AI-generated atmosphere images with the same limit;
   - (d) a typographic hero.

   Our standing rule forbids passing anything off as the client's own.
3. **Installs:** agent-browser (global npm) and copying the five skills into `.claude/skills/`.
4. **Pilot pair:** Da Beauty Palace and Isle of Capri, or another two.
