#!/usr/bin/env node
'use strict';
/**
 * Audit & Proposal Engine - CLI
 *
 *   node src/cli.js audit  <url> [options]     stages 2,3,5,6  -> audit.json + screenshots
 *   node src/cli.js build  <url> [options]     stages 1-8      -> audit PDF + proposal DOCX
 *   node src/cli.js batch  prospects.csv       run `build` across a prospect list
 *   node src/cli.js help
 *
 * Options
 *   --name "Business Name"     --location "Johannesburg"   --sector "Video production"
 *   --phone "+27 11 000 0000"  --email info@x.co.za        --whatsapp 27110000000
 *   --linkedin <url>           --content path/to/content.json
 *   --out output               --no-shots   --no-pdf   --no-docx   --quiet
 *
 * `--content` is the hand-off point between the deterministic engine and
 * written judgement: headline options, service descriptions, the visitor
 * narrative and case studies live there. Without it the engine falls back to
 * defaults derived from the crawl, which are accurate but generic.
 */

const fs = require('fs');
const path = require('path');

const { crawl } = require('./lib/crawl');
const { score, quickWins, isPlaceholderPhone } = require('./lib/scoring');
const { capture, shootHtml, htmlToPdf } = require('./lib/shots');
const mockup = require('./lib/mockup');
const report = require('./lib/report');
const proposal = require('./lib/proposal');
const { quote, detectServices, money } = require('./lib/pricing');
const assets = require('./lib/assets');
const brand = require('./lib/brand');
const designkit = require('./lib/designkit');

// ---------------------------------------------------------------- args
function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (key.startsWith('no-')) { out.flags[key.slice(3)] = false; continue; }
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) { out.flags[key] = next; i++; }
      else out.flags[key] = true;
    } else out._.push(a);
  }
  return out;
}

// "&" becomes "and" rather than vanishing: "Crane & Feathers" must slug to
// crane-and-feathers, both for readability and so it matches the asset folder.
const slugify = s => String(s).toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 60);
const titleCase = s => String(s).replace(/\b\w/g, c => c.toUpperCase());

/** Best-effort business name when none is supplied. */
// Titles that belong to the hosting stack, not the business.
const NON_NAME_TITLE = /^(index of|account suspended|domain not claimed|coming soon|under construction|welcome to nginx|apache\d*|default (web ?)?(page|site)|untitled|home|404|not found|forbidden|error)\b/i;

function inferName(signals, url) {
  const t = (signals.meta.title || '').split(/[|\-–—:]/)[0].trim();
  if (t && t.length > 2 && t.length < 60 && !NON_NAME_TITLE.test(t)) return t;
  if (signals.brand.wordmark) return signals.brand.wordmark;
  try {
    const h = new URL(signals.http.finalUrl).hostname.replace(/^www\./, '').split('.')[0];
    return titleCase(h.replace(/[-_]/g, ' '));
  } catch { return url; }
}

/** Pull contact details out of the page so the mock-up is not blank. */
function inferContact(signals) {
  const tel = signals.contact.telLinks[0] || '';
  const mail = signals.contact.mailtoLinks[0] || '';
  const wa = signals.contact.whatsappLinks[0] || '';
  const digits = s => (s.match(/[\d+]/g) || []).join('');
  // A template demo number must never reach the mock-up as though it were the
  // client's. It is reported as a critical finding instead.
  const phoneRaw = tel ? decodeURIComponent(tel.replace(/^tel:/, '')).trim() : '';
  const phone = isPlaceholderPhone(phoneRaw) ? '' : phoneRaw;
  return {
    phone,
    phoneRejected: phoneRaw && !phone ? phoneRaw : '',
    email: mail ? decodeURIComponent(mail.replace(/^mailto:/, '')).split('?')[0].trim() : '',
    whatsapp: wa ? digits(wa.split(/wa\.me\/|phone=/)[1] || '') : '',
  };
}

