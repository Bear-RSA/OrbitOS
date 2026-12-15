// Phone screenshots for the before-and-after slider on a proposal website's review tab.
// POST {lead, which: 'before'|'after'}            -> takes the shot with a headless browser
// POST {lead, which: 'before', data: <base64 jpg/png>} -> stores a screenshot the team uploaded
// Returns {url}: a public file in the media store, the same place as hero photos and videos.
import { put } from '@vercel/blob';
import { authorised, readState } from './_store.js';

const MEDIA_TOKEN = () => process.env.MEDIA_READ_WRITE_TOKEN || '';
const ID = /^[\w-]{1,80}$/;
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

export const config = { maxDuration: 60 };

const domainOf = s => String(s || '').trim().replace(/^https?:\/\//i, '').replace(/[\/?#].*$/, '').toLowerCase();
const okDomain = d => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d) && !/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(d);

// On Vercel: the serverless Chromium. On a team member's own computer (the local test
// server): Playwright's Chromium from the main repo.
async function browserShot(url, hide) {
  if (!process.env.VERCEL) {
    const name = 'play' + 'wright';
    const { chromium } = await import(name);
    const b = await chromium.launch();
    try {
      const ctx = await b.newContext({ viewport: { width: PHONE.width, height: PHONE.height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA, reducedMotion: 'reduce' });
      const p = await ctx.newPage();
      await p.goto(url, { waitUntil: 'load', timeout: 25000 }).catch(e => { if (!/timeout/i.test(e.message)) throw e; });
      if (hide) await p.addStyleTag({ content: hide });
      await p.waitForTimeout(1500);
      return await p.screenshot({ type: 'jpeg', quality: 72 });
    } finally { await b.close(); }
  }
  const [{ default: chromium }, { default: puppeteer }] = await Promise.all([import('@sparticuz/chromium'), import('puppeteer-core')]);
  const b = await puppeteer.launch({
    args: await puppeteer.defaultArgs({ args: chromium.args, headless: 'shell' }),
    executablePath: await chromium.executablePath(),
    headless: 'shell',
    defaultViewport: PHONE,
  });
  try {
    const p = await b.newPage();
    await p.setUserAgent(UA);
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await p.goto(url, { waitUntil: 'load', timeout: 25000 }).catch(e => { if (!/timeout/i.test(e.message)) throw e; });
    if (hide) await p.addStyleTag({ content: hide });
    await new Promise(r => setTimeout(r, 1500));
    return Buffer.from(await p.screenshot({ type: 'jpeg', quality: 72 }));
  } finally { await b.close(); }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!(await authorised(req))) return res.status(401).json({ error: 'Wrong team password' });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!MEDIA_TOKEN()) return res.status(500).json({ error: 'Media is not set up on the server' });
  const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const lead = String(b.lead || ''), which = b.which === 'after' ? 'after' : 'before';
  if (!ID.test(lead)) return res.status(400).json({ error: 'Bad lead' });
  try {
    let buf, src;
    if (b.data) {
      buf = Buffer.from(String(b.data), 'base64');
      if (!buf.length || buf.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'The screenshot must be under 4 MB' });
      src = 'uploaded';
    } else {
      const { state } = await readState();
      const l = state.leads?.[lead];
      if (!l) return res.status(404).json({ error: 'Lead not found' });
      if (which === 'after') {
        if (!l.gen) return res.status(400).json({ error: 'Create the website first' });
        const proto = req.headers['x-forwarded-proto'] || (String(req.headers.host || '').startsWith('localhost') ? 'http' : 'https');
        src = `${proto}://${req.headers.host}/s/${lead}`;
        buf = await browserShot(src, '.notice{display:none!important}');
      } else {
        const d = domainOf(l.gen?.site || l.site);
        if (!okDomain(d)) return res.status(400).json({ error: 'This lead has no website address to photograph' });
        src = 'https://' + d;
        try { buf = await browserShot(src); }
        catch (e) { src = 'http://' + d; buf = await browserShot(src); }
      }
    }
    const type = b.data && /^iVBOR/.test(String(b.data)) ? 'image/png' : 'image/jpeg';
    const path = `sites/${lead}/shot-${which}-${Date.now().toString(36)}.${type === 'image/png' ? 'png' : 'jpg'}`;
    const out = await put(path, buf, { access: 'public', token: MEDIA_TOKEN(), contentType: type, allowOverwrite: true, cacheControlMaxAge: 31536000 });
    return res.status(200).json({ shot: { url: out.url, at: new Date().toISOString(), src } });
  } catch (e) {
    const msg = /ERR_NAME_NOT_RESOLVED|ENOTFOUND/i.test(e.message) ? 'Their site address does not resolve, so there is nothing to photograph. Upload a screenshot instead.'
      : /ERR_CONNECTION|ECONNREFUSED|ERR_CERT|ERR_SSL/i.test(e.message) ? 'Their site would not open (' + e.message.split('\n')[0].slice(0, 80) + '). Upload a screenshot instead.'
      : 'Could not take the screenshot: ' + e.message.split('\n')[0].slice(0, 120);
    return res.status(502).json({ error: msg });
  }
}
