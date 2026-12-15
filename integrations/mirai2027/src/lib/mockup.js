'use strict';
/**
 * Stage 4 - a working HTML mock-up of the proposed homepage.
 *
 * Not a drawing: real, responsive HTML the prospect can open in a browser,
 * built with THEIR logo, THEIR colours and THEIR service names. Recognising
 * their own brand in a better layout is what converts an audit into a sale.
 *
 * Design rules enforced here:
 *   - the brightest colour on the page is reserved for the primary CTA
 *   - every section answers one buyer question
 *   - proof appears above the fold
 *   - contact is never more than one click away
 */

const fs = require('fs');
const path = require('path');
const { isBrandCandidate, isFrameworkDefault } = require('./brand');

// ---------------------------------------------------------------- colour utils
const hex2rgb = h => {
  const m = h.replace('#', '');
  const n = m.length === 3 ? m.split('').map(c => c + c).join('') : m;
  return [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16));
};
const rgb2hex = ([r, g, b]) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lum = hex => { const [r, g, b] = hex2rgb(hex).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const sat = hex => { const [r, g, b] = hex2rgb(hex); return (Math.max(r, g, b) - Math.min(r, g, b)) / 255; };
const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
const darken = (h, t) => mix(h, '#000000', t);
const lighten = (h, t) => mix(h, '#ffffff', t);

/** Readable text colour for a given background. */
const onColor = bg => (contrast(bg, '#ffffff') >= 4.5 ? '#ffffff' : '#0d0d0d');

/**
 * Build a usable palette from whatever the crawler scraped.
 * Falls back to a restrained neutral scheme rather than inventing a brand.
 */
function palette(brandIn = {}) {
  const all = (brandIn.colors || []).map(c => c.hex).filter(Boolean);

  // Colours already ordered by brand.resolve(): content pack, then logo, then
  // page styles with framework defaults removed. Filter again here so a direct
  // call to render() cannot slip a theme default through.
  const found = all.filter(isBrandCandidate);

  // Ink: the brand's own darkest tone, so even a monochrome page is tinted by
  // this business rather than sitting on a stock charcoal.
  const darks = all.filter(c => lum(c) < 0.25).sort((a, b) => lum(a) - lum(b));
  const ink = brandIn.darkest || darks[0] || '#14161a';

  // First surviving candidate wins — it came from the logo, or from a colour
  // the site's designer set on purpose (theme-color, --primary, button).
  const accentIsReal = found.length > 0;

  // NO STOCK BLUE. Where a business has no brand colour — a white wordmark on a
  // dark header is a deliberate, common choice — the page goes monochrome and
  // lets typography and photography carry it. Inventing an accent is precisely
  // what makes a mock-up look machine-generated.
  let accent = accentIsReal ? found[0] : darken(ink, 0.08);

  // Guarantee the CTA is legible whatever we inherited.
  if (contrast(accent, '#ffffff') < 3 && contrast(accent, '#0d0d0d') < 3) accent = darken(accent, 0.25);

  // A design kit states each colour's role explicitly, so its tokens replace
  // the derived neutrals rather than merely seeding the accent.
  const T = brandIn.tokens || {};

  return {
    accent: T.primary || accent,
    accentText: onColor(T.primary || accent),
    accentDark: darken(T.primary || accent, 0.18),
    accentSoft: lighten(T.primary || accent, 0.9),
    highlight: T.accent || '',
    ink: T.text || ink,
    body: T.text ? mix(T.text, '#ffffff', 0.28) : '#41474f',
    muted: T.muted || '#6b737d',
    line: T.border ? lighten(T.border, 0.55) : '#e3e7ec',
    bg: T.surface || '#ffffff',
    bgAlt: T.background || '#f6f8fa',
    dark: T.text || ink,
    darkText: '#f2f4f7',
    inherited: found.slice(0, 6),
    accentIsReal: accentIsReal || !!T.primary,
    fromKit: !!T.primary,
  };
}

const rgbaOf = (hex, a) => { const [r, g, b] = hex2rgb(hex); return `rgba(${r},${g},${b},${a})`; };

/**
 * A design kit's contrast checks assume the button sits on a light surface.
 * Several fine-dining kits set a near-black primary, which then vanishes
 * against the dark scrim of a photographic hero. Where that happens, swap the
 * hero's primary button for the kit's secondary accent — or white — keeping the
 * stated primary everywhere else on the page.
 */
function heroCtaOverride(p) {
  // Only the flat brand panel puts a button on a dark ground now — with the
  // editorial split, type never sits over a photograph at all.
  //
  // Threshold measured across the kits rather than guessed: a saturated brand
  // colour reads clearly as a large filled button well below the 3:1 used for
  // text. Everything legible scored 2.08 or above, everything that failed
  // scored 2.00 or below.
  const ground = darken(mix(p.accent, p.ink, 0.45), 0.55);
  if (contrast(p.accent, ground) >= 2.05) return '';
  const alt = (p.highlight && contrast(p.highlight, ground) >= 2.05) ? p.highlight : '#ffffff';
  return `.hero.panel .btn-primary{background:${alt};color:${onColor(alt)}}
  .hero.panel .btn-primary:hover{background:${darken(alt, 0.1)}}`;
}

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Sector vocabulary. A restaurant homepage does not have "Services", "Work"
 * and "Request a callback" - it has a menu, a booking and a map. Using the
 * wrong nouns is the fastest way to make a mock-up look auto-generated.
 */
const VOCAB = {
  hospitality: {
    nav: [['#services', 'Menu'], ['#work', 'Gallery'], ['#process', 'Visiting'], ['#faq', 'FAQ']],
    cardTitle: 'Book a table',
    cardFields: ['Your name', 'Date & time', 'Number of guests'],
    cardNote: 'Confirmed the same day. No booking fee.',
    servicesEyebrow: 'The menu',
    servicesHeading: 'What we cook',
    servicesIntro: 'On the page as real text, so every dish can be found by someone searching for it.',
    workEyebrow: 'The room',
    workHeading: 'What an evening looks like',
    processEyebrow: 'Visiting us',
    processHeading: 'How booking works',
    processIntro: 'The practical answers people want before they commit to a table.',
    contactHeading: 'Book a table',
    contactIntro: 'Reserve online, call, or send a WhatsApp, whichever is easiest.',
    formFields: [['Name', 'Your name'], ['Phone', 'How we confirm'], ['Date, time & guests', 'e.g. Friday 19:30, 4 people']],
    formBtn: 'Request a booking',
    formNote: 'Goes straight to the front of house — and is tracked as a booking.',
    reassurance: 'Confirmed the same day. Walk-ins welcome when we have space.',
  },
  health: {
    nav: [['#services', 'Treatments'], ['#work', 'Our practice'], ['#process', 'Your visit'], ['#faq', 'FAQ']],
    cardTitle: 'Request an appointment',
    cardFields: ['Your name', 'Phone number', 'What do you need help with?'],
    cardNote: 'Confidential. We reply the same working day.',
    servicesEyebrow: 'Treatments', servicesHeading: 'How we can help',
    servicesIntro: 'Each treatment explained in plain language, with what to expect.',
    contactHeading: 'Book an appointment',
    formFields: [['Name', 'Your name'], ['Phone or email', 'How we reach you'], ['How can we help?', 'A sentence is enough']],
    formBtn: 'Request appointment',
    formNote: 'Confidential, and tracked so nothing is missed.',
  },
  generic: {
    nav: [['#services', 'Services'], ['#work', 'Work'], ['#process', 'How it works'], ['#faq', 'FAQ']],
    cardTitle: 'Request a callback',
    cardFields: ['Your name', 'Phone number', 'What do you need?'],
    cardNote: 'Three fields. No forms that go nowhere.',
    servicesEyebrow: 'What we do', servicesHeading: 'Services',
    servicesIntro: 'Visible on the page — no clicking required to find out what we offer.',
    workEyebrow: 'Recent work', workHeading: 'Proof, not promises',
    processEyebrow: 'How a project runs', processHeading: 'What happens when you get in touch',
    processIntro: 'The question that stops most people enquiring is "then what?". Here is the answer.',
    contactHeading: 'Tell us what you need',
    contactIntro: 'Whichever way you prefer. We reply within one working day.',
    formFields: [['Name', 'Your name'], ['Email or phone', 'How we reach you'], ['What do you need?', 'A sentence is enough']],
    formBtn: 'Send enquiry',
    formNote: 'Delivered straight to the inbox — and tracked as a goal.',
  },
};
VOCAB.trades = { ...VOCAB.generic, cardTitle: 'Get a free quote', cardFields: ['Your name', 'Phone number', 'What needs doing?'], formBtn: 'Request a quote' };

/**
 * Professional services (attorneys, accountants, quantity surveyors).
 *
 * From Sept 2026 sector research: for legal and advisory work a phone call
 * converts to a retained client far better than a form submission, and the
 * highest-performing firms put click-to-call above everything else. A free
 * consultation removes the financial barrier and lifts lead-to-consultation
 * conversion sharply. Practice-area pages are treated as landing pages.
 *
 * Unlike hospitality, a slightly longer form is an ASSET here: in high-trust
 * niches a qualifying form establishes authority and filters the enquiry, so
 * the three-field rule does not apply.
 */
VOCAB.legal = {
  ...VOCAB.generic,
  nav: [['#services', 'Practice areas'], ['#work', 'Our team'], ['#process', 'How we work'], ['#faq', 'FAQ']],
  cta: 'Book a free consultation',
  cta2: 'Call the office',
  cardTitle: 'Request a consultation',
  cardFields: ['Your name', 'Phone number', 'What is the matter about?'],
  cardNote: 'Confidential. No obligation, and no fee for the first conversation.',
  reassurance: 'The first consultation is free and confidential. We reply the same working day.',
  servicesEyebrow: 'Practice areas',
  servicesHeading: 'How we can help',
  servicesIntro: 'Each area of work explained plainly, with what to expect and what it costs.',
  workEyebrow: 'The people',
  workHeading: 'Who you would be working with',
  processEyebrow: 'How we work',
  processHeading: 'What happens after you get in touch',
  processIntro: 'The uncertainty about process and cost is what stops most people making the call.',
  contactHeading: 'Speak to us',
  contactIntro: 'Call the office, send a WhatsApp, or request a call back — whichever suits.',
  formFields: [['Name', 'Your name'], ['Phone', 'Best number to reach you'], ['How can we help?', 'A sentence about the matter is enough']],
  formBtn: 'Request a consultation',
  formNote: 'Confidential, and tracked so no enquiry is missed.',
};
VOCAB.retail = { ...VOCAB.generic, nav: [['#services', 'Shop'], ['#work', 'Gallery'], ['#process', 'Visiting'], ['#faq', 'FAQ']] };

// Primary/secondary button wording per sector.
VOCAB.hospitality.cta = 'Book a table';
VOCAB.hospitality.cta2 = 'See the menu';
VOCAB.health.cta = 'Book an appointment';
VOCAB.health.cta2 = 'Our treatments';
VOCAB.trades.cta = 'Get a free quote';
VOCAB.trades.cta2 = 'What we do';
VOCAB.generic.cta = 'Book a free consultation';
VOCAB.generic.cta2 = 'See our work';
VOCAB.legal.cta = 'Request a consultation';
VOCAB.retail.cta = 'Visit the shop';

/**
 * Fallback hero copy when no content pack is supplied.
 *
 * The previous fallback stitched the sector and town into an agency sentence
 * and produced "Restaurant - Afro-Portuguese / Mediterranean for Umhlanga that
 * need it done properly" — unusable, and worse than no headline at all.
 *
 * These replacements are deliberately modest: they state only what the crawl
 * already established (what the business is, where it is) and describe the
 * proposed SITE rather than making claims about the food, the service or the
 * prices that nobody has verified. Real copy still belongs in a content pack.
 */
function heroCopy(sector, business) {
  const where = business.location || '';
  // "Restaurant - Afro-Portuguese / Mediterranean" -> "Afro-Portuguese and Mediterranean"
  const trade = String(business.sector || '')
    .replace(/^(restaurant|cafe|café|bar|shop|store|practice|clinic|firm)\s*[-–—:]\s*/i, '')
    .replace(/\s*[\/&]\s*/g, ' and ')
    .replace(/\s+/g, ' ')
    .trim();

  if (sector === 'hospitality') {
    // Don't append "dining" to a trade that already carries it: a sector of
    // "Restaurant - fine dining" was producing "Fine dining dining in Umhlanga".
    const noun = /\b(dining|cuisine|food|kitchen|eatery|restaurant|bistro|grill|cafe|café)\b/i.test(trade) ? '' : ' dining';
    return {
      headline: trade
        ? `${trade.charAt(0).toUpperCase() + trade.slice(1)}${noun}${where ? ` in ${where}` : ''}.`
        : `A table waiting${where ? ` in ${where}` : ''}.`,
      subhead: 'See the menu, check the hours and book a table — in under a minute, on any phone.',
    };
  }
  if (sector === 'health') {
    return {
      headline: trade ? `${trade.charAt(0).toUpperCase() + trade.slice(1)}${where ? ` in ${where}` : ''}.` : `Care${where ? ` in ${where}` : ''}.`,
      subhead: 'Find the treatment you need, see the fees, and book an appointment online.',
    };
  }
  if (sector === 'trades') {
    return {
      headline: trade ? `${trade.charAt(0).toUpperCase() + trade.slice(1)}${where ? ` across ${where}` : ''}.` : `Reliable work${where ? ` across ${where}` : ''}.`,
      subhead: 'Tell us what needs doing and get a written quote — no call-out charge to ask.',
    };
  }
  return {
    headline: trade
      ? `${trade.charAt(0).toUpperCase() + trade.slice(1)}${where ? ` in ${where}` : ''}.`
      : 'A website that brings you enquiries.',
    subhead: 'Clear pricing, fast turnaround, and someone who answers the phone.',
  };
}

/**
 * Persistent mobile action bar. Every entry carries a `data-goal` so the GA4
 * events promised in the proposal are visibly wired, not merely described.
 */
function stickyBar({ phone, wa, ctaPrimary }) {
  const items = [];
  if (phone) items.push(`<a href="tel:${esc(phone.replace(/\s/g, ''))}" data-goal="call_click">Call</a>`);
  if (wa) items.push(`<a class="wa" href="https://wa.me/${esc(wa)}" data-goal="whatsapp_click">WhatsApp</a>`);
  items.push(`<a class="primary" href="#contact" data-goal="cta_click">${esc(ctaPrimary)}</a>`);
  return `<nav class="sticky-cta" aria-label="Quick contact">${items.join('')}</nav>`;
}

/**
 * LocalBusiness structured data. The audit charges these prospects for its
 * absence, so the mock-up must actually ship it.
 */
function localBusinessSchema({ name, business, sector, subhead, heroImg }) {
  const TYPE = { hospitality: 'Restaurant', health: 'MedicalBusiness', trades: 'HomeAndConstructionBusiness', legal: 'ProfessionalService', retail: 'Store' };
  const s = {
    '@context': 'https://schema.org',
    '@type': TYPE[sector] || 'LocalBusiness',
    name,
    description: subhead,
  };
  if (business.location) s.address = { '@type': 'PostalAddress', addressLocality: business.location, addressCountry: 'ZA' };
  if (business.phone) s.telephone = business.phone;
  if (business.email) s.email = business.email;
  if (business.website) s.url = business.website;
  if (heroImg) s.image = heroImg.rel;
  if (sector === 'hospitality') s.acceptsReservations = true;
  return s;
}

/**
 * @param {object} o
 * @param {object} o.business  { name, sector, location, phone, email, whatsapp }
 * @param {object} o.signals   crawler output (for logo, colours, services)
 * @param {object} o.content   { headline, subhead, cta, services[], caseStudies[], faqs[], proofPoints[] }
 */
function render({ business, signals, content, sector, images }) {
  const p = palette(signals.brand || {});
  const c = content || {};
  const V = VOCAB[sector] || VOCAB.generic;
  const img = images || null;
  const heroImg = img && img.hero ? img.hero : null;
  const galleryImgs = img && img.gallery ? img.gallery : [];
  const name = business.name || signals.brand.wordmark || 'Your business';
  const logo = signals.brand.logoUrl || '';
  const phone = business.phone || '';
  const email = business.email || '';
  const wa = business.whatsapp || (phone ? phone.replace(/[^\d]/g, '') : '');

  /**
   * Design levers, set per industry from design research.
   *
   * One template applied to every sector is what makes output look
   * machine-generated. A law firm and a steakhouse should not share a hero
   * treatment, a typeface or a corner radius — the conventions of each sector
   * are part of what makes a page read as credible to its buyers.
   */
  const D = {
    heroStyle: heroImg ? 'photo' : 'plain',   // photo | split | plain
    fontHeading: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
    fontBody: "'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif",
    radius: '14px',
    headingWeight: 750,
    headingTracking: '-.02em',
    uppercaseEyebrow: true,
    ...(c.design || {}),
  };
  const googleFonts = (c.design && c.design.googleFonts) || '';

  const fallback = heroCopy(sector, business);
  const headline = c.headline || fallback.headline;
  const subhead = c.subhead || fallback.subhead;
  const ctaPrimary = c.cta || V.cta || 'Get in touch';
  const ctaSecondary = c.cta2 || V.cta2 || 'See our work';
  const services = (c.services && c.services.length ? c.services : []).slice(0, 6);
  const cases = (c.caseStudies || []).slice(0, 3);
  const faqs = (c.faqs || []).slice(0, 5);
  const proof = (c.proofPoints || []).slice(0, 4);
  const steps = c.process || [
    { t: 'Get in touch', d: 'Tell us what you need. We reply within one working day.' },
    { t: 'Fixed quote', d: 'A written scope and price before any work starts.' },
    { t: 'We deliver', d: 'Regular updates, no surprises, agreed timeline.' },
    { t: 'Aftercare', d: 'We stay reachable once the job is done.' },
  ];

  // A logo without an alpha channel carries a baked-in background. The design
  // kit states which colour it must sit on; placing a white-matted JPEG
  // straight onto a tinted header is the kind of detail that makes a mock-up
  // look careless.
  const ls = c.logoSpec || null;
  const logoPad = ls && !ls.hasAlpha && ls.displayBackground
    ? ` style="background:${esc(ls.displayBackground)};padding:6px 10px;border-radius:4px"`
    : '';
  const logoMark = logo
    ? `<span class="logo-wrap"${logoPad}><img src="${esc(logo)}" alt="${esc(name)}" class="logo-img"${ls && ls.width ? ` width="${ls.width}" height="${ls.height}"` : ''}></span>`
    : `<span class="logo-word">${esc(name)}</span>`;

  const contactRow = [
    wa && `<a class="chip chip-wa" href="https://wa.me/${esc(wa)}" data-goal="whatsapp_click"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.8 14.2c-.2.7-1.4 1.3-2 1.4-.5.1-1.1.1-1.8-.1-.4-.1-1-.3-1.7-.6-3-1.3-4.9-4.3-5-4.5-.2-.2-1.2-1.6-1.2-3s.7-2.1 1-2.4c.3-.3.6-.4.8-.4h.6c.2 0 .4 0 .7.5l.9 2.2c.1.2.1.4 0 .6l-.4.6-.3.3c-.1.1-.3.3-.1.6.2.3.8 1.4 1.8 2.3 1.2 1.1 2.2 1.4 2.5 1.6.3.1.5.1.6-.1l.9-1c.2-.2.4-.2.6-.1l2 1c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg>WhatsApp</a>`,
    phone && `<a class="chip" href="tel:${esc(phone.replace(/\s/g, ''))}" data-goal="call_click">${esc(phone)}</a>`,
    email && `<a class="chip" href="mailto:${esc(email)}" data-goal="email_click">${esc(email)}</a>`,
  ].filter(Boolean).join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name)} — proposed homepage</title>
