'use strict';
/**
 * Stage 1 qualifier: score a candidate pool fast, worst first.
 *
 *   node src/lib/_qualify.js candidates.txt
 *
 * One "name,url" per line. Crawls and scores each without writing any files,
 * so a 20-site pool costs a few minutes instead of a full build each. The
 * output ranking IS the call list - the worst site is the easiest sale.
 */

const fs = require('fs');
const { crawl } = require('./crawl');
const { score } = require('./scoring');

(async () => {
  const lines = fs.readFileSync(process.argv[2], 'utf8')
    .split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));

  const rows = [];
  for (const [i, line] of lines.entries()) {
    const [name, url] = line.split(',').map(s => s.trim());
    process.stderr.write(`[${i + 1}/${lines.length}] ${name} … `);
    try {
      const s = await crawl(url, { log: () => {} });
      const r = score(s);
      const crit = r.issues.filter(x => x.sev === 'critical');
      rows.push({
        name, url,
        score: r.conversionScore,
        health: r.healthScore,
        crit: crit.length,
        high: r.issues.filter(x => x.sev === 'high').length,
        pages: s.pages.estimatedPageCount,
        analytics: !!(s.analytics.ga4 || s.analytics.gtm),
        formBroken: r.issues.some(x => x.id === 'form-delivers'),
        noPhone: r.issues.some(x => x.id === 'phone-visible'),
        noWa: r.issues.some(x => x.id === 'whatsapp'),
        kb: Math.round(s.assets.totalBytes / 1024),
        title: s.meta.title,
        h1: s.headings.h1[0] || '',
        topIssues: r.issues.slice(0, 3).map(x => x.id),
      });
      process.stderr.write(`${r.conversionScore}/100  (${crit.length} critical)\n`);
    } catch (e) {
      rows.push({ name, url, error: e.message });
      process.stderr.write(`FAILED — ${e.message}\n`);
    }
  }

  rows.sort((a, b) => (a.error ? 999 : a.score) - (b.error ? 999 : b.score));
  console.log(JSON.stringify(rows, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