// ---------------------------------------------------------------- stages
async function runAudit(url, opts) {
  const log = opts.quiet ? () => {} : (m => console.log(m));
  log(`\n▸ Stage 2/3 — auditing ${url}`);
  const signals = await crawl(url, { log });
  const scored = score(signals);

  const business = {
    name: opts.name || inferName(signals, url),
    location: opts.location || '',
    sector: opts.sector || '',
    website: signals.http.finalUrl,
    linkedin: opts.linkedin || '',
    ...inferContact(signals),
  };
  if (opts.phone) business.phone = opts.phone;
  if (opts.email) business.email = opts.email;
  if (opts.whatsapp) business.whatsapp = opts.whatsapp;

  // Who the proposal is actually addressed to. A document sent to info@ reaches
  // a shared inbox nobody owns; in a small business the owner signs personally.
  business.contactName = opts.contact_name || opts.contactName || '';
  business.contactRole = opts.contact_role || opts.contactRole || '';
  business.contactRoute = opts.contact_route || opts.contactRoute || '';

  return { signals, scored, business };
}

/** Load a content pack and fold it into `business` / `signals`. */
function applyContentPack(opts, business, signals, log) {
  if (!opts.content) return {};
  const cp = path.resolve(opts.content);
  if (!fs.existsSync(cp)) throw new Error(`--content file not found: ${cp}`);
  const content = JSON.parse(fs.readFileSync(cp, 'utf8'));
  if (content.business) Object.assign(business, content.business);
  // Brand override. Needed when there is nothing to extract from - a parked
  // domain or a suspended host has no logo and no colours, and the mock-up
  // would otherwise default to a generic blue.
  if (content.brand) {
    signals.brand = { ...signals.brand, ...content.brand };
    log(`  brand supplied by content pack (${(content.brand.colors || []).length} colours)`);
  }
  log(`  using content pack: ${path.basename(cp)}`);
  return content;
}

const CACHE = '.research.json';

/**
 * PHASE 1 - research only. Crawl, score, screenshot, cache. No mock-up, no PDF,
 * no proposal.
 *
 * This exists because imagery arrives after the analysis: building the whole
 * deliverable set first and then receiving the photographs meant rebuilding
 * every mock-up, PDF and DOCX. The crawl is the slow part and it does not
 * change when images land, so it is cached here and reused by `finish`.
 */
async function research(url, opts) {
  const log = opts.quiet ? () => {} : (m => console.log(m));
  const t0 = Date.now();

  const { signals, scored, business } = await runAudit(url, opts);
  applyContentPack(opts, business, signals, log);

  const slug = slugify(business.name || url);
  const outDir = path.resolve(opts.out || 'output', slug);
  fs.mkdirSync(outDir, { recursive: true });

  log(`\n▸ Stage 5/6 — conversion ${scored.conversionScore}/100 (${scored.grade.letter}) · health ${scored.healthScore}/100`);
  log(`  ${scored.issues.filter(i => i.sev === 'critical').length} critical · ${scored.issues.filter(i => i.sev === 'high').length} high · ${scored.issues.length} total`);
  const qw = quickWins(scored);
  if (qw.length) log(`  fix first (quick + high impact): ${qw.slice(0, 4).map(i => i.id).join(', ')}`);

  let shots = {};
  if (opts.shots !== false) {
    log('\n▸ Stage 3 — capturing the current site');
    shots = await capture(signals.http.finalUrl, path.join(outDir, 'screenshots'), { log });
    if (shots.mobileOverflow) log(`  ! mobile horizontal overflow: ${shots.mobileOverflow.docWidth}px in a ${shots.mobileOverflow.viewport}px viewport`);
  }

  // Cache SIGNALS, not the score: scoring is pure and instant, so rubric
  // changes take effect on `finish` without another crawl.
  fs.writeFileSync(path.join(outDir, CACHE), JSON.stringify({
    version: 1,
    researchedAt: new Date().toISOString(),
    url, slug, business, shots, signals,
  }, null, 2));

  log(`\n✔ Research complete in ${Math.round((Date.now() - t0) / 1000)}s → ${path.relative(process.cwd(), outDir)}`);
  return { slug, outDir, business, signals, scored, shots };
}

