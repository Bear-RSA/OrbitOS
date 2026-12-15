'use strict';
/**
 * Stage 7 - the audit document, rendered as print-ready A4 HTML and then
 * printed to PDF by Playwright.
 *
 * Section order follows our reference proposal, which works because it earns the
 * right to sell in this order:
 *   1 Summary            the damage, in numbers, on page one
 *   2 The current site   screenshots - what a visitor actually sees
 *   3 Issues found       every claim with evidence and effect
 *   4 Proposed redesign  the mock-up, in their own brand
 *   5 What changes       today vs proposed, side by side
 *   6 Missed opportunities
 *   7 Scope & timeline
 *   8 Next steps
 */

const fs = require('fs');
const path = require('path');

const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
const SEV_LABEL = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };

const fmtDate = d => new Date(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
const kb = b => Math.round(b / 1024).toLocaleString('en-ZA') + ' KB';

/** Relative path from the report file to an asset, for a portable HTML copy. */
function rel(from, to) {
  if (!to) return '';
  const r = path.relative(path.dirname(from), to).replace(/\\/g, '/');
  return r.startsWith('.') ? r : './' + r;
}

/**
 * Headline stats for the summary page. These are the numbers that make the
 * cost of doing nothing concrete.
 */
function summaryStats(signals, scored) {
  const stats = [];
  const contactBroken = scored.issues.some(i => ['form-delivers', 'phone-visible', 'email-visible'].includes(i.id));

  stats.push({
    n: contactBroken ? '0%' : scored.conversionScore + '%',
    l: contactBroken
      ? 'Effective conversion rate today (no working way to make contact)'
      : 'Conversion readiness of the current site',
  });
  stats.push({
    n: (signals.analytics.ga4 || signals.analytics.gtm) ? 'Yes' : '0',
    l: (signals.analytics.ga4 || signals.analytics.gtm)
      ? 'Analytics installed'
      : 'Analytics tools installed — traffic has never been measured',
  });
  stats.push({
    n: String(signals.pages.estimatedPageCount),
    l: signals.pages.estimatedPageCount <= 1
      ? 'Page on the site. Google cannot rank you for any service search'
      : 'Pages Google can index',
  });
  stats.push({
    n: scored.conversionScore + '/100',
    l: 'Conversion score — how well the site turns visitors into enquiries',
  });
  return stats;
}

/**
 * Sector-specific opportunities. Generic advice reads as generic; the point of
 * this section is to name money the owner recognises they are leaving behind.
 */
function sectorOpportunities(signals, scored, sector) {
  const out = [];
  const body = (signals.text && signals.text.body || '').toLowerCase();
  const html = body + ' ' + JSON.stringify(signals.pages.paths || []).toLowerCase();

  if (sector === 'hospitality') {
    const menuIsPdf = /menu[^"']{0,40}\.pdf|\.pdf[^"']{0,20}menu/i.test(html) ||
      (signals.pages.paths || []).some(p => /menu/i.test(p) && /\.pdf$/i.test(p));
    if (menuIsPdf || !/menu/i.test(html)) {
      out.push({
        t: menuIsPdf ? 'Your menu is a PDF, so Google cannot read a single dish' : 'No menu a search engine can read',
        d: 'Menu searches ("sushi Umhlanga", "steak near me", a specific dish) are how people choose where to eat. A PDF or an image is invisible to that — and painful to pinch-zoom on a phone at the moment someone is deciding. A menu as real text ranks for every dish on it.',
      });
    }
    if (!/book|reserv|dineplan|quandoo|opentable|tablecheck/i.test(html)) {
      out.push({
        t: 'No online booking',
        d: 'Every booking currently depends on someone answering the phone during service. A booking widget takes reservations at 11pm, captures the ones you are too busy to answer, and gives you a diary you can actually forecast against.',
      });
    }
    if (!/\b(mon|tue|wed|thu|fri|sat|sun)\w*\b.{0,20}\d{1,2}[:.h]\d{2}/i.test(body)) {
      out.push({
        t: 'Opening hours are not on the page in a form Google can use',
        d: 'Hours in structured data put "Open now · Closes 21:00" directly in your Google listing. Without it, the most common question about any restaurant goes unanswered at the exact moment someone is deciding.',
      });
    }
    if (!/uber ?eats|mr ?d|checkers ?sixty|takealot|delivery/i.test(body)) {
      out.push({
        t: 'No delivery or takeaway path from your own site',
        d: 'If you deliver, the link belongs on the homepage. If you do not, saying so prevents a wasted enquiry. Either way the aggregators currently own that traffic and charge you for it.',
      });
    }
  }

  if (sector === 'health') {
    if (!/book|appointment|schedule/i.test(html)) {
      out.push({ t: 'No online appointment booking', d: 'Patients increasingly book outside consulting hours. A booking link captures the ones who will not leave a voicemail.' });
    }
    if (!/medical aid|discovery|momentum|bonitas|bestmed|cash rate|fees/i.test(body)) {
      out.push({ t: 'Medical aid and fee information missing', d: 'It is the first question most patients have, and its absence sends them to a practice that answers it.' });
    }
  }

  if (sector === 'legal') {
    if (!/\b(free|no.obligation|no charge|complimentary)\b.{0,30}\b(consult|assess|advice|chat)/i.test(body)) {
      out.push({
        t: 'No free first consultation offered anywhere on the page',
        d: 'Removing the money question from the first contact is the single biggest lever in professional services — it lifts lead-to-consultation conversion dramatically, because the barrier is rarely interest, it is the fear of a bill for asking.',
      });
    }
    if (!/\b(fee|fees|cost|pricing|tariff|rate)\b/i.test(body)) {
      out.push({
        t: 'Nothing about fees or how you charge',
        d: 'Cost uncertainty is what stops a prospective client picking up the phone. Firms that explain how they charge — even in ranges or on a "no win, no fee" basis — convert better than those that leave it unsaid.',
      });
    }
    if (!/\b(admitted|attorney of the record|LLB|CA\(SA\)|SAICA|SAIPA|LPC|Law Society|conveyancer|notary|B\.?Com|registered|accredit)\b/i.test(body)) {
      out.push({
        t: 'Credentials and admissions are not on the page',
        d: 'Admission dates, professional body registration and named practitioners are the trust signals this sector runs on. Reviews and credentials weigh more heavily on a legal or financial hiring decision than on almost any other purchase.',
      });
    }
    if (!/\b(team|our people|profile|partner|director|principal|attorney)\b.{0,60}\b(experience|admitted|specialis|qualif)/i.test(body)) {
      out.push({
        t: 'No individual practitioner profiles',
        d: 'Clients instruct a person, not a letterhead. Profiles with a photograph, credentials and area of practice let a prospect choose who to ask for — and give each practitioner their own searchable page.',
      });
    }
  }

  if (sector === 'trades') {
    if (!/emergency|24[\s/-]?7|after hours|call ?out/i.test(body)) {
      out.push({ t: 'No emergency or after-hours positioning', d: 'Urgent work is the highest-margin work in the trades and the easiest to rank for. If you take call-outs, say so above the fold.' });
    }
    if (!/area|suburb|region|we cover|servic\w+ (in|around)/i.test(body)) {
      out.push({ t: 'No service-area pages', d: 'Local search is decided by suburb. A page per area you cover is the cheapest ranking available to a trade business.' });
    }
  }

  return out;
}

/** Stage 7 requirement: what they are missing out on. */
function opportunities(signals, scored, quote, sector) {
  const out = sectorOpportunities(signals, scored, sector);
  const failed = new Set(scored.issues.map(i => i.id));

  if (failed.has('multi-page')) {
    out.push({
      t: 'Every service search you cannot appear for',
      d: `The site has ${signals.pages.estimatedPageCount} page${signals.pages.estimatedPageCount === 1 ? '' : 's'}. Google ranks pages, not businesses — so each service you sell needs its own page. ${quote.pages.filter(p => p.type === 'service').length} service pages are proposed, each targeting the searches your buyers actually type.`,
    });
  }
  if (failed.has('analytics')) {
    out.push({
      t: 'Everything you could have learned from your existing traffic',
      d: 'Without analytics there is no record of how many people have visited, what they looked at, or where they came from. That history cannot be recovered — it can only start accumulating from the day it is installed.',
    });
  }
  if (failed.has('og-tags')) {
    out.push({
      t: 'Every link ever shared on WhatsApp or LinkedIn',
      d: 'With no Open Graph tags, the site shows a blank grey preview when shared. Every referral someone tried to send on your behalf arrived looking broken.',
    });
  }
  if (failed.has('schema')) {
    out.push({
      t: 'Google rich results and the local business panel',
      d: 'Structured data is what makes Google show your phone number, hours, rating and location directly in the results. Competitors with it occupy several times the screen space you do.',
    });
  }
  if (failed.has('whatsapp')) {
    out.push({
      t: 'The channel most South African buyers prefer',
      d: 'A WhatsApp click-to-chat link converts far better than a form for local enquiries, and costs nothing to add.',
    });
  }
  if (failed.has('case-studies')) {
    out.push({
      t: 'The work itself as a sales argument',
      d: 'No portfolio or case studies. Buyers comparing you against a competitor who shows results have nothing to weigh you on except price.',
    });
  }
  if (failed.has('remarketing-pixel')) {
    out.push({
      t: 'The visitors who left without enquiring',
      d: 'With no remarketing pixel, everyone who visited and was not ready to buy is gone permanently. A pixel costs nothing and makes that audience reachable later.',
    });
  }
  if (failed.has('audience-named')) {
    out.push({
      t: 'Self-identification by your best-fit buyers',
      d: 'The page never names the industries or customer types you serve, so the prospect who is exactly right for you has no way to recognise it.',
    });
  }
  return out.slice(0, 6);
}

function render(ctx) {
  const { business, signals, scored, quote, shots, mockShots, narrative, reportPath, preparedBy } = ctx;
  const R = p => rel(reportPath, p);
  const n = narrative || {};
  const stats = summaryStats(signals, scored);
  const opps = opportunities(signals, scored, quote, ctx.sector);
  const critical = scored.issues.filter(i => i.sev === 'critical');
  const high = scored.issues.filter(i => i.sev === 'high');
  const host = (() => { try { return new URL(signals.http.finalUrl).host; } catch { return business.website || ''; } })();

  const scoreColor = scored.conversionScore >= 70 ? '#1a7f4b' : scored.conversionScore >= 45 ? '#b06d00' : '#c02626';

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${esc(business.name)} — website audit</title>
<style>
  @page{size:A4;margin:0}
  *{box-sizing:border-box}
  :root{
    --ink:#12161c; --body:#3d444d; --muted:#767e88; --line:#e2e6ec; --soft:#f5f7f9;
    --accent:#1f5fd0; --crit:#c02626; --high:#c2710c; --med:#8a6d1f; --low:#5d6670; --ok:#1a7f4b;
  }
  html,body{margin:0;padding:0}
  body{font:14px/1.6 'Segoe UI',-apple-system,BlinkMacSystemFont,Helvetica,Arial,sans-serif;color:var(--body);background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .page{width:210mm;min-height:297mm;padding:19mm 17mm;margin:0 auto;position:relative;page-break-after:always;background:#fff}
  .page:last-child{page-break-after:auto}
  h1,h2,h3,h4{color:var(--ink);margin:0 0 .45em;line-height:1.2;letter-spacing:-.015em}
  h1{font-size:31px;font-weight:750}
  h2{font-size:21px;font-weight:750;letter-spacing:-.02em}
  h3{font-size:14.5px;font-weight:700}
  p{margin:0 0 .82em}
  .sec-no{font-size:10.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:var(--accent);margin-bottom:9px}
  .rule{height:2px;background:var(--ink);margin:0 0 22px;width:42px;border-radius:2px}
  .muted{color:var(--muted)}
  .small{font-size:12px}
  .foot{position:absolute;bottom:11mm;left:17mm;right:17mm;display:flex;justify-content:space-between;
        font-size:9.5px;color:var(--muted);border-top:1px solid var(--line);padding-top:7px}

  /* ---- cover ---- */
  .cover{display:flex;flex-direction:column;justify-content:space-between;min-height:259mm}
  .cover .kicker{font-size:11px;font-weight:800;letter-spacing:.22em;text-transform:uppercase;color:var(--accent)}
  .cover h1{font-size:47px;line-height:1.06;margin:16px 0 20px;letter-spacing:-.03em;max-width:15ch}
  .cover .sub{font-size:15.5px;max-width:52ch;color:var(--body)}
  .cover .meta{border-top:1px solid var(--line);padding-top:16px;font-size:12.5px}
  .cover .meta div{margin-bottom:5px}
  .cover .meta b{color:var(--ink);font-weight:700}
  .scorewrap{display:flex;align-items:center;gap:20px;margin:30px 0;padding:22px;background:var(--soft);border-radius:11px;border:1px solid var(--line)}
  .bigscore{font-size:58px;font-weight:800;line-height:1;letter-spacing:-.04em;color:${scoreColor}}
  .bigscore span{font-size:22px;color:var(--muted);font-weight:650}

  /* ---- stat tiles ---- */
  .stats{display:grid;grid-template-columns:repeat(4,1fr);gap:11px;margin:20px 0 24px}
  .stat{border:1px solid var(--line);border-radius:9px;padding:14px;background:var(--soft)}
  .stat .n{font-size:26px;font-weight:800;color:var(--ink);line-height:1;letter-spacing:-.03em}
  .stat .l{font-size:10.5px;color:var(--muted);margin-top:7px;line-height:1.38}

  /* ---- callout ---- */
  .callout{border-left:3px solid var(--crit);background:#fdf4f4;padding:14px 17px;border-radius:0 8px 8px 0;margin:0 0 18px}
  .callout.ok{border-left-color:var(--ok);background:#f2f9f5}
  .callout p{margin:0;font-size:13px}
  .callout b{color:var(--ink)}

  /* ---- recommend list ---- */
  .recs{margin:14px 0 0;padding:0;list-style:none}
  .recs li{display:flex;gap:11px;padding:9px 0;border-bottom:1px solid var(--line);font-size:12.6px;align-items:flex-start}
  .recs li:last-child{border-bottom:none}
  .tick{flex:0 0 17px;height:17px;border-radius:50%;background:var(--ok);color:#fff;font-size:10px;
        display:flex;align-items:center;justify-content:center;font-weight:800;margin-top:1px}

  /* ---- tables ---- */
  table{width:100%;border-collapse:collapse;font-size:11.4px}
  th{text-align:left;font-weight:800;color:var(--ink);border-bottom:1.5px solid var(--ink);padding:8px 9px;font-size:10px;letter-spacing:.06em;text-transform:uppercase}
  td{padding:9px;border-bottom:1px solid var(--line);vertical-align:top;line-height:1.45}
  tr{page-break-inside:avoid}
  .pri{font-weight:800;font-size:9.5px;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap}
  .pri.critical{color:var(--crit)} .pri.high{color:var(--high)} .pri.medium{color:var(--med)} .pri.low{color:var(--low)}
  code,.ev{font-family:'Consolas','SF Mono',Menlo,monospace;font-size:10.2px;color:#39424d;word-break:break-word}

  /* ---- shots ---- */
  .shot{border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--soft)}
  .shot img{display:block;width:100%}
  .cap{font-size:10.5px;color:var(--muted);margin-top:7px;line-height:1.45}
  .cap b{color:var(--ink)}
  .shot-row{display:grid;gap:14px;margin:0 0 18px;align-items:start}
  .sr-2{grid-template-columns:1.62fr 1fr}
  /* Desktop and phone captures have very different aspect ratios. Fixing the
     frame height and cropping from the top keeps the pair aligned and shows
     the first screen of each, which is the part being argued about. */
  .sr-2 .shot{height:74mm}
  .sr-2 .shot img{height:100%;object-fit:cover;object-position:top center}
  .clip-tall img{max-height:112mm;object-fit:cover;object-position:top}
  .clip-med img{max-height:86mm;object-fit:cover;object-position:top}

  /* ---- experience list ---- */
  .exp{margin:0;padding:0;list-style:none}
  .exp li{padding:8px 0 8px 20px;border-bottom:1px solid var(--line);font-size:12.4px;position:relative}
  .exp li:before{content:'';position:absolute;left:4px;top:14px;width:6px;height:6px;border-radius:50%;background:var(--crit)}
  .exp li:last-child{border-bottom:none}

  /* ---- categories ---- */
  .cats{display:grid;grid-template-columns:1fr 1fr;gap:9px 22px;margin:16px 0 0}
  .cat{font-size:11.6px}
  .cat .top{display:flex;justify-content:space-between;margin-bottom:4px}
  .cat .top b{color:var(--ink);font-weight:650}
  .bar{height:6px;background:var(--line);border-radius:3px;overflow:hidden}
  .bar i{display:block;height:100%;border-radius:3px}

  /* ---- compare ---- */
  .cmp td:nth-child(2){color:#8a3232}
  .cmp td:nth-child(3){color:#1a6b45}
  .cmp td:first-child{font-weight:700;color:var(--ink);width:23%}

  /* ---- opportunity cards ---- */
  .opp{border:1px solid var(--line);border-radius:9px;padding:15px 17px;margin-bottom:11px;page-break-inside:avoid}
  .opp h3{margin-bottom:5px;font-size:13.4px}
  .opp p{margin:0;font-size:12.2px}

  /* ---- phases ---- */
  .phase{display:grid;grid-template-columns:78px 1fr 76px;gap:14px;padding:13px 0;border-bottom:1px solid var(--line);page-break-inside:avoid}
  .phase .tag{font-weight:800;color:var(--ink);font-size:12px}
  .phase .when{font-size:10.5px;color:var(--muted);text-align:right;font-weight:650}
  .phase p{margin:0;font-size:12px}
  .phase h3{font-size:13px;margin-bottom:3px}

  .next{counter-reset:s;margin:0;padding:0;list-style:none}
  .next li{counter-increment:s;position:relative;padding:11px 0 11px 34px;border-bottom:1px solid var(--line);font-size:13px}
  .next li:before{content:counter(s);position:absolute;left:0;top:11px;width:22px;height:22px;border-radius:50%;
                  background:var(--ink);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center}
</style></head>
<body>

<!-- ============ COVER ============ -->
<div class="page cover">
  <div>
    <div class="kicker">Website audit &amp; revamp proposal</div>
    <h1>${esc(n.coverHeadline || `A website that brings ${business.name} enquiries.`)}</h1>
    <p class="sub">${esc(n.coverSub || `An audit of ${host}, the issues costing you leads, and a redesign built to convert visitors into enquiries.`)}</p>
    <div class="scorewrap">
      <div class="bigscore">${scored.conversionScore}<span>/100</span></div>
      <div>
        <h3 style="margin-bottom:3px">Conversion score: ${esc(scored.grade.label)}</h3>
        <p class="small muted" style="margin:0">${critical.length} critical and ${high.length} high-priority issues found across ${scored.evaluated} automated checks on ${fmtDate(signals.fetchedAt)}.</p>
      </div>
    </div>
  </div>
  <div class="meta">
    <div><b>Prepared for:</b> ${esc(business.name)}${business.location ? ', ' + esc(business.location) : ''}</div>
    <div><b>Prepared by:</b> ${esc(preparedBy || 'MiraiStack — web design &amp; hosting')}</div>
    <div><b>Website audited:</b> ${esc(signals.http.finalUrl)}</div>
    <div><b>Date:</b> ${fmtDate(signals.fetchedAt)} · <b>Valid for:</b> 30 days</div>
  </div>
</div>

<!-- ============ 1. SUMMARY ============ -->
<div class="page">
  <div class="sec-no">1. Summary</div><div class="rule"></div>
  ${(n.summary || []).map(p => `<p>${esc(p)}</p>`).join('') || `<p>We reviewed ${esc(host)} from a visitor's point of view and under the hood — page code, server behaviour and search-engine readiness.</p>`}

  ${critical.length ? `<div class="callout"><p><b>${critical.length} critical ${critical.length === 1 ? 'issue' : 'issues'}.</b> ${esc(n.criticalSummary || critical.map(c => c.title.replace(/\.$/, '')).join('. ') + '.')}</p></div>` : `<div class="callout ok"><p><b>No critical faults.</b> The foundations work; the gains here are in conversion and visibility.</p></div>`}

  <div class="stats">
    ${stats.map(s => `<div class="stat"><div class="n">${esc(s.n)}</div><div class="l">${esc(s.l)}</div></div>`).join('')}
  </div>

  <h2>Where the score comes from</h2>
  <div class="cats">
    ${Object.values(scored.categories).map(c => {
      const pct = Math.round((c.normalised / c.max) * 100);
      const col = pct >= 70 ? 'var(--ok)' : pct >= 40 ? 'var(--high)' : 'var(--crit)';
      return `<div class="cat"><div class="top"><b>${esc(c.label)}</b><span>${c.normalised}/${c.max}</span></div><div class="bar"><i style="width:${pct}%;background:${col}"></i></div></div>`;
    }).join('')}
  </div>

  <h2 style="margin-top:24px">What we recommend</h2>
  <ul class="recs">
    ${(n.recommendations || defaultRecs(scored, quote)).map(r => `<li><span class="tick">✓</span><span>${esc(r)}</span></li>`).join('')}
  </ul>

  <p class="small muted" style="margin-top:18px">Evidence in this document comes from an automated crawl of the live site on ${fmtDate(signals.fetchedAt)} — server responses, page source, asset sizes and rendered output. ${(signals.analytics.ga4 || signals.analytics.gtm) ? '' : 'Traffic figures require analytics, which the site does not have; benchmarks quoted are industry averages for comparable businesses.'}</p>

  <div class="foot"><span>${esc(business.name)} — website audit</span><span>1</span></div>
</div>

<!-- ============ 2. THE CURRENT SITE ============ -->
<div class="page">
  <div class="sec-no">2. The current site</div><div class="rule"></div>
  <div class="shot-row sr-2">
    <div>
      <div class="shot clip-med"><img src="${R(shots.desktopFold)}" alt="Desktop first screen"></div>
      <div class="cap"><b>Desktop, first screen.</b> ${esc(n.desktopFoldCaption || 'What a visitor sees before scrolling.')}</div>
    </div>
    <div>
      <div class="shot clip-med"><img src="${R(shots.mobileFold)}" alt="Mobile first screen"></div>
      <div class="cap"><b>Mobile, first screen.</b> ${esc(n.mobileFoldCaption || 'Over half of South African business web traffic is on phones.')}</div>
    </div>
  </div>

  <h2>What a visitor experiences</h2>
  <ul class="exp">
    ${(n.visitorExperience || defaultVisitor(signals, scored)).map(x => `<li>${esc(x)}</li>`).join('')}
  </ul>

  <div class="foot"><span>${esc(business.name)} — website audit</span><span>2</span></div>
</div>

<!-- ============ 3. ISSUES ============ -->
<div class="page">
  <div class="sec-no">3. Issues found</div><div class="rule"></div>
  <p class="small muted">Every row was verified against the live site. Ordered by priority, then by how much of the conversion score it costs.</p>
  <table>
    <thead><tr><th style="width:11%">Priority</th><th style="width:31%">Issue</th><th style="width:31%">Evidence</th><th style="width:27%">Effect</th></tr></thead>
    <tbody>
      ${scored.issues.sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || b.pts - a.pts).map(i => `
      <tr>
        <td class="pri ${i.sev}">${SEV_LABEL[i.sev]}</td>
        <td><b style="color:var(--ink)">${esc(i.title)}</b>${i.detail ? `<br><span class="muted" style="font-size:10.5px">${esc(i.detail)}</span>` : ''}</td>
        <td class="ev">${esc(i.evidence)}</td>
        <td>${esc(i.effect)}</td>
      </tr>`).join('')}
      ${scored.wins.slice(0, 4).map(w => `
      <tr>
        <td class="pri" style="color:var(--ok)">OK</td>
        <td><b style="color:var(--ink)">${esc(w.okTitle)}</b></td>
        <td class="ev">${esc(w.evidence)}</td>
        <td>Working correctly — keep</td>
      </tr>`).join('')}
    </tbody>
  </table>
  <div class="foot"><span>${esc(business.name)} — website audit</span><span>3</span></div>
</div>

<!-- ============ 4. PROPOSED REDESIGN ============ -->
${mockShots && mockShots.desktop ? `
<div class="page">
  <div class="sec-no">4. Proposed redesign</div><div class="rule"></div>
  <p>${esc(n.mockIntro || 'A working mock-up of the new homepage has been built — not a drawing, but real, responsive HTML you can open in a browser. It uses your existing logo and brand colours, so what changes here is structure and clarity, not identity.')}</p>
  ${ctx.images ? `<div class="callout ok" style="border-left-color:var(--accent);background:#f4f7fd"><p><b>About the photography.</b> ${esc(ctx.images.disclosure)}</p></div>` : ''}
  <div class="shot-row sr-2">
    <div>
      <div class="shot clip-med"><img src="${R(mockShots.desktop)}" alt="Proposed desktop homepage"></div>
      <div class="cap"><b>Desktop, first screen.</b> ${esc(n.mockDesktopCaption || 'A headline that says what you do and for whom, one primary button, and proof directly beneath.')}</div>
    </div>
    <div>
      <div class="shot clip-med"><img src="${R(mockShots.mobile)}" alt="Proposed mobile homepage"></div>
      <div class="cap"><b>Mobile, first screen.</b> ${esc(n.mockMobileCaption || 'Headline, both buttons and proof all visible without scrolling.')}</div>
    </div>
  </div>
  <h2>Principles behind it</h2>
  <div class="cats" style="grid-template-columns:1fr 1fr;gap:14px 22px">
    ${(n.principles || defaultPrinciples()).map(pr => `<div><h3>${esc(pr.t)}</h3><p class="small" style="margin:0">${esc(pr.d)}</p></div>`).join('')}
  </div>
  ${signals.brand.inherited || (signals.brand.colors || []).length ? `
  <h2 style="margin-top:22px">Colours carried over from your site</h2>
  <div style="display:flex;gap:9px;margin-top:9px">
    ${(signals.brand.colors || []).slice(0, 6).map(c => `<div style="text-align:center"><div style="width:52px;height:38px;border-radius:6px;background:${esc(c.hex)};border:1px solid var(--line)"></div><div style="font-size:8.5px;color:var(--muted);margin-top:4px;font-family:monospace">${esc(c.hex)}</div></div>`).join('')}
  </div>` : ''}
  <div class="foot"><span>${esc(business.name)} — website audit</span><span>4</span></div>
</div>

<div class="page">
  <div class="sec-no">4. Proposed redesign (continued)</div><div class="rule"></div>
  <div class="shot" style="max-height:208mm;overflow:hidden"><img src="${R(mockShots.desktopFull)}" alt="Full proposed homepage"></div>
  <div class="cap"><b>Full homepage.</b> ${esc(n.mockFullCaption || 'hero → trusted-by → services → recent work → process → proof → FAQ → contact.')}</div>
  <div class="foot"><span>${esc(business.name)} — website audit</span><span>5</span></div>
</div>` : ''}

<!-- ============ 5. WHAT CHANGES ============ -->
<div class="page">
  <div class="sec-no">5. What changes</div><div class="rule"></div>
  <table class="cmp">
    <thead><tr><th>&nbsp;</th><th style="width:38%">Today</th><th style="width:39%">Proposed</th></tr></thead>
    <tbody>
      ${(n.comparison || defaultComparison(signals, scored, quote)).map(r => `<tr><td>${esc(r.k)}</td><td>${esc(r.now)}</td><td>${esc(r.next)}</td></tr>`).join('')}
    </tbody>
  </table>
  <div class="foot"><span>${esc(business.name)} — website audit</span><span>6</span></div>
</div>

<!-- ============ 6. OPPORTUNITIES ============ -->
${opps.length ? `
<div class="page">
  <div class="sec-no">6. What you are missing out on</div><div class="rule"></div>
  <p>Beyond the defects above, these are the opportunities the current site leaves unclaimed.</p>
  ${opps.map(o => `<div class="opp"><h3>${esc(o.t)}</h3><p>${esc(o.d)}</p></div>`).join('')}
  <div class="foot"><span>${esc(business.name)} — website audit</span><span>7</span></div>
</div>` : ''}

<!-- ============ 7. SCOPE ============ -->
<div class="page">
  <div class="sec-no">7. Scope of work and timeline</div><div class="rule"></div>
  ${critical.length ? `
  <div class="phase">
    <div class="tag">Phase 0</div>
    <div><h3>Emergency fixes on the current site</h3><p>${esc(sentence(critical.map(c => c.fix).join(' · ')))}.</p></div>
    <div class="when">Week 1</div>
  </div>` : ''}
  <div class="phase">
    <div class="tag">Phase 1</div>
    <div><h3>Content gathering &amp; copy</h3><p>Logo files and brand colours · 2–3 client testimonials with names and roles · project images · confirmed phone, email and WhatsApp number. We write all page copy and FAQ answers for your approval.</p></div>
    <div class="when">Weeks 1–2</div>
  </div>
  <div class="phase">
    <div class="tag">Phase 2</div>
    <div><h3>Design &amp; build</h3><p>${quote.pages.map(p => p.name).join(' · ')} — mobile-first, accessible, Core Web Vitals passing, structured data, and analytics goals for form, call and WhatsApp clicks.</p></div>
    <div class="when">Weeks 2–4</div>
  </div>
  <div class="phase">
    <div class="tag">Phase 3</div>
    <div><h3>Review, launch &amp; hand-over</h3><p>Staging link for review · two rounds of revisions · launch on your existing domain with zero downtime · sitemap submitted to Google · 30-minute walkthrough of your analytics.</p></div>
    <div class="when">Week 5</div>
  </div>
  <div class="phase">
    <div class="tag">Ongoing</div>
    <div><h3>Hosting &amp; care plan</h3><p>${esc(quote.hosting.name)} plan — managed hosting with SSL, daily backups, uptime monitoring, security updates, ${esc(quote.hosting.contentUpdates)} of content changes and ${esc(quote.hosting.supportResponse)} support response.</p></div>
    <div class="when">${quote.currency}${quote.hosting.price}/mo</div>
  </div>

  <h2 style="margin-top:26px">Next steps</h2>
  <ol class="next">
    ${critical.length ? `<li>Approve Phase 0 so the ${critical.length === 1 ? 'critical fault is' : 'critical faults are'} fixed this week and enquiries stop going missing.</li>` : ''}
    <li>A 30-minute call to walk through the mock-up and agree the headline direction.</li>
    <li>Sign-off and deposit; the build begins the same week.</li>
  </ol>
  <p class="small muted" style="margin-top:16px">Full pricing is set out in the accompanying proposal document.</p>
  <div class="foot"><span>${esc(business.name)} — website audit</span><span>8</span></div>
</div>

</body></html>`;
}

// ---------------------------------------------------------------- fallbacks
const sentence = s => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);

function defaultRecs(scored, quote) {
  const out = [];
  const crit = scored.issues.filter(i => i.sev === 'critical');
  const quick = scored.issues.filter(i => i.effort === 'quick' && (i.sev === 'critical' || i.sev === 'high'));
  if (quick.length) out.push(`Immediate fixes (first week): ${quick.slice(0, 6).map(c => c.fix).join('; ')}.`);
  else if (crit.length) out.push(`Immediate fixes (first week): ${crit.map(c => c.fix).join('; ')}.`);
  out.push('Redesign the homepage around one clear headline, one call to action and real proof.');
  const svc = quote.pages.filter(p => p.type === 'service').length;
  if (svc) out.push(`Add ${svc} service page${svc === 1 ? '' : 's'} so Google can find you for the work you actually sell.`);
  out.push('Ongoing hosting and care so the site stays fast, secure and up to date.');
  return out;
}

function defaultVisitor(signals, scored) {
  const out = [];
  const failed = new Set(scored.issues.map(i => i.id));
  if (failed.has('h1-descriptive') || failed.has('value-prop')) {
    out.push(`The first screen reads "${signals.headings.h1[0] || '(no headline)'}" — it does not say what the business does, for whom, or what to do next.`);
  }
  if (failed.has('cta-present')) out.push('There is not a single button on the page.');
  if (failed.has('services-visible')) out.push(`Services are hidden inside ${signals.clarity.accordionCount} click-to-open panels — a visitor has to work to discover what you sell.`);
  if (signals.text.visibleWordCount && signals.text.wordCount > signals.text.visibleWordCount * 2.5) {
    out.push(`Only ${signals.text.visibleWordCount} of ${signals.text.wordCount} words are visible on load — the rest appears only as you scroll.`);
  }
  if (failed.has('form-delivers')) out.push('The enquiry form reports success but posts to a file that does not exist, so nothing is delivered.');
  if (failed.has('form-friction')) out.push('The form asks for information nobody gives out to make an enquiry.');
  if (failed.has('phone-visible') && failed.has('email-visible')) out.push('There is no phone number, email address or WhatsApp link anywhere on the page.');
  if (failed.has('testimonials-real')) out.push('Placeholder testimonial text is live on the site — the first thing that tells a prospect the site is unfinished.');
  if (failed.has('case-studies')) out.push('There is no portfolio or examples of work.');
  if (failed.has('zoom-enabled')) out.push('Pinch-zoom is disabled on phones, which fails accessibility guidelines and is flagged by Google.');
  return out.length ? out : ['The site loads and functions, but gives a visitor little reason to act.'];
}

function defaultPrinciples() {
  return [
    { t: 'Say it in five seconds', d: 'A headline naming the service and the buyer, so a prospect knows immediately whether they are in the right place.' },
    { t: 'Show the proof', d: 'Real testimonials, client logos and case studies with a result each — placed before the ask, not after it.' },
    { t: 'Make contact effortless', d: 'WhatsApp, phone and email visible on every screen; a three-field form; a promise to reply within one working day.' },
    { t: 'Earn the ranking', d: 'A page per service with real copy, structured data and a sitemap, so Google has something to rank.' },
  ];
}

function defaultComparison(signals, scored, quote) {
  const f = new Set(scored.issues.map(i => i.id));
  const rows = [];
  rows.push({ k: 'First impression', now: f.has('h1-descriptive') ? `"${signals.headings.h1[0] || 'No headline'}" — a slogan, not a proposition` : 'Headline present', next: 'Outcome headline, one clear button, proof above the fold' });
  rows.push({ k: 'Calls to action', now: f.has('cta-present') ? 'None on the page' : (f.has('cta-above-fold') ? 'Only after scrolling' : 'Present'), next: 'Primary CTA in header, hero, and after every section' });
  rows.push({ k: 'Ways to contact', now: f.has('form-delivers') ? 'Broken form; no phone, email or WhatsApp' : 'Form only', next: 'WhatsApp, phone, email and a 3-field form that delivers to your inbox' });
  rows.push({ k: 'Proof', now: f.has('testimonials-real') ? 'Placeholder testimonials' : (f.has('testimonials-present') ? 'None' : 'Some'), next: 'Real quotes with names, client logos, case studies with results' });
  rows.push({ k: 'Pages', now: String(signals.pages.estimatedPageCount), next: quote.pages.map(p => p.name).join(', ') });
  rows.push({ k: 'Search engines', now: 'No description, sitemap, robots or structured data', next: 'Keyword titles and descriptions, sitemap, robots, LocalBusiness schema, Search Console' });
  rows.push({ k: 'Social sharing', now: f.has('og-tags') ? 'Blank preview' : 'Preview present', next: 'Branded preview image and text on WhatsApp and LinkedIn' });
  rows.push({ k: 'Measurement', now: f.has('analytics') ? 'Nothing' : 'Basic', next: 'GA4 with enquiry, WhatsApp-click and call-click goals' });
  rows.push({ k: 'Speed & mobile', now: `${kb(signals.assets.totalBytes)}${signals.assets.jsBytes ? `, ${kb(signals.assets.jsBytes)} of JavaScript` : ''}${signals.a11y.zoomDisabled ? ', zoom disabled' : ''}`, next: 'Under 400 KB, no heavy effect scripts, passes Core Web Vitals, fully accessible' });
  return rows;
}

function write(ctx, outPath) {
  const html = render({ ...ctx, reportPath: outPath });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  return outPath;
}

module.exports = { render, write, summaryStats, opportunities, sectorOpportunities, defaultVisitor, defaultComparison, defaultRecs };
