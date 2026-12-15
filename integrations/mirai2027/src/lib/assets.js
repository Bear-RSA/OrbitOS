'use strict';
/**
 * Prospect imagery: discovery, optimisation and disclosure.
 *
 * Images live in assets/prospects/<slug>/ with a manifest recording what each
 * one is and how it was produced. Conventions:
 *   hero-*.png    the hero image
 *   everything else  supporting/gallery imagery
 *
 * Two rules this module exists to enforce:
 *
 * 1. OPTIMISE. The source files are ~2.5 MB PNGs. Shipping four of them
 *    untouched makes a 10 MB "mock-up" - while the audit beside it criticises
 *    the prospect for a heavy page. That contradiction would be noticed, and
 *    it would be right.
 *
 * 2. DISCLOSE. These are AI-generated concept images, not photographs of the
 *    restaurant, its dishes or its premises. Anything built from them must say
 *    so where a reader will see it. Presenting them as the client's own
 *    photography would be a misrepresentation in a document that goes to a
 *    business.
 */

const fs = require('fs');
const path = require('path');

const ASSET_ROOT = path.join(__dirname, '..', '..', 'assets', 'prospects');
const MANIFEST = path.join(ASSET_ROOT, 'manifest.json');

/** Standard wording used in the mock-up and the audit PDF. */
const DISCLOSURE = 'Concept imagery for layout purposes — not photographs of this restaurant. Replaced with the client\'s own photography on approval.';
const DISCLOSURE_SHORT = 'Concept imagery — not the client\'s own photographs';

let _manifest = null;
function manifest() {
  if (_manifest) return _manifest;
  try { _manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')); }
  catch { _manifest = []; }
  return _manifest;
}

const titleise = f => path.basename(f, path.extname(f))
  .replace(/^hero-/, '')
  .replace(/[-_]+/g, ' ')
  .replace(/\b\w/g, c => c.toUpperCase());

/**
 * What imagery exists for a slug.
 * @returns {{hero:object|null, gallery:object[], all:object[], disclosure:string}|null}
 */
/**
 * Loose key for matching a slug to an asset folder. Strips separators and the
 * word "and" so crane-feathers, crane-and-feathers and crane_&_feathers all
 * resolve to the same folder — a naming mismatch should not silently drop the
 * imagery from a deliverable.
 */
const looseKey = s => String(s).toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '').replace(/and/g, '');

