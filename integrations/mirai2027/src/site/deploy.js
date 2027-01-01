'use strict';
/**
 * Deploys built concept sites to Vercel, one project per client, named "<slug>-preview"
 * so the URL never passes for the client's own site.
 *
 *   node src/site/deploy.js <slug> [<slug> ...]
 *
 * Copies sites-dist/<slug> (minus the slider source PNG) into a staging folder outside the
 * git repo (MIRAI_STAGE, default <tmp>/mirai-deploy/<slug>-preview) with the project link kept in
 * deploy/<slug>-preview/.vercel, runs `vercel deploy --prod --yes --archive=tgz`, checks the public URL answers 200 with the concept
 * bar and noindex in place, and records the result in sites-dist/deployments.json.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const DIST = path.join(ROOT, 'sites-dist');
const DEPLOY = path.join(ROOT, 'deploy');
const LOG = path.join(DIST, 'deployments.json');
const STAGE = process.env.MIRAI_STAGE || path.join(require('os').tmpdir(), 'mirai-deploy');

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    if (e.name === 'after-src.png') continue;
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    e.isDirectory() ? copyDir(s, d) : fs.copyFileSync(s, d);
  }
}

async function check(url) {
  const res = await fetch(url, { redirect: 'follow' });
  const html = await res.text();
  return {
    status: res.status,
    conceptBar: html.includes('Concept preview by MiraiStack'),
    noindexMeta: /<meta name="robots" content="noindex/.test(html),
    noindexHeader: (res.headers.get('x-robots-tag') || '').includes('noindex'),
  };
}

(async () => {
  const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, 'utf8')) : {};
  for (const slug of process.argv.slice(2)) {
    const src = path.join(DIST, slug);
    if (!fs.existsSync(path.join(src, 'index.html'))) { console.error(`! ${slug}: not built`); continue; }
    let name = `${slug}-preview`;
    try { name = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites', slug + '.json'), 'utf8')).deployName || name; } catch {}
    // Stage outside the git repo: a folder inside it makes the CLI connect each new project to the repo,
    // so every push to main would build every preview. deploy/<name>/.vercel keeps the project link between runs.
    const keep = path.join(DEPLOY, name, '.vercel');
    const dir = path.join(STAGE, name);
    fs.rmSync(dir, { recursive: true, force: true });
    copyDir(src, dir);
    if (fs.existsSync(keep)) copyDir(keep, path.join(dir, '.vercel'));
    // the global CLI if installed, else npx (VERCEL_BIN overrides)
    const hasGlobal = (() => { try { execFileSync(process.platform === 'win32' ? 'where' : 'which', ['vercel'], { stdio: 'ignore' }); return true; } catch { return false; } })();
    const vercel = process.env.VERCEL_BIN || (hasGlobal ? (process.platform === 'win32' ? 'vercel.cmd' : 'vercel') : 'npx --yes vercel@latest');
    let out = '';
    try {
      // --archive=tgz uploads one file per site, not one per image (Hobby allows 5000 file uploads a day)
      out = execFileSync(vercel, ['deploy', '--prod', '--yes', '--archive=tgz'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });   // run inside the folder: the project path has spaces
    } catch (e) { out = (e.stdout || '') + (e.stderr || ''); console.log(`! ${slug}: deploy failed`); console.error(out); process.exitCode = 1; continue; }
    if (fs.existsSync(path.join(dir, '.vercel'))) copyDir(path.join(dir, '.vercel'), keep);
    // the stable production alias is <project>.vercel.app; fall back to the deployment URL
    const alias = `https://${name}.vercel.app`;
    const deployment = (out.match(/https:\/\/[^\s]+\.vercel\.app/g) || []).pop();
    // the alias takes a few seconds to point at a new project; the hashed deployment URL sits behind Vercel login, so never use it
    const url = alias; let c = { status: 0 };
    for (let i = 0; i < 12 && !(c.status === 200 && c.conceptBar); i++) { if (i) await new Promise(r => setTimeout(r, 5000)); c = await check(alias).catch(() => ({ status: 0 })); }
    log[slug] = { url, deployment, checkedAt: new Date().toISOString(), ...c };
    fs.writeFileSync(LOG, JSON.stringify(log, null, 2));
    console.log(`${c.status === 200 && c.conceptBar && c.noindexMeta ? 'ok ' : '!! '} ${slug}  ${url}  ${JSON.stringify(c)}`);
  }
})().catch(e => { console.error(e); process.exit(1); });
