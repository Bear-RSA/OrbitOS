# World brief: bespoke concept sites

The 20 concept sites were built from one shared template and the client says they "look generic".
Each site now gets its own **world**: a bespoke design for that one business, built with the method of
four repos (cloned under `C:/Users/user/AppData/Local/Temp/claude/s/376445483112/scratchpad/repos/`):

- **impeccable** (`repos/impeccable/.claude/skills/impeccable/`): the design method and the detector. Read
  `SKILL.md`, then `reference/new-work.md`, `reference/new-work-world.md`, `reference/mode-persuade.md`,
  `reference/craft-floor.md`, `reference/typeset.md`, `reference/colorize.md`, `reference/animate.md`.
- **awesome-design-md** (`repos/awesome-design-md/design-md/<brand>/`): 134 DESIGN.md files of real brands.
  Pick one per site whose *discipline* fits (colour roles from one brand colour, page rhythm, one
  signature element, type switches) and use it as the craft bar. Never copy its look, fonts or colours.
- **oil-motion** (`repos/oil-motion/references/motion-patterns.md`): container motion patterns (03 small window
  opens to the main stage, 04 converge, 05 scatter into order, 08 hover preview, 10 squeeze carousel,
  14 shared-geometry morph). Use them with the client's **real photos only**. Its AI image/video
  generation is NOT used: these are real businesses and we never fabricate their imagery.
- **animate** (`repos/animate/plugins/animate/skills/animate/`, see `kit/core.js`): spring presets
  (snappy, smooth, heavy, playful) and hand-made styles (cut paper, crosshatch, riso) as motion/texture ideas.

The finished reference is **`sites/worlds/isle-of-capri-cruises/`**. Copy its mechanics, never its look:
no other site may use its boat-livery idea, Archivo, or the stripe device.

## Hard rules (these come from the client's standing instructions)

1. **Facts only.** Every name, price, time, phone number, address, service, credential and claim must come
   from the pack (`sites/<slug>.json`) or the client's current website. Do not invent stats, testimonials,
   staff, hours, awards, years in business, prices or photos. If you are unsure, leave it out.
2. **Their brand.** Use the client's real logo (`{{logo}}`) and build the palette from their real brand colour
   (`brand.primary` in the pack, and their logo/site). Do not swap in a generic palette.
3. **Their photos only**, downloaded from their own site (list them with `curl -sL <domain> | grep -oE ...`).
   Stage them through `world.json`. No stock, no AI images. Look at every photo before you use it.
   If they have few or poor photos, the world must work through type, colour and layout instead.
4. **No dark overlay on hero images**, and no type set over a darkened photo.
5. **Conversion first.** The first viewport, on a 390px phone and a 1440px desktop, exposes the real action
   in working form: the call button, WhatsApp and/or the actual enquiry or booking form, as fits the business.
6. **Persuade-mode bans:** no split hero (photo one side, headline the other) and no centred headline over a
   row of cards. Both are "the template, whatever world paints it".
7. **Craft floor:**
   - No eyebrow labels above headings.
   - No same-size icon-plus-heading card grids, no big-number hero-metric template, no coloured side bar
     on rounded boxes, no gradient text, no glassmorphism as decoration, no emoji or unicode icons.
   - No middle-dot meta strings, no arrow glyphs in copy, no all-caps labels.
   - Colour contrast of at least 4.5:1 for body text. Body measure under 75ch.
   - More space above a heading than below it. Visible keyboard focus.
   - Motion respects `prefers-reduced-motion` (show the final state).
8. **Fonts.** Choose fonts deliberately for this business's world (Google Fonts is fine), and set a real type
   scale. Banned: Fraunces, Playfair, Cormorant, Lora, Crimson, Newsreader, Syne, Space Grotesk/Mono,
   IBM Plex, Inter (as display), DM Sans/Serif, Outfit, Plus Jakarta Sans, Instrument Sans/Serif, Archivo.
   Within your batch, no two sites share a display face.
9. **One authored motion moment per site**, using exponential ease-out (for example cubic-bezier(.16,1,.3,1))
   or a spring. Motion that answers a person's action (opening, picking, confirming) is extra and welcome.
   No fade-up-on-scroll on every section.
10. Never deploy. Never touch `sites/<slug>.json` facts, `src/site/*`, other agents' slugs, or the
    Isle of Capri world. Do not kill processes you did not start. Port 3000 belongs to the user.

## Process, per site

1. **Read** the pack `sites/<slug>.json` (hero, services, extra, about, contact, cta, visit, closing,
   review.issues) and look at today's site: `output/<researchSlug or slug>/screenshots/*.png`.
   Download and look at their photos (make a contact sheet with sharp, as a PNG, and Read it).
2. **PRODUCT.md** in your own scratch workspace
   `C:/Users/user/AppData/Local/Temp/claude/s/376445483112/scratchpad/imp-ws/<slug>/PRODUCT.md`.
   Copy the shape of `imp-ws/isle-of-capri/PRODUCT.md` and fill it with this client's facts.