/** PHASE 2 - build the deliverables, reusing the cached crawl where present. */
async function finish(url, opts) {
  const log = opts.quiet ? () => {} : (m => console.log(m));
  const t0 = Date.now();

  // Find the cache by slug if we can work one out without crawling.
  let cached = null;
  const guess = opts.name ? slugify(opts.name) : null;
  const guessDir = guess ? path.resolve(opts.out || 'output', guess) : null;
  if (guessDir && fs.existsSync(path.join(guessDir, CACHE))) {
    cached = JSON.parse(fs.readFileSync(path.join(guessDir, CACHE), 'utf8'));
  } else if (opts.content) {
    try {
      const c = JSON.parse(fs.readFileSync(path.resolve(opts.content), 'utf8'));
      const s = c.business && c.business.name ? slugify(c.business.name) : null;
      const d = s ? path.resolve(opts.out || 'output', s) : null;
      if (d && fs.existsSync(path.join(d, CACHE))) cached = JSON.parse(fs.readFileSync(path.join(d, CACHE), 'utf8'));
    } catch { /* unreadable content pack - fall through to a fresh crawl */ }
  }

  if (!cached) {
    log('  no cached research found — crawling');
    return build(url, opts);
  }

  log(`  using cached research from ${new Date(cached.researchedAt).toLocaleString('en-ZA')}`);
  const business = cached.business;
  // Re-apply contact sanitising to cached data: a cache written before a filter
  // existed still carries the unfiltered value, and a template demo number must
  // never reach a mock-up.
  if (business.phone && isPlaceholderPhone(business.phone)) {
    log(`  ! cached phone "${business.phone}" is a template placeholder — dropped`);
    business.phoneRejected = business.phone;
    business.phone = '';
  }
  const signals = cached.signals;
  const scored = score(signals);
  applyContentPack(opts, business, signals, log);
  const outDir = path.resolve(opts.out || 'output', cached.slug);

  return assemble({ url, opts, log, t0, business, signals, scored, shots: cached.shots || {}, slug: cached.slug, outDir });
}

async function build(url, opts) {
  const log = opts.quiet ? () => {} : (m => console.log(m));
  const t0 = Date.now();

  const { signals, scored, business } = await runAudit(url, opts);
  applyContentPack(opts, business, signals, log);

  const slug = slugify(business.name || url);
  const outDir = path.resolve(opts.out || 'output', slug);
  fs.mkdirSync(outDir, { recursive: true });

  log(`\n▸ Stage 5/6 — conversion ${scored.conversionScore}/100 (${scored.grade.letter}) · health ${scored.healthScore}/100`);
  log(`  ${scored.issues.filter(i => i.sev === 'critical').length} critical · ${scored.issues.filter(i => i.sev === 'high').length} high · ${scored.issues.length} total`);
  const qw0 = quickWins(scored);
  if (qw0.length) log(`  fix first (quick + high impact): ${qw0.slice(0, 4).map(i => i.id).join(', ')}`);

  let shots = {};
  if (opts.shots !== false) {
    log('\n▸ Stage 3 — capturing the current site');
    shots = await capture(signals.http.finalUrl, path.join(outDir, 'screenshots'), { log });
    if (shots.mobileOverflow) log(`  ! mobile horizontal overflow: ${shots.mobileOverflow.docWidth}px in a ${shots.mobileOverflow.viewport}px viewport`);
  }

  fs.writeFileSync(path.join(outDir, CACHE), JSON.stringify({
    version: 1, researchedAt: new Date().toISOString(), url, slug, business, shots, signals,
  }, null, 2));

  return assemble({ url, opts, log, t0, business, signals, scored, shots, slug, outDir });
}

