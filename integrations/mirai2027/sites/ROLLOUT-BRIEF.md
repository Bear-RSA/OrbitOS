# Premium rollout brief (one agent per site)

You are rebuilding ONE MiraiStack concept site on the premium kit. The owner rejected the current versions as "generic, no picture overlays, not premium for R5k". Two pilots set the bar and are approved as the reference for kit usage:
- `sites/worlds/isle-of-capri-cruises/` (live: https://isle-of-capri-cruises-preview.vercel.app)
- `sites/worlds/da-beauty-palace/` (live: https://da-beauty-palace-preview.vercel.app)

Copy how they USE the kit (world.json image entries, `{{pic:x}}`, `.k-poster`, scrims, credits, motion classes, mobile hero handling). Never copy their look: your site gets its own layout, type and signature.

## Read first (in this order)
1. `sites/PREMIUM-WORKFLOW.md`, all of it, especially section 2 "The kit as built", 4 (hero variants), 5 (house numbers), 6 (motion), 7 (ban list), 10 (owner decisions).
2. `sites/WORLD-BRIEF.md`, only for the shell rules: what the shell owns (concept bar, review tab, noindex, preview forms, `.dock` base), placeholders, `data-fix` targets, `ms-` prefixed shell classes.
3. Your pack `sites/<slug>.json`: every fact you may use. The review issues' `target` values must each appear in a `data-fix="..."` attribute on the page (check.js enforces this).
4. Your current world `sites/worlds/<slug>/` (keep good content structure and verified facts, replace the design). There may be a PRODUCT.md / DIRECTION.md for it in `C:\Users\user\AppData\Local\Temp\claude\s\376445483112\scratchpad\imp-ws\<slug>\`.
5. The two pilot worlds above (site.html, world.css, world.json, world.js).

## Process
- **S1 photos:** fetch the client's live site (domain in the pack) and list every image at its largest size; measure real pixel sizes (sharp metadata). Look at them (Read the image files). Also check images already in your current world.json. Grade each: hero-grade ≥1600px wide, section-grade ≥900, detail-only below.
- **S2 per slot:** client photo if graded high enough; otherwise mood stock via `node src/site/kit/stock.js <scratch-dir> "<query>"` (Wikimedia Commons; view the numbered contact sheet, take licence/creator/page from the .json). Download the original from upload.wikimedia.org (full path, not a thumb), downscale to 2400px wide JPEG q86 with sharp, save as `sites/assets/stock/<slug>-<name>.jpg` (prefix with YOUR slug: other agents share this folder). Mood images show atmosphere, place, materials or detail only; never people, premises, products or work that could pass as the client's. Record `mood: true` and a full `credit` in world.json. Put scratch files in your own folder under `C:\Users\user\AppData\Local\Temp\claude\s\376445483112\scratchpad\roll\<slug>\`.
- **S3 direction:** write the five-line direction (product, character, world, moments, signature) and choose the hero variant from the photo (Poster default, text over the photo with a one-sided scrim; Plate if the photo is busy). Swap test: put a competitor's name on it; if nothing becomes false, revise.
- **S4 build:** set `"kit": true` and a `grade` in world.json; rewrite site.html, world.css, world.js, head.html. Use YOUR assigned fonts (below) only. Then `node src/site/build.js sites/<slug>.json`, `node src/site/shoot.js <slug> <your-scratch>\shots`, `node src/site/build.js sites/<slug>.json` again.
- **S5 QA, all must pass:**
  - `node src/site/kit/lint.js <slug>`: 0 FAIL.
  - `node src/site/check.js <slug>`: only acceptable flag is an all-caps run that quotes the client's own old site in the review evidence.
  - Image load check: `node C:\Users\user\AppData\Local\Temp\claude\s\376445483112\scratchpad\tools\imgcheck.js <slug>` and `... <slug> 390`: every image "ok", no errors.
  - On a 390×760 phone (Playwright, isMobile), call, WhatsApp (if the pack has one) and the main book/enquire action are inside the first screen and `elementFromPoint` at their centre hits them. Concept bar is ~96px tall on phones; budget for it.
  - Type over photos must be readable: look at the screenshots; if text crosses a bright or busy area, move it, recrop (`focus`), or strengthen the scrim. Give every photo section a dark (or light) `background-color` fallback matching its type.
  - Reduced motion: page complete (shoot.js phone shots use reduced motion).
  - Look test: Read the desktop fold and slice the full-page shots (`node C:\Users\user\AppData\Local\Temp\claude\s\376445483112\scratchpad\tools\slice.js <png> 2000 0.5`) and read every slice at desktop and phone. Fix what looks unfinished, empty, cramped or templated. Iterate until it looks like a site someone paid R5,000+ for.

## Hard rules
- Never invent facts: every price, hour, service, credential, name, number and claim comes from the pack (or the client's live site, verified by fetching it, and then say so in your report). If you remove a fact from the current world, verify it first; do not drop real facts the current world has.
- No banned fonts or ban-list patterns (section 7). No em dashes, no exclamation marks, no "Learn more", no hype words, no `→`, no tracked-caps eyebrows, no 01/02/03 on non-sequences, no infinite animations.
- Brand colour from the pack (`brand.primary`) as the single accent or a committed field; neutrals tinted toward it.
- Edit ONLY `sites/worlds/<slug>/*` and add files `sites/assets/stock/<slug>-*.jpg`. Do not edit `src/site/*`, the kit, shell.css, other sites, PREMIUM-WORKFLOW.md or memory. If the kit needs a change, describe it in your report instead.
- Do NOT deploy, do NOT git commit or push. Do not delete directories with rm -rf; overwrite files instead.
- Do not run scripts from downloaded repos. Run Python that reads downloaded files with `-I`.

## Lessons from batch 1 (read these)
- kit.js now switches `.k-curtain` images to eager loading ~800px before they reach the screen. Do NOT add your own curtain or lazy-load workaround. Do not put `.k-curtain` on an image that is a `.k-poster` background; use it on framed images.
- Tabs or swapped panels: never hide panels with `display:none` (their lazy images never load). Stack panels in one grid cell and hide the unpicked ones with `visibility:hidden` (which also hides them from screen readers).
- Wikimedia rate-limits (HTTP 429, or an HTML page instead of JSON) when several agents search at once. Wait 20–60 s and retry; if originals keep failing, the standard 3840px thumbnail is acceptable, downscaled to 2400px.
- White or light logo on a dark hero: the builder may darken it. `filter: brightness(0) invert(1)` on the logo in world.css is the accepted fix.
- On phones, check the H1 and any line above it against the lightest part of the photo behind them. Strengthen the localised scrim until it reads clearly; a pale facade or sky behind white type is the commonest miss.
- The credits line reads "All other photos are from <domain>" (never "the client's own"), and drops that sentence when every image is mood.
- To change the scrim angle or reach on a Poster, write the rule as `.hero.k-poster { --k-scrim-dir: ...; }` (the kit's `[data-scrim]` rule outranks a bare `.hero`). For a second "pool" of shade behind the headline, add a `.k-scrim::after` gradient in world.css.
- Forms: set `box-sizing: border-box` on inputs and selects in world.css, or long select options overflow on phones.
- A kit build takes about 2 minutes (AVIF encoding). Batch your edits before rebuilding.

## Report back (concise)
Hero variant and why; fonts used; every image with source (client URL or Commons page + licence); lint/check/imgcheck/CTA results; screenshot paths; any fact you were unsure of; any kit change you'd suggest.

## Font assignments (each site's own; do not use any other site's)
| Site | Display | Text |
|---|---|---|
| a-bassa-and-sons | Antonio | Libre Franklin |
| african-wild-travel | Sofia Sans Extra Condensed | Sofia Sans |
| bayside-hotels | Spectral | Jost |
| bike-and-bean-on-point | Young Serif | Nunito Sans |
| cardinal-properties | Schibsted Grotesk | Schibsted Grotesk |
| diakonia-council-of-churches | Libre Caslon Display | Libre Caslon Text |
| dr-levan-sagathavan-dentist | Lexend | Lexend |
| dr-nn-buthelezi | Signika | Signika |
| excellence-institute | Chakra Petch | Rubik |
| habibi-hubbly | Reem Kufi | Tajawal |
| kunene-travel-and-tours | Red Hat Display | Red Hat Text |
| lamphivi-con | Big Shoulders Display | Work Sans |
| namisile-cleaning | Familjen Grotesk | Familjen Grotesk |
| project-empower | Source Serif 4 | Source Sans 3 |
| refugee-social-services | Andika | Andika |
| saito-sewing-machines | Barlow Semi Condensed | Barlow |
| thekwini-city-college | Overpass | Overpass |
| zulu-safaris | Gloock | Hanken Grotesk |
