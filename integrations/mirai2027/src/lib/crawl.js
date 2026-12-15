'use strict';
/**
 * Stage 2/3 crawler. Produces the `signals` object consumed by scoring.js.
 *
 * Two passes, deliberately:
 *   1. RAW FETCH  - what the server actually sends. Honest page weight, TTFB,
 *                   real header values, and the HTML Google first receives.
 *   2. RENDERED   - Playwright with the network log. Catches JS-injected
 *                   analytics, real asset transfer sizes, above-the-fold
 *                   geometry, and lets us verify what a visitor truly sees.
 *
 * A raw-only audit misses every JS-injected tag; a rendered-only audit
 * over-reports what Google's first pass sees. We need both.
 */

const cheerio = require('cheerio');
const tls = require('tls');
const { chromium } = require('playwright');
const { PLACEHOLDER_RX, CTA_RX, INVASIVE_FIELD_RX } = require('./scoring');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const FOLD = 800; // desktop first-screen height used for above-the-fold tests

const ANALYTICS = [
  { key: 'ga4',            rx: /gtag\/js\?id=G-|gtag\('config',\s*'G-|googletagmanager\.com\/gtag/i },
  { key: 'ua',             rx: /google-analytics\.com\/analytics\.js|ga\('create'/i },
  { key: 'gtm',            rx: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/i },
  { key: 'metaPixel',      rx: /connect\.facebook\.net\/.*fbevents\.js|fbq\('init'/i },
  { key: 'linkedinInsight',rx: /snap\.licdn\.com\/li\.lms-analytics|_linkedin_partner_id/i },
  { key: 'googleAds',      rx: /googleadservices\.com|gtag\('config',\s*'AW-/i },
  { key: 'hotjar',         rx: /static\.hotjar\.com|hjid:/i },
  { key: 'clarity',        rx: /clarity\.ms\/tag/i },
  { key: 'tiktokPixel',    rx: /analytics\.tiktok\.com/i },
  { key: 'plausible',      rx: /plausible\.io\/js/i },
  { key: 'matomo',         rx: /matomo\.js|piwik\.js/i },
];

const AUDIENCE_TERMS = /\b(mining|industrial|manufactur\w*|hospitality|logistics|construction|legal|medical|dental|clinic|veterinar\w*|automotive|retail|hotel|restaurant|school|university|agricultur\w*|financial|insurance|property|real estate|salon|spa|fitness|accounting|engineering|architect\w*|plumbing|electrical|security|cleaning|transport|freight|energy|solar|pharmaceutical|b2b|smes?|small business(es)?|startups?|enterprises?|homeowners?|landlords?|tenants?)\b/gi;

const AWARD_RX = /\b(award|awarded|winner|finalist|accredited|accreditation|certified|certification|iso ?\d{4,5}|member of|licensed|bee level|b-bbee)\b/i;
const CASE_RX = /\b(case stud\w+|portfolio|our work|recent work|projects?|showreel|gallery of work|success stor\w+)\b/i;
const TESTIMONIAL_RX = /\b(testimonial|what our clients|client(s)? say|reviews?|kind words)\b/i;
const ABOUT_RX = /\b(about us|about |our team|meet the team|who we are|our story)\b/i;

async function head(url, timeout = 12000) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    let r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA } });
    // Many hosts reject HEAD but answer GET. A 405 is not evidence of absence.
    if (r.status === 405 || r.status === 501) {
      r = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctrl.signal, headers: { 'User-Agent': UA } });
    }
    clearTimeout(t);
    return { status: r.status, ok: r.ok, contentType: r.headers.get('content-type') || '' };
  } catch (e) {
    return { status: 0, ok: false, error: e.name === 'AbortError' ? 'timeout' : e.message };
  }
}

function abs(base, href) {
  try { return new URL(href, base).href; } catch { return null; }
}

async function rawFetch(url) {
  const started = Date.now();
  const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': UA } });
  // TTFB = headers received, NOT the full body. Measuring the whole download
  // here inflated the figure ~5x and would have put a false number in the PDF.
  const ttfbMs = Date.now() - started;
  const html = await res.text();
  const totalMs = Date.now() - started;
  return {
    totalMs,
    finalUrl: res.url,
    status: res.status,
    ttfbMs,
    html,
    headers: Object.fromEntries(res.headers.entries()),
    htmlBytes: Buffer.byteLength(html),
  };
}

/**
 * Inspect the TLS certificate without validating it.
 *
 * A site whose certificate has expired or does not cover its own domain shows
 * every visitor a full-page browser interstitial. That is the single most
 * damaging defect a business website can have and the cheapest to fix - but a
 * normal fetch just throws, so without this the crawler would abandon exactly
 * the prospects most worth auditing.
 */