/** Stages 4, 7 and 8 - everything downstream of the crawl. */
async function assemble({ url, opts, log, t0, business, signals, scored, shots, slug, outDir }) {
  fs.mkdirSync(outDir, { recursive: true });
  const content = opts.content
    ? JSON.parse(fs.readFileSync(path.resolve(opts.content), 'utf8'))
    : {};
  const q = quote(signals, scored, { ...opts, business });
  const qw = quickWins(scored);

  // ---- stage 4: mock-up in their brand
  log('\n▸ Stage 4 — building the mock-up');
  const mockPath = path.join(outDir, 'mockup.html');
  const sector = require('./lib/pricing').sectorOf(business, signals);

  // Prospect imagery, if any has been supplied for this slug. Staged into the
  // output folder as optimised JPEGs so the mock-up is self-contained and light
  // enough to send - we are, after all, auditing these sites for page weight.
  const images = opts.images === false ? null : await assets.stage(slug, outDir, { log });
  if (images) log(`  imagery: ${images.hero ? '1 hero + ' : ''}${images.gallery.length} supporting`);

  // A design-kit.json in the asset folder is the client-facing direction and
  // outranks everything inferred here: extracted colours, generated headlines,
  // guessed nav labels. It also states what must not be published unverified.
  const assetDir = assets.dirFor(slug);
  const kit = assetDir ? designkit.load(assetDir) : null;
  if (kit) {
    log('  design-kit.json found — it takes precedence over extracted brand');
    const { overlay } = designkit.toOverlay(kit, { log });
    if (overlay.brand) content.brand = { ...(content.brand || {}), ...overlay.brand };
    content.design = { ...(content.design || {}), ...(overlay.design || {}) };
    for (const k of ['cta', 'cta2', 'headline', 'subhead', 'navLabels', 'signature', 'faqs', 'services']) {
      if (overlay[k] !== undefined) content[k] = overlay[k];
    }
    content.logoSpec = overlay.logo || null;
    content.imageRoles = overlay.imageRoles || null;

    // Honour the kit's do-not-publish list rather than printing it as fact.
    if (overlay._suppress.awards) { delete content.award; delete content.testimonial; }
    if (overlay._suppress.awards || overlay._suppress.prices) {
      const before = (content.proofPoints || []).length;
      content.proofPoints = (content.proofPoints || []).filter(p => {
        const s = `${p.n} ${p.l}`.toLowerCase();
        if (overlay._suppress.awards && /award|voted|best|rated|star|winner/.test(s)) return false;
        if (overlay._suppress.prices && /^r\s?\d|price|average main/i.test(s)) return false;
        return true;
      });
      if (before !== content.proofPoints.length) {
        log(`  ! dropped ${before - content.proofPoints.length} unverified proof point(s) per the kit`);
      }
    }
  }

  // Brand fidelity: download the real logo and take the accent from it, so the
  // mock-up looks like this business rather than a template. Runs AFTER the
  // content pack, which outranks both.
  const resolvedBrand = await brand.resolve(signals, outDir, {
    log,
    contentBrand: content.brand,
    suppliedLogo: images && images.logo ? images.logo : null,
  });
  signals.brand = {
    ...signals.brand,
    // Kit tokens pass through unfiltered. isBrandCandidate exists to reject
    // colours this engine *inferred* (framework defaults, greys, muddy logo
    // averages). A kit has stated each colour's role and run its own contrast
    // checks, so filtering it out overrode a deliberate decision — three
    // fine-dining kits define a near-black primary for buttons, which the
    // filter discarded in favour of their secondary accent.
    tokens: (content.brand && content.brand.tokens) || null,
    colors: resolvedBrand.colors,              // [] means genuinely monochrome
    logoUrl: resolvedBrand.logoRel || '',      // local path, never a hotlink
    logoOrigin: signals.brand.logoUrl || '',
    logoMono: resolvedBrand.logoMono,
    wordmark: resolvedBrand.wordmark,
    darkest: resolvedBrand.darkest,
    hasAccent: resolvedBrand.hasAccent,
    origin: resolvedBrand.origin,
  };

  // Assembled AFTER the design kit has been folded into `content` — building it
  // earlier snapshotted the pre-kit values, so the kit's headline and nav never
  // reached the page.
  const mockContent = {
    services: (content.services && content.services.length)
      ? content.services
      : detectServices(signals, business).slice(0, 6).map(s => ({ name: s })),
    ...content,
  };

  mockup.write({ business, signals, content: mockContent, sector, images }, mockPath);
  log(`  ${path.relative(process.cwd(), mockPath)}`);

  let mockShots = {};
  if (opts.shots !== false) {
    mockShots.desktop = await shootHtml(mockPath, path.join(outDir, 'screenshots', 'mockup-desktop.png'), { width: 1440, height: 900, fullPage: false });
    mockShots.mobile = await shootHtml(mockPath, path.join(outDir, 'screenshots', 'mockup-mobile.png'), { width: 390, height: 844, fullPage: false, mobile: true });
    mockShots.desktopFull = await shootHtml(mockPath, path.join(outDir, 'screenshots', 'mockup-desktop-full.png'), { width: 1440, height: 900, fullPage: true });
    log('  mock-up screenshots captured');
  }

  // ---- persist the raw findings
  const auditJson = {
    generatedAt: new Date().toISOString(),
    business,
    conversionScore: scored.conversionScore,
    healthScore: scored.healthScore,
    grade: scored.grade,
    categories: Object.fromEntries(Object.entries(scored.categories).map(([k, v]) => [k, { label: v.label, score: v.normalised, max: v.max }])),
    issues: scored.issues.map(i => ({ id: i.id, severity: i.sev, effort: i.effort, title: i.title, evidence: i.evidence, effect: i.effect, points: i.pts })),
    wins: scored.wins.map(w => ({ id: w.id, title: w.okTitle, evidence: w.evidence })),
    quickWins: qw.map(i => i.id),
    quote: {
      recommended: q.recommended, escalated: q.escalate, ratio: q.ratio,
      packageTotal: q.packageQuote.subtotal, customTotal: q.customQuote.subtotal,
      package: q.packageQuote.pkg.name, hosting: q.hosting.name, pages: q.pages.map(p => p.name),
    },
    signals,
  };
  fs.writeFileSync(path.join(outDir, 'audit.json'), JSON.stringify(auditJson, null, 2));

  // ---- stage 7: audit PDF
  let pdfPath = '';
  if (opts.pdf !== false && opts.shots !== false) {
    log('\n▸ Stage 7 — rendering the audit document');
    const htmlPath = path.join(outDir, 'audit-report.html');
    report.write({
      business, signals, scored, quote: q, shots, mockShots, sector, images,
      narrative: content.narrative || {},
      preparedBy: opts.by || content.preparedBy,
      reportPath: htmlPath,
    }, htmlPath);
    pdfPath = path.join(outDir, `${slug}-website-audit.pdf`);
    await htmlToPdf(htmlPath, pdfPath);
    log(`  ${path.relative(process.cwd(), pdfPath)}`);
  }

  // ---- stage 8: proposal DOCX
  let docxPath = '';
  if (opts.docx !== false) {
    log('\n▸ Stage 8 — writing the proposal');
    docxPath = path.join(outDir, `${slug}-website-proposal.docx`);
    await proposal.write({
      business, signals, scored, quote: q, sector,
      preparedBy: opts.by || content.preparedBy,
      narrative: content.narrative || {},
      auditPdfName: pdfPath ? path.basename(pdfPath) : '',
    }, docxPath);
    log(`  ${path.relative(process.cwd(), docxPath)}`);
    log(q.escalate
      ? `  ⚑ scope exceeds ${q.packageQuote.pkg.name} package by ${Math.round((q.ratio - 1) * 100)}% — comparison proposal generated (${money(q.packageQuote.subtotal)} vs ${money(q.customQuote.subtotal)})`
      : `  quoted from ${q.packageQuote.pkg.name} package: ${money(q.packageQuote.subtotal)}`);
  }

  log(`\n✔ Done in ${Math.round((Date.now() - t0) / 1000)}s → ${path.relative(process.cwd(), outDir)}\n`);
  return { outDir, auditJson, pdfPath, docxPath, mockPath, quote: q, scored, signals, business };
}

