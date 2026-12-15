'use strict';
/**
 * Stage 8 - the proposal, as a Word document.
 *
 * Word rather than PDF on purpose: the client's procurement person edits it,
 * their finance person comments on it, and it gets signed. A locked PDF is a
 * worse artefact for the step where money is agreed.
 *
 * When the audit-derived scope materially exceeds the nearest MiraiStack
 * package, both quotes appear side by side with the gap explained, rather than
 * silently stretching a R2,499 package over five weeks of work.
 */

const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, TableLayoutType,
  HeadingLevel, AlignmentType, WidthType, BorderStyle, ShadingType, PageBreak,
  Header, Footer, PageNumber, convertInchesToTwip,
} = require('docx');

const INK = '12161C';
const ACCENT = '1F5FD0';
const MUTED = '767E88';
const LINE = 'E2E6EC';
const SOFT = 'F5F7F9';
const CRIT = 'C02626';
const OK = '1A7F4B';

const money = n => 'R' + Math.round(n).toLocaleString('en-ZA');
const fmtDate = d => new Date(d).toLocaleDateString('en-ZA', { day: 'numeric', month: 'long', year: 'numeric' });
const sentence = s => (s || '').charAt(0).toUpperCase() + (s || '').slice(1);

const NO_BORDER = { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE } };
const HAIRLINE = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const cellBorders = { top: HAIRLINE, bottom: HAIRLINE, left: HAIRLINE, right: HAIRLINE };

const p = (text, o = {}) => new Paragraph({
  spacing: { after: o.after ?? 140, before: o.before ?? 0, line: o.line ?? 276 },
  alignment: o.align,
  indent: o.indent,
  border: o.border,
  shading: o.shading,
  children: (Array.isArray(text) ? text : [text]).map(t =>
    typeof t === 'string'
      ? new TextRun({ text: t, size: o.size ?? 20, color: o.color ?? '3D444D', bold: o.bold, italics: o.italics, font: o.font ?? 'Calibri' })
      : t),
});

const run = (text, o = {}) => new TextRun({
  text, size: o.size ?? 20, bold: o.bold, italics: o.italics,
  color: o.color ?? '3D444D', font: o.font ?? 'Calibri', break: o.break,
});

const h1 = t => new Paragraph({ spacing: { before: 360, after: 160 }, children: [new TextRun({ text: t, size: 30, bold: true, color: INK, font: 'Calibri' })] });
const h2 = t => new Paragraph({ spacing: { before: 260, after: 120 }, children: [new TextRun({ text: t, size: 24, bold: true, color: INK, font: 'Calibri' })] });
const eyebrow = t => new Paragraph({ spacing: { before: 300, after: 60 }, children: [new TextRun({ text: t.toUpperCase(), size: 15, bold: true, color: ACCENT, font: 'Calibri', characterSpacing: 40 })] });

const bullet = (t, o = {}) => new Paragraph({
  bullet: { level: o.level ?? 0 },
  spacing: { after: 70, line: 264 },
  children: [new TextRun({ text: t, size: 20, color: '3D444D', font: 'Calibri', bold: o.bold })],
});

function cell(children, o = {}) {
  return new TableCell({
    width: o.width ? { size: o.width, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: o.span,
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined,
    borders: o.borders ?? cellBorders,
    margins: { top: 90, bottom: 90, left: 120, right: 120 },
    verticalAlign: o.valign,
    children: Array.isArray(children) ? children : [children],
  });
}

const th = (t, o = {}) => cell(
  new Paragraph({ spacing: { after: 0 }, alignment: o.align, children: [new TextRun({ text: t, size: 17, bold: true, color: INK, font: 'Calibri' })] }),
  { width: o.width, fill: SOFT, span: o.span }
);

const td = (t, o = {}) => cell(
  new Paragraph({
    spacing: { after: 0, line: 252 }, alignment: o.align,
    children: (Array.isArray(t) ? t : [t]).map(x => typeof x === 'string'
      ? new TextRun({ text: x, size: 18, color: o.color ?? '3D444D', bold: o.bold, font: 'Calibri' })
      : x),
  }),
  { width: o.width, fill: o.fill, span: o.span }
);

const table = (rows, o = {}) => new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  layout: TableLayoutType.FIXED,
  columnWidths: o.widths,
  rows,
});

