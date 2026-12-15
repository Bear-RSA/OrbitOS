'use strict';
/**
 * Introductory proposals: a short, first-touch Word document per prospect.
 *
 *   node src/intro-proposal.js content/durban-cbd-intros.json output/durban-cbd-intros
 *
 * Lighter than the full audit-led proposal (src/lib/proposal.js): no mock-up,
 * no imagery needed. It names the decision maker, lists what a visitor runs
 * into today (each finding carries checkable evidence), says what we would
 * change, and gives a starting price from config/miraistack-pricing.json.
 * The offer at the end is the full audit + mock-up, which is the next stage.
 *
 * Content rules (same as the engine): no invented statistics, testimonials,
 * credentials or traffic figures. Every finding must be visible on the live
 * site or in its code on the review date.
 */

const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, AlignmentType, WidthType,
  BorderStyle, ShadingType, Footer, Header, PageNumber, LevelFormat, TableLayoutType, ImageRun, VerticalAlign, ExternalHyperlink,
} = require('docx');

const ROOT = path.join(__dirname, '..');
const PRICING = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'miraistack-pricing.json'), 'utf8'));
const LOGO = [process.env.MIRAISTACK_LOGO, 'C:/Users/user/Desktop/Miraistack/Miraistack Logo/logo.png', path.join(ROOT, 'sites', 'assets', 'miraistack-logo.png')].find(p => p && fs.existsSync(p)); // embed as-is; dark ground is baked in

// MiraiStack document palette (matches src/lib/proposal.js)
const ACCENT = '1F5FD0', INK = '12161C', BODY = '3D444D', MUTED = '767E88', LINE = 'D5DAE1', SOFT = 'F3F5F8';
const LOGO_GROUND = '011C1F'; // the logo PNG's own edge colour, so the band has no seam
const W = 9638; // A4 content width in DXA at 2 cm margins

const money = n => 'R' + Math.round(n).toLocaleString('en-ZA').replace(/\s/g, ',').replace(/\u00a0/g, ',');

const run = (t, o = {}) => new TextRun({ text: t, size: o.size ?? 20, color: o.color ?? BODY, bold: o.bold, italics: o.italics, font: o.font ?? 'Calibri' });
const p = (x, o = {}) => new Paragraph({
  spacing: { after: o.after ?? 140, before: o.before ?? 0, line: 276 }, alignment: o.align, keepNext: o.keepNext,
  children: (Array.isArray(x) ? x : [x]).map(t => (typeof t === 'string' ? run(t, o) : t)),
});
const h2 = t => new Paragraph({ keepNext: true, spacing: { before: 300, after: 120 }, border: { left: { style: BorderStyle.SINGLE, size: 18, color: ACCENT, space: 8 } }, children: [run(t, { size: 25, bold: true, color: INK })] });
const bullet = x => new Paragraph({ numbering: { reference: 'bullets', level: 0 }, spacing: { after: 80, line: 276 }, children: (Array.isArray(x) ? x : [x]).map(t => (typeof t === 'string' ? run(t) : t)) });

const HAIR = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const ALL = { top: HAIR, bottom: HAIR, left: HAIR, right: HAIR };
const ROWLINE = { top: NONE, left: NONE, right: NONE, bottom: HAIR };

function cell(children, width, o = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA }, borders: o.borders ?? ALL, verticalAlign: o.valign,
    shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined,
    margins: { top: o.pad ?? 90, bottom: o.pad ?? 90, left: 120, right: 120 },
    children: (Array.isArray(children) ? children : [children]).map(c => (typeof c === 'string' ? p(c, { size: 18, after: 30 }) : c)),
  });
}
function grid(fracs, rows, o = {}) {
  const widths = fracs.map(f => Math.round(f * W));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths, layout: TableLayoutType.FIXED,
    rows: rows.map((r, ri) => new TableRow({ cantSplit: true, tableHeader: o.header && ri === 0, children: r.map((c, i) => cell(c.children ?? c, widths[i], { ...(o.cell || {}), ...(c.opts || {}), ...(o.header && ri === 0 ? { fill: INK } : {}) })) })),
  });
}
const th = t => p(t, { size: 17, bold: true, color: 'FFFFFF', after: 0 });