// ---------------------------------------------------------------- csv
function parseCsv(text) {
  const rows = [];
  let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const header = rows.shift().map(h => h.trim());
  return rows.filter(r => r.some(c => c.trim())).map(r =>
    Object.fromEntries(header.map((h, i) => [h, (r[i] || '').trim()])));
}

/**
 * Write the asset request the user works from between the two phases.
 * Naming the folders and the shots wanted removes the guesswork that caused a
 * slug mismatch (`crane-feathers` vs `crane-and-feathers`) to silently drop a
 * prospect's imagery.
 */
function writeAssetRequest(entries, opts) {
  const root = assets.ASSET_ROOT;
  fs.mkdirSync(root, { recursive: true });
  const SHOTS = {
    hospitality: ['hero-<signature-dish>', '<dish-detail>', '<second-dish>', '<room-or-table-detail>'],
    health: ['hero-<practice-or-care>', '<treatment-detail>', '<team-or-room>', '<reception-detail>'],
    trades: ['hero-<work-in-progress>', '<finished-job>', '<team-or-van>', '<detail-shot>'],
    retail: ['hero-<storefront-or-range>', '<product-detail>', '<in-store>', '<detail-shot>'],
    // Professional services sell credibility and people, not product. Research
    // for this sector puts practitioner profiles and visible credentials among
    // the strongest trust signals, so the imagery should carry those.
    legal: ['hero-<boardroom-or-consultation>', '<practitioner-or-team>', '<documents-or-detail>', '<office-or-reception>'],
    generic: ['hero-<main-subject>', '<detail-1>', '<detail-2>', '<detail-3>'],
  };

  const lines = [
    '# Image assets requested',
    '',
    `Generated ${new Date().toLocaleString('en-ZA')} — research is complete for ${entries.length} prospect${entries.length === 1 ? '' : 's'}.`,
    '',
    'Drop images into the folders below, then run the build phase. **Folder names must match exactly** —',
    'they are how imagery is matched to a prospect.',
    '',
    '**Include `logo.png` (or `.svg`) — the business\'s real logo.** A supplied logo always wins over',
    'anything scraped from their site, and it is the single thing that stops a mock-up looking generic.',
    'Auto-detection is unreliable: it once picked a decorative rainbow stripe because the filename looked',
    'plausible. Transparent PNG or SVG preferred; it is copied verbatim, never re-encoded.',
    '',
    'Then four images: one `hero-*` (used full-bleed behind the headline, so leave some quiet space)',
    'plus three supporting shots for the gallery. PNG or JPG; these are resized and re-encoded',
    'automatically, so supply the largest you have.',
    '',
    '| Folder | Business | Sector | Suggested filenames | Logo | Images |',
    '|---|---|---|---|---|---|',
  ];

  for (const e of entries) {
    const dir = path.join(root, e.slug);
    fs.mkdirSync(dir, { recursive: true });
    const present = fs.readdirSync(dir).filter(f => /\.(png|jpe?g|webp|avif|svg)$/i.test(f));
    const hasLogo = present.some(f => /(^|[-_])logo([-_.]|$)/i.test(f));
    const have = present.filter(f => !/(^|[-_])logo([-_.]|$)/i.test(f)).length;
    const shots = ['`logo.png`', ...(SHOTS[e.sector] || SHOTS.generic).map(s => `\`${s}.png\``)].join('<br>');
    lines.push(`| \`${e.slug}/\` | ${e.name} | ${e.sector} | ${shots} | ${hasLogo ? '✓' : '—'} | ${have ? `${have} ✓` : '—'} |`);
  }

  lines.push('',
    '## When the images are in place',
    '',
    '```bash',
    `node src/cli.js finish ${opts._csv || '<prospects.csv>'}`,
    '```',
    '',
    'This reuses the cached crawl, so nothing is re-fetched and no score changes.',
    '',
    '## A note on provenance',
    '',
    'If these are concept or stock images rather than the client\'s own photographs, record that in',
    '`manifest.json` — the disclosure line that appears in every mock-up and audit PDF is driven from it,',
    'and it must not be removed before a document goes to a prospect.',
    '');

  const out = path.join(root, 'ASSET-REQUEST.md');
  fs.writeFileSync(out, lines.join('\n'));
  return out;
}

