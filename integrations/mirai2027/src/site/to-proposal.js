'use strict';
/**
 * Turns concept-site content packs into proposal content for src/intro-proposal.js,
 * so the Word proposal and the live review tab tell exactly the same story.
 *
 *   node src/site/to-proposal.js <out.json> <slug> [<slug> ...]
 *
 * Preview URLs come from sites-dist/deployments.json (written by deploy.js).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const deployments = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'sites-dist', 'deployments.json'), 'utf8')); } catch { return {}; } })();

const [, , outFile, ...slugs] = process.argv;
const leads = slugs.map(slug => {
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites', `${slug}.json`), 'utf8'));
  const pr = c.proposal || {};
  const dep = deployments[slug];
  if (!dep || dep.status !== 200) console.warn(`! ${slug}: no verified deployment, proposal will have no live link`);
  return {
    slug,
    name: c.name,
    domain: c.domain,
    address: pr.address || c.contact?.address || '',
    contact: pr.contact || {},
    contactRoute: pr.contactRoute || '',
    package: c.offer.package,
    hosting: c.offer.hosting || 'business',
    npo: !!c.offer.npo,
    addOns: pr.addOns || (c.offer.addOns || []).map(n => ({ name: n.name || n, why: '' })),
    headline: pr.headline,
    subhead: pr.subhead,
    opening: pr.opening,
    findings: c.review.issues.map(i => ({ title: i.title, evidence: i.evidence || i.now, impact: i.pain })),
    keep: pr.keep || [],
    plan: pr.plan || c.review.issues.map(i => i.fix),
    previewUrl: dep && dep.status === 200 ? dep.url : undefined,
    scoreBefore: c.review.scoreBefore,
  };
});
fs.writeFileSync(outFile, JSON.stringify({ date: '10 December 2026', leads }, null, 2));
console.log(`wrote ${leads.length} leads to ${outFile}`);
