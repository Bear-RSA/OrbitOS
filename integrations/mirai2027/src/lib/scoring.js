'use strict';
/**
 * Rule-based scoring engine.
 *
 * ONE rule table drives three outputs so they can never disagree:
 *   - the conversion score  /100  (stage 6)
 *   - the site health score /100  (stage 5)
 *   - the prioritised issues table (stage 5 + PDF section 3)
 *
 * Every rule must return `evidence`: a short, verifiable string lifted from the
 * crawl (a header, a URL, a status code, a tag). A proposal's authority
 * came entirely from that column - never assert a problem we cannot show.
 */

const SEV = { critical: 4, high: 3, medium: 2, low: 1 };
const EFFORT = { quick: 1, standard: 2, project: 3 };

const GENERIC_H1 = /^(home|welcome|welcome to .*|our website|untitled|index)$/i;
/**
 * Slogans that occupy the headline slot without saying what the business does.
 * Calibrated against "YOUR DIGITAL CONTENT PARTNERS" - four concrete-sounding
 * words that tell a prospect nothing about the service or the buyer.
 */
const VAGUE_TAGLINE = /^(your|the|we are|welcome)\b.{0,40}\b(partners?|solutions?|specialists?|experts?|company|agency|team|professionals?|group)\b\.?$|^\w+\s+(solutions?|services?|group|holdings|enterprises?)$|\b(excellence|innovat\w+|passionate about|world[- ]class|cutting[- ]edge|next[- ]level|one[- ]stop|leading provider|trusted partner|quality you can trust|beyond expectations)\b/i;
const PLACEHOLDER_RX = /(lorem ipsum|client\s*#?\d|your name here|company name here|because of abc|john doe|jane doe|testimonial \d|sample text|placeholder|xyz company|abc company)/i;
const INVASIVE_FIELD_RX = /(tax\s*id|taxid|vat|id\s*number|idnumber|passport|company\s*reg|registration\s*number|ssn)/i;
const CTA_RX = /(contact|enquir|inquir|book|quote|call|get started|get in touch|request|consult|demo|buy|order|apply|subscribe|sign up|schedule|talk to)/i;

const KB = 1024;

/**
 * Template demo phone numbers left unedited on a live site.
 *
 * One Durban law firm publishes `tel:8 800 123 45 67` — the stock number that
 * ships with a WordPress theme. Every click-to-call on their website reaches
 * nothing. It is a critical finding in its own right, and it must never be
 * rendered into a mock-up as though it were the client's number.
 */
const KNOWN_DEMO_PHONES = new Set([
  '88001234567', '8001234567', '1234567890', '01234567890', '0123456789',
  '1234567891', '12345678', '00000000000', '11111111111',
  '15551234567', '5551234567', '27123456789', '0800123456',
]);

function isPlaceholderPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (!d) return false;
  if (d.length < 7) return true;                       // too short to dial
  if (KNOWN_DEMO_PHONES.has(d)) return true;
  if (/^(\d)\1+$/.test(d)) return true;                // 0000000, 1111111
  // US fictional range 555-0100..555-0199
  if (/555 ?01\d\d$/.test(d)) return true;
  // A long ascending or descending run is never a real number.
  const asc = '01234567890123456789';
  const desc = '98765432109876543210';
  for (let i = 0; i + 7 <= d.length; i++) {
    const w = d.slice(i, i + 7);
    if (asc.includes(w) || desc.includes(w)) return true;
  }
  return false;
}

/**
 * A URL that resolves is not the same as a website.
 *
 * Parked domains, empty Apache webroots, suspended hosting accounts and
 * unclaimed platform domains all return HTTP 200 with plausible-looking HTML.
 * Scored naively, an "Index of /" page earned 13/20 for clarity because it has
 * an <h1> of three words. These must be recognised as "there is no website
 * here" and scored at zero, or the audit is nonsense and the proposal
 * addresses the wrong problem entirely.
 */
