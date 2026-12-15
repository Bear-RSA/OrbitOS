'use strict';
/**
 * Stage 1 qualifier with evidence: like _qualify.js, but keeps every issue
 * (severity, title, evidence) plus the "outdated" cues that a proposal can quote.
 *
 *   node src/lib/_qualify-full.js candidates.txt out.json
 *
 * One "name,url" per line. Writes out.json after every site so a crash or a
 * stop keeps what was done; re-running skips sites already in out.json.
 */

const fs = require('fs');
const { crawl } = require('./crawl');
const { score } = require('./scoring');

const [, , listFile, outFile] = process.argv;
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : [];
const seen = new Set(done.map(r => r.url));

function copyrightYear(html) {
  const years = [...String(html || '').matchAll(/(?:©|&copy;|copyright)[^<]{0,40}?((?:19|20)\d\d)(?:\s*[-–]\s*((?:19|20)\d\d))?/gi)]
    .map(m => Number(m[2] || m[1]));
  return years.length ? Math.max(...years) : null;
}

(async () => {
  const lines = fs.readFileSync(listFile, 'utf8').split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  for (const [i, line] of lines.entries()) {
    const [name, url] = line.split(',').map(s => s.trim());
    if (seen.has(url)) continue;
    process.stderr.write(`[${i + 1}/${lines.length}] ${name} … `);
    let row;
    try {
      const s = await crawl(url, { log: () => {} });
      const r = score(s);
      const html = s.http && s.http.html;
      row = {
        name, url, ok: true,
        finalUrl: s.http && s.http.finalUrl,
        score: r.conversionScore, health: r.healthScore, grade: r.grade && r.grade.label,
        pages: s.pages.estimatedPageCount,
        kb: Math.round(s.assets.totalBytes / 1024),
        generator: s.meta.generator,
        viewport: s.meta.viewport,
        title: s.meta.title,
        copyright: copyrightYear(html),
        analytics: !!(s.analytics.ga4 || s.analytics.gtm),
        tel: (s.contact.telLinks || []).length, forms: (s.contact.forms || []).length,
        whatsapp: (s.contact.whatsappLinks || []).length,
        issues: r.issues.map(x => ({ id: x.id, sev: x.sev, title: x.title, evidence: x.evidence })),
        wins: (r.wins || []).map(w => w.okTitle).slice(0, 8),
      };
      process.stderr.write(`${row.score}/100, ${row.issues.filter(x => x.sev === 'critical').length} critical, ©${row.copyright ?? '?'}\n`);
    } catch (e) {
      row = { name, url, ok: false, error: String(e.message || e).slice(0, 300) };
      process.stderr.write(`FAILED ${row.error}\n`);
    }
    done.push(row);
    fs.writeFileSync(outFile, JSON.stringify(done, null, 2));
  }
})();
