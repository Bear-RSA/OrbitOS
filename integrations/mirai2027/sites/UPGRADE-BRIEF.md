# Upgrade brief: video heroes and a higher finish (13 Dec 2026)

The owner wants every concept site upgraded, "not just videos: an updated version, high websites". Each site keeps its verified facts and its own identity, gets a looped background video from its own trade (where allowed, below), and is pushed from "R5,000" to a finish that would not look out of place next to the best site in its sector.

**Reference pilot (approved direction):** `sites/worlds/saito-sewing-machines/` (hero `{{video:stitch}}` inside `.k-bg`, video entry in `world.json`). Copy how it uses the video kit, never its look.

## Read first
1. `sites/PREMIUM-WORKFLOW.md` in full. Sections 2 (kit, including **Videos**), 4 (hero variants), 5 (house numbers), 6 (motion), 7 (ban list), 10 (owner decisions 1-5) are binding.
2. `sites/WORLD-BRIEF.md` for the shell rules only (concept bar, review tab, noindex, preview forms, `data-fix` targets). Its paths to old repos are stale: ignore them.
3. Your pack `sites/<slug>.json` (every fact you may use) and your current world `sites/worlds/<slug>/`.
4. `src/site/kit/video.js` header comment (all video options).

## Video hero (P12b)
- Search: `node src/site/kit/stockvideo.js <your-scratch>/<slug> "<query>" --min 1080` (Pixabay key is in `.env`; Commons is keyless). Read `sheet.jpg`. Try 2-4 queries.
- Download the 2-3 best candidates (`curl -sL -o` the `file` URL into your scratch folder), make a frame sheet (`ffmpeg -i c.mp4 -vf "fps=8/<dur>,scale=480:-2,tile=4x2" -frames:v 1 s.jpg`) and Read it.
- **Reject** any clip with: identifiable faces; hands filling the frame; visible brand names or logos (machines, vehicles, packaging, signage); text; people who could pass as the client's staff, patients, students or beneficiaries; anything that could pass as the client's own premises, food, products or work.
- Pick a clean 8-10 s stretch. Copy the chosen source into the cache so the builder does not download it again: `sites/assets/.video-cache/src-<sha1(url).slice(0,16)><ext>` (sha1 of the exact `src` URL you put in world.json).
- `world.json` `videos` entry with `mood: true` and a full `credit` (`by`, `licence: "Pixabay Content License"`, `licenceUrl: "https://pixabay.com/service/license-summary/"`, `page`, `via: "Pixabay"`; or the Commons licence). Alt text describes the footage and never names the client.
- Frame it: the subject must sit where the copy leaves the photo open, on desktop and on the phone crop. Use `focus`, `mobile.x`/`mobile.focus`, and `flip: true` if mirroring helps (only when nothing readable is in frame).
- Budgets are linted: desktop ≤ 2.5 MB, phone ≤ 1 MB. Busy texture (water, foliage, fabric): `fps: 25`, `crf: 30-32`, `width: 1600`.
- Put `{{video:name}}` inside the hero's `.k-bg` (Poster/Plate heroes). The poster replaces the hero photo as the LCP image (`priority: true`); remove the old hero image entry if it is no longer used.
- A second, smaller video lower on the page is allowed only if it earns its place (e.g. a closing band) and stays in budget.

### Sector rules (owner-approved defaults)
| Sites | Video |
|---|---|
| Medical (dr-levan-sagathavan-dentist, dr-nn-buthelezi) | Calm and still in feel: slow light, water, plants, a quiet clinic-like texture. No procedures, instruments in use, patients or staff. If nothing calm and honest exists, keep the photo hero. |
| NGOs (project-empower, refugee-social-services, diakonia-council-of-churches) | Abstract or place only: Durban city, sea, light, hands at work without faces. Never people who could read as their beneficiaries or staff. |
| habibi-hubbly | **No smoke, hookah use or tobacco footage** (South African tobacco advertising rules). Use no video unless an honest non-tobacco mood clip clearly fits; a still hero is fine. |
| All others | Footage of their trade: water and boats, bushveld wildlife, espresso, salon brushes/blow-dryer (no faces), sparks and fasteners, construction pour/crane, pressure-washing, city offices/skyline, students' hands writing. |