function certInfo(host, port = 443) {
  return new Promise(resolve => {
    let done = false;
    const finish = v => { if (!done) { done = true; resolve(v); } };
    try {
      const s = tls.connect({ host, port, servername: host, rejectUnauthorized: false, timeout: 12000 }, () => {
        const c = s.getPeerCertificate();
        if (!c || !c.valid_to) { finish({ ok: false, error: 'no certificate presented' }); s.destroy(); return; }
        const now = new Date();
        const to = new Date(c.valid_to);
        const from = new Date(c.valid_from);
        const names = (c.subjectaltname || '').replace(/DNS:/g, '').split(/,\s*/).filter(Boolean);
        const covers = names.some(n => n === host || (n.startsWith('*.') && host.endsWith(n.slice(1)) && host.split('.').length === n.split('.').length));
        finish({
          ok: true,
          issuer: (c.issuer && (c.issuer.O || c.issuer.CN)) || '',
          subject: (c.subject && c.subject.CN) || '',
          validFrom: c.valid_from,
          validTo: c.valid_to,
          expired: to < now,
          notYetValid: from > now,
          daysExpired: to < now ? Math.round((now - to) / 86400000) : 0,
          daysToExpiry: to >= now ? Math.round((to - now) / 86400000) : 0,
          altNames: names,
          coversHost: covers,
          valid: to >= now && from <= now && covers,
        });
        s.end();
      });
      s.on('error', e => finish({ ok: false, error: e.message }));
      s.on('timeout', () => { s.destroy(); finish({ ok: false, error: 'timeout' }); });
    } catch (e) { finish({ ok: false, error: e.message }); }
  });
}

const isTlsError = e => {
  const code = (e && (e.cause?.code || e.code)) || '';
  const msg = String((e && (e.cause?.message || e.message)) || '');
  return /CERT|TLS|SSL|DEPTH_ZERO|SELF_SIGNED|ALTNAME|UNABLE_TO_VERIFY/i.test(code + ' ' + msg);
};

/** Does http:// redirect to https://? */
async function checkHttpsRedirect(origin) {
  try {
    const httpUrl = origin.replace(/^https:/, 'http:');
    const r = await fetch(httpUrl, { redirect: 'manual', headers: { 'User-Agent': UA } });
    const loc = r.headers.get('location') || '';
    return { redirected: r.status >= 300 && r.status < 400 && loc.startsWith('https:'), status: r.status };
  } catch { return { redirected: false, status: 0 }; }
}

