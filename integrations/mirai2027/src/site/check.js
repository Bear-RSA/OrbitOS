'use strict';
/**
 * Pre-deploy checks for built concept sites.
 *   node src/site/check.js [slug ...]     (default: every pack in sites/)
 * Fails loudly on: review targets with no matching section, missing honesty markers,
 * AI-template tells in the copy, SEO lengths, missing before/after images.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

const TELLS = [
  [/\s·\s/, 'middle-dot meta string'], [/→/, 'arrow in copy'],
  [/\b(unlock|elevate|seamless|empower your|world-class|cutting-edge|solutions for all)\b/i, 'marketing filler'],
  [/\b[A-Z]{4,}(?:\s+[A-Z]{4,}){2,}\b/, 'all-caps run'],
];

const slugs = process.argv.slice(2).length ? process.argv.slice(2)
  : fs.readdirSync(path.join(ROOT, 'sites')).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')).filter(s => s !== 'roma-revolving-restaurant');
let bad = 0;
for (const slug of slugs) {
  const problems = [];
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites', slug + '.json'), 'utf8'));
  const dist = path.join(ROOT, 'sites-dist', slug);
  const html = fs.existsSync(path.join(dist, 'index.html')) ? fs.readFileSync(path.join(dist, 'index.html'), 'utf8') : '';
  if (!html) problems.push('not built');
  const fixes = new Set([...html.matchAll(/data-fix="([^"]+)"/g)].flatMap(m => m[1].split(/\s+/)));
  for (const i of c.review.issues) if (i.target && !fixes.has(i.target)) problems.push(`target "${i.target}" not on page (${i.title})`);
  if (c.review.issues.length < 3) problems.push('fewer than 3 issues');
  if (!html.includes('Concept preview by MiraiStack')) problems.push('no concept bar');
  if (!html.includes('content="noindex')) problems.push('no noindex');
  if (!fs.existsSync(path.join(dist, 'vercel.json'))) problems.push('no vercel.json');
  if (!fs.existsSync(path.join(dist, 'assets', 'before.webp'))) problems.push('no before image');
  if (!fs.existsSync(path.join(dist, 'assets', 'after.webp'))) problems.push('no after image');
  if ((c.seo?.title || '').length > 60) problems.push(`seo title ${c.seo.title.length} chars`);
  if ((c.seo?.description || '').length > 155) problems.push(`seo description ${c.seo.description.length} chars`);
  // copy the visitor reads (site + review + proposal), not URLs or evidence snippets
  const copy = JSON.stringify({ hero: c.hero, services: c.services, about: c.about, extra: c.extra, closing: c.closing, visit: c.visit, cta: c.cta,
    review: c.review.issues.map(i => ({ t: i.title, p: i.pain, n: i.now, f: i.fix })), proposal: c.proposal }).replace(/"(src|image|href)":"[^"]*"/g, '');
  for (const [re, why] of TELLS) { const m = copy.match(re); if (m) problems.push(`${why}: "${m[0]}"`); }
  if (!c.proposal?.headline || !c.proposal?.opening?.length) problems.push('proposal content missing');
  const logo = ['png', 'svg'].map(x => path.join(dist, 'assets', 'logo.' + x)).find(fs.existsSync);
  console.log(`${problems.length ? '!!' : 'ok'} ${slug}${logo ? '' : ' (wordmark)'}${problems.length ? '\n   - ' + problems.join('\n   - ') : ''}`);
  if (problems.length) bad++;
}
process.exitCode = bad ? 1 : 0;