## "Higher" finish: what must improve beyond the video
For each site, after the video, raise the whole page. Look at it first (S5 screenshots) and fix what reads as template. At minimum:
1. **One new signature interaction** from the design references, rebuilt in vanilla JS/CSS inside the kit's budget (motion JS ≤ 8 kB). Reference implementations to read (React/TSX: port the idea, never add React):
   - `design-refs/motion-primitives/components/core/`: `image-comparison.tsx` (before/after), `morphing-dialog.tsx` (photo or service opens into a detail sheet), `transition-panel.tsx` (tabbed services without hidden lazy images), `magnetic.tsx` (CTA pull, desktop pointer only), `progressive-blur.tsx`, `disclosure.tsx`.
   - `design-refs/magicui/apps/www/registry/magicui/`: `lens.tsx` (product zoom: hardware, machines), `bento-grid.tsx` (asymmetric only, never equal cards), `hero-video-dialog.tsx` (only for the client's own video), `blur-fade.tsx` (use once, not on every section), `dock.tsx`.
   - `design-refs/react-bits/src/content/Animations/ScrollExpand`, `GradualBlur`.
   - `design-refs/liquid-glass/`: frosted glass only where it does a job (the conversion dock or nav over moving video), never as decoration.
   - `design-refs/awesome-design-md/design-md/<brand>/DESIGN.md`: pick one brand whose discipline fits the sector as a craft bar (rhythm, type scale, colour roles). Never copy its look, fonts or colours.
   - The installed `ui-ux-pro-max` skill (`~/.claude/skills/ui-ux-pro-max`, `data/ui-reasoning.csv`) for the sector's must-haves.
   **Banned from these repos:** aurora/beams/particles/meteors/glow/neon/sparkles/gradient-text/shimmer/marquee/number-ticker/typing/confetti/cursor effects and any decorative WebGL background. They are the "generated" look section 7 bans.
2. **Section mass and rhythm:** every section has a 360 px+ photo, a real set or a big statement; vary section gaps; no section that is a heading and a paragraph floating in space.
3. **Type at full size:** section headings 48 px+ desktop; body 17-19 px; check line lengths.
4. **Mobile first screen:** call, WhatsApp (if in the pack) and the main action visible and tappable at 390×760, with the video strip/hero still reading as the trade.
5. **Remove one accessory** (Chanel): anything decorative that does no job.

## Process per site
1. Read pack + current world; run `node src/site/build.js sites/<slug>.json` then `node src/site/kit/qa.js <slug> <scratch>/<slug>/qa-before` and Read the screenshots/slices to see where it stands.
2. Video (above), then the finish upgrades. Batch edits before rebuilding (a kit build takes 1-3 min).
3. Gates, all must pass:
   - `node src/site/kit/lint.js <slug>`: 0 FAIL.
   - `node src/site/check.js <slug>`: only the accepted all-caps flag quoting the client's old site.
   - `node src/site/kit/qa.js <slug> <scratch>/<slug>/qa`: 0 FAIL (video plays, pause clickable, reduced motion = poster, CTAs tappable in the phone first screen, all images load, no console errors).
   - Look test: Read `desktop.png`, `phone.png` and every `*-full-N.png` slice. Type over video/photo must read clearly over the *brightest* frame of the loop (check 2-3 frames: `ffmpeg -ss <t> -i sites-dist/<slug>/assets/<name>.mp4 -frames:v 1 f.jpg`); strengthen the scrim or move the copy if not. Iterate until it is clearly better than the current live version and looks like a site someone paid well for.
4. `node src/site/shoot.js <slug> <scratch>/<slug>/shoot` then rebuild once more (refreshes the review slider image).

## Hard rules
- **Facts only**, from the pack or the client's live site (verify by fetching, then say so). Never invent prices, hours, reviews, stats, staff, credentials or years. Do not drop real facts.
- Mood video/photos never presented as the client's; credits line present (`{{credits}}`).
- No banned fonts or ban-list patterns. No em dashes, exclamation marks, "Learn more", hype words, `→`, tracked-caps eyebrows, infinite CSS animation.
- Edit ONLY `sites/worlds/<slug>/*`, `sites/assets/stock/<slug>-*`, and add cache files under `sites/assets/.video-cache/`. Do not edit `src/site/*`, the kit, other sites, the briefs, or `sites/<slug>.json`. If the kit needs a change, say so in your report.
- Do NOT deploy, commit or push. Do not run code from `design-refs/` (read it only). Do not kill processes you did not start. Port 3000 is the user's.
- Scratch files go under `C:/Users/NhlanhlaNgcobo/AppData/Local/Temp/claude/s/985425755653/scratchpad/upgrade/<slug>/`.

## Report back (per site, concise)
Video chosen (source page, licence, creator, start/duration, sizes) or why none; signature interaction added; other upgrades; gate results (lint/check/qa); screenshot paths (desktop.png, phone.png); any fact you were unsure of; kit changes you would suggest.
