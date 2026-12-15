'use strict';
/**
 * Stage 8 engine: audit findings -> scope -> price.
 *
 * Produces BOTH quotes every time:
 *   packageQuote  the nearest MiraiStack package + itemised add-ons
 *   customQuote   what the scope the audit actually justifies costs, built
 *                 from MiraiStack's own add-on rates so the two are
 *                 internally consistent and the gap is defensible
 *
 * When the gap is material the proposal shows them side by side. A package
 * price stretched over a scope it was never designed for is how agencies lose
 * money on their best clients - the comparison makes the choice explicit and
 * leaves it with the buyer.
 */

const PRICING = require('../../config/miraistack-pricing.json');

const ESCALATE_RATIO = 1.35;  // custom scope >35% above package total -> show both
const ESCALATE_ABS = 1200;    // ...and at least this many Rand apart

const money = n => 'R' + Math.round(n).toLocaleString('en-ZA');

/**
 * Recommended site structure, derived from what the audit found.
 * A studio with four services needs four service pages; a single-location
 * clinic does not.
 */
/**
 * Sector shapes the sitemap. A restaurant does not need case-study pages; it
 * needs a menu Google can read and a way to book a table. Proposing "Work /
 * Case studies" to a steakhouse tells the owner the document was generated
 * without looking at their business.
 */
const SECTOR_RX = {
  hospitality: /\b(restaurant|bistro|eatery|cafe|café|coffee|steakhouse|grill|pizzeria|sushi|bar\b|pub\b|tapas|braai|catering|deli|bakery|patisserie|food|dining|hotel|guest ?house|lodge|b&b)\b/i,
  health: /\b(clinic|dental|dentist|medical|doctor|physio|chiropract|optometr|veterinar|pharmac|wellness|therapy|psycholog)\b/i,
  trades: /\b(plumb|electric|builder|construction|roofing|landscap|paving|hvac|aircon|locksmith|pest|cleaning|renovat|handyman)\b/i,
  // "Professional services" in the SA market spans law, accounting, quantity
  // surveying and advisory. They share a buyer journey — credentials, people,
  // then a phone call — so they share a design vocabulary.
  legal: /\b(attorney|attorneys|lawyer|legal|advocate|law firm|conveyanc|notary|accounting|accountant|chartered|auditor|audit|tax|bookkeep|quantity surveyor|surveyors|consult\w*|advisor[sy]?|actuar\w+|compliance|company secretar\w+|insolvency|liquidat\w+)\b/i,
  retail: /\b(shop|store|boutique|retail|nursery|showroom|gallery)\b/i,
};

const SECTOR_PAGES = {
  hospitality: [
    { name: 'Menu', why: 'As real text Google can read and a phone can scroll — not a PDF', type: 'service' },
    { name: 'Book a table', why: 'The single conversion that matters; bookings tracked as a goal', type: 'convert' },
    { name: 'Gallery', why: 'Food and room photography is what decides the visit', type: 'proof' },
    { name: 'About / Our story', why: 'Chef, provenance and what makes the kitchen worth choosing', type: 'trust' },
    { name: 'Find us', why: 'Map, parking, hours and directions — the most-visited page on a restaurant site', type: 'convert' },
  ],
  health: [
    { name: 'Services / Treatments', why: 'A page per treatment so Google can rank each one', type: 'service' },
    { name: 'Book an appointment', why: 'Online booking removes the phone-call barrier', type: 'convert' },
    { name: 'Our team', why: 'Patients choose a practitioner, not a practice', type: 'trust' },
    { name: 'Medical aids & fees', why: 'Answers the question that stops people booking', type: 'trust' },
  ],
  trades: [
    { name: 'Services', why: 'A page per service so Google can rank each one', type: 'service' },
    { name: 'Areas we cover', why: 'Local search intent is where this work is won', type: 'service' },
    { name: 'Recent jobs', why: 'Before-and-after photographs with the result', type: 'proof' },
    { name: 'Get a quote', why: 'A short form plus WhatsApp, tracked as a goal', type: 'convert' },
  ],
  // Practice-area pages are treated as landing pages in this sector — each one
  // targets a distinct, high-intent search and carries its own call to action.
  legal: [
    { name: 'Practice areas', why: 'A landing page per area of work, each targeting its own search intent', type: 'service' },
    { name: 'Our people', why: 'Clients instruct a person, not a firm — profiles with credentials and admission dates', type: 'trust' },
    { name: 'Fees & how we work', why: 'Cost uncertainty is the single biggest barrier to the first call', type: 'trust' },
    { name: 'Insights / Articles', why: 'Demonstrates expertise and earns long-tail search traffic', type: 'service' },
    { name: 'Book a consultation', why: 'Click-to-call first, with a qualifying form as the alternative', type: 'convert' },
  ],
};

