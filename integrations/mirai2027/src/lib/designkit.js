'use strict';
/**
 * Adapter for the per-prospect `design-kit.json` supplied in the asset folder.
 *
 * The kit is the client-facing direction: accessible colour tokens with stated
 * roles, licensed typography, the logo's required display background, the
 * conversion strategy, the information architecture and — importantly — an
 * explicit list of things that must NOT be published without owner
 * verification.
 *
 * It therefore OUTRANKS anything this engine infers. Colour extracted from a
 * page, a headline generated from a sector name, a nav label guessed from a
 * vocabulary table: all of it yields to the kit.
 *
 * Two constraints in the kit are obligations, not suggestions:
 *   - `assets.logo.handling` says copy verbatim, never re-encode or recolour.
 *   - `evidence_and_unknowns.do_not_publish_without_verification` lists prices,
 *     hours, awards and reviews. Those are stripped from the mock-up rather
 *     than printed as fact, because the mock-up goes to a prospect.
 */

const fs = require('fs');
const path = require('path');

const KIT = 'design-kit.json';

function findKit(assetDir) {
  if (!assetDir) return null;
  const f = path.join(assetDir, KIT);
  return fs.existsSync(f) ? f : null;
}

function load(assetDir) {
  const f = findKit(assetDir);
  if (!f) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); }
  catch (e) { throw new Error(`design-kit.json is not valid JSON (${e.message})`); }
}

const token = (kit, name) => {
  const t = (kit.brand && kit.brand.proposed_ui_colours || []).find(c => c.token === name);
  return t ? t.hex : '';
};

/** Build a Google Fonts URL from the kit's declared families and weights. */
function googleFontsUrl(kit) {
  const t = (kit.brand && kit.brand.typography) || {};
  const fams = [];
  for (const spec of [t.heading, t.body]) {
    if (!spec || !spec.family) continue;
    const weights = [...new Set(spec.weights || [400, 600])].sort((a, b) => a - b);
    fams.push(`family=${spec.family.replace(/\s+/g, '+')}:wght@${weights.join(';')}`);
  }
  if (!fams.length) return '';
  return 'https://fonts.googleapis.com/css2?' + [...new Set(fams)].join('&') + '&display=swap';
}

const stack = spec => spec && spec.family
  ? `'${spec.family}',${spec.fallback || 'sans-serif'}`
  : '';

/** Claims the kit forbids publishing unverified. */
function suppressed(kit) {
  const list = (kit.evidence_and_unknowns && kit.evidence_and_unknowns.do_not_publish_without_verification) || [];
  const joined = list.join(' ').toLowerCase();
  return {
    prices: /price|menu/.test(joined),
    hours: /hour/.test(joined),
    awards: /award|review|quote|rating/.test(joined),
    raw: list,
  };
}

/**
 * Convert a kit into an overlay for the content pack.
 * @returns {{overlay:object, notes:string[], suppressed:object}}
 */