const spacer = (h = 120) => new Paragraph({ spacing: { after: h }, children: [] });

/**
 * @param {object} ctx { business, signals, scored, quote, preparedBy, narrative, auditPdfName }
 */
function build(ctx) {
  const { business, signals, scored, quote, preparedBy, narrative = {}, auditPdfName } = ctx;
  const crit = scored.issues.filter(i => i.sev === 'critical');
  const high = scored.issues.filter(i => i.sev === 'high');
  const host = (() => { try { return new URL(signals.http.finalUrl).host; } catch { return business.website || ''; } })();
  const by = preparedBy || 'MiraiStack';

  const children = [];

  // ------------------------------------------------------------ cover
  children.push(
    new Paragraph({ spacing: { before: 1400, after: 80 }, children: [new TextRun({ text: 'WEBSITE REVAMP PROPOSAL', size: 17, bold: true, color: ACCENT, font: 'Calibri', characterSpacing: 60 })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: narrative.coverHeadline || `A website that brings ${business.name} enquiries.`, size: 56, bold: true, color: INK, font: 'Calibri' })] }),
    p(narrative.coverSub || `An audit of ${host}, the issues costing you leads, and a redesign built to convert visitors into enquiries.`, { size: 22, after: 420 }),
  );

  children.push(table([
    new TableRow({
      children: [
        cell([
          p('CONVERSION SCORE TODAY', { size: 15, bold: true, color: MUTED, after: 60 }),
          p(`${scored.conversionScore}/100`, { size: 52, bold: true, color: scored.conversionScore >= 70 ? OK : scored.conversionScore >= 45 ? 'B06D00' : CRIT, after: 40 }),
          p(scored.grade.label, { size: 18, color: MUTED, after: 0 }),
        ], { width: 38, fill: SOFT, borders: NO_BORDER }),
        cell([
          p(`${crit.length} critical and ${high.length} high-priority issues`, { size: 22, bold: true, color: INK, after: 80 }),
          p(`Found across ${scored.evaluated} automated checks of the live site on ${fmtDate(signals.fetchedAt)}. Full evidence in the accompanying audit${auditPdfName ? ` (${auditPdfName})` : ''}.`, { size: 18, after: 0 }),
        ], { width: 62, fill: SOFT, borders: NO_BORDER, valign: 'center' }),
      ],
    }),
  ], { widths: [3800, 6200] }));

  // Address it to a person where research found one. A proposal to "info@" is
  // read by nobody who can sign it.
  const preparedFor = business.contactName
    ? `${business.contactName}${business.contactRole ? `, ${business.contactRole}` : ''} — ${business.name}${business.location ? `, ${business.location}` : ''}`
    : `${business.name}${business.location ? ', ' + business.location : ''}`;

  children.push(spacer(420));
  children.push(table([
    ['Prepared for', preparedFor],
    ['Prepared by', by],
    ['Website audited', signals.http.finalUrl],
    ['Date', `${fmtDate(signals.fetchedAt)}  ·  Valid for 30 days`],
  ].map(([k, v]) => new TableRow({
    children: [
      cell(p(k, { size: 18, bold: true, color: INK, after: 0 }), { width: 26, borders: { ...NO_BORDER, top: HAIRLINE } }),
      cell(p(v, { size: 18, after: 0 }), { width: 74, borders: { ...NO_BORDER, top: HAIRLINE } }),
    ],
  })), { widths: [2600, 7400] }));

  children.push(new Paragraph({ children: [new PageBreak()] }));

  // ------------------------------------------------------------ 1. summary
  children.push(eyebrow('1. Summary'), h1('Where the website stands today'));
  (narrative.summary || [
    `We reviewed ${host} from a visitor's point of view and under the hood — page code, server behaviour and search-engine readiness.`,
    `The audit scored the site ${scored.conversionScore} out of 100 for conversion readiness: ${scored.grade.label.toLowerCase()}.`,
  ]).forEach(t => children.push(p(t)));

  if (crit.length) {
    children.push(table([new TableRow({
      children: [cell([
        p([run('The critical findings. ', { bold: true, color: INK, size: 20 }), run(crit.map(c => `${c.title} (${c.evidence})`).join('. ') + '.', { size: 20 })], { after: 0 }),
      ], { fill: 'FDF4F4', borders: { ...NO_BORDER, left: { style: BorderStyle.SINGLE, size: 18, color: CRIT } } })],
    })]));
    children.push(spacer(200));
  }

  children.push(h2('Where the score comes from'));
  children.push(table([
    new TableRow({ children: [th('Category', { width: 46 }), th('Score', { width: 18, align: AlignmentType.CENTER }), th('Reading', { width: 36 })] }),
    ...Object.values(scored.categories).map(c => {
      const pct = Math.round((c.normalised / c.max) * 100);
      return new TableRow({
        children: [
          td(c.label, { width: 46 }),
          td(`${c.normalised} / ${c.max}`, { width: 18, align: AlignmentType.CENTER, bold: true, color: pct >= 70 ? OK : pct >= 40 ? 'B06D00' : CRIT }),
          td(pct >= 70 ? 'Working' : pct >= 40 ? 'Partly working' : 'Not working', { width: 36, color: MUTED }),
        ],
      });
    }),
  ], { widths: [4600, 1800, 3600] }));

  // ------------------------------------------------------------ 2. what we found
  children.push(eyebrow('2. What we found'), h1('The issues costing you enquiries'));
  children.push(p('Every item below was verified against the live site. Full evidence, screenshots and the proposed design are in the accompanying audit document.'));

  const top = scored.issues.slice(0, 12);
  children.push(table([
    new TableRow({ children: [th('Priority', { width: 14 }), th('Issue', { width: 44 }), th('What it costs you', { width: 42 })] }),
    ...top.map(i => new TableRow({
      children: [
        td(i.sev.charAt(0).toUpperCase() + i.sev.slice(1), { width: 14, bold: true, color: i.sev === 'critical' ? CRIT : i.sev === 'high' ? 'C2710C' : MUTED }),
        td([run(i.title, { size: 18, color: INK, bold: true }), run(`\n${i.evidence}`, { size: 15, color: MUTED, font: 'Consolas' })], { width: 44 }),
        td(i.effect, { width: 42 }),
      ],
    })),
  ], { widths: [1400, 4400, 4200] }));

  if (scored.issues.length > 12) {
    children.push(p(`…and ${scored.issues.length - 12} further issues of medium or low priority, all listed in the audit document.`, { size: 18, color: MUTED, before: 120 }));
  }

  if (scored.wins.length) {
    children.push(h2('What the site already does right'));
    scored.wins.slice(0, 5).forEach(w => children.push(bullet(`${w.okTitle} — ${w.evidence}`)));
    children.push(p('These are kept. The revamp builds on them rather than starting over.', { color: MUTED, size: 18, before: 80 }));
  }

  // ------------------------------------------------------------ 3. what we propose
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(eyebrow('3. What we propose'), h1('A site built to convert'));
  children.push(p(narrative.proposalIntro || 'A working mock-up of the new homepage has already been built using your existing logo and brand colours — real, responsive HTML, not a drawing. What changes is structure and clarity, not your identity.'));

  children.push(h2('Site structure'));
  children.push(table([
    new TableRow({ children: [th('Page', { width: 34 }), th('Why it exists', { width: 66 })] }),
    ...quote.pages.map(pg => new TableRow({
      children: [td(pg.name, { width: 34, bold: true, color: INK }), td(pg.why, { width: 66 })],
    })),
  ], { widths: [3400, 6600] }));

  children.push(h2('Timeline'));
  const phases = [
    crit.length && ['Phase 0', 'Emergency fixes on the current site', sentence(crit.map(c => c.fix).join(' · ')) + '.', 'Week 1'],
    ['Phase 1', 'Content gathering & copy', 'Logo files, testimonials, images, confirmed contact details. We write all page copy for your approval.', 'Weeks 1–2'],
    ['Phase 2', 'Design & build', `${quote.pages.length} pages, mobile-first, accessible, structured data, analytics goals for form, call and WhatsApp clicks.`, 'Weeks 2–4'],
    ['Phase 3', 'Review, launch & hand-over', 'Staging review, two revision rounds, zero-downtime launch, sitemap submitted, analytics walkthrough.', 'Week 5'],
  ].filter(Boolean);
  children.push(table([
    new TableRow({ children: [th('Phase', { width: 13 }), th('Stage', { width: 27 }), th('What happens', { width: 45 }), th('When', { width: 15 })] }),
    ...phases.map(([a, b, c, d]) => new TableRow({
      children: [td(a, { width: 13, bold: true, color: INK }), td(b, { width: 27, bold: true, color: INK }), td(c, { width: 45 }), td(d, { width: 15, color: MUTED })],
    })),
  ], { widths: [1300, 2700, 4500, 1500] }));

  // ------------------------------------------------------------ 4. investment
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(eyebrow('4. Investment'), h1(quote.escalate ? 'Two ways to do this' : 'Your investment'));

  if (quote.escalate) {
    children.push(p(quote.rationale));
    children.push(spacer(80));

    children.push(table([
      new TableRow({
        children: [
          th('', { width: 30 }),
          th(`Option A — ${quote.packageQuote.pkg.name} package`, { width: 35 }),
          th('Option B — Full scope (recommended)', { width: 35 }),
        ],
      }),
      new TableRow({
        children: [
          td('What it is', { width: 30, bold: true, color: INK }),
          td(`The standard ${quote.packageQuote.pkg.name} package with add-ons for what it does not cover.`, { width: 35 }),
          td('The complete scope the audit findings justify, priced from the same rate card.', { width: 35 }),
        ],
      }),
      new TableRow({
        children: [
          td('Pages', { width: 30, bold: true, color: INK }),
          td(`Up to ${quote.packageQuote.pkg.maxPages} + ${Math.max(0, quote.pages.length - quote.packageQuote.pkg.maxPages)} added`, { width: 35 }),
          td(`${quote.pages.length}, each written and optimised individually`, { width: 35 }),
        ],
      }),
      new TableRow({
        children: [
          td('Critical fixes', { width: 30, bold: true, color: INK }),
          td(crit.length ? 'Handled within the build timeline' : 'None outstanding', { width: 35 }),
          td(crit.length ? 'Phase 0 — fixed in week one, before the rebuild starts' : 'None outstanding', { width: 35 }),
        ],
      }),
      new TableRow({
        children: [
          td('Build time', { width: 30, bold: true, color: INK }),
          td(quote.packageQuote.pkg.buildDays, { width: 35 }),
          td('5 weeks, phased', { width: 35 }),
        ],
      }),
      new TableRow({
        children: [
          td('Total (excl. VAT)', { width: 30, bold: true, color: INK, fill: SOFT }),
          td(money(quote.packageQuote.subtotal), { width: 35, bold: true, color: INK, fill: SOFT }),
          td(money(quote.customQuote.subtotal), { width: 35, bold: true, color: OK, fill: SOFT }),
        ],
      }),
    ], { widths: [3000, 3500, 3500] }));

    children.push(spacer(260));
    children.push(h2(`Option A — ${quote.packageQuote.pkg.name} package, itemised`));
    children.push(lineTable(quote.packageQuote.lines, quote.packageQuote.subtotal));

    children.push(h2('Option B — Full scope, itemised'));
    children.push(lineTable(quote.customQuote.lines, quote.customQuote.subtotal));
  } else {
    children.push(p(quote.rationale));
    children.push(lineTable(quote.packageQuote.lines, quote.packageQuote.subtotal));
  }

  // optional extras
  const optional = quote.packageQuote.optional || [];
  if (optional.length) {
    children.push(h2('Optional extras'));
    children.push(table([
      new TableRow({ children: [th('Item', { width: 58 }), th('Why', { width: 26 }), th('Fee', { width: 16, align: AlignmentType.RIGHT })] }),
      ...optional.map(l => new TableRow({
        children: [td(l.label, { width: 58, bold: true, color: INK }), td(l.detail, { width: 26 }), td(money(l.total), { width: 16, align: AlignmentType.RIGHT })],
      })),
    ], { widths: [5800, 2600, 1600] }));
  }

  // hosting + seo
  children.push(h2('Ongoing'));
  const ongoing = [
    [`Hosting & care — ${quote.hosting.name}`, `${quote.hostingCommonNote || 'Managed hosting, SSL, daily backups, uptime monitoring, security updates'}. ${quote.hosting.contentUpdates} content changes. ${quote.hosting.supportResponse} support response.`, `${money(quote.hosting.price)} / month`],
  ];
  if (quote.seo) ongoing.push([`${quote.seo.name} (optional)`, `${quote.seo.keywords} keywords tracked, ${quote.seo.features.slice(0, 2).join(', ').toLowerCase()}.`, `${money(quote.seo.price)} / month`]);
  children.push(table([
    new TableRow({ children: [th('Service', { width: 30 }), th('What it covers', { width: 52 }), th('Fee', { width: 18, align: AlignmentType.RIGHT })] }),
    ...ongoing.map(([a, b, c]) => new TableRow({
      children: [td(a, { width: 30, bold: true, color: INK }), td(b, { width: 52 }), td(c, { width: 18, align: AlignmentType.RIGHT, bold: true, color: INK })],
    })),
  ], { widths: [3000, 5200, 1800] }));
  children.push(p('First month of hosting is included with the build.', { size: 18, color: MUTED, before: 100 }));

  // ------------------------------------------------------------ what it is worth
  children.push(h2('What the change is worth'));
  const roi = conversionCase({ scored, sector: ctx.sector, quote });
  children.push(p(roi.intro));
  children.push(table([
    new TableRow({ children: [th('', { width: 34 }), th('Today', { width: 33 }), th('After', { width: 33 })] }),
    ...roi.rows.map(r => new TableRow({
      children: [
        td(r.k, { width: 34, bold: true, color: INK }),
        td(r.now, { width: 33 }),
        td(r.next, { width: 33, color: OK, bold: r.emphasise }),
      ],
    })),
  ], { widths: [3400, 3300, 3300] }));
  children.push(p(roi.note, { size: 18, color: MUTED, before: 120 }));

  // ------------------------------------------------------------ 5. comparison
  children.push(h2('How this compares'));
  children.push(p('For context, the same scope quoted elsewhere in the South African market:'));
  children.push(table([
    new TableRow({ children: [th('Option', { width: 30 }), th('Typical price', { width: 27 }), th('Notes', { width: 43 })] }),
    ...quote.benchmark.map(b => {
      const isUs = /miraistack/i.test(b.option);
      return new TableRow({
        children: [
          td(isUs ? `${b.option} (this proposal)` : b.option, { width: 30, bold: isUs, color: isUs ? OK : INK, fill: isUs ? SOFT : undefined }),
          td(isUs ? money(quote.recommendedTotal) : b.range, { width: 27, bold: isUs, color: isUs ? OK : undefined, fill: isUs ? SOFT : undefined }),
          td(b.notes, { width: 43, fill: isUs ? SOFT : undefined }),
        ],
      });
    }),
  ], { widths: [3000, 2700, 4300] }));

  // ------------------------------------------------------------ 6. terms
  children.push(new Paragraph({ children: [new PageBreak()] }));
  children.push(eyebrow('5. Terms'), h1('Payment and terms'));
  quote.paymentTerms.forEach(t => children.push(bullet(t)));
  children.push(p('All prices in South African Rand, excluding VAT. Website fees are once-off; hosting and any recurring add-ons are billed monthly. Prices valid for 30 days from the date of this proposal.', { color: MUTED, size: 18, before: 140 }));

  const launch = quote.offers.find(o => o.id === 'launch');
  if (launch) {
    children.push(table([new TableRow({
      children: [cell([
        p([run('Current offer. ', { bold: true, color: INK, size: 20 }), run(`${launch.name} — ${launch.detail}.`, { size: 20 })], { after: 0 }),
      ], { fill: 'F2F9F5', borders: { ...NO_BORDER, left: { style: BorderStyle.SINGLE, size: 18, color: OK } } })],
    })]));
  }

  // ------------------------------------------------------------ 7. what we need
  children.push(eyebrow('6. What we need from you'), h1('To get started'));
  [
    'Confirmed phone number, email address and WhatsApp number for enquiries',
    'Logo files (vector if possible) and brand colours',
    'Two or three client testimonials — name, role, company, and one or two sentences on the result',
    'Six to nine photographs of your work, premises or team',
    'Client logos you have permission to display',
    'Access to the current hosting and domain account for the fixes and launch',
  ].forEach(t => children.push(bullet(t)));

  children.push(eyebrow('7. Next steps'), h1('Three steps to begin'));
  const steps = [
    crit.length && `Approve Phase 0 so the ${crit.length === 1 ? 'critical fault is' : 'critical faults are'} fixed this week and enquiries stop going missing.`,
    'A 30-minute call to walk through the mock-up and agree the headline direction.',
    'Sign-off and deposit; the build begins the same week.',
  ].filter(Boolean);
  steps.forEach((t, i) => children.push(p([run(`${i + 1}.  `, { bold: true, color: ACCENT, size: 20 }), run(t, { size: 20 })], { after: 110 })));

  // ------------------------------------------------------------ acceptance
  children.push(spacer(400));
  children.push(h2('Acceptance'));
  children.push(p(`Accepted for ${business.name}:`, { after: 260 }));
  children.push(table([
    new TableRow({
      children: [
        cell(p('Name', { size: 17, color: MUTED, after: 0 }), { width: 33, borders: { ...NO_BORDER, bottom: { style: BorderStyle.SINGLE, size: 6, color: INK } } }),
        cell(p('', { after: 0 }), { width: 4, borders: NO_BORDER }),
        cell(p('Signature', { size: 17, color: MUTED, after: 0 }), { width: 33, borders: { ...NO_BORDER, bottom: { style: BorderStyle.SINGLE, size: 6, color: INK } } }),
        cell(p('', { after: 0 }), { width: 4, borders: NO_BORDER }),
        cell(p('Date', { size: 17, color: MUTED, after: 0 }), { width: 26, borders: { ...NO_BORDER, bottom: { style: BorderStyle.SINGLE, size: 6, color: INK } } }),
      ],
    }),
  ], { widths: [3300, 400, 3300, 400, 2600] }));

  return new Document({
    creator: by,
    title: `${business.name} — Website Revamp Proposal`,
    description: `Prepared by ${by} on ${fmtDate(signals.fetchedAt)}`,
    styles: { default: { document: { run: { font: 'Calibri', size: 20, color: '3D444D' } } } },
    sections: [{
      properties: { page: { margin: { top: convertInchesToTwip(0.85), bottom: convertInchesToTwip(0.75), left: convertInchesToTwip(0.85), right: convertInchesToTwip(0.85) } } },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.RIGHT,
            border: { top: { style: BorderStyle.SINGLE, size: 4, color: LINE } },
            spacing: { before: 120 },
            children: [
              new TextRun({ text: `${business.name} — Website Revamp Proposal  ·  ${by}  ·  `, size: 15, color: MUTED, font: 'Calibri' }),
              new TextRun({ children: [PageNumber.CURRENT], size: 15, color: MUTED, font: 'Calibri' }),
            ],
          })],
        }),
      },
      children,
    }],
  });
}