const PLACEHOLDER_SITE = [
  { rx: /^index of \//i,                              kind: 'empty-webroot',   label: 'Empty web server directory — no website has been published' },
  { rx: /account (has been )?suspended/i,             kind: 'suspended',       label: 'Hosting account suspended — the site is offline' },
  { rx: /domain not claimed|domain isn.t connected/i, kind: 'domain-unclaimed',label: 'Domain is not connected to any website' },
  { rx: /this domain (is|may be) (for sale|parked)|parked (free )?(by|at)|buy this domain/i, kind: 'parked', label: 'Domain is parked — no website has been built' },
  { rx: /coming soon|under construction|site is being (built|updated)|launching soon/i, kind: 'placeholder', label: 'Placeholder page — the site has never launched' },
  { rx: /default (web ?)?(page|site)|welcome to nginx|apache2? (ubuntu |debian )?default/i, kind: 'default-page', label: 'Unconfigured server default page' },
  { rx: /(404|not found|page not found)$/i,           kind: 'not-found',       label: 'The domain returns a "not found" error' },
];

/**
 * A domain that has been hijacked, or dropped and re-registered by spammers,
 * still crawls and scores like a normal website.
 *
 * One Durban attorney's domain returned 232 pages of Indonesian gambling spam
 * and scored 55/100 — it would have gone into a prospect list and received a
 * proposal about improving its conversion rate. This must be caught and the
 * prospect pulled for a phone call instead, because the right message is "your
 * domain is serving casino spam", not "your enquiry form could be shorter".
 */
const SPAM_MARKERS = /\b(slot ?gacor|mahjong ways?|situs (judi|slot)|judi bola|togel|bandar|rtp (tinggi|slot|live)|deposit pulsa|pragmatic play|maxwin|akun pro|link alternatif|casino online|viagra|cialis|escort service|payday loan)\b/i;
const FOREIGN_SPAM_HINT = /\b(dan|yang|untuk|dengan|adalah|situs|akses|terbaik|gampang|paling)\b.{0,40}\b(dan|yang|untuk|dengan|adalah|situs|akses|terbaik|gampang|paling)\b/i;

/** @returns {{label:string,evidence:string,markers:string[]}|null} */
function detectCompromise(s, expectSector) {
  const title = (s.meta.title || '').trim();
  const body = (s.text && s.text.body) || '';
  const hay = `${title} ${body.slice(0, 20000)}`;

  const markers = [...new Set((hay.match(new RegExp(SPAM_MARKERS.source, 'gi')) || []).map(x => x.toLowerCase()))];
  if (markers.length >= 2 || SPAM_MARKERS.test(title)) {
    return {
      label: 'The domain is serving spam content, not this business',
      evidence: `<title>${trunc(title, 70)}</title> · markers: ${markers.slice(0, 4).join(', ')}`,
      markers,
    };
  }
  // Heavy non-English filler on a South African professional site is a strong
  // secondary signal even when the specific spam vocabulary is obfuscated.
  if (FOREIGN_SPAM_HINT.test(body.slice(0, 4000)) && markers.length) {
    return {
      label: 'The domain appears compromised — unrelated foreign-language content',
      evidence: `<title>${trunc(title, 70)}</title>`,
      markers,
    };
  }
  return null;
}

/** @returns {{kind:string,label:string,evidence:string}|null} */
function detectPlaceholder(s) {
  const title = (s.meta.title || '').trim();
  const h1 = (s.headings.h1[0] || '').trim();
  const words = s.text ? s.text.wordCount : 0;

  for (const p of PLACEHOLDER_SITE) {
    if (p.rx.test(title) || p.rx.test(h1)) {
      return { ...p, evidence: `<title>${title || h1}</title>${s.http.status !== 200 ? ` · HTTP ${s.http.status}` : ''}` };
    }
  }
  // Nothing matched by name, but there is effectively no content either.
  if (words < 40 && s.cta.buttons.length === 0 && s.images.total <= 1) {
    return { kind: 'empty', label: 'The page has essentially no content', evidence: `${words} words, no buttons, ${s.images.total} image(s)` };
  }
  return null;
}

/** @returns {Array<Rule>} */
function rules() {
  return [
    // ---------------------------------------------------------------- CONTACT (25)
    {
      id: 'form-present', cat: 'contact', pts: 3, sev: 'critical', effort: 'standard',
      title: 'No enquiry form on the site',
      test: s => {
        const n = s.contact.forms.length;
        return { pass: n > 0, evidence: n > 0 ? `${n} <form> element(s) found` : 'No <form> element in page source' };
      },
      effect: 'Visitors have no structured way to enquire',
    },
    {
      id: 'form-delivers', cat: 'contact', pts: 6, sev: 'critical', effort: 'quick',
      title: 'Contact form posts to a missing or unverifiable endpoint',
      skipIf: s => s.contact.forms.length === 0,
      test: s => {
        const broken = s.contact.forms.filter(f => f.actionStatus && f.actionStatus >= 400);
        if (broken.length) {
          const f = broken[0];
          return { pass: false, evidence: `${f.action} -> HTTP ${f.actionStatus}` };
        }
        const noAction = s.contact.forms.filter(f => !f.action || f.action === '#' || f.action === '');
        if (noAction.length && !s.contact.forms.some(f => f.jsHandled)) {
          return { pass: false, evidence: 'Form has no action attribute and no JS submit handler detected' };
        }
        const f0 = s.contact.forms[0];
        return { pass: true, evidence: `${f0.action || 'JS-handled'}${f0.actionStatus ? ` -> HTTP ${f0.actionStatus}` : ''}` };
      },
      effect: 'Every submission is lost - zero leads from the website',
    },
    {
      id: 'form-friction', cat: 'contact', pts: 2, sev: 'high', effort: 'quick',
      title: 'Enquiry form asks for invasive or excessive information',
      skipIf: s => s.contact.forms.length === 0,
      test: s => {
        for (const f of s.contact.forms) {
          const bad = f.fields.filter(x => INVASIVE_FIELD_RX.test(`${x.name} ${x.placeholder} ${x.label}`));
          if (bad.length) {
            const b = bad[0];
            return { pass: false, evidence: `input name="${b.name}" placeholder="${b.placeholder}"` };
          }
          if (f.fields.filter(x => x.required).length > 6) {
            return { pass: false, evidence: `${f.fields.filter(x => x.required).length} required fields on one form` };
          }
        }
        return { pass: true, evidence: `${s.contact.forms[0].fields.length} fields, none invasive` };
      },
      effect: 'Form abandonment',
    },
    {
      id: 'phone-visible', cat: 'contact', pts: 4, sev: 'critical', effort: 'quick',
      title: 'No working clickable phone number',
      test: s => {
        const links = s.contact.telLinks || [];
        if (!links.length) return { pass: false, evidence: 'No tel: link in page code' };
        const numbers = links.map(l => decodeURIComponent(String(l).replace(/^tel:/, '')).trim());
        const real = numbers.filter(n => !isPlaceholderPhone(n));
        if (!real.length) {
          return {
            pass: false,
            evidence: `tel:${numbers[0]}`,
            detail: 'This is a template demo number, not a working line — every click-to-call reaches nothing.',
          };
        }
        return { pass: true, evidence: `tel:${real[0]}` };
      },
      effect: 'Mobile visitors cannot call in one tap',
    },
    {
      id: 'email-visible', cat: 'contact', pts: 3, sev: 'critical', effort: 'quick',
      title: 'No email address published',
      test: s => ({ pass: s.contact.mailtoLinks.length > 0, evidence: s.contact.mailtoLinks.length ? s.contact.mailtoLinks[0] : 'No mailto: link in page code' }),
      effect: 'No alternative way to enquire if the form fails',
    },
    {
      id: 'whatsapp', cat: 'contact', pts: 2, sev: 'medium', effort: 'quick',
      title: 'No WhatsApp contact option',
      test: s => ({ pass: s.contact.whatsappLinks.length > 0, evidence: s.contact.whatsappLinks.length ? s.contact.whatsappLinks[0] : 'No wa.me / api.whatsapp.com link' }),
      effect: 'Missing the fastest-reply channel in the SA market',
    },
    {
      id: 'cta-present', cat: 'contact', pts: 3, sev: 'critical', effort: 'standard',
      title: 'No call to action anywhere on the page',
      test: s => ({ pass: s.cta.buttons.length > 0, evidence: s.cta.buttons.length ? `"${s.cta.buttons[0].text}"` : 'No button or CTA link found in page source' }),
      effect: "Visitors don't know what to do next",
    },
    {
      id: 'cta-above-fold', cat: 'contact', pts: 2, sev: 'high', effort: 'standard',
      title: 'No call to action in the first screen',
      skipIf: s => s.cta.buttons.length === 0,
      test: s => ({ pass: !!s.cta.ctaAboveFold, evidence: s.cta.ctaAboveFold ? `"${s.cta.primaryCtaText}" above the fold` : 'First CTA appears only after scrolling' }),
      effect: 'Most visitors never scroll far enough to convert',
    },

    // ---------------------------------------------------------------- CLARITY (20)
    {
      id: 'h1-present', cat: 'clarity', pts: 4, sev: 'high', effort: 'quick',
      title: 'No H1 heading on the page',
      test: s => ({ pass: s.headings.h1.length > 0, evidence: s.headings.h1.length ? `<h1>${s.headings.h1[0]}</h1>` : 'No <h1> in page source' }),
      effect: 'Google and screen readers cannot identify the page subject',
    },
    {
      id: 'h1-descriptive', cat: 'clarity', pts: 4, sev: 'high', effort: 'quick',
      title: 'Headline does not say what the business does',
      skipIf: s => s.headings.h1.length === 0,
      test: s => {
        const h1 = s.headings.h1[0].trim();
        const norm = x => x.toLowerCase().replace(/[^a-z0-9]/g, '');
        const isCompanyNameOnly = s.business && s.business.name && norm(h1) === norm(s.business.name);
        // A headline must survive three tests: not boilerplate, not just the
        // company name, and not a slogan that could sit on any company's site.
        const bad = GENERIC_H1.test(h1)
          || isCompanyNameOnly
          || VAGUE_TAGLINE.test(h1)
          || h1.split(/\s+/).length < 3;
        return {
          pass: !bad,
          evidence: `Hero text: "${h1}"`,
          detail: bad && VAGUE_TAGLINE.test(h1)
            ? 'Slogan, not a proposition - it names no service and no buyer'
            : undefined,
        };
      },
      effect: 'A prospect cannot tell in five seconds whether they are in the right place',
    },
    {
      id: 'value-prop', cat: 'clarity', pts: 4, sev: 'high', effort: 'standard',
      title: 'No value proposition visible before scrolling',
      test: s => ({ pass: !!s.clarity.valuePropAboveFold, evidence: s.clarity.aboveFoldText ? `First screen reads: "${trunc(s.clarity.aboveFoldText, 90)}"` : 'First screen contains no descriptive copy' }),
      effect: 'Visitors bounce before understanding the offer',
    },
    {
      id: 'audience-named', cat: 'clarity', pts: 3, sev: 'medium', effort: 'standard',
      title: 'Page never names who the service is for',
      test: s => ({ pass: !!s.clarity.audienceNamed, evidence: s.clarity.audienceNamed ? `Audience/sector terms present: ${s.clarity.audienceTerms.slice(0, 3).join(', ')}` : 'No industry, sector or customer type named on the page' }),
      effect: 'Copy reads as generic; no self-identification by the buyer',
    },
    {
      id: 'services-visible', cat: 'clarity', pts: 3, sev: 'medium', effort: 'standard',
      title: 'Services hidden behind click-to-open panels',
      test: s => ({ pass: !s.clarity.servicesHidden, evidence: s.clarity.servicesHidden ? `${s.clarity.accordionCount} accordion/tab panels hide the service copy` : 'Service copy is visible without interaction' }),
      effect: 'A visitor has to work to discover what you sell',
    },
    {
      id: 'nav-real-pages', cat: 'clarity', pts: 2, sev: 'medium', effort: 'project',
      title: 'Navigation only scrolls one page',
      test: s => ({ pass: !s.pages.isSinglePage, evidence: s.pages.isSinglePage ? `All ${s.pages.internalLinks} nav links are #anchors on one page` : `${s.pages.uniquePaths} distinct pages linked` }),
      effect: 'Nothing for Google to rank beyond the homepage',
    },

    // ---------------------------------------------------------------- PROOF (15)
    {
      id: 'testimonials-present', cat: 'proof', pts: 3, sev: 'medium', effort: 'standard',
      title: 'No testimonials or reviews on the site',
      test: s => ({ pass: s.proof.testimonialBlocks > 0, evidence: s.proof.testimonialBlocks ? `${s.proof.testimonialBlocks} testimonial block(s)` : 'No testimonial section found' }),
      effect: 'No social proof to counter buyer risk',
    },
    {
      id: 'testimonials-real', cat: 'proof', pts: 4, sev: 'critical', effort: 'quick',
      title: 'Placeholder testimonials are live on the site',
      skipIf: s => s.proof.testimonialBlocks === 0,
      test: s => ({ pass: s.proof.placeholderTestimonials.length === 0, evidence: s.proof.placeholderTestimonials.length ? `"${trunc(s.proof.placeholderTestimonials[0], 70)}"` : 'Testimonials carry real names' }),
      effect: 'Destroys credibility - signals an unfinished site',
    },
    {
      id: 'client-logos', cat: 'proof', pts: 2, sev: 'low', effort: 'standard',
      title: 'No client logos displayed',
      test: s => ({ pass: s.proof.clientLogos > 0, evidence: s.proof.clientLogos ? `${s.proof.clientLogos} client logo images` : 'No client/partner logo strip found' }),
      effect: 'Missing instant trust signal',
    },
    {
      id: 'case-studies', cat: 'proof', pts: 3, sev: 'medium', effort: 'project',
      title: 'No portfolio, case studies or examples of work',
      test: s => ({ pass: s.proof.caseStudies > 0, evidence: s.proof.caseStudies ? `${s.proof.caseStudies} case study / portfolio item(s)` : 'No work, portfolio or case-study section' }),
      effect: 'The work is the sales pitch - and it is absent',
    },
    {
      id: 'awards', cat: 'proof', pts: 2, sev: 'low', effort: 'quick',
      title: 'Awards and credentials not shown',
      test: s => ({ pass: s.proof.awards > 0, evidence: s.proof.awards ? `${s.proof.awards} award/accreditation mention(s)` : 'No award, certification or accreditation on the page' }),
      effect: 'Earned credibility left on the table',
    },
    {
      id: 'about-team', cat: 'proof', pts: 1, sev: 'low', effort: 'standard',
      title: 'No About or team information',
      test: s => ({ pass: !!s.proof.hasAbout, evidence: s.proof.hasAbout ? 'About/team content present' : 'No about or team section' }),
      effect: 'Buyers cannot see who they would be working with',
    },

    // ---------------------------------------------------------------- FINDABILITY (15)
    {
      id: 'title-good', cat: 'findability', pts: 2, sev: 'high', effort: 'quick',
      title: 'Page title is missing, too short or not keyword-bearing',
      test: s => {
        const t = s.meta.title || '';
        const ok = t.length >= 25 && t.length <= 65;
        return { pass: ok, evidence: t ? `<title>${t}</title> (${t.length} chars)` : 'No <title> tag' };
      },
      effect: 'Poor Google listing; no reason to click',
    },
    {
      id: 'meta-description', cat: 'findability', pts: 2, sev: 'high', effort: 'quick',
      title: 'No meta description',
      test: s => {
        const d = s.meta.description || '';
        return { pass: d.length >= 70 && d.length <= 165, evidence: d ? `meta description (${d.length} chars)` : 'No <meta name="description">' };
      },
      effect: 'Google writes its own snippet; click-through suffers',
    },
    {
      id: 'og-tags', cat: 'findability', pts: 2, sev: 'high', effort: 'quick',
      title: 'No social preview (Open Graph) tags',
      test: s => ({ pass: !!s.og.hasOg, evidence: s.og.hasOg ? `og:title, og:image present` : 'No og: meta tags' }),
      effect: 'Blank preview when shared on WhatsApp / LinkedIn',
    },
    {
      id: 'sitemap', cat: 'findability', pts: 2, sev: 'high', effort: 'quick',
      title: 'No sitemap.xml',
      test: s => ({ pass: s.seoFiles.sitemapXml.status === 200, evidence: `/sitemap.xml -> HTTP ${s.seoFiles.sitemapXml.status}` }),
      effect: 'Google has no map of the site',
    },
    {
      id: 'robots', cat: 'findability', pts: 1, sev: 'medium', effort: 'quick',
      title: 'No robots.txt',
      test: s => ({ pass: s.seoFiles.robotsTxt.status === 200, evidence: `/robots.txt -> HTTP ${s.seoFiles.robotsTxt.status}` }),
      effect: 'No crawl guidance for search engines',
    },
    {
      id: 'canonical', cat: 'findability', pts: 1, sev: 'medium', effort: 'quick',
      title: 'No canonical tag',
      test: s => ({ pass: !!s.meta.canonical, evidence: s.meta.canonical ? `canonical -> ${s.meta.canonical}` : 'No <link rel="canonical">' }),
      effect: 'Duplicate-content risk across www/non-www and query strings',
    },
    {
      id: 'schema', cat: 'findability', pts: 2, sev: 'medium', effort: 'standard',
      title: 'No structured data (schema.org)',
      test: s => ({ pass: s.schema.types.length > 0, evidence: s.schema.types.length ? `JSON-LD: ${s.schema.types.join(', ')}` : 'No JSON-LD or microdata' }),
      effect: 'No rich result or LocalBusiness panel eligibility',
    },
    {
      id: 'multi-page', cat: 'findability', pts: 3, sev: 'high', effort: 'project',
      title: 'Single page - no service or location pages',
      test: s => ({ pass: s.pages.estimatedPageCount > 2, evidence: `${s.pages.estimatedPageCount} page(s) detected` }),
      effect: 'Cannot rank for individual service or location searches',
    },

    // ---------------------------------------------------------------- SPEED & MOBILE (15)
    {
      id: 'page-weight', cat: 'speed', pts: 3, sev: 'medium', effort: 'standard',
      title: 'Page weight is too heavy for mobile data',
      test: s => {
        const kb = Math.round(s.assets.totalBytes / KB);
        return { pass: s.assets.totalBytes < 1600 * KB, evidence: `${kb} KB total transfer` };
      },
      effect: 'Slow on mobile data; hurts Core Web Vitals and rankings',
    },
    {
      id: 'js-weight', cat: 'speed', pts: 3, sev: 'medium', effort: 'standard',
      title: 'Excessive JavaScript for visual effects',
      test: s => {
        const kb = Math.round(s.assets.jsBytes / KB);
        const denom = Math.max(s.assets.totalBytes, s.assets.jsBytes);
        const share = denom ? Math.round((s.assets.jsBytes / denom) * 100) : 0;
        const bad = s.assets.jsBytes > 700 * KB || share > 60;
        return { pass: !bad, evidence: `${kb} KB JavaScript (${share}% of page weight)${s.assets.largestJs ? ` - ${s.assets.largestJs}` : ''}` };
      },
      effect: 'Blocks rendering; main thread busy before content appears',
    },
    {
      id: 'ttfb', cat: 'speed', pts: 2, sev: 'medium', effort: 'standard',
      title: 'Slow server response',
      test: s => ({ pass: s.http.ttfbMs < 800, evidence: `TTFB ${s.http.ttfbMs} ms` }),
      effect: 'Every page load starts late',
    },
    {
      // Rated critical: the bare domain is what customers type and what is
      // printed on menus, cards and vehicle livery.
      id: 'domain-redirect', cat: 'findability', pts: 3, sev: 'critical', effort: 'quick',
      title: 'Typing the domain without "www" leads to a dead end',
      skipIf: s => !s.domainIssue,
      test: s => ({
        pass: false,
        evidence: s.domainIssue.evidence,
        detail: `Visitors who type the address as printed reach "${s.domainIssue.landedTitle}" instead of the site.`,
      }),
      effect: 'Anyone typing the address without "www" never reaches the website',
    },
    {
      id: 'https', cat: 'speed', pts: 2, sev: 'critical', effort: 'quick',
      title: 'Site does not enforce HTTPS',
      test: s => ({ pass: !!s.http.https, evidence: s.http.redirectedToHttps ? '301 -> https' : (s.http.https ? 'Served over https' : 'No HTTPS redirect from http://') }),
      effect: 'Browser "Not secure" warning destroys trust',
    },
    {
      // Worth more than every other speed rule combined in practice: a bad
      // certificate stops the visit before the page renders at all.
      id: 'ssl-valid', cat: 'speed', pts: 3, sev: 'critical', effort: 'quick',
      title: 'SSL certificate is invalid — every visitor sees a security warning',
      skipIf: s => !s.http.https || !s.cert,
      test: s => {
        const c = s.cert;
        if (!c.ok) return { pass: false, evidence: `TLS handshake failed: ${c.error}` };
        if (c.expired) {
          return {
            pass: false,
            evidence: `Certificate expired ${c.validTo} (${c.daysExpired} day${c.daysExpired === 1 ? '' : 's'} ago)`,
            detail: `Issued by ${c.issuer}. Automatic renewal has stopped working.`,
          };
        }
        if (!c.coversHost) {
          return {
            pass: false,
            evidence: `Certificate is for "${c.subject}", which does not cover this domain`,
            detail: 'The domain was never correctly connected to the hosting platform.',
          };
        }
        if (c.notYetValid) return { pass: false, evidence: `Certificate not valid until ${c.validFrom}` };
        return {
          pass: true,
          evidence: `Valid until ${c.validTo} (${c.daysToExpiry} days)`,
          detail: c.daysToExpiry < 21 ? `Renews soon — verify auto-renewal is working.` : undefined,
        };
      },
      effect: 'Browsers block the page with a full-screen warning — visitors leave before seeing it',
    },
    {
      id: 'viewport', cat: 'speed', pts: 2, sev: 'critical', effort: 'quick',
      title: 'No mobile viewport meta tag',
      test: s => ({ pass: !!s.meta.viewport, evidence: s.meta.viewport ? `viewport: ${trunc(s.meta.viewport, 50)}` : 'No <meta name="viewport">' }),
      effect: 'Desktop layout shrunk on phones - unusable',
    },
    {
      id: 'zoom-enabled', cat: 'speed', pts: 1, sev: 'medium', effort: 'quick',
      title: 'Pinch-zoom disabled on mobile',
      test: s => ({ pass: !s.a11y.zoomDisabled, evidence: s.a11y.zoomDisabled ? `viewport meta: user-scalable=no` : 'Zoom permitted' }),
      effect: 'Accessibility failure flagged by Google',
    },
    {
      id: 'image-health', cat: 'speed', pts: 2, sev: 'medium', effort: 'quick',
      title: 'Images lack alt text or are broken',
      test: s => {
        const bad = s.images.missingAlt + s.images.genericAlt;
        const broken = s.images.broken.length;
        const ok = bad === 0 && broken === 0;
        let ev;
        if (broken) ev = `${broken} broken image(s), e.g. ${s.images.broken[0]} -> 404`;
        else if (bad) ev = `${bad} of ${s.images.total} images have missing or generic alt text`;
        else ev = `${s.images.total} images, all with descriptive alt text`;
        return { pass: ok, evidence: ev };
      },
      effect: 'Accessibility and image search visibility',
    },

    // ---------------------------------------------------------------- MEASUREMENT (10)
    {
      id: 'analytics', cat: 'measurement', pts: 5, sev: 'critical', effort: 'quick',
      title: 'No analytics installed - traffic has never been measured',
      test: s => ({ pass: !!(s.analytics.ga4 || s.analytics.gtm), evidence: (s.analytics.ga4 || s.analytics.gtm) ? `${s.analytics.ga4 ? 'GA4' : ''}${s.analytics.ga4 && s.analytics.gtm ? ' + ' : ''}${s.analytics.gtm ? 'Tag Manager' : ''} detected` : 'No GA4 / Tag Manager / pixel in code' }),
      effect: 'Cannot measure traffic, prove ROI, or run ads properly',
    },
    {
      id: 'conversion-tracking', cat: 'measurement', pts: 3, sev: 'high', effort: 'standard',
      title: 'No conversion or goal tracking',
      test: s => ({ pass: !!s.analytics.conversionTracking, evidence: s.analytics.conversionTracking ? 'Event/goal tracking detected' : 'No form-submit, call-click or WhatsApp-click events' }),
      effect: 'Traffic can be counted but enquiries cannot',
    },
    {
      id: 'remarketing-pixel', cat: 'measurement', pts: 2, sev: 'low', effort: 'quick',
      title: 'No remarketing pixel',
      test: s => {
        const p = [s.analytics.metaPixel && 'Meta', s.analytics.linkedinInsight && 'LinkedIn', s.analytics.googleAds && 'Google Ads'].filter(Boolean);
        return { pass: p.length > 0, evidence: p.length ? `${p.join(', ')} pixel` : 'No remarketing pixel installed' };
      },
      effect: 'Cannot re-reach the 97% who leave without enquiring',
    },
  ];
}

const CATEGORIES = {
  contact:     { label: 'Contact & conversion path', max: 25 },
  clarity:     { label: 'Clarity & value proposition', max: 20 },
  proof:       { label: 'Proof & credibility', max: 15 },
  findability: { label: 'Findability (SEO)', max: 15 },
  speed:       { label: 'Speed & mobile', max: 15 },
  measurement: { label: 'Measurement', max: 10 },
};

/** Technical-hygiene subset -> stage 5 health score. */
const HEALTH_RULES = new Set([
  'https', 'ssl-valid', 'viewport', 'zoom-enabled', 'image-health', 'page-weight', 'js-weight', 'ttfb',
  'title-good', 'meta-description', 'og-tags', 'sitemap', 'robots', 'canonical', 'schema',
  'form-delivers', 'h1-present', 'multi-page',
]);

function trunc(s, n) {
  if (!s) return '';
  s = String(s).replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

/**
 * @param {object} signals  output of the crawler
 * @returns {{conversionScore:number, healthScore:number, categories:object, issues:Array, wins:Array, evaluated:number}}
 */
function score(signals) {
  const all = rules();
  const results = [];

  for (const r of all) {
    if (r.skipIf && r.skipIf(signals)) {
      results.push({ ...meta(r), skipped: true, pass: null, earned: 0, evidence: 'Not applicable' });
      continue;
    }
    let out;
    try {
      out = r.test(signals);
    } catch (err) {
      out = { pass: null, evidence: `Could not evaluate (${err.message})` };
    }
    results.push({
      ...meta(r),
      skipped: false,
      pass: out.pass,
      // An unevaluable rule earns nothing but is reported as unknown, never as a failure.
      earned: out.pass === true ? r.pts : 0,
      evidence: out.evidence,
      detail: out.detail,
    });
  }

  // Category rollup. Skipped rules shrink the available max so the score stays fair.
  const categories = {};
  for (const [key, def] of Object.entries(CATEGORIES)) {
    const rs = results.filter(r => r.cat === key);
    const applicable = rs.filter(r => !r.skipped);
    const earned = applicable.reduce((a, r) => a + r.earned, 0);
    const available = applicable.reduce((a, r) => a + r.pts, 0);
    categories[key] = {
      label: def.label,
      max: def.max,
      earned,
      available,
      // Normalise back onto the headline weight so the six categories always sum to 100.
      normalised: available ? Math.round((earned / available) * def.max) : def.max,
      rules: rs,
    };
  }

  const conversionScore = Math.max(0, Math.min(100,
    Object.values(categories).reduce((a, c) => a + c.normalised, 0)));

  const healthApplicable = results.filter(r => !r.skipped && HEALTH_RULES.has(r.id));
  const healthEarned = healthApplicable.reduce((a, r) => a + r.earned, 0);
  const healthAvail = healthApplicable.reduce((a, r) => a + r.pts, 0);
  const healthScore = healthAvail ? Math.round((healthEarned / healthAvail) * 100) : 0;

  const failed = results.filter(r => r.pass === false);
  const issues = failed.sort((a, b) =>
    SEV[b.sev] - SEV[a.sev] ||
    b.pts - a.pts ||
    EFFORT[a.effort] - EFFORT[b.effort]
  );

  // A compromised domain outranks every other finding: the conversation is
  // about security, not conversion.
  const compromised = detectCompromise(signals);
  if (compromised) {
    issues.unshift({
      id: 'compromised', cat: 'proof', pts: 0, sev: 'critical', effort: 'quick',
      title: compromised.label,
      okTitle: 'The domain serves this business, and only this business',
      fix: 'regain control of the domain and remove the injected content',
      evidence: compromised.evidence,
      effect: 'Google will flag or de-index the domain, and any visitor sees content that is not yours',
      pass: false, skipped: false,
    });
  }

  // If there is no website here, every conversion metric below is noise.
  // Say so once, loudly, and stop pretending the page can be optimised.
  const placeholder = detectPlaceholder(signals);
  if (placeholder) {
    issues.unshift({
      id: 'no-website', cat: 'clarity', pts: 0, sev: 'critical', effort: 'project',
      title: placeholder.label,
      okTitle: 'A website is published at this domain',
      fix: 'build and publish an actual website at this domain',
      evidence: placeholder.evidence,
      effect: 'There is nothing for a customer to find, and nothing for Google to rank',
      placeholderKind: placeholder.kind,
      pass: false, skipped: false,
    });
  }

  const wins = results.filter(r => r.pass === true)
    .sort((a, b) => SEV[b.sev] - SEV[a.sev] || b.pts - a.pts);

  // A page that is not a website converts nobody, whatever the rules scored.
  const finalConversion = (placeholder || compromised) ? 0 : conversionScore;

  return {
    conversionScore: finalConversion,
    healthScore,
    placeholder,
    compromised,
    grade: compromised
      ? { letter: 'F', label: 'Domain compromised' }
      : placeholder
      ? { letter: 'F', label: 'No website published' }
      : grade(conversionScore),
    categories: (placeholder || compromised)
      ? Object.fromEntries(Object.entries(categories).map(([k, c]) => [k, { ...c, normalised: 0 }]))
      : categories,
    issues,
    wins: (placeholder || compromised) ? [] : wins,
    unknown: results.filter(r => r.pass === null && !r.skipped),
    evaluated: results.filter(r => !r.skipped).length,
    pointsLost: issues.reduce((a, r) => a + r.pts, 0),
  };
}

/**
 * Rule titles are phrased as defects so the issues table reads correctly.
 * Stage 2 also has to report what the site does RIGHT, and mechanically
 * stripping "No " from a title produced nonsense like
 * "Placeholder testimonials are live on the site" as a compliment.
 */
const OK_LABELS = {
  'form-present': 'Enquiry form present on the page',
  'form-delivers': 'Contact form posts to a live, working endpoint',
  'form-friction': 'Enquiry form is short and asks nothing invasive',
  'phone-visible': 'Clickable phone number published',
  'email-visible': 'Email address published',
  'whatsapp': 'WhatsApp contact available',
  'cta-present': 'Clear call to action on the page',
  'cta-above-fold': 'Call to action visible without scrolling',
  'h1-present': 'Page has a proper H1 heading',
  'h1-descriptive': 'Headline states what the business does',
  'value-prop': 'Value proposition visible in the first screen',
  'audience-named': 'Page names the industries and customers served',
  'services-visible': 'Services readable without clicking to open panels',
  'nav-real-pages': 'Navigation leads to real, indexable pages',
  'testimonials-present': 'Testimonials or reviews on the site',
  'testimonials-real': 'Testimonials are genuine, with real names',
  'client-logos': 'Client logos displayed as trust signals',
  'case-studies': 'Portfolio or case studies published',
  'awards': 'Awards and credentials shown',
  'about-team': 'About / team information present',
  'title-good': 'Page title is well-formed and keyword-bearing',
  'meta-description': 'Meta description written and correctly sized',
  'og-tags': 'Social preview (Open Graph) tags present',
  'sitemap': 'sitemap.xml published for search engines',
  'robots': 'robots.txt published',
  'canonical': 'Canonical tag set',
  'schema': 'Structured data (schema.org) implemented',
  'multi-page': 'Multiple indexable pages for search visibility',
  'page-weight': 'Page weight is reasonable for mobile data',
  'js-weight': 'JavaScript payload is under control',
  'ttfb': 'Fast server response',
  'https': 'HTTPS enforced with redirect from http',
  'ssl-valid': 'SSL certificate valid and covering the domain',
  'domain-redirect': 'Bare domain and www both reach the site correctly',
  'viewport': 'Mobile viewport correctly configured',
  'zoom-enabled': 'Pinch-zoom permitted on mobile',
  'image-health': 'Images load correctly and carry descriptive alt text',
  'analytics': 'Analytics installed and collecting',
  'conversion-tracking': 'Conversion and goal tracking configured',
  'remarketing-pixel': 'Remarketing pixel installed',
};

/**
 * Imperative phrasing for the recommendations list and the Phase 0 scope.
 * Mechanically de-negating a defect title produced unreadable copy such as
 * "Immediate fixes: contact form posts to a missing endpoint, analytics
 * installed - traffic has never been measured".
 */
const FIX_LABELS = {
  'form-present': 'add a working enquiry form',
  'form-delivers': 'repair the contact form so submissions actually arrive',
  'form-friction': 'cut the form to three fields and remove intrusive questions',
  'phone-visible': 'publish a clickable phone number',
  'email-visible': 'publish an email address',
  'whatsapp': 'add a WhatsApp click-to-chat link',
  'cta-present': 'add a clear call to action',
  'cta-above-fold': 'move the call to action into the first screen',
  'h1-present': 'add a proper H1 heading',
  'h1-descriptive': 'rewrite the headline to say what you do and for whom',
  'value-prop': 'put the value proposition in the first screen',
  'audience-named': 'name the industries and customers you serve',
  'services-visible': 'bring the services out of collapsed panels',
  'nav-real-pages': 'replace anchor-only navigation with real pages',
  'testimonials-present': 'add genuine testimonials',
  'testimonials-real': 'remove the placeholder testimonials',
  'client-logos': 'add a client logo strip',
  'case-studies': 'publish case studies with a result each',
  'awards': 'show your awards and accreditations',
  'about-team': 'add an About / team section',
  'title-good': 'rewrite the page title with real keywords',
  'meta-description': 'write a meta description',
  'og-tags': 'add social preview tags for WhatsApp and LinkedIn',
  'sitemap': 'publish a sitemap.xml',
  'robots': 'publish a robots.txt',
  'canonical': 'set a canonical tag',
  'schema': 'add LocalBusiness structured data',
  'multi-page': 'build a page per service',
  'page-weight': 'cut the page weight',
  'js-weight': 'remove the heavy effects bundle',
  'ttfb': 'improve server response time',
  'https': 'enforce HTTPS',
  'ssl-valid': 'renew the SSL certificate so the browser security warning stops',
  'domain-redirect': 'point the bare domain at the homepage instead of an error page',
  'viewport': 'add the mobile viewport tag',
  'zoom-enabled': 're-enable pinch-zoom on mobile',
  'image-health': 'fix broken images and write alt text',
  'analytics': 'install analytics',
  'conversion-tracking': 'track enquiries, calls and WhatsApp clicks as goals',
  'remarketing-pixel': 'install a remarketing pixel',
};

function meta(r) {
  return {
    id: r.id, cat: r.cat, pts: r.pts, sev: r.sev, effort: r.effort,
    title: r.title, okTitle: OK_LABELS[r.id] || r.title,
    fix: FIX_LABELS[r.id] || r.title.replace(/^No /, 'Add '),
    effect: r.effect,
  };
}

function grade(n) {
  if (n >= 85) return { letter: 'A', label: 'Converting well' };
  if (n >= 70) return { letter: 'B', label: 'Solid, with gaps' };
  if (n >= 55) return { letter: 'C', label: 'Underperforming' };
  if (n >= 40) return { letter: 'D', label: 'Losing most enquiries' };
  return { letter: 'F', label: 'Not generating enquiries' };
}

/** Phase 0 = critical + quick. These are the "fix this week" items. */
function quickWins(scored) {
  return scored.issues.filter(i => i.effort === 'quick' && SEV[i.sev] >= SEV.high);
}

module.exports = { score, isPlaceholderPhone, detectCompromise, detectPlaceholder, rules, CATEGORIES, OK_LABELS, FIX_LABELS, quickWins, grade, SEV, EFFORT, trunc, PLACEHOLDER_RX, CTA_RX, INVASIVE_FIELD_RX, GENERIC_H1, VAGUE_TAGLINE };