function resolveDir(slug) {
  const exact = path.join(ASSET_ROOT, slug);
  if (fs.existsSync(exact)) return exact;
  try {
    const want = looseKey(slug);
    const hit = fs.readdirSync(ASSET_ROOT, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .find(d => looseKey(d.name) === want);
    return hit ? path.join(ASSET_ROOT, hit.name) : null;
  } catch { return null; }
}

function forSlug(slug) {
  const dir = resolveDir(slug);
  if (!dir) return null;

  const byFile = new Map();
  for (const e of manifest()) if (e.slug === slug) byFile.set(e.file, e);

  const all = fs.readdirSync(dir).filter(f => /\.(png|jpe?g|webp|avif|svg)$/i.test(f));

  // A logo supplied in the asset folder ALWAYS wins over anything scraped.
  // Auto-detection cannot be made reliable - one prospect's "logo" turned out
  // to be a decorative rainbow stripe with a plausible filename - and the user
  // is already assembling this folder, so the real mark belongs here.
  const logoFile = all.find(f => /^logo\.(png|jpe?g|webp|avif|svg)$/i.test(f))
    || all.find(f => /(^|[-_])logo([-_.]|$)/i.test(f));
  const logo = logoFile ? { file: logoFile, src: path.join(dir, logoFile) } : null;

  const files = all.filter(f => f !== logoFile && !/\.svg$/i.test(f)).sort();
  if (!files.length && !logo) return null;

  const items = files.map(f => {
    const m = byFile.get(f) || {};
    return {
      file: f,
      src: path.join(dir, f),
      isHero: /^hero[-_.]/i.test(f),
      // The manifest prompt carries the scene description; its "Scene:" clause
      // is a better alt text than a filename, and alt text is one of the things
      // we criticise these sites for omitting.
      alt: sceneOf(m.prompt) || titleise(f),
      label: titleise(f),
      generated: !!m.prompt,
    };
  });

  const hero = items.find(i => i.isHero) || items[0] || null;
  return {
    slug,
    hero,
    gallery: items.filter(i => i !== hero),
    all: items,
    logo,
    disclosure: DISCLOSURE,
  };
}

/** Pull the "Scene: ..." sentence out of a generation prompt for use as alt text. */
function sceneOf(prompt) {
  if (!prompt) return '';
  const m = prompt.match(/Scene:\s*([^.]+(?:\.[^.]*){0,1})/i);
  if (!m) return '';
  return m[1].replace(/\s+/g, ' ').trim()
    .replace(/,?\s*(quiet |wide hero with |with quiet )?(negative space|space) for (a )?(webpage |web )?heading\.?$/i, '')
    .replace(/;\s*no room architecture\.?$/i, '')
    .replace(/[,;\s]+$/, '')
    .slice(0, 150);
}

/**
 * Copy imagery into an output folder as optimised web files, so the mock-up is
 * self-contained and light enough to send.
 *
 * @returns {{hero:object|null, gallery:object[], disclosure:string, bytes:number}|null}
 */
async function stage(slug, outDir, opts = {}) {
  const found = forSlug(slug);
  if (!found) return null;

  let sharp;
  try { sharp = require('sharp'); }
  catch { sharp = null; }

  const imgDir = path.join(outDir, 'images');
  fs.mkdirSync(imgDir, { recursive: true });
  const log = opts.log || (() => {});

  const widths = { hero: 1800, gallery: 900 };
  let bytes = 0;

  const one = async (item, kind) => {
    const base = path.basename(item.file, path.extname(item.file));
    const outName = `${base}.jpg`;
    const outPath = path.join(imgDir, outName);
    if (sharp) {
      await sharp(item.src)
        .resize({ width: widths[kind], withoutEnlargement: true })
        .jpeg({ quality: kind === 'hero' ? 82 : 78, mozjpeg: true, progressive: true })
        .toFile(outPath);
    } else {
      // No sharp: copy verbatim rather than fail, but say so - the mock-up
      // will be heavy and that should be visible, not silent.
      fs.copyFileSync(item.src, path.join(imgDir, item.file));
      bytes += fs.statSync(item.src).size;
      return { ...item, out: path.join(imgDir, item.file), rel: `images/${item.file}` };
    }
    bytes += fs.statSync(outPath).size;
    return { ...item, out: outPath, rel: `images/${outName}` };
  };

  const hero = found.hero ? await one(found.hero, 'hero') : null;
  const gallery = [];
  for (const g of found.gallery) gallery.push(await one(g, 'gallery'));

  // A supplied logo is copied verbatim: never resample a brand mark to a lossy
  // format, and transparency must survive.
  let logo = null;
  if (found.logo) {
    const ext = path.extname(found.logo.file).toLowerCase();
    const outName = 'logo' + ext;
    const outPath = path.join(imgDir, outName);
    fs.copyFileSync(found.logo.src, outPath);
    logo = { file: outPath, rel: `images/${outName}`, kind: ext.replace('.', ''), supplied: true };
    log(`  logo: supplied in the asset folder (${path.basename(found.logo.file)})`);
  }

  if (!sharp) log('  ! sharp unavailable — images copied unoptimised');
  else if (hero || gallery.length) log(`  ${gallery.length + (hero ? 1 : 0)} images optimised (${Math.round(bytes / 1024)} KB total)`);

  return { slug, hero, gallery, logo, disclosure: found.disclosure, bytes, optimised: !!sharp };
}

/** Slugs that have imagery available. */
function available() {
  try {
    return fs.readdirSync(ASSET_ROOT, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => d.name)
      .filter(s => forSlug(s));
  } catch { return []; }
}

module.exports = { forSlug, stage, available, manifest, sceneOf, dirFor: resolveDir, ASSET_ROOT, DISCLOSURE, DISCLOSURE_SHORT };