/**
 * The conversion case.
 *
 * Every line is a capability the audit actually measured, stated as what it
 * changes for the buyer. Deliberately no invented traffic figures or revenue
 * projections: these prospects have no analytics, so any number would be
 * fabricated, and a client who checks would be right to distrust the rest of
 * the document. Benchmarks are named as benchmarks.
 */
function conversionCase({ scored, sector, quote }) {
  const f = new Set(scored.issues.map(i => i.id));
  const rows = [];
  const hospitality = sector === 'hospitality';
  const action = hospitality ? 'booking' : 'enquiry';

  rows.push({
    k: 'Conversion score',
    now: `${scored.conversionScore}/100 — ${scored.grade.label.toLowerCase()}`,
    next: 'Every category above addressed',
    emphasise: true,
  });
  rows.push({
    k: `Ways to make an ${action}`,
    now: [
      f.has('form-delivers') || f.has('form-present') ? 'no working form' : 'form only',
      f.has('phone-visible') ? 'no click-to-call' : null,
      f.has('whatsapp') ? 'no WhatsApp' : null,
    ].filter(Boolean).join(', ') || 'form only',
    next: hospitality
      ? 'Online booking, click-to-call, WhatsApp, and a 3-field form'
      : 'Click-to-call, WhatsApp, and a 3-field form that delivers',
  });
  rows.push({
    k: 'On a phone',
    now: f.has('cta-above-fold') || f.has('cta-present') ? 'No action visible without scrolling' : 'Action visible, but no persistent access',
    next: 'A sticky call / WhatsApp / book bar at every scroll position',
  });
  rows.push({
    k: 'Found in search',
    now: `${scored.categories.findability.normalised}/15 — ${quote.pages.length > 1 ? 'a handful of pages' : 'effectively one page'}`,
    next: `${quote.pages.length} pages, each targeting what people actually search`,
  });
  rows.push({
    k: 'Measured',
    now: f.has('analytics') ? 'Nothing — no record of a single visit' : 'Traffic only; no goals',
    next: `GA4 with ${action}, call-click and WhatsApp-click tracked as goals`,
    emphasise: f.has('analytics'),
  });
  rows.push({
    k: 'Page weight',
    now: f.has('page-weight') || f.has('js-weight') ? 'Heavy enough to lose mobile visitors' : 'Acceptable',
    next: 'Under 1 MB, passing Core Web Vitals',
  });

  return {
    intro: hospitality
      ? 'A restaurant website has one job: turn someone who is deciding where to eat into a booking. Everything below is measured from your live site today, against what the rebuild changes.'
      : 'A business website has one job: turn a visitor into an enquiry. Everything below is measured from your live site today, against what the rebuild changes.',
    rows,
    note: f.has('analytics')
      ? `Because no analytics have ever been installed, there is no traffic history to model against — which is itself one of the findings. From the day GA4 goes live you will see how many people visit, where they come from, and how many ${action === 'booking' ? 'book' : 'enquire'}; that becomes the monthly report.`
      : `Industry benchmarks for comparable ${hospitality ? 'restaurant' : 'service'} websites run at 2–5% of visitors taking action. We will report your actual figure monthly once goals are live.`,
  };
}

function lineTable(lines, subtotal) {
  return table([
    new TableRow({ children: [th('Item', { width: 40 }), th('Detail', { width: 36 }), th('Qty', { width: 8, align: AlignmentType.CENTER }), th('Fee', { width: 16, align: AlignmentType.RIGHT })] }),
    ...lines.filter(l => !l.optional).map(l => new TableRow({
      children: [
        td(l.label, { width: 40, bold: true, color: INK }),
        td(l.detail || '', { width: 36 }),
        td(l.qty ? String(l.qty) : '—', { width: 8, align: AlignmentType.CENTER }),
        td(money(l.total), { width: 16, align: AlignmentType.RIGHT }),
      ],
    })),
    new TableRow({
      children: [
        td('Total (excl. VAT)', { width: 40, bold: true, color: INK, fill: SOFT, span: 3 }),
        td(money(subtotal), { width: 16, align: AlignmentType.RIGHT, bold: true, color: INK, fill: SOFT }),
      ],
    }),
  ], { widths: [4000, 3600, 800, 1600] });
}

async function write(ctx, outPath) {
  const doc = build(ctx);
  const buf = await Packer.toBuffer(doc);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return outPath;
}

module.exports = { build, write, money };
