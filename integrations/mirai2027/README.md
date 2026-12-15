# Audit & Proposal Engine

Finds underperforming business websites, audits them, mocks up the fix in the client's
own brand, scores conversion out of 100, and produces a PDF audit plus a Word proposal
priced off the MiraiStack model.

## Install

```bash
npm install
npx playwright install chromium
```

## Use — two phases

Research first, then supply imagery, then build. The crawl is cached between the
two, so images arriving costs nothing.

```bash
# Phase 1 — crawl, score, screenshot, cache. Stops and asks for images.
node src/cli.js research prospects.csv

#   → writes assets/prospects/ASSET-REQUEST.md listing the shots wanted
#   → drop images into assets/prospects/<slug>/

# Phase 2 — mock-up, audit PDF, proposal DOCX from the cached crawl
node src/cli.js finish prospects.csv
```

Both accept a single URL too:

```bash
node src/cli.js research example.co.za --name "Example Business" \
  --location "Durban" --sector "Plumbing"

node src/cli.js finish example.co.za --name "Example Business" --by "MiraiStack"
```

Other commands:

```bash
node src/cli.js audit example.co.za        # score only, no files written
node src/cli.js build example.co.za        # both phases at once, if images exist
```

Output lands in `output/<slug>/`:

| File | What it is |
|---|---|
| `<slug>-website-audit.pdf` | The audit document — screenshots, issues, mock-up, opportunities |
| `<slug>-website-proposal.docx` | The proposal — scope, timeline, pricing, signature block |
| `mockup.html` | Working responsive mock-up in their brand; open it in a browser |
| `audit.json` | Every signal and score, for your own analysis |
| `audit-report.html` | Source of the PDF — edit this, not the PDF |
| `screenshots/` | Desktop + mobile, fold + full, for both current site and mock-up |

## The eight stages

1. **Discovery** — industry + location → `prospects.csv` (Claude-driven; see the skill)
2. **Technical audit** — raw fetch + headless render; form endpoints verified, real
   transfer sizes, JS-injected analytics detected
3. **Visitor standpoint** — desktop and mobile screenshots, fold and full page
4. **Mock-up** — responsive HTML homepage using their logo, colours and services
5. **Health score** /100 + issues ranked by severity, points lost, then effort
6. **Conversion score** /100 across six weighted categories
7. **Audit PDF** — evidence, screenshots, proposed revamp, missed opportunities
8. **Word proposal** — MiraiStack pricing, escalating to a comparison when the scope
   justifies it

## Built for conversion

Every mock-up ships with the conversion mechanics the audit charges to fix —
otherwise the deliverable argues against the pitch:

- sticky **Call / WhatsApp / Book** bar on mobile, at every scroll position
- CTA in the header and above the fold; three-field form, nothing invasive
- `data-goal` on every action (`cta_click`, `call_click`, `whatsapp_click`,
  `form_submit`) so the GA4 goals are visibly wired
- `LocalBusiness` / `Restaurant` JSON-LD, meta description, Open Graph tags
- hero preloaded, gallery lazy-loaded, skip link, visible focus, reduced-motion
- whole page under ~1 MB

Proposals carry a **"What the change is worth"** table — today vs after, across
the conversion path, mobile access, findability and measurement. It quotes no
invented traffic or revenue figures; these prospects have no analytics, so any
number would be fabricated.

## Scoring

| Category | Weight |
|---|---|
| Contact & conversion path | 25 |
| Clarity & value proposition | 20 |
| Proof & credibility | 15 |
| Findability (SEO) | 15 |
| Speed & mobile | 15 |
| Measurement | 10 |

Every rule carries an `evidence` string lifted from the live crawl — a status code, a
header, a tag. Nothing is asserted that cannot be shown.

## Writing the copy

The engine's defaults are accurate but generic. For a proposal you would actually send,
pass a content pack:

```bash
node src/cli.js build <url> --content templates/content.example.json
```

See `templates/content.example.json` for every field. **Never put an invented statistic,
testimonial or award in a content pack** — these documents go to prospects.

## Prospect imagery

Put images in `assets/prospects/<slug>/` — one `hero-*.png` plus supporting shots.
They are picked up automatically, resized and re-encoded as JPEG into
`output/<slug>/images/` (a 10.2 MB set becomes ~516 KB), and a hero image switches
the mock-up to a full-bleed photographic treatment. `--no-images` opts out.

If `assets/prospects/manifest.json` records how an image was produced, its scene
description becomes the `alt` text.

**Concept imagery carries a disclosure** in the mock-up and in the audit PDF,
stating it is not the client's own photography. Leave it in place — these
documents go to real businesses.

## Pricing

`config/miraistack-pricing.json` holds the full model from *MiraiStack Updated Pricing
Model.pdf* — packages, hosting tiers, add-ons, SEO plans, offers, terms and the market
benchmark. Edit that file when prices change; nothing is hardcoded in the generator.

Both quotes are always computed. When the audit-derived scope exceeds the nearest
package by ≥35% and ≥R1,200, the proposal presents both side by side rather than
stretching a package price over work it was never scoped for.

## Layout

```
config/miraistack-pricing.json   Pricing model (edit here)
src/cli.js                       Command line
src/lib/crawl.js                 Stage 2/3 — signals
src/lib/scoring.js               Stages 5/6 — the rubric
src/lib/shots.js                 Screenshots + HTML→PDF
src/lib/mockup.js                Stage 4 — the mock-up
src/lib/pricing.js               Scope → price
src/lib/report.js                Stage 7 — audit PDF
src/lib/proposal.js              Stage 8 — Word proposal
src/lib/_probe.js                Dev harness: node src/lib/_probe.js <url>
templates/content.example.json   Content pack template
prospects.template.csv           Prospect list template
```
