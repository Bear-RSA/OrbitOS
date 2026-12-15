'use strict';
// Dev harness: node src/lib/_probe.js <url>
const { crawl } = require('./crawl');
const { score } = require('./scoring');

(async () => {
  const url = process.argv[2];
  const s = await crawl(url, { log: m => console.error(m) });
  const r = score(s);

  console.log('\n=== SIGNALS ===');
  console.log('final URL   :', s.http.finalUrl, '| HTTP', s.http.status, '| TTFB', s.http.ttfbMs + 'ms', '| https-redirect:', s.http.redirectedToHttps);
  console.log('title       :', JSON.stringify(s.meta.title));
  console.log('description :', JSON.stringify(s.meta.description));
  console.log('viewport    :', JSON.stringify(s.meta.viewport), '| zoomDisabled:', s.a11y.zoomDisabled);
  console.log('h1          :', s.headings.h1);
  console.log('tel/mail/wa :', s.contact.telLinks.length, s.contact.mailtoLinks.length, s.contact.whatsappLinks.length);
  console.log('forms       :', JSON.stringify(s.contact.forms, null, 1).slice(0, 900));
  console.log('CTAs        :', s.cta.buttons.slice(0, 6), '| aboveFold:', s.cta.ctaAboveFold);
  console.log('aboveFold   :', JSON.stringify((s.clarity.aboveFoldText || '').slice(0, 200)));
  console.log('placeholders:', s.proof.placeholderTestimonials.slice(0, 2));
  console.log('proof       :', { testimonials: s.proof.testimonialBlocks, logos: s.proof.clientLogos, awards: s.proof.awards, cases: s.proof.caseStudies });
  console.log('images      :', { total: s.images.total, missingAlt: s.images.missingAlt, genericAlt: s.images.genericAlt, broken: s.images.broken });
  console.log('pages       :', { unique: s.pages.uniquePaths, single: s.pages.isSinglePage, paths: s.pages.paths.slice(0, 8) });
  console.log('seoFiles    :', s.seoFiles);
  console.log('schema      :', s.schema.types);
  console.log('analytics   :', Object.entries(s.analytics).filter(([, v]) => v).map(([k]) => k));
  console.log('assets      :', { total: Math.round(s.assets.totalBytes / 1024) + 'KB', js: Math.round(s.assets.jsBytes / 1024) + 'KB', reqs: s.assets.requestCount, largestJs: s.assets.largestJs });
  console.log('brand       :', s.brand.colors, '|', s.brand.fonts[0], '| logo:', (s.brand.logoUrl || '').slice(0, 80));
  console.log('rendered    :', s._rendered);

  console.log('\n=== SCORE ===');
  console.log(`conversion ${r.conversionScore}/100 (${r.grade.letter} - ${r.grade.label})   health ${r.healthScore}/100   rules ${r.evaluated}`);
  for (const [k, c] of Object.entries(r.categories)) console.log(`  ${c.label.padEnd(30)} ${String(c.normalised).padStart(3)}/${c.max}`);
  console.log('\n=== ISSUES ===');
  for (const i of r.issues) console.log(`  [${i.sev.toUpperCase().padEnd(8)}] ${i.title}\n              evidence: ${i.evidence}\n              effect  : ${i.effect}`);
  console.log('\n=== DOING RIGHT ===');
  for (const w of r.wins) console.log(`  [OK] ${w.okTitle} -> ${w.evidence}`);
  if (r.unknown.length) { console.log('\n=== UNKNOWN ==='); for (const u of r.unknown) console.log('  ?', u.id, u.evidence); }
})().catch(e => { console.error('FATAL', e); process.exit(1); });