${googleFonts ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${esc(googleFonts)}">` : ''}
<meta name="description" content="${esc(subhead.slice(0, 155))}">
<meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="${esc(subhead.slice(0, 155))}">
<meta property="og:type" content="website">
${heroImg ? `<meta property="og:image" content="${esc(heroImg.rel)}">
<link rel="preload" as="image" href="${esc(heroImg.rel)}" fetchpriority="high">` : ''}
<style>
  :root{
    --accent:${p.accent}; --accent-text:${p.accentText}; --accent-dark:${p.accentDark}; --accent-soft:${p.accentSoft};
    --ink:${p.ink}; --body:${p.body}; --muted:${p.muted}; --line:${p.line};
    --bg:${p.bg}; --bg-alt:${p.bgAlt}; --dark:${p.dark}; --dark-text:${p.darkText};
    --radius:${D.radius}; --maxw:1160px;
    --sans:${D.fontBody};
    --display:${D.fontHeading};
  }
  *{box-sizing:border-box}
  html{-webkit-text-size-adjust:100%}
  body{margin:0;font-family:var(--sans);color:var(--body);background:var(--bg);line-height:1.6;font-size:17px;-webkit-font-smoothing:antialiased}
  h1,h2,h3,h4{color:var(--ink);font-family:var(--display);line-height:1.15;margin:0 0 .5em;letter-spacing:${D.headingTracking};font-weight:${D.headingWeight}}
  h1{font-size:clamp(2.1rem,4.6vw,3.6rem);letter-spacing:-.033em}
  h2{font-size:clamp(1.6rem,2.9vw,2.35rem);letter-spacing:-.025em}
  h3{font-size:1.16rem;font-weight:700}
  p{margin:0 0 1em}
  a{color:inherit}
  img{max-width:100%;height:auto;display:block}
  .wrap{max-width:var(--maxw);margin:0 auto;padding:0 24px}
  /* Section label. Sentence case, no tracking, no uppercase — a tracked-out
     ALL-CAPS eyebrow above every heading is the single most recognisable tell
     of a generated page, and it carries no information the heading lacks.
     Kept only where it genuinely names a different kind of content, and set as
     a quiet rule-and-label rather than a shouted one. */
  .eyebrow{font-size:.84rem;font-weight:600;color:var(--muted);margin:0 0 .7em;
           padding-left:14px;border-left:2px solid var(--accent);line-height:1.3}

  /* ---- buttons: the accent is spent ONLY here ---- */
  .btn{display:inline-flex;align-items:center;gap:.5rem;padding:.92rem 1.6rem;border-radius:10px;
       font-weight:700;font-size:1rem;text-decoration:none;border:2px solid transparent;transition:.15s;white-space:nowrap}
  .btn-primary{background:var(--accent);color:var(--accent-text);box-shadow:0 6px 20px -6px color-mix(in srgb,var(--accent) 60%,transparent)}
  .btn-primary:hover{background:var(--accent-dark)}
  .btn-ghost{border-color:var(--line);color:var(--ink);background:var(--bg)}
  .btn-ghost:hover{border-color:var(--ink)}

  /* ---- header ---- */
  header{position:sticky;top:0;z-index:50;background:rgba(255,255,255,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
  .nav{display:flex;align-items:center;gap:28px;height:74px}
  .logo-wrap{display:inline-flex;align-items:center}
  .logo-img{max-height:40px;width:auto;display:block}
  .logo-word{font-weight:800;font-size:1.25rem;color:var(--ink);letter-spacing:-.02em}
  .nav-links{display:flex;gap:26px;margin-left:auto;font-size:.95rem;font-weight:600}
  .nav-links a{text-decoration:none;color:var(--body)}
  .nav-links a:hover{color:var(--accent)}
  .nav .btn{padding:.62rem 1.15rem;font-size:.93rem}

  /* ---- hero ----
     EDITORIAL SPLIT. Type sits on paper; the photograph occupies its own
     column at full fidelity and bleeds to the viewport edge. Nothing is laid
     over the image.

     The previous treatment washed a 95%-opacity scrim across a full-bleed
     photograph and set the headline on top of it. For a restaurant that
     inverts the argument — the food IS the product, and it was being buried to
     make room for type. It also produced an identical silhouette for every
     prospect regardless of brand.

     One rule governs the right column: it holds EITHER the photograph OR the
     enquiry form. Never a photograph with type on top of it. */
  .hero{
    --hero-ink:var(--ink); --hero-body:var(--body); --hero-muted:var(--muted); --hero-line:var(--line);
    background:var(--bg-alt);
    border-bottom:1px solid var(--line);
  }
  .hero-inner{
    display:grid;
    grid-template-columns:1.04fr .96fr;
    align-items:stretch;
    min-height:clamp(430px, 58vh, 620px);
  }
  /* Left padding tracks the container so the copy lines up with every section
     below it, while the media column runs to the edge of the screen. */
  .hero-copy{
    display:flex; flex-direction:column; justify-content:center;
    padding:64px 56px 64px max(24px, calc((100vw - var(--maxw)) / 2 + 24px));
  }
  .hero-media{margin:0;position:relative;overflow:hidden;background:var(--line)}
  .hero-media img{width:100%;height:100%;object-fit:cover;display:block}

  /* No-photograph variant: the form takes the right column against a flat
     brand ground. Flat, not a gradient wash — decoration that carries no
     information is the thing to cut. */
  /* Ground is a deep tint of the firm's OWN colour, not a neutral near-black.
     Darkening the ink token gave every firm the same #131313 regardless of
     brand — a tinted near-black standing in for black is a recognisable tell.
     Mixing the accent into the ink first yields a deep aubergine for a purple
     brand, oxblood for a red one, olive for a gold one. */
  .hero.panel{background:${darken(mix(p.accent, p.ink, 0.45), 0.55)};border-bottom:none;
    --hero-ink:#fff; --hero-body:rgba(255,255,255,.88); --hero-muted:rgba(255,255,255,.60); --hero-line:rgba(255,255,255,.2);}
  .hero.panel .hero-copy{padding-right:48px}
  .hero.panel .btn-ghost{border-color:rgba(255,255,255,.5);color:#fff;background:transparent}
  .hero.panel .btn-ghost:hover{border-color:#fff;background:rgba(255,255,255,.1)}
  .hero.panel .hero-card{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);box-shadow:none}
  .hero.panel .hero-card .field{background:rgba(255,255,255,.09);border-color:rgba(255,255,255,.2)}
  ${heroCtaOverride(p)}

  .hero h1{color:var(--hero-ink)}
  .hero p.lede{font-size:1.15rem;max-width:42ch;color:var(--hero-body)}
  .hero .reassure{color:var(--hero-muted)}
  .hero-cta{display:flex;gap:12px;flex-wrap:wrap;margin:28px 0 22px}
  .reassure{font-size:.92rem;color:var(--hero-muted);margin:0}

  /* Facts, set as a row of short statements against a single rule rather than
     three boxed cards. */
  .proof-strip{display:flex;gap:30px;flex-wrap:wrap;margin-top:32px;padding-top:22px;border-top:1px solid var(--hero-line)}
  .proof-strip .n{font-size:1.45rem;font-weight:650;color:var(--hero-ink);line-height:1;letter-spacing:-.015em}
  .proof-strip .l{font-size:.84rem;color:var(--hero-muted);margin-top:6px;max-width:19ch;line-height:1.4}

  .img-note{font-size:.74rem;color:var(--hero-muted);margin:24px 0 0}

  .hero-card{align-self:center;margin:48px max(24px, calc((100vw - var(--maxw)) / 2 + 24px)) 48px 0;
    background:${darken(p.dark, 0.42)};color:var(--dark-text);border-radius:var(--radius);padding:30px;
    box-shadow:0 20px 50px -28px rgba(0,0,0,.5)}
  .hero-card h3{color:#fff;font-size:1.04rem;margin-bottom:1rem}
  .hero-card .field{background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.16);border-radius:calc(var(--radius) - 2px);padding:.78rem .9rem;margin-bottom:10px;font-size:.93rem;color:rgba(255,255,255,.55)}
  .hero-card .btn{width:100%;justify-content:center;margin-top:6px}
  .hero-card .note{font-size:.8rem;color:rgba(255,255,255,.55);margin:12px 0 0;text-align:center}

  /* ---- generic sections ---- */
  section{padding:74px 0}
  .alt{background:var(--bg-alt)}
  .sec-head{max-width:62ch;margin-bottom:44px}
  .sec-head p{font-size:1.06rem;margin:0}
  .grid{display:grid;gap:22px}
  .g3{grid-template-columns:repeat(3,1fr)}
  .g4{grid-template-columns:repeat(4,1fr)}
  .card{background:var(--bg);border:1px solid var(--line);border-radius:var(--radius);padding:26px;transition:.15s}
  .card:hover{border-color:var(--accent);transform:translateY(-2px)}
  .card p{font-size:.95rem;margin-bottom:.9em}
  .card .more{font-weight:700;font-size:.9rem;color:var(--accent);text-decoration:none}
  .num{width:34px;height:34px;border-radius:9px;background:var(--accent);color:var(--accent-text);
       display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.92rem;margin-bottom:15px}

  /* ---- trusted by ---- */
  .trust{padding:30px 0;border-block:1px solid var(--line);background:var(--bg)}
  .trust-row{display:flex;align-items:center;gap:38px;flex-wrap:wrap;justify-content:center}
  .trust-row span{font-size:.78rem;letter-spacing:.12em;text-transform:uppercase;color:var(--muted);font-weight:700}
  .trust-logo{height:30px;opacity:.55;filter:grayscale(1)}

  /* ---- gallery ---- */
  .gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
  .gallery figure{margin:0;border-radius:var(--radius);overflow:hidden;border:1px solid var(--line);background:var(--bg-alt)}
  .gallery img{aspect-ratio:3/2;object-fit:cover;width:100%;display:block;transition:.3s}
  .gallery figure:hover img{transform:scale(1.03)}
  .gallery figcaption{padding:11px 14px;font-size:.85rem;font-weight:650;color:var(--ink)}
  .gallery .wide{grid-column:span 3}
  .gallery .wide img{aspect-ratio:21/9}
  .disclose{font-size:.78rem;color:var(--muted);margin:16px 0 0;font-style:italic}

  /* ---- case studies ---- */
  .case{border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;background:var(--bg)}
  .case .thumb{aspect-ratio:16/10;background:linear-gradient(135deg,var(--accent-soft),var(--bg-alt));
               display:flex;align-items:center;justify-content:center;color:var(--muted);font-size:.82rem;font-weight:600}
  .case .thumb img{width:100%;height:100%;object-fit:cover;display:block}
  .case .body{padding:22px}
  .case .sector{font-size:.72rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--accent);margin-bottom:9px}
  .case .result{margin-top:13px;padding-top:13px;border-top:1px solid var(--line);font-weight:700;color:var(--ink);font-size:.93rem}

  /* ---- testimonial + award ---- */
  .quote-grid{display:grid;grid-template-columns:1.5fr 1fr;gap:26px;align-items:stretch}
  blockquote{margin:0;background:var(--bg);border:1px solid var(--line);border-left:4px solid var(--accent);
             border-radius:var(--radius);padding:32px;font-size:1.1rem;color:var(--ink)}
  blockquote footer{margin-top:17px;font-size:.88rem;color:var(--muted);font-weight:600}
  .award{background:var(--dark);color:var(--dark-text);border-radius:var(--radius);padding:32px;display:flex;flex-direction:column;justify-content:center}
  .award .t{font-size:1.12rem;font-weight:750;color:#fff;margin-bottom:7px}
  .award .s{font-size:.9rem;color:rgba(255,255,255,.66)}

  /* ---- faq ---- */
  .faq-item{border-bottom:1px solid var(--line);padding:20px 0}
  .faq-item h3{margin-bottom:.45em}
  .faq-item p{font-size:.96rem;margin:0;color:var(--body)}

  /* ---- contact ---- */
  .contact{background:var(--dark);color:var(--dark-text)}
  .contact h2{color:#fff}
  .contact .sec-head p{color:rgba(255,255,255,.72)}
  .contact-grid{display:grid;grid-template-columns:1fr 1fr;gap:48px}
  .chips{display:flex;flex-direction:column;gap:12px;margin:26px 0 0}
  .chip{display:inline-flex;align-items:center;gap:10px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);
        border-radius:10px;padding:.85rem 1.1rem;text-decoration:none;color:#fff;font-weight:650;font-size:.97rem}
  .chip:hover{background:rgba(255,255,255,.14)}
  .chip-wa{background:#25d366;border-color:#25d366;color:#06301a}
  .form{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.14);border-radius:var(--radius);padding:28px}
  .form label{display:block;font-size:.82rem;font-weight:700;color:rgba(255,255,255,.8);margin:0 0 6px}
  .form .field{background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.18);border-radius:9px;
               padding:.8rem .9rem;margin-bottom:15px;font-size:.95rem;color:rgba(255,255,255,.5)}
  .form .field.ta{min-height:84px}
  .form .btn{width:100%;justify-content:center}
  .form .note{font-size:.81rem;color:rgba(255,255,255,.55);margin:13px 0 0;text-align:center}

  footer.site{background:${darken(p.ink, 0.35)};color:rgba(255,255,255,.6);padding:30px 0;font-size:.87rem}
  .foot{display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap}

  .mock-flag{position:fixed;right:14px;bottom:14px;z-index:99;background:var(--ink);color:#fff;
             font-size:.72rem;font-weight:700;letter-spacing:.05em;padding:.5rem .8rem;border-radius:7px;opacity:.82}

  /* ---- conversion furniture ----
     Sticky mobile action bar. On a phone the single highest-value change to a
     local business site is making call / WhatsApp / book reachable at every
     scroll position without hunting for a number. */
  .sticky-cta{display:none}
  @media (max-width:760px){
    .sticky-cta{
      display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px;
      position:fixed;left:0;right:0;bottom:0;z-index:120;
      padding:9px 10px calc(9px + env(safe-area-inset-bottom));
      background:rgba(255,255,255,.97);backdrop-filter:blur(10px);border-top:1px solid var(--line);
    }
    .sticky-cta a{
      display:flex;align-items:center;justify-content:center;gap:6px;
      padding:.78rem .5rem;border-radius:9px;text-decoration:none;
      font-weight:750;font-size:.92rem;border:1px solid var(--line);color:var(--ink);background:var(--bg);
    }
    .sticky-cta a.primary{background:var(--accent);color:var(--accent-text);border-color:var(--accent)}
    .sticky-cta a.wa{background:#25d366;color:#06301a;border-color:#25d366}
    body{padding-bottom:74px}
    .mock-flag{bottom:78px}
  }

  /* Visible focus for keyboard users — an accessibility failure we charge to fix. */
  a:focus-visible,button:focus-visible{outline:3px solid var(--accent);outline-offset:2px;border-radius:4px}
  .skip{position:absolute;left:-9999px;top:0;z-index:200;background:var(--ink);color:#fff;padding:.7rem 1.1rem;border-radius:0 0 8px 0;font-weight:700}
  .skip:focus{left:0}
  @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}

  @media (max-width:940px){
    /* Copy and the call to action come before the photograph on a phone, so
       the first thing in view is what the page is asking you to do. */
    .hero-inner{grid-template-columns:1fr;min-height:0}
    .hero-copy{padding:44px 24px 36px}
    .hero-media{height:clamp(220px, 42vw, 320px)}
    .hero-card{margin:0 24px 40px}
    .contact-grid,.quote-grid{grid-template-columns:1fr}
    .g3,.g4{grid-template-columns:repeat(2,1fr)}
    .gallery{grid-template-columns:repeat(2,1fr)}
    .gallery .wide{grid-column:span 2}
    .nav-links{display:none}
    .hero,.hero.shot{padding:48px 0 44px}
    section{padding:52px 0}
  }
  @media (max-width:600px){
    body{font-size:16px}
    .g3,.g4{grid-template-columns:1fr}
    .hero-cta{flex-direction:column;align-items:stretch}
    .hero-cta .btn{justify-content:center}
    .proof-strip{gap:22px}
  }
</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

<header>
  <div class="wrap nav">
    ${logoMark}
    <nav class="nav-links">
      ${(c.navLabels || V.nav).map(([href, label]) => `<a href="${href}">${esc(label)}</a>`).join('\n      ')}
    </nav>
    <a class="btn btn-primary" href="#contact" data-goal="cta_click">${esc(ctaPrimary)}</a>
  </div>
</header>

<main id="main">
<div class="hero${heroImg ? '' : ' panel'}">
  <div class="hero-inner">
    <div class="hero-copy">
      <h1>${esc(headline)}</h1>
      <p class="lede">${esc(subhead)}</p>
      <div class="hero-cta">
        <a class="btn btn-primary" href="#contact" data-goal="cta_click">${esc(ctaPrimary)}</a>
        ${phone ? `<a class="btn btn-ghost" href="tel:${esc(phone.replace(/\s/g, ''))}" data-goal="call_click">Call ${esc(phone)}</a>` : `<a class="btn btn-ghost" href="#services">${esc(ctaSecondary)}</a>`}
      </div>
      <p class="reassure">${esc(c.reassurance || V.reassurance || 'We reply within one working day')}</p>
      ${proof.length ? `<div class="proof-strip">${proof.map(x => `<div><div class="n">${esc(x.n)}</div><div class="l">${esc(x.l)}</div></div>`).join('')}</div>` : ''}
      ${heroImg && img.disclosure ? `<p class="img-note">${esc(img.disclosure)}</p>` : ''}
    </div>
    ${heroImg
      ? `<figure class="hero-media"><img src="${esc(heroImg.rel)}" alt="${esc(heroImg.alt || '')}" fetchpriority="high" decoding="async"></figure>`
      : `<div class="hero-card">
      <h3>${esc(c.cardTitle || V.cardTitle)}</h3>
      ${(c.cardFields || V.cardFields).map(f => `<div class="field">${esc(f)}</div>`).join('\n      ')}
      <a class="btn btn-primary" href="#contact" data-goal="cta_click">${esc(ctaPrimary)}</a>
      <p class="note">${esc(c.cardNote || V.cardNote)}</p>
    </div>`}
  </div>
</div>

${(c.trustLogos && c.trustLogos.length) ? `<div class="trust"><div class="wrap trust-row"><span>${esc(c.trustLabel || 'Trusted by')}</span>${c.trustLogos.map(l => `<img class="trust-logo" src="${esc(l.src)}" alt="${esc(l.alt || '')}" loading="lazy">`).join('')}</div></div>` : ''}

<section id="services">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">${esc(V.servicesEyebrow)}</p>
      <h2>${esc(c.servicesHeading || V.servicesHeading)}</h2>
      <p>${esc(c.servicesIntro || V.servicesIntro)}</p>
    </div>
    <div class="grid g3">
      ${services.map(s => `
      <div class="card">
        <h3>${esc(s.name || s)}</h3>
        <p>${esc(s.desc || 'Plain-language description of the outcome this delivers for the client.')}</p>
        <a class="more" href="#contact">${esc(s.link || 'Learn more')}</a>
      </div>`).join('')}
    </div>
  </div>
</section>

${galleryImgs.length ? `
<section id="work" class="alt">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">${esc(V.workEyebrow || 'Gallery')}</p>
      <h2>${esc(c.galleryHeading || V.workHeading || 'A look at the work')}</h2>
      <p>${esc(c.galleryIntro || 'Photography is what decides the visit. It belongs on the page at full width, fast-loading and properly described.')}</p>
    </div>
    <div class="gallery">
      ${galleryImgs.map((g, i) => `<figure${i === 0 && galleryImgs.length % 3 === 1 ? ' class="wide"' : ''}>
        <img src="${esc(g.rel)}" alt="${esc(g.alt)}" loading="lazy">
        <figcaption>${esc(g.label)}</figcaption>
      </figure>`).join('\n      ')}
    </div>
    ${img && img.disclosure ? `<p class="disclose">${esc(img.disclosure)}</p>` : ''}
  </div>
</section>` : ''}

${cases.length ? `
<section id="cases" class="${galleryImgs.length ? '' : 'alt'}">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">${esc(V.workEyebrow || 'Recent work')}</p>
      <h2>${esc(c.workHeading || V.workHeading || 'Recent work')}</h2>
      <p>Every project shown with the sector, the problem and the result.</p>
    </div>
    <div class="grid g3">
      ${cases.map((cs, i) => `
      <article class="case">
        <div class="thumb">${galleryImgs[i] ? `<img src="${esc(galleryImgs[i].rel)}" alt="${esc(galleryImgs[i].alt)}" loading="lazy">` : esc(cs.thumbLabel || 'Project image')}</div>
        <div class="body">
          <div class="sector">${esc(cs.sector || 'Sector')}</div>
          <h3>${esc(cs.title || 'Project title')}</h3>
          <p>${esc(cs.problem || 'The problem the client came to us with.')}</p>
          <div class="result">${esc(cs.result || 'The measurable result.')}</div>
        </div>
      </article>`).join('')}
    </div>
  </div>
</section>` : ''}

<section id="process">
  <div class="wrap">
    <div class="sec-head">
      <p class="eyebrow">${esc(V.processEyebrow || 'How it works')}</p>
      <h2>${esc(c.processHeading || V.processHeading || 'What happens next')}</h2>
      <p>${esc(V.processIntro || '')}</p>
    </div>
    <div class="grid g4">
      ${steps.map((s, i) => `
      <div class="card">
        <div class="num">${i + 1}</div>
        <h3>${esc(s.t)}</h3>
        <p>${esc(s.d)}</p>
      </div>`).join('')}
    </div>
  </div>
</section>

<section class="alt">
  <div class="wrap quote-grid">
    <blockquote>
      ${esc(c.testimonial?.quote || 'A real quote from a real client, with their name, role and company — replacing the placeholder text currently on the site.')}
      <footer>— ${esc(c.testimonial?.author || 'Client name, Role, Company')}</footer>
    </blockquote>
    <div class="award">
      <div class="t">${esc(c.award?.title || 'Your award or accreditation')}</div>
      <div class="s">${esc(c.award?.detail || 'Credentials you have earned belong on the homepage, not only on LinkedIn.')}</div>
    </div>
  </div>
</section>

${faqs.length ? `
<section id="faq">
  <div class="wrap" style="max-width:820px">
    <div class="sec-head"><p class="eyebrow">Questions</p><h2>Before you enquire</h2></div>
    ${faqs.map(f => `<div class="faq-item"><h3>${esc(f.q)}</h3><p>${esc(f.a)}</p></div>`).join('')}
  </div>
</section>` : ''}

<section id="contact" class="contact">
  <div class="wrap">
    <div class="contact-grid">
      <div>
        <p class="eyebrow">Get in touch</p>
        <h2>${esc(c.contactHeading || V.contactHeading)}</h2>
        <div class="sec-head"><p>${esc(c.contactIntro || V.contactIntro || 'We reply within one working day.')}</p></div>
        ${contactRow ? `<div class="chips">${contactRow}</div>` : ''}
      </div>
      <div class="form">
        ${(c.formFields || V.formFields).map((f, i) => `<label>${esc(f[0])}</label><div class="field${i === 2 ? ' ta' : ''}">${esc(f[1])}</div>`).join('\n        ')}
        <a class="btn btn-primary" href="#" data-goal="form_submit">${esc(c.formBtn || V.formBtn)}</a>
        <p class="note">${esc(c.formNote || V.formNote)}</p>
      </div>
    </div>
  </div>
</section>

</main>

<footer class="site">
  <div class="wrap foot">
    <div>© ${new Date().getFullYear()} ${esc(name)}${business.location ? ', ' + esc(business.location) : ''}</div>
    <div>${[phone, email].filter(Boolean).map(esc).join('&nbsp;&nbsp;&nbsp;')}</div>
  </div>
</footer>

${stickyBar({ phone, wa, ctaPrimary })}

<div class="mock-flag">PROPOSED DESIGN — MOCK-UP</div>

<script type="application/ld+json">${JSON.stringify(localBusinessSchema({ name, business, sector, subhead, heroImg }))}</script>
</body>
</html>`;
}

function write({ business, signals, content, sector, images }, outPath) {
  const html = render({ business, signals, content, sector, images });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  return outPath;
}

module.exports = { render, write, palette, contrast, onColor, lum, sat, darken, lighten, mix };
