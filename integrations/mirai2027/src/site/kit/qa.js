'use strict';
/**
 * Browser QA for a built kit site (PREMIUM-WORKFLOW S5), served over HTTP so video behaves as live.
 *   node src/site/kit/qa.js <slug> <outDir> [--port 4730]
 *
 * Checks, at 1440x900 desktop, 390x760 phone and reduced motion:
 *   - no console errors or failed requests
 *   - every <img> loads after scrolling the page (naturalWidth > 0)
 *   - background videos play (not under reduced motion), and the pause button is clickable
 *   - phone first screen: tap-to-call, WhatsApp (if the pack has one) and the enquiry/booking action
 *     are inside 390x760 and elementFromPoint at their centre hits them
 * Writes desktop.png, phone.png and full-page slices (desktop-full-N.png, phone-full-N.png, max 1800px
 * tall each) to outDir for the look test. Exit code 1 if any check FAILs.
 */
const http = require('http'), fs = require('fs'), path = require('path');
const sharp = require('sharp');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', '..');
const [slug, outDir] = process.argv.slice(2);
const port = +(process.argv[process.argv.indexOf('--port') + 1] || 0) || 4730 + Math.floor(Math.random() * 200);
if (!slug || !outDir) { console.error('usage: qa.js <slug> <outDir>'); process.exit(2); }
const root = path.join(ROOT, 'sites-dist', slug);
const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites', slug + '.json'), 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.avif': 'image/avif', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const st = fs.statSync(f), type = TYPES[path.extname(f)] || 'application/octet-stream', range = q.headers.range;
  if (range) {
    const [a, b] = range.replace('bytes=', '').split('-'); const s = +a, e = b ? +b : st.size - 1;
    r.writeHead(206, { 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': e - s + 1, 'Content-Type': type });
    return fs.createReadStream(f, { start: s, end: e }).pipe(r);
  }
  r.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' }); fs.createReadStream(f).pipe(r);
});

const results = []; const fail = (w, m) => results.push(['FAIL', w, m]); const ok = (w, m) => results.push(['ok', w, m]); const warn = (w, m) => results.push(['WARN', w, m]);

async function slices(page, name) {
  const buf = await page.screenshot({ fullPage: true });
  const m = await sharp(buf).metadata(); const H = 1800 * (m.width > 1000 ? 1 : 2);
  let n = 0;
  for (let y = 0; y < m.height; y += H) await sharp(buf).extract({ left: 0, top: y, width: m.width, height: Math.min(H, m.height - y) }).toFile(path.join(outDir, `${name}-full-${++n}.png`));
  return n;
}
async function scrollAll(page) {
  await page.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach(i => { i.loading = 'eager'; }));
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(80); }
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(900);
}

(async () => {
  await new Promise(r => srv.listen(port, r));
  const url = `http://localhost:${port}/`;
  const b = await chromium.launch();
  const runs = [
    ['desktop', { viewport: { width: 1440, height: 900 } }],
    ['phone', { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ['reduced', { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' }],
  ];
  for (const [name, opts] of runs) {
    const ctx = await b.newContext(opts); const pg = await ctx.newPage();
    const errs = [];
    pg.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
    pg.on('pageerror', e => errs.push('pageerror ' + e.message.slice(0, 160)));
    pg.on('requestfailed', r => !/\.(mp4|webm)$/.test(r.url()) && errs.push('failed ' + r.url().replace(url, '')));
    pg.on('response', r => r.status() >= 400 && errs.push(`${r.status()} ${r.url().replace(url, '')}`));
    await pg.goto(url, { waitUntil: 'load' }); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(3500);
    errs.length ? fail(name, 'errors: ' + errs.join(' | ')) : ok(name, 'no console errors or failed requests');

    // videos
    const vids = await pg.evaluate(() => [...document.querySelectorAll('[data-k-video]')].map(box => {
      const v = box.querySelector('video'), t = (box.closest('.k-poster') || box.parentElement).querySelector('.k-vtoggle');
      let hit = null; if (t && !t.hidden) { const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); hit = !!(e && t.contains(e)); }
      const r = box.getBoundingClientRect();
      return { playing: box.classList.contains('is-playing'), src: (v.currentSrc || '').split('/').pop(), onScreen: r.bottom > 0 && r.top < innerHeight, hit };
    }));
    vids.forEach((v, i) => {
      if (name === 'reduced') v.playing || v.src ? fail(name, `video ${i + 1} loaded under reduced motion`) : ok(name, `video ${i + 1} stays a poster under reduced motion`);
      else if (!v.onScreen) ok(name, `video ${i + 1} off first screen (plays when scrolled to)`);
      else if (!v.playing) fail(name, `video ${i + 1} not playing`);
      else v.hit ? ok(name, `video ${i + 1} playing (${v.src}), pause button clickable`) : fail(name, `video ${i + 1} pause button covered or missing`);
    });

    // phone first-screen actions
    if (name !== 'desktop') {
      const need = await pg.evaluate(hasWa => {
        const vis = el => { const r = el.getBoundingClientRect(); if (!r.width || r.bottom <= 0 || r.top >= 760 || r.right <= 0 || r.left >= 390) return null;
          const e = document.elementFromPoint(Math.min(389, r.x + r.width / 2), Math.min(759, r.y + r.height / 2)); return { ok: !!(e && (el.contains(e) || e.contains(el))), at: Math.round(r.y) }; };
        const pick = sel => [...document.querySelectorAll('#site ' + sel)].map(vis).find(x => x && x.ok) || [...document.querySelectorAll('#site ' + sel)].map(vis).find(Boolean) || null;
        return { call: pick('a[href^="tel:"]'), wa: hasWa ? pick('a[href^="https://wa.me/"]') : 'n/a',
          act: pick('a[href^="#enquire"], a[href^="#book"], a[href*="enquir"], button[data-ask], a.dock-main, [data-fix~="cta"] a, .dock a:not([href^="tel:"]):not([href^="https://wa.me"])') };
      }, !!pack.contact?.whatsapp);
      for (const [k, v] of Object.entries(need)) {
        if (v === 'n/a') continue;
        !v ? fail(name, `${k} not in the 390x760 first screen`) : v.ok ? ok(name, `${k} visible and tappable at y=${v.at}`) : fail(name, `${k} covered at y=${v.at}`);
      }
    }

    if (name !== 'reduced') await pg.screenshot({ path: path.join(outDir, `${name}.png`) });
    await scrollAll(pg);
    const broken = await pg.evaluate(() => [...document.querySelectorAll('#site img')].filter(i => !i.complete || !i.naturalWidth).map(i => (i.currentSrc || i.src).split('/').pop()));
    broken.length ? fail(name, 'images not loaded: ' + broken.join(', ')) : ok(name, 'all images loaded');
    if (name !== 'reduced') console.log(`  ${name}: ${await slices(pg, name)} full-page slices`);
    else { const n = await slices(pg, 'reduced'); console.log(`  reduced: ${n} slices`); }
    await ctx.close();
  }
  await b.close(); srv.close();
  const f = results.filter(r => r[0] === 'FAIL').length;
  console.log(`${f ? '!!' : 'ok'} ${slug} qa  (${f} fail)`);
  for (const [l, w, m] of results) console.log(`   ${l} ${w}: ${m}`);
  console.log(`   shots: ${outDir}`);
  process.exitCode = f ? 1 : 0;
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