function toOverlay(kit, { log = () => {} } = {}) {
  const notes = [];
  const t = (kit.brand && kit.brand.typography) || {};
  const sup = suppressed(kit);

  const primary = token(kit, 'primary');
  const accent = token(kit, 'accent');

  const overlay = {};

  // ---- brand -------------------------------------------------------------
  // Ordered so the kit's `primary` becomes the accent the mock-up spends on
  // CTAs — that is the role the kit assigns it.
  const colors = [primary, accent].filter(Boolean).map((hex, i) => ({
    hex, weight: 100 - i, source: 'design-kit',
  }));
  if (colors.length) {
    overlay.brand = {
      colors,
      tokens: {
        primary,
        accent,
        background: token(kit, 'background'),
        surface: token(kit, 'surface'),
        text: token(kit, 'text'),
        muted: token(kit, 'muted'),
        border: token(kit, 'border'),
      },
      darkest: token(kit, 'text'),
      wordmark: (kit.business && kit.business.prospect_name) || '',
    };
    notes.push(`palette from kit tokens (primary ${primary})`);
  }

  // ---- typography & shape ------------------------------------------------
  const gf = googleFontsUrl(kit);
  overlay.design = {
    fontHeading: stack(t.heading) || undefined,
    fontBody: stack(t.body) || undefined,
    googleFonts: gf || undefined,
    radius: (kit.brand && kit.brand.shape && kit.brand.shape.radius_px != null)
      ? kit.brand.shape.radius_px + 'px' : undefined,
    headingWeight: (t.heading && Math.max(...(t.heading.weights || [600]))) || undefined,
    headingTracking: '-.01em',
  };
  // No imagery declared means the kit intends a typographic hero. Several
  // sectors are better served that way, and fabricating a photograph of a real
  // firm's premises to fill the space is not an option.
  const declaredImages = (kit.assets && kit.assets.images) || [];
  if (!declaredImages.length) {
    overlay.design.heroStyle = 'panel';
    notes.push('no photography declared — typographic panel hero');
  }

  for (const k of Object.keys(overlay.design)) if (overlay.design[k] === undefined) delete overlay.design[k];
  if (t.heading) notes.push(`type ${t.heading.family} / ${t.body ? t.body.family : '—'}`);

  // ---- conversion --------------------------------------------------------
  const cs = kit.conversion_strategy || {};
  if (cs.primary_cta) overlay.cta = cs.primary_cta;
  if (cs.secondary_cta) overlay.cta2 = cs.secondary_cta;

  // ---- hero copy ---------------------------------------------------------
  const cr = kit.content_reference || {};
  if (cr.hero_heading_draft) overlay.headline = cr.hero_heading_draft;
  if (cr.hero_support_draft) overlay.subhead = cr.hero_support_draft;

  // Named areas of work beat anything scraped from headings.
  if (cr.services_draft && cr.services_draft.length) {
    overlay.services = cr.services_draft.map(s => (typeof s === 'string' ? { name: s } : s));
    notes.push(`${overlay.services.length} services from kit`);
  }

  // ---- navigation --------------------------------------------------------
  const ia = kit.information_architecture || {};
  if (ia.primary_navigation && ia.primary_navigation.length) {
    // Map the kit's labels onto the mock-up's section anchors.
    const anchor = label => {
      const l = label.toLowerCase();
      if (/menu/.test(l)) return '#services';
      if (/book|reserv/.test(l)) return '#contact';
      if (/visit|find|contact|location/.test(l)) return '#contact';
      if (/story|about/.test(l)) return '#process';
      if (/gallery|photo/.test(l)) return '#work';
      return '#services';
    };
    overlay.navLabels = ia.primary_navigation.map(l => [anchor(l), l]);
    notes.push(`nav: ${ia.primary_navigation.join(' · ')}`);
  }

  // ---- signature module --------------------------------------------------
  const sig = kit.components && kit.components.signature_component;
  if (sig && sig.name) {
    overlay.signature = { name: sig.name, spec: sig.content || sig.specification || '' };
    notes.push(`signature module: ${sig.name}`);
  }

  // ---- logo --------------------------------------------------------------
  const lg = kit.assets && kit.assets.logo;
  if (lg && lg.path) {
    overlay.logo = {
      file: lg.path,
      width: lg.width,
      height: lg.height,
      hasAlpha: !!lg.has_alpha_channel,
      // A JPEG logo with a baked white background looks broken on a dark
      // header. The kit states the background it must sit on; honour it.
      displayBackground: lg.display_background || '',
      clearSpace: lg.clear_space || '',
    };
    if (!lg.has_alpha_channel) notes.push(`logo has no alpha — will be placed on ${lg.display_background || '#fff'}`);
  }

  // ---- suppression -------------------------------------------------------
  // The kit forbids publishing these unverified, and a mock-up goes to a
  // prospect. Drop rather than print.
  overlay._suppress = sup;
  if (sup.awards) notes.push('awards/reviews suppressed pending owner verification');
  if (sup.prices) notes.push('prices suppressed pending owner verification');

  // ---- FAQ prompts (questions only; answers are unverified) --------------
  if (cr.faq_prompts && cr.faq_prompts.length) {
    const answers = cr.faq_answers || {};
    overlay.faqs = cr.faq_prompts.map(q => ({
      q,
      a: answers[q] || 'To be confirmed with the owner before publication.',
    }));
  }

  // ---- images ------------------------------------------------------------
  // Roles are declared, so the hero is no longer guessed from a filename.
  if (kit.assets && kit.assets.images) {
    overlay.imageRoles = {};
    for (const im of kit.assets.images) {
      overlay.imageRoles[im.path] = { role: im.role, alt: im.alt_draft || '', concept: !im.is_actual_business_photograph };
    }
  }

  for (const n of notes) log('    · ' + n);
  return { overlay, notes, suppressed: sup };
}

module.exports = { load, findKit, toOverlay, googleFontsUrl, token, suppressed };
