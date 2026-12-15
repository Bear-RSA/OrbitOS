'use strict';
/**
 * Screenshots a built concept site from disk.
 *   node src/site/shoot.js <slug> [outDir]
 * Writes after-src.png (phone, first screen, site tab) into sites-dist/<slug>/ for the
 * review slider, plus desktop / mobile-full / review shots into outDir for checking.
 */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

(async () => {
  const slug = process.argv[2];
  const dir = path.join(__dirname, '..', '..', 'sites-dist', slug);
  const outDir = process.argv[3] || dir;
  fs.mkdirSync(outDir, { recursive: true });
  const url = 'file:///' + path.join(dir, 'index.html').replace(/\\/g, '/');
  const browser = await chromium.launch();
  const settle = async p => { await p.waitForLoadState('networkidle').catch(() => {}); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(1400); };
  // full-page shots: load lazy images first, as a visitor scrolling would
  const eager = async p => {
    await p.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; }));
    const h = await p.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < h; y += 600) { await p.evaluate(y => window.scrollTo(0, y), y); await p.waitForTimeout(90); }   // reveal-once effects fire, as for a visitor
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(700);
  };

  const m = await browser.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await m.emulateMedia({ reducedMotion: 'reduce' });
  await m.goto(url); await settle(m);
  // the slider shows the client's site as their visitors would see it, without our preview bar
  await m.addStyleTag({ content: '.ms-concept{display:none!important}:root{--bar-h:0px!important}' });
  await m.waitForTimeout(200);
  await m.screenshot({ path: path.join(dir, 'after-src.png') });
  await m.reload(); await settle(m); await eager(m);
  await m.screenshot({ path: path.join(outDir, `${slug}-mobile-full.png`), fullPage: true });
  const m2 = await browser.newPage({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await m2.goto(url + '#review'); await settle(m2);
  await m2.screenshot({ path: path.join(outDir, `${slug}-mobile-review.png`), fullPage: true });

  const d = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await d.goto(url); await settle(d);
  await d.screenshot({ path: path.join(outDir, `${slug}-desktop-fold.png`) });
  await eager(d);
  await d.screenshot({ path: path.join(outDir, `${slug}-desktop-full.png`), fullPage: true });
  const d2 = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await d2.goto(url + '#review'); await settle(d2);
  await d2.screenshot({ path: path.join(outDir, `${slug}-desktop-review.png`), fullPage: true });
  await browser.close();
  console.log('shot', slug);
})().catch(e => { console.error(e); process.exit(1); });