function price(lead) {
  const pkg = PRICING.websitePackages.find(x => x.id === lead.package);
  if (!pkg) throw new Error(`${lead.name}: unknown package ${lead.package}`);
  const addOns = (lead.addOns || []).map(a => {
    const found = PRICING.addOns.find(x => x.name.toLowerCase() === a.name.toLowerCase());
    if (!found) throw new Error(`${lead.name}: unknown add-on ${a.name}`);
    return { ...found, qty: a.qty ?? 1, why: a.why };
  });
  const hosting = PRICING.hosting.find(h => h.id === (lead.hosting || 'business'));
  const npo = lead.npo ? PRICING.offers.find(o => o.id === 'npo') : null;
  const discount = npo ? Math.round(pkg.price * npo.value / 100) : 0; // NPO discount applies to the website package
  const onceOff = pkg.price + addOns.reduce((s, a) => s + a.price * a.qty, 0) - discount;
  return { pkg, addOns, hosting, onceOff, npo, discount };
}

function build(lead, date) {
  const q = price(lead);
  const c = lead.contact || {};
  const salutation = c.salutation || (c.name ? `Dear ${c.name}` : `Dear ${lead.name} team`);
  const children = [];

  // Logo band: the real MiraiStack logo on its own ground colour
  children.push(new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: [Math.round(W * 0.55), W - Math.round(W * 0.55)], layout: TableLayoutType.FIXED,
    borders: { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE },
    rows: [new TableRow({ children: [
      cell(new Paragraph({ children: [new ImageRun({ type: 'png', data: fs.readFileSync(LOGO), transformation: { width: 190, height: 52 } })] }), Math.round(W * 0.55), { fill: LOGO_GROUND, borders: { top: NONE, bottom: NONE, left: NONE, right: NONE }, pad: 160, valign: VerticalAlign.CENTER }),
      cell([p('Introductory proposal', { size: 18, bold: true, color: 'FFFFFF', after: 20, align: AlignmentType.RIGHT }), p(date, { size: 17, color: 'B9C3CC', after: 0, align: AlignmentType.RIGHT })], W - Math.round(W * 0.55), { fill: LOGO_GROUND, borders: { top: NONE, bottom: NONE, left: NONE, right: NONE }, pad: 160, valign: VerticalAlign.CENTER }),
    ] })],
  }));

  children.push(p(lead.headline, { size: 40, bold: true, color: INK, before: 360, after: 160 }));
  children.push(p(lead.subhead, { size: 22, after: 280 }));

  const meta = [
    ['Prepared for', c.name ? `${c.name}${c.role ? `, ${c.role}` : ''}` : `The owner, ${lead.name}`],
    ['Business', `${lead.name}, ${lead.address}`],
    ['Website reviewed', `${lead.domain}, on ${date}`],
    ['From', `${PRICING.company.name}  |  ${PRICING.company.email}  |  ${PRICING.company.web}`],
    ['Valid for', '30 days'],
  ];
  children.push(grid([0.24, 0.76], meta.map(([k, v]) => [
    { children: p(k, { size: 18, bold: true, color: INK, after: 0 }), opts: { borders: ROWLINE } },
    { children: p(v, { size: 18, after: 0 }), opts: { borders: ROWLINE } },
  ])));

  children.push(p(salutation + ',', { before: 320, after: 120 }));
  for (const para of lead.opening) children.push(p(para));

  // Live concept site: the strongest proof in the proposal, so it sits before the findings
  if (lead.previewUrl) {
    const link = (url, label) => new ExternalHyperlink({ link: url, children: [new TextRun({ text: label, style: 'Hyperlink', size: 20, bold: true, color: ACCENT, underline: {}, font: 'Calibri' })] });
    const box = { top: NONE, bottom: NONE, right: NONE, left: { style: BorderStyle.SINGLE, size: 24, color: ACCENT } };
    children.push(grid([1], [[{ children: [
      p('We have already built it', { size: 22, bold: true, color: INK, after: 80, keepNext: true }),
      p('Rather than describe a new website, we built a working concept of one in your own logo and colours. Open it on your phone: the buttons work, and the concept is not public or listed on Google.', { size: 19, after: 100, keepNext: true }),
      new Paragraph({ spacing: { after: 60 }, keepNext: true, children: [run('New website:  ', { bold: true, color: INK }), link(lead.previewUrl, lead.previewUrl.replace(/^https?:\/\//, ''))] }),
      new Paragraph({ spacing: { after: 0 }, children: [run('What we fixed and why:  ', { bold: true, color: INK }), link(lead.previewUrl + '/#review', 'open the Website review tab')] }),
    ], opts: { fill: SOFT, borders: box, pad: 200 } }]]));
  }

  children.push(h2('What a visitor runs into today'));
  const rows = [[{ children: th('What we found') }, { children: th('Why it matters to you') }]];
  lead.findings.forEach((f, i) => rows.push([
    { children: [p([run(`${i + 1}. `, { bold: true, color: ACCENT, size: 19 }), run(f.title, { bold: true, color: INK, size: 19 })], { after: 50 }), p(`Seen: ${f.evidence}`, { size: 15, color: MUTED, after: 0 })] },
    { children: p(f.impact, { size: 18, after: 0 }) },
  ]));
  children.push(grid([0.5, 0.5], rows, { header: true }));
  if (lead.keep && lead.keep.length) {
    children.push(p([run('Worth keeping: ', { bold: true, color: INK }), run(lead.keep.join(' '))], { before: 160 }));
  }

  children.push(h2('What we would change'));
  lead.plan.forEach(x => children.push(bullet(x)));

  children.push(h2('Investment'));
  const inv = [[{ children: th('Item') }, { children: th('What it covers') }, { children: th('Price') }]];
  inv.push([
    { children: p(`${q.pkg.name} website package`, { size: 18, bold: true, color: INK, after: 0 }) },
    { children: p(`${q.pkg.features.join(', ')}. Built in ${q.pkg.buildDays}.`, { size: 17, after: 0 }) },
    { children: p(`${money(q.pkg.price)} once-off`, { size: 18, bold: true, color: INK, after: 0 }) },
  ]);
  q.addOns.forEach(a => inv.push([
    { children: p(a.qty > 1 ? `${a.name} (x${a.qty})` : a.name, { size: 18, bold: true, color: INK, after: 0 }) },
    { children: p(a.why || '', { size: 17, after: 0 }) },
    { children: p(`${money(a.price * a.qty)} once-off`, { size: 18, bold: true, color: INK, after: 0 }) },
  ]));
  if (q.npo) inv.push([
    { children: p('Non-profit discount', { size: 18, bold: true, color: INK, after: 0 }) },
    { children: p(`${q.npo.value}% off the website package for registered non-profit organisations.`, { size: 17, after: 0 }) },
    { children: p(`-${money(q.discount)}`, { size: 18, bold: true, color: INK, after: 0 }) },
  ]);
  inv.push([
    { children: p(`Hosting: ${q.hosting.name} plan`, { size: 18, bold: true, color: INK, after: 0 }) },
    { children: p(`${PRICING.hostingCommon.join(', ')}; ${q.hosting.mailboxes} mailboxes; content updates: ${String(q.hosting.contentUpdates).replace(/\.$/, '')}. Cancel with 30 days' notice.`, { size: 17, after: 0 }) },
    { children: p(`${money(q.hosting.price)} a month`, { size: 18, bold: true, color: INK, after: 0 }) },
  ]);
  inv.push([
    { children: p('Total to build', { size: 19, bold: true, color: INK, after: 0 }), opts: { fill: SOFT } },
    { children: p('50% deposit to start, 50% on completion before the site goes live. 7-day money-back guarantee on the build.', { size: 17, after: 0 }), opts: { fill: SOFT } },
    { children: p(`${money(q.onceOff)} once-off`, { size: 19, bold: true, color: ACCENT, after: 0 }), opts: { fill: SOFT } },
  ]);
  children.push(grid([0.27, 0.5, 0.23], inv, { header: true }));
  const agency = PRICING.marketBenchmark.find(b => /agency/i.test(b.option));
  children.push(p(`For comparison, agencies typically quote ${agency.range} for a site of this kind. This is a starting price: ${lead.previewUrl ? 'a short call confirms the exact scope' : 'the free audit below confirms the exact scope'}, and you approve the final quote before any work begins.`, { size: 17, color: MUTED, before: 120 }));

  children.push(h2('The next step costs you nothing'));
  for (const para of lead.nextStep || (lead.previewUrl && [
    `Have a look at the concept on your phone. If you like the direction, we finish it with your final content and photos, connect your domain and email, and go live in ${q.pkg.buildDays}.`,
    `Reply to ${PRICING.company.email} or simply reply to the email this came with, and we will book a 20-minute call at a time that suits you.`,
  ]) || [
    `We will prepare a full written audit of ${lead.domain} and a working mock-up of a new homepage in your own logo and colours, free and with no obligation. It shows exactly what would change before you spend anything.`,
    `Reply to ${PRICING.company.email} or simply reply to the email this came with, and we will book a 20-minute call at a time that suits you.`,
  ]) children.push(p(para));
  children.push(p('Kind regards,', { before: 200, after: 40 }));
  children.push(p(`The ${PRICING.company.name} team`, { bold: true, color: INK, after: 20 }));
  children.push(p(`${PRICING.company.email}  |  ${PRICING.company.web}`, { size: 18, color: MUTED }));

  return new Document({
    creator: PRICING.company.name, title: `${lead.name}: introductory proposal`,
    styles: { default: { document: { run: { font: 'Calibri', size: 20, color: BODY } } } },
    numbering: { config: [{ reference: 'bullets', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } }] }] },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1134, right: 1134 } }, titlePage: true },
      headers: { default: new Header({ children: [p(`${PRICING.company.name}  |  Introductory proposal for ${lead.name}`, { size: 15, color: MUTED, align: AlignmentType.RIGHT, after: 0 })] }) },
      footers: {
        default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [run('Page ', { size: 15, color: MUTED }), new TextRun({ children: [PageNumber.CURRENT], size: 15, color: MUTED, font: 'Calibri' }), run(`  |  ${PRICING.company.web}`, { size: 15, color: MUTED })] })] }),
        first: new Footer({ children: [p(`${PRICING.company.name}  |  ${PRICING.company.email}  |  ${PRICING.company.web}  |  Prices in ZAR`, { size: 15, color: MUTED, after: 0 })] }),
      },
      children,
    }],
  });
}

if (require.main === module) {
  (async () => {
    const [, , dataFile, outDir] = process.argv;
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    fs.mkdirSync(outDir, { recursive: true });
    const only = process.argv[4];
    for (const lead of data.leads) {
      if (only && lead.slug !== only) continue;
      const file = path.join(outDir, `${lead.slug}-introductory-proposal.docx`);
      fs.writeFileSync(file, await Packer.toBuffer(build(lead, data.date)));
      const q = price(lead);
      console.log(`wrote ${path.relative(process.cwd(), file)}  (${q.pkg.name}, ${money(q.onceOff)} + ${money(q.hosting.price)}/mo)`);
    }
  })().catch(e => { console.error(e); process.exit(1); });
}

module.exports = { build, price };