async function crawl(inputUrl, opts = {}) {
  const log = opts.log || (() => {});
  let url = inputUrl.trim();
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;

  log(`  fetching ${url}`);

  // Check the certificate up front so we can report on it either way.
  let cert = null;
  try {
    const h = new URL(url).hostname;
    if (url.startsWith('https:')) cert = await certInfo(h);
  } catch { /* unparseable host - rawFetch will surface it */ }

  let raw;
  let tlsBypassed = false;
  try {
    raw = await rawFetch(url);
  } catch (e) {
    if (!isTlsError(e)) throw e;
    // Proceed with verification off so the rest of the audit still runs. The
    // broken certificate is recorded as a critical finding, not swallowed.
    log(`  ! TLS verification failed (${e.cause?.code || e.message}) - continuing with verification disabled`);
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    tlsBypassed = true;
    raw = await rawFetch(url);
  }
  // ------------------------------------------------------------------
  // Bare-domain / www mismatch.
  //
  // A depressingly common misconfiguration: the apex domain 301s to an error
  // stub ("Moved Permanently", "301.php") while the real site sits on the www
  // host, or vice versa. The bare domain is what people type and what is
  // printed on menus and business cards, so this is a severe defect - but if
  // we simply audit where we land, we audit the error page and report that the
  // business has no website, which is wrong and would be humiliating to send.
  let domainIssue = null;
  {
    const text0 = cheerio.load(raw.html)('body').text().replace(/\s+/g, ' ').trim();
    const title0 = (cheerio.load(raw.html)('title').first().text() || '').trim();
    const stubbish = /^(30[12]|40[34])\b|moved permanently|no longer living|page not found|temporarily moved/i.test(title0)
      || text0.split(/\s+/).filter(Boolean).length < 60;

    if (stubbish) {
      const u = new URL(raw.finalUrl);
      const sibling = u.hostname.startsWith('www.') ? u.hostname.slice(4) : 'www.' + u.hostname;
      // Order matters: the most common failure is a redirect to a stub PATH on
      // the same host (…/301.php), so try that origin's root before the
      // www/bare sibling.
      const candidates = [
        `${u.protocol}//${u.hostname}/`,
        `${u.protocol}//${sibling}/`,
      ].filter(c => c !== raw.finalUrl);

      const baselineWords = text0.split(/\s+/).filter(Boolean).length;
      for (const altUrl of candidates) {
        try {
          const alt = await rawFetch(altUrl);
          if (alt.status !== 200) continue;
          const altWords = cheerio.load(alt.html)('body').text().replace(/\s+/g, ' ').trim()
            .split(/\s+/).filter(Boolean).length;
          if (altWords <= Math.max(120, baselineWords * 3)) continue;

          domainIssue = {
            requested: url,
            landedOn: raw.finalUrl,
            landedTitle: title0,
            realSite: alt.finalUrl,
            evidence: `${new URL(url).hostname} redirects to ${raw.finalUrl} ("${title0}") — the real site is at ${alt.finalUrl}`,
          };
          log(`  ! ${new URL(url).hostname} lands on a stub ("${title0}"); auditing ${alt.finalUrl} instead`);
          raw = alt;
          break;
        } catch { /* candidate unreachable - try the next */ }
      }
    }
  }

  const base = raw.finalUrl;
  const origin = new URL(base).origin;
  const $ = cheerio.load(raw.html);

  // ---------------------------------------------------------------- meta
  const viewport = $('meta[name="viewport"]').attr('content') || '';
  const meta = {
    title: ($('title').first().text() || '').trim(),
    description: ($('meta[name="description"]').attr('content') || '').trim(),
    canonical: $('link[rel="canonical"]').attr('href') || '',
    robotsMeta: $('meta[name="robots"]').attr('content') || '',
    viewport,
    lang: $('html').attr('lang') || '',
    generator: $('meta[name="generator"]').attr('content') || '',
  };

  const og = {
    hasOg: $('meta[property^="og:"]').length > 0,
    hasTwitter: $('meta[name^="twitter:"]').length > 0,
    ogImage: $('meta[property="og:image"]').attr('content') || '',
    ogTitle: $('meta[property="og:title"]').attr('content') || '',
  };

  // ---------------------------------------------------------------- headings
  const txt = el => $(el).text().replace(/\s+/g, ' ').trim();
  const headings = {
    h1: $('h1').map((i, el) => txt(el)).get().filter(Boolean),
    h2: $('h2').map((i, el) => txt(el)).get().filter(Boolean),
    h3: $('h3').map((i, el) => txt(el)).get().filter(Boolean),
    h4: $('h4').map((i, el) => txt(el)).get().filter(Boolean),
    h5: $('h5').map((i, el) => txt(el)).get().filter(Boolean),
  };

  // Service names frequently live in accordion triggers and tab labels rather
  // than in headings - on template sites the whole service list is inside
  // collapsed panels and never appears as an <h2> at all.
  const panelTitles = [...new Set($(
    '[class*="accordion" i] [class*="title" i], [class*="accordion" i] [class*="header" i],' +
    '[data-bs-toggle="collapse"], [data-toggle="collapse"], details summary,' +
    '[class*="tab" i] a, [role="tab"], [class*="service" i] h4, [class*="service" i] h5,' +
    '[class*="accordion" i] a, [class*="toggle" i] > a'
  ).map((i, el) => txt(el)).get().filter(t => t && t.length >= 3 && t.length <= 48))];

  // ---------------------------------------------------------------- contact
  const telLinks = $('a[href^="tel:"]').map((i, el) => $(el).attr('href')).get();
  const mailtoLinks = $('a[href^="mailto:"]').map((i, el) => $(el).attr('href')).get();
  const whatsappLinks = $('a[href*="wa.me"], a[href*="api.whatsapp.com"], a[href*="whatsapp://"]')
    .map((i, el) => $(el).attr('href')).get();

  const forms = [];
  $('form').each((i, el) => {
    const $f = $(el);
    const action = ($f.attr('action') || '').trim();
    const fields = $f.find('input, textarea, select').map((j, inp) => {
      const $i = $(inp);
      const name = $i.attr('name') || '';
      const id = $i.attr('id') || '';
      const label = id ? $(`label[for="${id}"]`).text().trim() : '';
      return {
        name, type: $i.attr('type') || inp.tagName.toLowerCase(),
        placeholder: $i.attr('placeholder') || '',
        required: $i.attr('required') !== undefined || /\*/.test($i.attr('placeholder') || ''),
        label,
      };
    }).get().filter(f => !['hidden', 'submit', 'button'].includes(f.type));
    forms.push({ action, method: ($f.attr('method') || 'get').toLowerCase(), fields, jsHandled: false });
  });

  // Verify each form endpoint actually exists. This is the single highest-value
  // check in the whole audit - a 404 here means every lead has been silently lost.
  for (const f of forms) {
    if (f.action && !/^(mailto:|javascript:|#|https?:\/\/(docs\.google|forms\.))/i.test(f.action)) {
      const target = abs(base, f.action);
      if (target) {
        const r = await head(target);
        f.actionStatus = r.status;
        f.actionUrl = target;
        log(`  form action ${f.action} -> HTTP ${r.status}`);
      }
    }
  }

  // ---------------------------------------------------------------- CTAs
  const ctaEls = $('a, button').filter((i, el) => {
    const t = $(el).text().trim();
    if (!t || t.length > 40) return false;
    const cls = $(el).attr('class') || '';
    return CTA_RX.test(t) || /\bbtn\b|button|cta/i.test(cls);
  });
  const buttons = ctaEls.map((i, el) => ({
    text: $(el).text().trim().replace(/\s+/g, ' '),
    href: $(el).attr('href') || '',
  })).get().filter(b => b.text);

  // ---------------------------------------------------------------- proof
  const bodyText = $('body').text().replace(/\s+/g, ' ');
  // A testimonial needs actual words. An empty <blockquote> or a section
  // heading called "Clients" is not social proof, and counting it produced a
  // false "doing this right" on a site with no testimonials whatsoever.
  const testimonialBlocks = $('[class*="testimonial" i], [id*="testimonial" i], blockquote, [class*="review" i]')
    .filter((i, el) => $(el).text().replace(/\s+/g, ' ').trim().length >= 40).length;
  const placeholderTestimonials = [];
  $('[class*="testimonial" i], [id*="testimonial" i], blockquote, [class*="review" i]').each((i, el) => {
    const t = $(el).text().replace(/\s+/g, ' ').trim();
    if (PLACEHOLDER_RX.test(t)) placeholderTestimonials.push(t);
  });
  if (!placeholderTestimonials.length && PLACEHOLDER_RX.test(bodyText)) {
    const m = bodyText.match(PLACEHOLDER_RX);
    if (m) {
      const idx = bodyText.indexOf(m[0]);
      placeholderTestimonials.push(bodyText.slice(Math.max(0, idx - 40), idx + 80).trim());
    }
  }

  const clientLogos = $('[class*="client" i] img, [class*="logo" i] img, [class*="partner" i] img, [class*="brand" i] img').length;
  const awards = (bodyText.match(AWARD_RX) ? 1 : 0) + $('[class*="award" i]').length;
  const caseStudies = $('[class*="case" i], [class*="portfolio" i], [class*="project" i], [class*="work" i]').length
    || (CASE_RX.test(bodyText) ? 1 : 0);
  const hasAbout = ABOUT_RX.test(bodyText) || $('[class*="about" i], [id*="about" i], [class*="team" i]').length > 0;

  // ---------------------------------------------------------------- images
  const imgs = $('img').map((i, el) => ({
    src: $(el).attr('src') || $(el).attr('data-src') || '',
    alt: $(el).attr('alt'),
  })).get();
  const images = {
    total: imgs.length,
    missingAlt: imgs.filter(i => i.alt === undefined || i.alt === null).length,
    genericAlt: imgs.filter(i => i.alt && /^(logo|image|img|photo|picture|icon|banner|\d+)$/i.test(i.alt.trim())).length,
    broken: [],
  };
  // Sample-check up to 12 images; a broken client logo is a strong credibility finding.
  const toCheck = imgs.filter(i => i.src).slice(0, 12);
  for (const im of toCheck) {
    const u = abs(base, im.src);
    if (!u || u.startsWith('data:')) continue;
    const r = await head(u, 8000);
    if (r.status >= 400) images.broken.push(im.src);
  }

  // ---------------------------------------------------------------- seo files
  const [robotsTxt, sitemapXml] = await Promise.all([
    head(origin + '/robots.txt'),
    head(origin + '/sitemap.xml'),
  ]);
  // robots.txt may point elsewhere for the sitemap
  if (sitemapXml.status !== 200 && robotsTxt.status === 200) {
    try {
      const rt = await (await fetch(origin + '/robots.txt', { headers: { 'User-Agent': UA } })).text();
      const m = rt.match(/sitemap:\s*(\S+)/i);
      if (m) {
        const alt = await head(m[1]);
        if (alt.status === 200) { sitemapXml.status = 200; sitemapXml.via = m[1]; }
      }
    } catch { /* robots unreadable - leave sitemap as not-found */ }
  }

  // ---------------------------------------------------------------- schema
  const jsonLd = [];
  $('script[type="application/ld+json"]').each((i, el) => {
    try { jsonLd.push(JSON.parse($(el).contents().text())); } catch { /* malformed JSON-LD */ }
  });
  const types = [];
  const collectTypes = o => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(collectTypes);
    if (o['@type']) types.push(...[].concat(o['@type']));
    Object.values(o).forEach(collectTypes);
  };
  collectTypes(jsonLd);

  // ---------------------------------------------------------------- pages
  const internal = new Set();
  $('a[href]').each((i, el) => {
    const h = $(el).attr('href');
    if (!h || h.startsWith('#') || /^(mailto|tel|javascript|whatsapp):/i.test(h)) return;
    const u = abs(base, h);
    if (u && new URL(u).origin === origin) {
      const p = new URL(u).pathname.replace(/\/$/, '') || '/';
      if (!/\.(jpg|jpeg|png|gif|svg|webp|pdf|zip|docx?|xlsx?)$/i.test(p)) internal.add(p);
    }
  });
  const anchorOnly = $('a[href^="#"]').length;
  const pages = {
    internalLinks: $('a[href]').length,
    uniquePaths: internal.size,
    paths: [...internal].slice(0, 40),
    estimatedPageCount: Math.max(1, internal.size),
    isSinglePage: internal.size <= 1 && anchorOnly > 2,
  };

  // ---------------------------------------------------------------- clarity
  const audienceMatches = [...new Set((bodyText.match(AUDIENCE_TERMS) || []).map(s => s.toLowerCase()))];
  const accordionCount = $('[class*="accordion" i], [class*="collaps" i], [class*="toggle" i], details, [data-bs-toggle="collapse"]').length;

  // ---------------------------------------------------------------- assets & analytics (rendered pass)
  let rendered = null;
  try {
    rendered = await renderPass(base, { log });
  } catch (e) {
    log(`  ! render pass failed: ${e.message}`);
  }

  const inline = raw.html + (rendered ? rendered.scriptText : '');
  const analytics = {};
  for (const a of ANALYTICS) analytics[a.key] = a.rx.test(inline);
  analytics.conversionTracking = /gtag\('event'|dataLayer\.push\(|fbq\('track'|'generate_lead'|'form_submit'|'conversion'/i.test(inline);

  const assets = rendered ? rendered.assets : {
    totalBytes: raw.htmlBytes, jsBytes: 0, cssBytes: 0, imgBytes: 0, requestCount: 1, largestJs: '',
  };

  // Re-test proof against the RENDERED DOM. Placeholder testimonials are
  // routinely injected by a slider script and are absent from the raw HTML -
  // exactly the case on the site this engine was calibrated against.
  const fullText = (rendered && rendered.renderedText) ? rendered.renderedText : bodyText;
  if (!placeholderTestimonials.length) {
    const m = fullText.match(PLACEHOLDER_RX);
    if (m) {
      const idx = fullText.indexOf(m[0]);
      placeholderTestimonials.push(fullText.slice(Math.max(0, idx - 50), idx + 90).trim());
    }
  }
  const proof = {
    testimonialBlocks,
    placeholderTestimonials,
    clientLogos,
    awards: awards || (AWARD_RX.test(fullText) ? 1 : 0),
    // Require a real body of work, not one incidental class match: a single
    // div.work is not a portfolio.
    caseStudies: (caseStudies >= 3 || /\b(case stud|portfolio|our work|recent work|showreel)\b/i.test(fullText)) ? caseStudies : 0,
    hasAbout,
  };

  const audienceInFull = [...new Set((fullText.match(AUDIENCE_TERMS) || []).map(s => s.toLowerCase()))];
  const audienceAll = [...new Set([...audienceMatches, ...audienceInFull])];

  const foldWords = (rendered ? rendered.aboveFoldText : '').split(/\s+/).filter(Boolean).length;
  const clarity = {
    aboveFoldText: rendered ? rendered.aboveFoldText : '',
    foldParts: rendered ? rendered.foldParts : [],
    valuePropAboveFold: rendered ? foldWords >= 10 : headings.h1.length > 0,
    foldWords,
    // One incidental sector word ("real estate" buried in a list) is not the
    // same as telling a buyer who the service is for. Require a deliberate
    // pattern: two or more distinct terms, or one stated in the first screen.
    // AUDIENCE_TERMS carries /g, so .test() is stateful - use a fresh copy.
    audienceNamed: audienceAll.length >= 2
      || (audienceAll.length === 1 && new RegExp(AUDIENCE_TERMS.source, 'i').test(rendered ? rendered.aboveFoldText : '')),
    audienceTerms: audienceAll,
    servicesHidden: accordionCount >= 3,
    accordionCount,
  };

  const cta = {
    buttons,
    primaryCtaText: buttons.length ? buttons[0].text : '',
    ctaAboveFold: rendered ? rendered.ctaAboveFold : buttons.length > 0,
  };

  const httpsRedirect = await checkHttpsRedirect(origin);

  return {
    input: inputUrl,
    fetchedAt: new Date().toISOString(),
    http: {
      finalUrl: base,
      origin,
      status: raw.status,
      ttfbMs: raw.ttfbMs,
      https: base.startsWith('https:'),
      redirectedToHttps: httpsRedirect.redirected,
      tlsBypassed,
      headers: raw.headers,
      server: raw.headers.server || '',
      lastModified: raw.headers['last-modified'] || '',
    },
    cert, domainIssue,
    meta, og, headings, panelTitles, images, pages, clarity, cta, proof,
    contact: { telLinks, mailtoLinks, whatsappLinks, forms },
    text: {
      body: fullText.slice(0, 20000),
      wordCount: fullText.split(/\s+/).filter(Boolean).length,
      // What the visitor actually sees without interacting, vs. everything in
      // the DOM. A large gap is itself a finding: content hidden until scrolled.
      visible: rendered ? (rendered.visibleText || '').slice(0, 20000) : '',
      visibleWordCount: rendered ? (rendered.visibleText || '').split(/\s+/).filter(Boolean).length : 0,
    },
    analytics,
    assets,
    seoFiles: { robotsTxt, sitemapXml },
    schema: { jsonLd, types: [...new Set(types)] },
    a11y: {
      zoomDisabled: /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(viewport),
      langMissing: !meta.lang,
      ...(rendered ? rendered.a11y : {}),
    },
    brand: rendered ? rendered.brand : { colors: [], fonts: [], logoUrl: '' },
    rawHtmlBytes: raw.htmlBytes,
    _rendered: !!rendered,
  };
}

/** Playwright pass: real transfer sizes, JS-injected tags, fold geometry, brand tokens. */
async function renderPass(url, { log }) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: FOLD }, ignoreHTTPSErrors: true });
    const page = await ctx.newPage();

    const assets = {
      totalBytes: 0, jsBytes: 0, cssBytes: 0, imgBytes: 0, fontBytes: 0, htmlBytes: 0,
      mediaBytes: 0, requestCount: 0, largestJs: '', _largestJsBytes: 0, resources: [],
    };
    // Dedupe by URL: range requests on a background video fire the same response
    // repeatedly and were summing to ~412 MB of "page weight".
    const seen = new Map();
    let scriptText = '';

    page.on('response', async res => {
      try {
        const u = res.url();
        if (u.startsWith('data:') || u.startsWith('blob:')) return;
        const st = res.status();
        if (st >= 300 && st < 400) return; // redirect hop, no payload
        const h = res.headers();
        const ct = (h['content-type'] || '').toLowerCase();

        let bytes = parseInt(h['content-length'] || '0', 10) || 0;
        // Range responses report only the slice length; prefer the full size.
        const cr = h['content-range'];
        if (cr) {
          const m = cr.match(/\/\s*(\d+)\s*$/);
          if (m) bytes = parseInt(m[1], 10);
        }
        if (!bytes && !/video|audio/i.test(ct)) {
          try { bytes = (await res.body()).length; } catch { bytes = 0; }
        }

        // Keep the largest observation per URL rather than accumulating.
        const prev = seen.get(u) || 0;
        if (bytes <= prev) return;
        seen.set(u, bytes);
        const delta = bytes - prev;

        assets.requestCount = seen.size;
        const kind = /javascript|ecmascript/i.test(ct) ? 'js'
          : /css/i.test(ct) ? 'css'
          : /^image\//i.test(ct) ? 'img'
          : /font|woff/i.test(ct) ? 'font'
          : /video|audio/i.test(ct) ? 'media'
          : /html/i.test(ct) ? 'html' : 'other';

        if (kind === 'media') {
          // Media is reported separately: a hero video is a deliberate choice,
          // not the same defect as a 900 KB effects bundle.
          assets.mediaBytes += delta;
        } else {
          assets.totalBytes += delta;
          if (kind === 'js') {
            assets.jsBytes += delta;
            if (bytes > assets._largestJsBytes) {
              assets._largestJsBytes = bytes;
              assets.largestJs = new URL(u).pathname.split('/').slice(-2).join('/') + ` (${Math.round(bytes / 1024)} KB)`;
            }
          } else if (kind === 'css') assets.cssBytes += delta;
          else if (kind === 'img') assets.imgBytes += delta;
          else if (kind === 'font') assets.fontBytes += delta;
          else if (kind === 'html') assets.htmlBytes += delta;
        }
        assets.resources.push({ url: u, kind, bytes });
      } catch { /* response body unavailable (aborted/streamed) - skip */ }
    });

    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
    await page.waitForTimeout(1200);

    // Capture the first screen BEFORE scrolling - fold geometry is only valid
    // at scroll position zero.
    const foldShotReady = true;

    // Collect all script source so JS-injected analytics are visible to the detector.
    scriptText = await page.evaluate(() =>
      Array.from(document.scripts).map(s => s.src + '\n' + (s.textContent || '')).join('\n')
    ).catch(() => '');

    // Above-the-fold COPY only. Navigation, menus and skip links were being
    // counted as a value proposition, so a site with no hero message at all
    // scored a pass purely on its menu items.
    const foldData = await page.evaluate((fold) => {
      const out = [];
      const inChrome = el => !!el.closest('nav, header, [role="navigation"], [class*="menu" i], [class*="nav" i], [class*="breadcrumb" i], footer');
      const walk = document.body ? document.body.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,span,div') : [];
      for (const el of walk) {
        if (inChrome(el)) continue;
        // Only leaf-ish nodes, so a wrapper div does not duplicate its children.
        if (el.querySelector('h1,h2,h3,h4,p,li,blockquote')) continue;
        const r = el.getBoundingClientRect();
        if (!(r.top >= 0 && r.top < fold && r.height > 0 && r.width > 0)) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
        const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 260) continue;
        if (/^(scroll|menu|close|toggle|skip to|home|about|services|contact|clients|blog|next|prev)$/i.test(t)) continue;
        if (out.some(o => o.includes(t) || t.includes(o))) continue;
        out.push(t);
      }
      return { text: out.join(' · ').slice(0, 400), parts: out.slice(0, 12) };
    }, FOLD).catch(() => ({ text: '', parts: [] }));
    const aboveFoldText = foldData.text;

    // Scroll the full page to trigger reveal-on-scroll animations and lazy
    // loading, then read text. Sites built on "fade in when visible" templates
    // render only ~180 words at load; their testimonials and services never
    // enter innerText until the viewport reaches them.
    await page.evaluate(async () => {
      const step = Math.round(window.innerHeight * 0.8);
      const max = Math.min(document.body.scrollHeight, 40000);
      for (let y = 0; y < max; y += step) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 140));
      }
      window.scrollTo(0, 0);
    }).catch(() => {});
    await page.waitForTimeout(600);

    // textContent, not innerText: content still hidden behind an animation is
    // real content a visitor will eventually see, and placeholder testimonials
    // hide there.
    const renderedText = await page.evaluate(() => {
      const b = document.body;
      if (!b) return '';
      const clone = b.cloneNode(true);
      clone.querySelectorAll('script,style,noscript,template').forEach(n => n.remove());
      return (clone.textContent || '').replace(/\s+/g, ' ').slice(0, 200000);
    }).catch(() => '');

    const visibleText = await page.evaluate(() =>
      (document.body ? document.body.innerText : '').replace(/\s+/g, ' ').slice(0, 200000)
    ).catch(() => '');

    const ctaAboveFold = await page.evaluate((fold) => {
      const rx = /(contact|enquir|inquir|book|quote|call|get started|get in touch|request|consult|demo|buy|order|apply|subscribe|sign up|schedule|talk to)/i;
      for (const el of document.querySelectorAll('a,button')) {
        const t = (el.innerText || '').trim();
        if (!t || t.length > 40) continue;
        const cls = el.className && el.className.baseVal !== undefined ? el.className.baseVal : String(el.className || '');
        if (!rx.test(t) && !/\bbtn\b|button|cta/i.test(cls)) continue;
        const r = el.getBoundingClientRect();
        if (r.top >= 0 && r.top < fold && r.width > 0 && r.height > 0) return true;
      }
      return false;
    }, FOLD).catch(() => false);

    // Brand tokens for the stage-4 mock-up: use what the site already uses.
    const brand = await page.evaluate(() => {
      /**
       * Deliberate brand signals, in order of how much a human decided them.
       * Area-weighted page colours are a poor last resort: they promote theme
       * defaults, and they find nothing at all when the logo is a white PNG on
       * a dark header - which is extremely common.
       */
      const deliberate = [];
      const pushHex = (v, why) => {
        if (!v) return;
        const m = String(v).match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
        let hex = '';
        if (m) {
          if (m[4] !== undefined && +m[4] < 0.6) return;
          hex = '#' + [m[1], m[2], m[3]].map(x => Math.round(+x).toString(16).padStart(2, '0')).join('');
        } else if (/^#[0-9a-f]{6}$/i.test(String(v).trim())) {
          hex = String(v).trim().toLowerCase();
        } else if (/^#[0-9a-f]{3}$/i.test(String(v).trim())) {
          const s = String(v).trim().slice(1);
          hex = '#' + s.split('').map(c => c + c).join('');
        }
        if (hex) deliberate.push({ hex, why });
      };

      // 1. <meta name="theme-color"> — set on purpose, almost always the brand.
      pushHex((document.querySelector('meta[name="theme-color"]') || {}).content, 'theme-color');

      // 2. CSS custom properties a designer named.
      const rootStyle = getComputedStyle(document.documentElement);
      for (const prop of ['--primary', '--brand', '--brand-color', '--accent', '--color-primary',
        '--main-color', '--theme-color', '--wp--preset--color--primary', '--e-global-color-primary']) {
        pushHex(rootStyle.getPropertyValue(prop).trim(), 'css ' + prop);
      }

      // 3. The primary button's background — literally the accent colour, and
      //    the element the whole page is built to draw the eye toward.
      const btnRx = /(contact|enquir|book|quote|call|get started|order|buy|subscribe|reserve|menu)/i;
      const btns = Array.from(document.querySelectorAll('a,button')).filter(el => {
        const t = (el.innerText || '').trim();
        const cls = el.className && el.className.baseVal !== undefined ? el.className.baseVal : String(el.className || '');
        if (!t || t.length > 30) return false;
        return btnRx.test(t) || /\bbtn\b|button|cta/i.test(cls);
      });
      for (const el of btns.slice(0, 8)) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (r.width < 40 || r.height < 18) continue;
        pushHex(cs.backgroundColor, 'button bg');
        if (cs.borderTopWidth !== '0px') pushHex(cs.borderTopColor, 'button border');
      }

      // 4. Header / nav background — where a white logo is sitting.
      for (const sel of ['header', 'nav', '.navbar', '[class*="header" i]']) {
        const el = document.querySelector(sel);
        if (el) { pushHex(getComputedStyle(el).backgroundColor, 'header bg'); break; }
      }

      // 5. Link colour, which themes usually brand.
      const link = document.querySelector('main a[href], article a[href], p a[href]');
      if (link) pushHex(getComputedStyle(link).color, 'link');

      const count = {};
      const bump = (c, w = 1) => {
        if (!c) return;
        const m = c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/);
        if (!m) return;
        const [r, g, b, a] = [ +m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4] ];
        if (a < 0.5) return;
        // Ignore near-white/near-black: they are page furniture, not brand.
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        if (lum > 242 || lum < 14) return;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const hex = '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
        count[hex] = (count[hex] || 0) + w * (1 + sat / 64);
      };
      const els = Array.from(document.querySelectorAll('*')).slice(0, 2500);
      for (const el of els) {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const area = Math.max(0, r.width) * Math.max(0, r.height);
        bump(cs.backgroundColor, Math.min(8, 1 + area / 40000));
        bump(cs.color, 1);
        if (cs.borderTopWidth !== '0px') bump(cs.borderTopColor, 0.5);
      }
      const fonts = {};
      for (const el of els.slice(0, 800)) {
        const f = getComputedStyle(el).fontFamily;
        if (f) fonts[f] = (fonts[f] || 0) + 1;
      }
      // Logo. Ordered by confidence, and explicitly rejecting client/partner
      // logo strips - a naive [class*="logo"] match grabbed a customer's logo
      // off the clients carousel and would have branded the mock-up with it.
      let logoUrl = '';
      const isClientAsset = u => /\/(clients?|partners?|brands?|sponsors?|customers?|testimonial)/i.test(u || '');
      const sels = [
        'header a[href="/"] img', 'header .navbar-brand img', '.navbar-brand img',
        'header [class*="logo" i] img', '[class*="site-logo" i] img', '[id*="logo" i] img',
        'header img[alt*="logo" i]', 'header img[src*="logo" i]',
        'img[src*="logo" i]', 'img[alt*="logo" i]',
        'header img', 'nav img',
      ];
      for (const sel of sels) {
        for (const el of document.querySelectorAll(sel)) {
          const u = el.currentSrc || el.src || '';
          if (!u || isClientAsset(u)) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 16 || r.height < 8) continue;   // tracking pixels / spacers
          if (r.width > 600) continue;                   // hero image, not a logo
          logoUrl = u; break;
        }
        if (logoUrl) break;
      }
      if (!logoUrl) {
        const svg = document.querySelector('header svg, .navbar-brand svg, [class*="logo" i] svg, nav svg');
        if (svg && svg.getBoundingClientRect().width > 16) {
          logoUrl = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg.outerHTML);
        }
      }
      // Wordmark fallback: many sites set the brand in text, not an image.
      let wordmark = '';
      const brandEl = document.querySelector('header a[href="/"], .navbar-brand, header [class*="logo" i], header [class*="brand" i]');
      if (brandEl) wordmark = (brandEl.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      return {
        colors: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([hex, w]) => ({ hex, weight: Math.round(w) })),
        deliberate,
        fonts: Object.entries(fonts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([f]) => f),
        logoUrl, wordmark,
      };
    }).catch(() => ({ colors: [], deliberate: [], fonts: [], logoUrl: '', wordmark: '' }));

    const a11y = await page.evaluate(() => ({
      inputsWithoutLabel: Array.from(document.querySelectorAll('input,select,textarea'))
        .filter(i => !['hidden', 'submit', 'button'].includes(i.type))
        .filter(i => !i.labels?.length && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby')).length,
      linksWithoutText: Array.from(document.querySelectorAll('a'))
        .filter(a => !(a.innerText || '').trim() && !a.getAttribute('aria-label') && !a.querySelector('img[alt]:not([alt=""])')).length,
      hasSkipLink: !!document.querySelector('a[href^="#"][class*="skip" i], a[href="#main"], a[href="#content"]'),
    })).catch(() => ({}));

    delete assets._largestJsBytes;
    assets.resources.sort((a, b) => b.bytes - a.bytes);
    assets.heaviest = assets.resources.slice(0, 8);
    delete assets.resources;
    await ctx.close();
    return { assets, scriptText, aboveFoldText, foldParts: foldData.parts, renderedText, visibleText, ctaAboveFold, brand, a11y };
  } finally {
    await browser.close();
  }
}

module.exports = { crawl, head, abs, FOLD, UA };
