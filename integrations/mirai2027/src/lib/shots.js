'use strict';
/**
 * Stage 3 - what a visitor actually sees.
 *
 * Four captures per site, mirroring the evidence pages of a MiraiStack proposal:
 *   desktop-fold   the first screen on a laptop  (1440x900)
 *   desktop-full   the whole page
 *   mobile-fold    the first screen on a phone   (390x844, iPhone-class)
 *   mobile-full    the whole page on a phone
 *
 * The fold shots are the persuasive ones: "Mobile, first screen. Only the logo
 * is visible" is an argument no table of metrics can make.
 */

const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { UA } = require('./crawl');

const VIEWPORTS = {
  desktop: { width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
  mobile: { width: 390, height: 844, isMobile: true, deviceScaleFactor: 2, hasTouch: true },
};

async function capture(url, outDir, opts = {}) {
  const log = opts.log || (() => {});
  fs.mkdirSync(outDir, { recursive: true });
  const out = {};
  const browser = await chromium.launch();

  try {
    for (const [name, vp] of Object.entries(VIEWPORTS)) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.deviceScaleFactor,
        isMobile: vp.isMobile,
        hasTouch: !!vp.hasTouch,
        // Audit targets routinely have broken certificates - that is a finding,
        // not a reason to fail the capture.
        ignoreHTTPSErrors: true,
        userAgent: vp.isMobile
          ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
          : UA,
      });
      const page = await ctx.newPage();
      try {
        await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
      } catch {
        // networkidle never settles on sites with polling/animation loops.
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
      }
      await page.waitForTimeout(2000);
      await dismissOverlays(page);

      // FOLD: capture before any scrolling - this is the first impression.
      const foldPath = path.join(outDir, `${name}-fold.png`);
      if (await shoot(page, { path: foldPath, timeout: 25000 }, log)) {
        out[`${name}Fold`] = foldPath;
        log(`  shot ${name}-fold`);
      }

      // FULL: scroll first so reveal-on-scroll sections have rendered, then
      // return to top. Without this the full-page shot is mostly blank on
      // template sites that fade content in.
      await page.evaluate(async () => {
        const step = Math.round(window.innerHeight * 0.8);
        const max = Math.min(document.body.scrollHeight, 30000);
        for (let y = 0; y < max; y += step) {
          window.scrollTo(0, y);
          await new Promise(r => setTimeout(r, 160));
        }
        window.scrollTo(0, 0);
      }).catch(() => {});
      await page.waitForTimeout(900);

      // A full-page capture of a very long or very heavy page can exceed the
      // compositor's limits and time out. Clip to a generous fixed height
      // rather than failing: the point is to show the shape of the page, and
      // a 23 MB restaurant site is exactly the sort we must not drop.
      const fullPath = path.join(outDir, `${name}-full.png`);
      const h = Math.min((await page.evaluate(() => document.body.scrollHeight).catch(() => 4000)) || 4000, 12000);
      const ok = await shoot(page, { path: fullPath, fullPage: true, timeout: 45000 }, log)
        || await shoot(page, { path: fullPath, clip: { x: 0, y: 0, width: vp.width, height: h }, timeout: 30000 }, log)
        || await shoot(page, { path: fullPath, timeout: 20000 }, log);
      if (ok) {
        out[`${name}Full`] = fullPath;
        log(`  shot ${name}-full`);
      } else {
        // Fall back to the fold shot so the report still has an image.
        out[`${name}Full`] = out[`${name}Fold`];
        log(`  ! ${name}-full could not be captured — using the fold shot`);
      }

      const dims = await page.evaluate(() => ({
        scrollHeight: document.body.scrollHeight,
        docWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      })).catch(() => ({}));
      out[`${name}Dims`] = dims;
      // Horizontal overflow on a phone is an instantly demonstrable defect.
      if (vp.isMobile && dims.docWidth > dims.innerWidth + 4) {
        out.mobileOverflow = { docWidth: dims.docWidth, viewport: dims.innerWidth };
      }

      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  return out;
}

/**
 * One screenshot attempt. Returns true on success, false on any failure.
 * Never throws: losing one image must not lose the whole prospect.
 */
async function shoot(page, opts, log) {
  try {
    await page.screenshot(opts);
    return true;
  } catch (e) {
    log(`    (screenshot attempt failed: ${String(e.message).split('\n')[0]})`);
    return false;
  }
}

/** Cookie banners and newsletter pop-ups obscure the very thing we are auditing. */
async function dismissOverlays(page) {
  const labels = [
    'accept', 'accept all', 'i accept', 'agree', 'i agree', 'got it', 'ok', 'allow all',
    'close', 'dismiss', 'no thanks', 'continue', 'understood',
  ];
  for (const l of labels) {
    try {
      const btn = page.getByRole('button', { name: new RegExp(`^\\s*${l}\\s*$`, 'i') }).first();
      if (await btn.isVisible({ timeout: 250 })) {
        await btn.click({ timeout: 900 });
        await page.waitForTimeout(400);
        return;
      }
    } catch { /* no such control - try the next label */ }
  }
  try {
    await page.locator('[id*="cookie" i] button, [class*="cookie" i] button, [class*="consent" i] button')
      .first().click({ timeout: 700 });
    await page.waitForTimeout(400);
  } catch { /* no cookie banner */ }
}

/** Render any local HTML file to PNG - used to shoot the stage-4 mock-up. */
async function shootHtml(htmlPath, outPath, { width = 1440, height = 900, fullPage = true, mobile = false } = {}) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 2,
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await ctx.newPage();
    await page.goto('file://' + path.resolve(htmlPath).replace(/\\/g, '/'), { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(700);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.screenshot({ path: outPath, fullPage });
    await ctx.close();
    return outPath;
  } finally {
    await browser.close();
  }
}

/** Print an HTML file to PDF. This is how the audit document is produced. */
async function htmlToPdf(htmlPath, outPath, opts = {}) {
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto('file://' + path.resolve(htmlPath).replace(/\\/g, '/'), { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(900);
    // Honour the stylesheet's screen colours in print.
    await page.emulateMedia({ media: 'screen' });
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    await page.pdf({
      path: outPath,
      format: opts.format || 'A4',
      printBackground: true,
      margin: opts.margin || { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
      preferCSSPageSize: true,
    });
    await ctx.close();
    return outPath;
  } finally {
    await browser.close();
  }
}

module.exports = { capture, shootHtml, htmlToPdf, VIEWPORTS };
