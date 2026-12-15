# Content pack brief: MiraiStack concept rebuilds (Durban CBD, round 2)

Each pack (`sites/<slug>.json`) feeds `node src/site/build.js sites/<slug>.json`. That command builds
a static concept site in `sites-dist/<slug>/`. The site rebuilds the business's real website in its
own logo and colour, and adds a "Website review" tab listing each problem we found and our fix.
The pack also carries the content for the introductory proposal (the `proposal` object).

**The worked example is `sites/roma-revolving-restaurant.json`. Read it first and copy its shape.**

## Non-negotiable rules

1. **Facts only.** Everything on the new site must already appear on the business's own website.
   That covers services, names, phone numbers, addresses, hours, years and claims. If the site
   doesn't say it, leave it out. Never invent:
   - testimonials, ratings or statistics
   - years in business, staff names or accreditations
   - opening hours or WhatsApp numbers

   You may write short, plain linking copy: headlines, ledes and section intros. Each must state
   only facts from their site.
2. **Their brand, not ours.**
   - `brand.logo` must be the absolute URL of their real logo file, taken from their HTML. Prefer
     PNG or SVG with transparency, at the largest size available.
   - `brand.primary` is their real brand colour. Sample it from the logo pixels or their CSS, not
     from a guess or a generic palette. You can sample with `sharp` (in node_modules), for example
     with `.stats()` or by reading raw pixels.
   - If the logo is white or light and meant for a dark ground, set `brand.logoOnDark: true`.
   - If there is no logo at all, omit `brand.logo` and set `brand.wordmark` to the business name.
3. **Their photos only.** `hero.image` and any gallery images must be real image URLs from their
   own site.
   - Use `crop` (fractions, e.g. `{"top": .27}`) to trim text baked into a banner.
   - Skip icons, tiny images (under ~600px wide), placeholders (`dummy.png`) and logos.
   - If there is no usable photo, omit `hero.image`. The hero then shows the enquiry form instead,
     which is fine.
4. **Every review issue is verified in today's live HTML.**
   - Download the homepage (and the contact page if relevant) with
     `curl -sL -A "Mozilla/5.0" <url> -o <file>`. Put the files in a NEW empty folder under your
     scratchpad, never in the project.
   - Grep the downloaded files for the evidence.
   - `evidence` is a short verbatim snippet or a precise description of what is in the code.
   - Never claim a form is broken without reading the `<form>` markup. A form that posts to its own
     page (Divi, Elementor, CF7) is normal. An unrendered shortcode like `[contact-form-7 ...]`
     showing as text IS broken.
   - Typos must be quoted exactly.
   - Do not claim anything you could not see.
5. **Write like a person, not a template.**
   - Use sentence case, plain verbs and South African English.
   - Avoid ALL CAPS, "A · B · C" middle-dot strings, "→" in links, and "unlock", "elevate",
     "seamless" or "solutions".
   - Don't highlight one word in a headline.
   - The headline names what the business does and for whom, using facts from its site.
   - The CTA label says exactly what happens: "Call 031 …", "Book a cruise", "Request a quote".

## Pack fields