3. **Seed.** From that folder run
   `sh ../../repos/impeccable/.claude/skills/impeccable/scripts/impeccable concept-seed --scope direction --mode persuade`
   It deals an ASSIGNED INDEX and some catalog challengers.
4. **Seven grounded worlds.** List seven visual worlds from this business's own cultural world, ordered by
   resonance (the materials, signage, objects, rituals and places of *this* trade in Durban). Build the one
   at the ASSIGNED INDEX. For each challenger, decide whether it wins, is competitive, or is declined.
   A declined challenger may donate one named discipline as a raise.
5. **Direction contract** in `imp-ws/<slug>/DIRECTION.md` (see `imp-ws/isle-of-capri/DIRECTION.md`):
   THESIS, OWN-WORLD (palette hexes, fonts), STORY (section order), FIRST VIEWPORT, FORM, FINISH (the motion
   moment). Also name the awesome-design-md file you used as the craft bar and the discipline you took.
6. **Build** the world in `sites/worlds/<slug>/` (format below). Then:
   ```
   node src/site/build.js sites/<slug>.json
   node src/site/shoot.js <slug> C:/Users/user/AppData/Local/Temp/claude/s/376445483112/scratchpad/shots-w/<slug>
   node src/site/build.js sites/<slug>.json        # second build fills the review tab's after-slider
   node src/site/check.js <slug>
   ```
   Run the detector from your imp-ws folder:
   `sh ../../repos/impeccable/.claude/skills/impeccable/scripts/impeccable detect --json "<abs>/sites-dist/<slug>/index.html" "<abs>/sites-dist/<slug>/world.css"`
   (A "cramped-padding" note on the `concept` div is MiraiStack's bar. Ignore it.)
7. **Look at your screenshots.** Read `<slug>-desktop-fold.png` and `sites-dist/<slug>/after-src.png` (phone
   first screen). Slice the full-page shots into parts with sharp (extract + resize to under 1000px tall per
   part) and Read every part, phone and desktop. In full-page shots the sticky concept bar and the fixed dock
   can appear mid-page. That is a capture artifact. Fix what is wrong: crops, empty space, wrapping,
   collisions, weak hierarchy, anything that reads templated. Rebuild and re-check until it is right.
   Before you finish, take one accessory off (Chanel's rule).

## World format (`sites/worlds/<slug>/`)

- `site.html` holds everything inside `<div id="site">`: header, `<main id="main">`, footer, and the dock.
  The shell adds the MiraiStack concept bar, the review tab, noindex and JSON-LD itself.
- `world.css` is the whole stylesheet for the page. Scope resets with `:where(#site)` so class rules win, for
  example `:where(#site) p { margin: 0 }`. A plain `#site p` would beat every class.
- `head.html` (optional) holds font links and the preload of the first-viewport image.
- `world.js` (optional) holds the motion moment and small interactions.
- `world.json` (optional) is `{ "images": [{ "name": "hero", "src": "<their url>", "width": 1200, "crop": {...}? }] }`,
  staged to `assets/<name>.webp`. Keep each `width` at or below the source's own width.

Placeholders filled at build: `{{tel}}` `{{wa}}` (hrefs), `{{phone}}` `{{whatsapp}}` `{{email}}` `{{address}}`
`{{name}}`, `{{logo}}` (the img tag), `{{logoSrc}}`, `{{asset:NAME}}` (src), `{{size:NAME}}` (width/height
attrs), `{{formmsg}}` (the preview-only message; put it inside the form).

Required hooks (site.js and check.js depend on them):
- One element with `data-hero` around the first viewport. The dock shows once it has scrolled away.
- `<nav class="dock">` with call / WhatsApp / main-action links. The shell gives it fixed positioning under
  860px, hidden until `.show`. You style its look and its grid columns.
- The main form: `<form id="enquire" data-preview ...>` with `{{formmsg}}` inside. Real `<label>`s, autocomplete.
  Fields and options come from `cta.fields` in the pack.
- `data-fix="..."` tokens: every `review.issues[].target` in the pack must appear as a token on the element
  that shows the fix. Also tag: header `logo brand`, the hero `headline value-prop title mobile`, phone links
  `call phone`, WhatsApp `whatsapp`, the form `form enquiry booking`, the services `services pages seo`,
  about `about team trust`, contact `contact address map hours`, plus any `extra.fix` tokens.
- `[data-map="query"]` on a button loads the Google map when clicked. The button is replaced by an iframe.
- The shell's own classes all start with `ms-` (plus `rv-head`, `rv-offer`, `fix-flash`, `form-msg`, `dock`), so world class names cannot reach the review tab. Do not use the `ms-` prefix yourself.
- The detector does not read `padding-block`/`padding-inline`; write `padding-top`/`padding-bottom` or it reports false cramped padding.
- shoot.js full-page shots do not scroll, so scroll-triggered motion shows its start state there. Check end states with your own element screenshots.

## Report back (per site, short)

Direction (world, thesis in one line), fonts, palette, the motion moment, which design-md file and challenger
raises you used, the check.js and detector results, and anything you could not verify or chose to leave out.