/**
 * Score every sector and take the strongest, weighting the fields by how
 * deliberate they are.
 *
 * First-match-wins mis-sorted real prospects: an attorney practising road-
 * accident and medical-negligence claims was classified `health` because the
 * health pattern is tested before the legal one, and quantity surveyors became
 * `trades` on the word "construction". The stated `sector` field is a human
 * decision and must outweigh incidental vocabulary in the page copy.
 */
function sectorOf(business = {}, signals = {}) {
  const fields = [
    { text: business.sector || '', weight: 12 },
    { text: business.name || '', weight: 6 },
    { text: signals.meta?.title || '', weight: 3 },
    { text: (signals.text?.body || '').slice(0, 4000), weight: 1 },
  ];

  let best = { sector: 'generic', score: 0 };
  for (const [sector, rx] of Object.entries(SECTOR_RX)) {
    const g = new RegExp(rx.source, 'gi');
    let score = 0;
    for (const f of fields) {
      if (!f.text) continue;
      const hits = (f.text.match(g) || []).length;
      if (hits) score += f.weight * Math.min(hits, 4);
    }
    if (score > best.score) best = { sector, score };
  }
  return best.sector;
}

function derivePages(signals, scored, business = {}) {
  const pages = [{ name: 'Home', why: 'Rebuilt around one proposition and one call to action' }];
  const sector = sectorOf(business, signals);

  if (SECTOR_PAGES[sector]) {
    let tmpl = SECTOR_PAGES[sector];
    // "Practice areas" is the right noun for attorneys and nobody else. An
    // accountancy or quantity-surveying firm calls them services.
    if (sector === 'legal' && !/\b(attorney|lawyer|law|advocate|conveyanc|notary|legal)\b/i.test(`${business.sector || ''} ${business.name || ''}`)) {
      tmpl = tmpl.map(p => p.name === 'Practice areas'
        ? { ...p, name: 'Services', why: 'A landing page per service, each targeting its own search intent' }
        : p);
    }
    pages.push(...tmpl);
    // Keep any distinctly named offerings found on the existing site.
    const extra = detectServices(signals, business)
      .filter(s => !pages.some(p => p.name.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(p.name.toLowerCase())))
      .slice(0, 2);
    for (const s of extra) pages.push({ name: s, why: 'Already promoted on the current site — given its own page', type: 'service' });
  } else {
    for (const s of detectServices(signals, business).slice(0, 6)) {
      pages.push({ name: s, why: 'Own page so Google can rank it for that service', type: 'service' });
    }
    if (scored.issues.some(i => i.id === 'case-studies')) {
      pages.push({ name: 'Work / Case studies', why: 'Proof of delivery with a result per project', type: 'proof' });
    }
    if (!signals.proof.hasAbout || signals.pages.isSinglePage) {
      pages.push({ name: 'About', why: 'Who the buyer would be working with', type: 'trust' });
    }
  }

  pages.push({ name: 'Contact', why: 'WhatsApp, phone, email and a short form that delivers', type: 'convert' });
  pages.push({ name: 'Privacy policy', why: 'POPIA requirement once a form collects personal information', type: 'legal' });

  // De-duplicate by name, keeping first occurrence.
  const seen = new Set();
  return pages.filter(p => { const k = p.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

/**
 * Pull service names out of headings, accordion triggers and tab labels.
 * On template sites the services are collapsed inside panels and never appear
 * as a heading, so panelTitles matters more than the heading list.
 */
const SERVICE_NOISE = /^(about( us)?|contact( us)?|services|our services|home|clients?|customers?|faq|faqs|menu|social|scroll|testimonials?|reviews?|our work|recent work|portfolio|what we can do|news|blog|team|our team|gallery|pricing|privacy|terms|careers|read more|learn more|view more|see all|get (a )?quote|book now|send|submit|next|previous|close)$/i;

function detectServices(signals, business = {}) {
  const out = new Set();
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const bizName = norm(business.name || signals.brand?.wordmark || '');
  const siteTitle = norm((signals.meta.title || '').split(/[|\-–—:]/)[0]);

  const cands = [
    ...(signals.panelTitles || []),
    ...(signals.headings.h2 || []),
    ...(signals.headings.h3 || []),
    ...(signals.headings.h4 || []),
    // h5 matters: template themes routinely mark service names as h5 inside
    // the services grid, with nothing above them but a section title.
    ...(signals.headings.h5 || []),
  ];

  for (const h of cands) {
    const t = h.replace(/\s+/g, ' ').trim();
    if (!t || t.length < 3 || t.length > 46) continue;
    if (SERVICE_NOISE.test(t)) continue;
    if (/[.!?]$/.test(t)) continue;                    // sentences are copy, not labels
    if (/\?$|^(do|does|can|what|why|how|when|where|who|is|are)\b/i.test(t)) continue; // FAQ questions
    if (t.split(/\s+/).length > 5) continue;
    const n = norm(t);
    if (!n) continue;
    if (bizName && (n === bizName || bizName.includes(n) || n.includes(bizName))) continue; // the company is not a service
    if (siteTitle && n === siteTitle) continue;
    if ([...out].some(x => norm(x) === n)) continue;    // case-insensitive dedupe
    out.add(t);
  }
  return [...out];
}

/** Capabilities the rebuilt site must have, inferred from the failures. */
function deriveCapabilities(signals, scored) {
  const need = new Set(['responsive', 'contactForm', 'ssl', 'social']);
  const failed = new Set(scored.issues.map(i => i.id));

  if (failed.has('analytics') || failed.has('conversion-tracking')) need.add('basicAnalytics');
  if (failed.has('conversion-tracking')) need.add('advancedAnalytics');
  if (failed.has('sitemap') || failed.has('meta-description') || failed.has('title-good') || failed.has('schema')) need.add('advancedSeo');
  if (failed.has('multi-page')) need.add('advancedSeo');
  if (failed.has('testimonials-present') || failed.has('testimonials-real')) need.add('testimonials');
  if (failed.has('case-studies')) need.add('caseStudies');
  if (failed.has('page-weight') || failed.has('js-weight') || failed.has('ttfb')) need.add('speedOpt');
  if (failed.has('h1-descriptive') || failed.has('value-prop')) need.add('customDesign');
  if (signals.proof.clientLogos > 0 || failed.has('client-logos')) need.add('gallery');
  return [...need];
}

function pickPackage(caps, pageCount) {
  const pkgs = PRICING.websitePackages;
  const covers = p => caps.every(c => p.capabilities.includes(c)) && pageCount <= p.maxPages;
  return pkgs.find(covers) || pkgs[pkgs.length - 1];
}

function buildPackageQuote(pkg, pages, caps, signals, scored) {
  const lines = [{
    label: `${pkg.name} website package`,
    detail: pkg.features.slice(0, 4).join(' · '),
    qty: 1, unit: pkg.price, total: pkg.price,
  }];

  const extraPages = Math.max(0, pages.length - pkg.maxPages);
  const addOn = id => PRICING.addOns.find(a => a.id === id);

  if (extraPages > 0) {
    const a = addOn('page');
    lines.push({ label: 'Additional pages', detail: `${extraPages} beyond the ${pkg.maxPages} included`, qty: extraPages, unit: a.price, total: a.price * extraPages });
  }
  // Every page needs copy: these sites have none worth keeping.
  const copyPages = pages.length;
  const copy = addOn('copy');
  lines.push({ label: 'Content writing', detail: `SEO-optimised copy, ${copyPages} pages`, qty: copyPages, unit: copy.price, total: copy.price * copyPages });

  const failed = new Set(scored.issues.map(i => i.id));
  if (failed.has('form-delivers') || failed.has('form-present') || failed.has('form-friction')) {
    const f = addOn('form');
    lines.push({ label: 'Form integration', detail: 'Working enquiry form delivering to your inbox', qty: 1, unit: f.price, total: f.price });
  }
  if (!signals.brand.logoUrl && !signals.brand.wordmark) {
    const l = addOn('logo');
    lines.push({ label: 'Logo design', detail: 'No usable logo asset found on the current site', qty: 1, unit: l.price, total: l.price, optional: true });
  }

  const subtotal = lines.filter(l => !l.optional).reduce((a, l) => a + l.total, 0);
  return { pkg, lines, subtotal, optional: lines.filter(l => l.optional) };
}

function buildCustomQuote(pages, signals, scored) {
  const C = PRICING.customScope;
  const failed = new Set(scored.issues.map(i => i.id));
  const critical = scored.issues.filter(i => i.sev === 'critical');
  const lines = [];

  if (critical.length) {
    lines.push({
      label: 'Phase 0 - Emergency fixes',
      detail: `${critical.length} critical defect${critical.length > 1 ? 's' : ''} fixed on the current site in week one`,
      total: C.emergencyFixesBase,
      phase: 0,
    });
  }
  lines.push({ label: 'Discovery & content strategy', detail: 'Proposition, sitemap, keyword mapping, copy plan', total: C.discoveryStrategy, phase: 1 });
  lines.push({ label: 'Design & build', detail: `${pages.length} pages, mobile-first, accessible`, qty: pages.length, unit: C.perPageDesignBuild, total: C.perPageDesignBuild * pages.length, phase: 2 });
  lines.push({ label: 'Copywriting', detail: `${pages.length} pages of SEO-optimised copy`, qty: pages.length, unit: C.perPageCopy, total: C.perPageCopy * pages.length, phase: 2 });

  if (failed.has('sitemap') || failed.has('robots') || failed.has('meta-description') || failed.has('title-good')) {
    lines.push({ label: 'SEO foundation', detail: 'Titles, descriptions, sitemap, robots, canonical, Search Console', total: C.seoFoundationSetup, phase: 2 });
  }
  if (failed.has('schema')) lines.push({ label: 'Structured data', detail: 'LocalBusiness / Service schema for rich results', total: C.schemaSetup, phase: 2 });
  if (failed.has('analytics') || failed.has('conversion-tracking')) {
    lines.push({ label: 'Analytics & goal tracking', detail: 'GA4 with enquiry, call-click and WhatsApp-click goals', total: C.analyticsSetup, phase: 2 });
  }
  if (failed.has('case-studies')) {
    lines.push({ label: 'Case study build', detail: '3 case studies, each with sector, problem and result', qty: 3, unit: C.caseStudyBuild, total: C.caseStudyBuild * 3, phase: 2 });
  }
  if (failed.has('zoom-enabled') || failed.has('image-health') || (signals.a11y.inputsWithoutLabel || 0) > 0) {
    lines.push({ label: 'Accessibility remediation', detail: 'Alt text, labels, zoom, contrast, keyboard navigation', total: C.accessibilityRemediation, phase: 2 });
  }
  if (failed.has('page-weight') || failed.has('js-weight')) {
    lines.push({ label: 'Speed optimisation', detail: 'Core Web Vitals pass; remove heavy effect bundles', total: C.speedOptimisation, phase: 2 });
  }
  lines.push({ label: 'Launch & migration', detail: 'Staging review, 2 revision rounds, zero-downtime launch', total: C.migrationLaunch, phase: 3 });

  const subtotal = lines.reduce((a, l) => a + l.total, 0);
  return { lines, subtotal };
}

function pickHosting(caps, pages) {
  const h = PRICING.hosting;
  if (pages.length >= 8 || caps.includes('advancedAnalytics')) return h[2];
  if (pages.length >= 5 || caps.includes('advancedSeo')) return h[1];
  return h[0];
}

function pickSeo(scored) {
  const s = PRICING.seoPackages;
  if (scored.categories.findability.normalised <= 4) return s[1];  // badly broken -> Growth
  if (scored.categories.findability.normalised <= 9) return s[0];
  return null;
}

/**
 * @returns full quote object consumed by the DOCX writer
 */
function quote(signals, scored, opts = {}) {
  const pages = derivePages(signals, scored, opts.business || {});
  const caps = deriveCapabilities(signals, scored);
  const pkg = pickPackage(caps, pages.length);
  const packageQuote = buildPackageQuote(pkg, pages, caps, signals, scored);
  const customQuote = buildCustomQuote(pages, signals, scored);
  const hosting = pickHosting(caps, pages);
  const seo = pickSeo(scored);

  const gap = customQuote.subtotal - packageQuote.subtotal;
  const ratio = packageQuote.subtotal ? customQuote.subtotal / packageQuote.subtotal : 1;
  const escalate = ratio >= ESCALATE_RATIO && gap >= ESCALATE_ABS;

  return {
    pages, caps, hosting, seo,
    packageQuote, customQuote,
    escalate, gap, ratio: Math.round(ratio * 100) / 100,
    recommended: escalate ? 'custom' : 'package',
    recommendedTotal: escalate ? customQuote.subtotal : packageQuote.subtotal,
    benchmark: PRICING.marketBenchmark,
    paymentTerms: PRICING.paymentTerms,
    offers: PRICING.offers,
    currency: PRICING.symbol,
    rationale: escalate
      ? `The audit found ${scored.issues.filter(i => i.sev === 'critical').length} critical and ${scored.issues.filter(i => i.sev === 'high').length} high-priority defects across ${pages.length} pages of recommended structure. That is ${Math.round((ratio - 1) * 100)}% more work than the ${pkg.name} package is scoped for, so both are shown: the package as the entry point, and the full scope as what the findings actually justify.`
      : `The ${pkg.name} package plus itemised add-ons covers the scope the audit justifies. No escalation needed.`,
    money,
  };
}

module.exports = { quote, derivePages, detectServices, deriveCapabilities, pickPackage, pickHosting, pickSeo, sectorOf, SECTOR_PAGES, money, PRICING, ESCALATE_RATIO };