| field | notes |
|---|---|
| `slug` | Must equal the research folder name in `output/<slug>/`. That folder holds `.research.json` and `screenshots/mobile-fold.png`, which is the "Today" side of the slider. If they differ, set `researchSlug`. |
| `name`, `domain`, `date` | `date` is "10 December 2026". |
| `family` | Choose from: `legal`, `health` (clinics, dentists, doctors), `trade` (hardware, wholesale, cleaning, building, machines), `hospitality` (hotel, cafe, cruises, tours, salon), or `services` (colleges, NGOs, property, other). The family sets the typography. |
| `schemaType` | A schema.org type: `Dentist`, `Physician`, `HairSalon`, `Hotel`, `CollegeOrUniversity`, `NGO`, `TravelAgency`, `HardwareStore`, `LocalBusiness`, and so on. |
| `seo` | Include a `title` of 60 characters or fewer and a `description` of 155 characters or fewer, both factual. |
| `nav` | Up to four `[href, label]` items pointing at sections on the page: `#services`, `#about`, `#more`, `#enquire`, `#visit`. |
| `hero` | `headline`, `lede`, optional `image`, `crop`, `imageAlt` and `focus`, plus `facts`: 1–3 of `{icon: pin\|phone\|clock\|mail, text}`. |
| `cta` | Same keys as in Roma. `primaryHref: "#enquire"` makes the primary button open the form, and the secondary then becomes a call button. Without it, the primary button is a call button. `fields` takes 3–4 fields, and a `select` field needs `options`. |
| `services` | `{heading, intro?, navLabel?, items: [{name, line?}]}`. Items come from their site. 3–9 items work best. |
| `extra` | Optional. Use `chips` for brands stocked, areas served or courses (a list of strings). Use `gallery` for their own photos. Use `branches` for `[{name, address, phone}]`. Set `id: "more"` and a `fix` keyword. |
| `about` | `{heading, paras[], people?: [{name, role}]}`, real named people only. |
| `contact` | Include `phone`, `whatsapp` (only if their site lists a WhatsApp number), `email`, `address`, `mapQuery` and `hours` (`[["Mon to Fri","08:00 to 17:00"]]`, only if published). |
| `visit`, `closing` | Short headings and text. |
| `offer` | `package`: `starter` (1–3 pages, tiny sites), `business` (most), or `professional` (medical, legal, colleges with many pages). `hosting`: `business`. `addOns` are exact names from `config/miraistack-pricing.json`, for example `Form Integration` for booking or quote forms, or `E-commerce Setup` if they sell online. Set `npo: true` for registered non-profits, which gives 30% off. |
| `review` | `{visitor: "<who visits, e.g. parent looking for a college>", scoreBefore: <score from qual2.json>, issues: [...]}` with 3–5 issues. Each issue is `{title, pain, now, evidence, fix, target}`. `pain` is the cost to the business or visitor. `now` is what we saw. `fix` is what the new site does, and it must be TRUE of the built concept. `target` is one data-fix keyword: `call`, `whatsapp`, `headline`, `title`, `mobile`, `services`, `about`, `trust`, `form`, `booking`, `contact`, `map`, `hours`, `logo`, `photos`, or the `fix` keyword of your `extra`. |
| `proposal` | See below. |

### `proposal` object (for the Word proposal)

```json
"proposal": {
  "address": "street address as on their site",
  "contact": { "name": "Full Name or empty", "role": "Owner / Director / Practice manager", "salutation": "Dear Ms Surname | Dear Dr Surname | Dear <Business> team" },
  "contactRoute": "how to reach this person: email/phone/LinkedIn, with source URL",
  "headline": "one line on the outcome for this business (e.g. 'More booked cruises straight from your website')",
  "subhead": "1-2 sentences: what is good about the business + what the site is costing it",
  "opening": ["We are MiraiStack ... On 10 December 2026 we looked at <domain> as a <visitor> would, on a phone.", "one sentence leading into the findings"],
  "keep": ["one sentence: what is worth keeping from their current site"],
  "plan": ["4-5 bullets: what the new site does, each matching something in the concept"],
  "addOns": [{ "name": "Form Integration", "why": "why this business needs it" }]
}
```

**Decision maker.** If the lead has no named owner or director, look for one:
- the site's about or team pages
- LinkedIn via web search
- news or directory listings

Record the source URL in `contactRoute`. If you can't find one with a source, leave the name empty and use "Dear <Business> team". Never guess.

## Check your work

1. Run `node src/site/build.js sites/<slug>.json` and fix any error.
2. Run `node src/site/shoot.js <slug> <your-scratch-folder>`, then
   `node src/site/build.js sites/<slug>.json` again so the "New" side of the slider is filled, then
   `shoot.js` once more.
3. Open `<slug>-desktop-fold.png`, `<slug>-mobile-full.png` and `<slug>-desktop-review.png` with the
   Read tool and look at them. Check that:
   - the logo is visible and crisp
   - the colour is really theirs
   - the photo isn't a blurry or irrelevant crop
   - no copy overflows
   - every "Show me on the new site" target exists

   Fix the pack and rebuild until it looks right.

   Full-page phone screenshots show sticky bars overlapping content. That is a screenshot
   artifact, so ignore it.
4. Do NOT deploy and do NOT edit `src/site/*`. If the template can't do something you need, say so
   in your report.

## Report back (short)

For each slug, give:
- the family and brand hex, and where you sampled the colour
- whether there is a logo, and whether the hero is a photo or a form
- the issues you verified, plus any you dropped and why
- the decision maker and source, or "not found"
- anything doubtful