async function batch(csvPath, opts) {
  const rows = parseCsv(fs.readFileSync(path.resolve(csvPath), 'utf8'));
  const phase = opts.phase || 'build';
  const runner = phase === 'research' ? research : phase === 'finish' ? finish : build;
  console.log(`\n▸ ${phase === 'research' ? 'Research' : phase === 'finish' ? 'Build' : 'Full'} phase — ${rows.length} prospects from ${path.basename(csvPath)}\n`);
  const results = [];
  const entries = [];

  for (const [i, r] of rows.entries()) {
    const url = r.website || r.url;
    if (!url) { console.log(`  [${i + 1}/${rows.length}] skipped ${r.name || '(no name)'} — no website`); continue; }
    console.log(`\n${'═'.repeat(64)}\n  [${i + 1}/${rows.length}] ${r.name || url}\n${'═'.repeat(64)}`);
    try {
      const res = await runner(url, {
        ...opts,
        name: r.name || opts.name,
        location: r.location || opts.location,
        sector: r.sector || opts.sector,
        phone: r.phone || '',
        email: r.email || '',
        linkedin: r.linkedin || '',
        contact_name: r.contact_name || '',
        contact_role: r.contact_role || '',
        contact_route: r.contact_route || '',
        content: r.content || opts.content,
      });
      results.push({ name: r.name || url, url, score: res.scored.conversionScore, critical: res.scored.issues.filter(x => x.sev === 'critical').length, out: res.outDir });
      entries.push({
        slug: res.slug || slugify(r.name || url),
        name: r.name || url,
        sector: require('./lib/pricing').sectorOf({ ...r, name: r.name }, res.signals || {}),
      });
    } catch (e) {
      console.error(`  ✖ failed: ${e.message}`);
      results.push({ name: r.name || url, url, error: e.message });
    }
  }

  console.log(`\n${'═'.repeat(64)}\n  SUMMARY — worst first (best prospects to approach)\n${'═'.repeat(64)}`);
  results.filter(r => !r.error).sort((a, b) => a.score - b.score)
    .forEach((r, i) => console.log(`  ${String(i + 1).padStart(2)}. ${String(r.score).padStart(3)}/100  ${r.critical} critical  ${r.name}`));
  results.filter(r => r.error).forEach(r => console.log(`      ERR  ${r.name} — ${r.error}`));

  const outCsv = path.resolve(opts.out || 'output', 'batch-summary.csv');
  fs.mkdirSync(path.dirname(outCsv), { recursive: true });
  fs.writeFileSync(outCsv, 'name,url,score,critical,output,error\n' +
    results.map(r => [r.name, r.url, r.score ?? '', r.critical ?? '', r.out ?? '', r.error ?? ''].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n'));
  console.log(`\n  ${path.relative(process.cwd(), outCsv)}`);

  if (phase === 'research' && entries.length) {
    const req = writeAssetRequest(entries, { ...opts, _csv: csvPath });
    console.log(`\n${'─'.repeat(64)}`);
    console.log('  RESEARCH COMPLETE — waiting on image assets');
    console.log(`${'─'.repeat(64)}`);
    console.log(`  Folders prepared under ${path.relative(process.cwd(), assets.ASSET_ROOT)}\\`);
    console.log(`  Requested shots listed in ${path.relative(process.cwd(), req)}`);
    console.log(`\n  When the images are in place:`);
    console.log(`    node src/cli.js finish ${csvPath}\n`);
  } else {
    console.log('');
  }
  return results;
}

// ---------------------------------------------------------------- main
const HELP = `
Audit & Proposal Engine

  node src/cli.js audit    <url|csv>      Crawl, score, print findings (no files)

  TWO-PHASE RUN (the default working order)
  node src/cli.js research <url|csv>      Phase 1: crawl, score, screenshot, cache.
                                          Writes assets/prospects/ASSET-REQUEST.md
                                          and STOPS so imagery can be supplied.
  node src/cli.js finish   <url|csv>      Phase 2: mock-up, audit PDF, proposal DOCX,
                                          reusing the cached crawl. Falls back to a
                                          fresh crawl if no cache is found.

  node src/cli.js build    <url|csv>      Both phases at once. Only when the imagery
                                          is already in place.

Options
  --name       Business name          --location   City / region
  --sector     What they do           --by         "Prepared by" line
  --phone      Contact phone          --email      Contact email
  --whatsapp   WhatsApp number        --linkedin   LinkedIn company URL
  --content    content.json with written copy and narrative
  --out        Output directory (default: output)
  --no-shots   Skip screenshots (also skips the PDF)
  --no-pdf     Skip the audit PDF     --no-docx    Skip the proposal
  --quiet      Suppress progress output

CSV columns for batch: name,website,location,sector,phone,email,linkedin,content
`;

async function main() {
  const { _: args, flags } = parseArgs(process.argv.slice(2));
  const cmd = args[0];

  try {
    if (!cmd || cmd === 'help' || flags.help) { console.log(HELP); return; }

    if (cmd === 'audit') {
      if (!args[1]) throw new Error('usage: audit <url>');
      const { signals, scored, business } = await runAudit(args[1], flags);
      const q = quote(signals, scored, { ...flags, business });
      console.log(`\n${business.name} — ${signals.http.finalUrl}`);
      console.log(`Conversion ${scored.conversionScore}/100 (${scored.grade.letter} — ${scored.grade.label})   Health ${scored.healthScore}/100\n`);
      for (const c of Object.values(scored.categories)) {
        const pct = c.normalised / c.max;
        const bar = '█'.repeat(Math.round(pct * 18)).padEnd(18, '·');
        console.log(`  ${c.label.padEnd(30)} ${bar} ${String(c.normalised).padStart(3)}/${c.max}`);
      }
      console.log('\nISSUES');
      for (const i of scored.issues) console.log(`  ${i.sev.toUpperCase().padEnd(9)} ${i.title}\n            ${i.evidence}`);
      console.log('\nDOING RIGHT');
      for (const w of scored.wins.slice(0, 8)) console.log(`  OK        ${w.okTitle}`);
      console.log(`\nQUOTE     ${q.escalate ? `escalated — ${money(q.packageQuote.subtotal)} (${q.packageQuote.pkg.name}) vs ${money(q.customQuote.subtotal)} (full scope)` : `${q.packageQuote.pkg.name} package ${money(q.packageQuote.subtotal)}`}`);
      console.log(`PAGES     ${q.pages.map(p => p.name).join(', ')}\n`);
      return;
    }

    // build / research / finish all accept either a single URL or a CSV.
    if (['build', 'research', 'finish', 'batch'].includes(cmd)) {
      const target = args[1];
      if (!target) throw new Error(`usage: ${cmd} <url|prospects.csv>`);
      const phase = cmd === 'batch' ? 'build' : cmd;
      const isCsv = /\.csv$/i.test(target);

      if (isCsv) {
        await batch(target, { ...flags, phase });
        return;
      }

      const runner = phase === 'research' ? research : phase === 'finish' ? finish : build;
      const res = await runner(target, flags);

      if (phase === 'research') {
        const sector = require('./lib/pricing').sectorOf(res.business, res.signals);
        const req = writeAssetRequest([{ slug: res.slug, name: res.business.name, sector }], flags);
        console.log(`\n${'─'.repeat(64)}`);
        console.log('  RESEARCH COMPLETE — waiting on image assets');
        console.log(`${'─'.repeat(64)}`);
        console.log(`  Drop images in  ${path.relative(process.cwd(), path.join(assets.ASSET_ROOT, res.slug))}\\`);
        console.log(`  Requested shots ${path.relative(process.cwd(), req)}`);
        console.log(`\n  Then:  node src/cli.js finish ${target} --name "${res.business.name}"\n`);
      }
      return;
    }

    console.log(`Unknown command: ${cmd}`);
    console.log(HELP);
    process.exitCode = 1;
  } catch (e) {
    console.error(`\n✖ ${e.message}\n`);
    if (flags.debug) console.error(e.stack);
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { build, research, finish, assemble, runAudit, batch, parseCsv, parseArgs, writeAssetRequest, slugify };

