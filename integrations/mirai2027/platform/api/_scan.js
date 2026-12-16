// Reads a lead's current website, without AI: the social media links it shows,
// and what search engines and Google see (for the Website review tab).
// POST {lead, action:'scan', speed:true|false}
//   -> {socials:[{k,url,n}], seo:{url, at, checks:[{k,label,ok,detail}], speed}}
// Speed comes from Google PageSpeed Insights (free; PAGESPEED_API_KEY raises its
// limits but is optional). Its "real visitors" figures exist only when Google has
// enough Chrome visits to the site, so their absence is reported as such.
import { lookup } from 'node:dns/promises';
import { whoIs, readState } from './_store.js';
import { isAdmin } from './_access.js';

const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const UA = 'Mozilla/5.0 (compatible; MiraiStackConcept/1.0)';
const PRIVATE = /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:|::ffff:(10|127|192\.168)\.)/i;

async function publicFetch(url, ms = 10000) {
  let u = new URL(url);
  for (let hop = 0; hop < 5; hop++) {
    if (!/^https?:$/.test(u.protocol)) throw fail('Not a web address');
    const addrs = await lookup(u.hostname, { all: true });
    if (addrs.some(a => PRIVATE.test(a.address))) throw fail('That address is not a public website');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
    let r;
    try { r = await fetch(u.href, { signal: ctl.signal, redirect: 'manual', headers: { 'User-Agent': UA, Accept: 'text/html,*/*' } }); }
    finally { clearTimeout(t); }
    const next = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!next) return { r, url: u.href };
    u = new URL(next, u);
  }
  throw fail('Their website redirects too many times');
}

// Platform -> how to recognise a profile link (not a share button or the platform's own pages).
const NETS = [
  ['facebook', /^(www\.|m\.|web\.)?(facebook|fb)\.com$/, p => p.length > 1 && !/^\/(sharer|share|dialog|plugins|tr|login|privacy|policies|help)\b/i.test(p)],
  ['instagram', /^(www\.)?instagram\.com$/, p => /^\/[\w.]{2,}\/?$/.test(p) && !/^\/(p|reel|explore|accounts)\//i.test(p + '/')],
  ['tiktok', /^(www\.)?tiktok\.com$/, p => /^\/@[\w.]+/.test(p)],
  ['linkedin', /^([a-z]{2,3}\.)?linkedin\.com$/, p => /^\/(company|in|school)\/[^/]+/i.test(p)],
  ['youtube', /^(www\.|m\.)?youtube\.com$/, p => /^\/(@|c\/|channel\/|user\/)/i.test(p)],
  ['x', /^(www\.)?(x|twitter)\.com$/, p => /^\/\w{2,}\/?$/.test(p) && !/^\/(intent|share|home|search|hashtag)\b/i.test(p)],
  ['google', /^(www\.)?(google\.[a-z.]+|g\.page|maps\.app\.goo\.gl|goo\.gl|search\.google\.com)$/, (p, h) => /g\.page|maps\.app/.test(h) || /^\/maps\/(place|search|\?)|^\/maps$|^\/local\/writereview|^\/maps\/?$/i.test(p) || (/goo\.gl/.test(h) && /^\/maps\//.test(p))],
];

function socialsIn(html, base) {
  const found = new Map();
  const hrefs = [...html.matchAll(/href\s*=\s*["']([^"'#\s]+)["']/gi)].map(m => m[1]);
  // JSON-LD "sameAs" lists the official profiles on many sites.
  for (const m of html.matchAll(/"sameAs"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) { try { [].concat(JSON.parse(m[1])).forEach(x => hrefs.push(String(x))); } catch { /* not JSON */ } }
  for (const raw of hrefs) {
    let u; try { u = new URL(raw.replace(/&amp;/g, '&'), base); } catch { continue; }
    const host = u.hostname.toLowerCase(), p = decodeURIComponent(u.pathname);
    for (const [k, h, ok] of NETS) {
      if (!h.test(host) || !ok(p, host)) continue;
      u.protocol = 'https:';
      if (k !== 'google') { u.search = ''; u.hash = ''; }
      const url = u.href.replace(/\/$/, '');
      const list = found.get(k) || new Map(); list.set(url, (list.get(url) || 0) + 1); found.set(k, list);
    }
  }
  // The most-linked profile per platform (a footer link usually repeats in the header).
  return [...found].map(([k, list]) => { const [url, n] = [...list].sort((a, b) => b[1] - a[1])[0]; return { k, url, n, others: list.size - 1 }; });
}

const text = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const metaOf = (html, name) => { const m = new RegExp(`<meta[^>]+(?:name|property)\\s*=\\s*["']${name}["'][^>]*>`, 'i').exec(html); const c = m && /content\s*=\s*["']([^"']*)["']/i.exec(m[0]); return c ? text(c[1]) : null; };

async function exists(url) {
  try { const { r } = await publicFetch(url, 6000); const t = r.ok ? (await r.text()).slice(0, 2000) : ''; return r.ok && !/<html/i.test(t.slice(0, 400)) ? t : ''; } catch { return ''; }
}

async function seoChecks(html, finalUrl, ms) {
  const u = new URL(finalUrl), C = [];
  const add = (k, label, ok, detail) => C.push({ k, label, ok, detail });
  add('https', 'Secure connection (https)', u.protocol === 'https:', u.protocol === 'https:' ? 'The site opens securely.' : 'The site opens without https, so browsers mark it "Not secure".');
  const title = text((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]);
  add('title', 'Page title in Google', !!title && title.length >= 15 && title.length <= 65, title ? `"${title.slice(0, 90)}"${title.length > 65 ? ' is cut off in results (' + title.length + ' characters).' : title.length < 15 ? ' is too short to say what you do.' : ''}` : 'No page title: Google invents one.');
  const desc = metaOf(html, 'description');
  add('description', 'Description under the title in Google', !!desc && desc.length >= 50, desc ? `"${desc.slice(0, 160)}"${desc.length < 50 ? ' is too short.' : ''}` : 'None set: Google picks random text from the page.');
  const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map(m => text(m[1])).filter(Boolean);
  add('h1', 'One main heading', h1.length === 1, h1.length ? (h1.length > 1 ? `${h1.length} main headings, so Google cannot tell which matters.` : `"${h1[0].slice(0, 90)}"`) : 'No main heading on the page.');
  const vp = /<meta[^>]+name\s*=\s*["']viewport["']/i.test(html);
  add('mobile', 'Set up for phones', vp, vp ? 'The page is set to fit phone screens.' : 'No phone setting: on a phone the page shows zoomed out.');
  const robotsMeta = metaOf(html, 'robots') || '';
  add('index', 'Allowed in Google', !/noindex/i.test(robotsMeta), /noindex/i.test(robotsMeta) ? 'The page tells Google not to list it (noindex).' : 'Google is allowed to list the page.');
  const [sitemap, robots] = await Promise.all([exists(u.origin + '/sitemap.xml').then(t => t || exists(u.origin + '/sitemap_index.xml')), exists(u.origin + '/robots.txt')]);
  add('sitemap', 'Sitemap for Google', /<(urlset|sitemapindex)/i.test(sitemap), /<(urlset|sitemapindex)/i.test(sitemap) ? 'Found at /sitemap.xml.' : 'No sitemap, so Google finds pages slowly.');
  add('robots', 'robots.txt file', !!robots, robots ? 'Found.' : 'Missing.');
  const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).join(' ');
  const biz = /"@type"\s*:\s*"?(LocalBusiness|Organization|Restaurant|Store|MedicalBusiness|Dentist|LegalService|ProfessionalService|[A-Za-z]+Business)/.exec(ld);
  add('schema', 'Business details for Google (structured data)', !!biz, biz ? `Marked up as ${biz[1]}.` : 'None: Google cannot read the address, hours or phone as facts.');
  const og = !!metaOf(html, 'og:title') && !!metaOf(html, 'og:image');
  add('share', 'Preview when the link is shared', og, og ? 'A title and picture show when the link is shared on WhatsApp or Facebook.' : 'Shared on WhatsApp or Facebook, the link shows no picture or title.');
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]), noAlt = imgs.filter(t => !/\salt\s*=\s*["'][^"']+["']/i.test(t)).length;
  if (imgs.length) add('alt', 'Pictures described for Google', noAlt === 0, noAlt ? `${noAlt} of ${imgs.length} pictures have no description.` : `All ${imgs.length} pictures are described.`);
  const tools = [/gtag\(|googletagmanager\.com\/gtag/.test(html) && 'Google Analytics', /googletagmanager\.com\/gtm|GTM-[A-Z0-9]+/.test(html) && 'Google Tag Manager', /connect\.facebook\.net\/[^"']*fbevents|fbq\(/.test(html) && 'Meta Pixel'].filter(Boolean);
  add('analytics', 'Visitor tracking', tools.length > 0, tools.length ? 'Installed: ' + tools.join(', ') + '.' : 'No visitor tracking found, so nobody can see how many people visit or where they come from.');
  add('size', 'Page size', html.length < 300000, `The page itself is ${Math.round(html.length / 1024)} KB and answered in ${(ms / 1000).toFixed(1)} s.`);
  return C;
}

// Google's own measurements: a lab test on a mid-range phone, plus real-visitor data when Google has it.
async function pageSpeed(url) {
  const k = process.env.PAGESPEED_API_KEY ? '&key=' + encodeURIComponent(process.env.PAGESPEED_API_KEY) : '';
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 45000);
  try {
    const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance${k}`, { signal: ctl.signal });
    if (!r.ok) { const day = r.status === 429 && /per day/i.test(await r.text().catch(() => '')); return { error: r.status !== 429 ? 'Google could not test the page (' + r.status + ').' : day && !k ? "Google's shared speed test allowance is used up for today. A free PageSpeed key in the desk settings (PAGESPEED_API_KEY) lets it run any time." : 'Google is busy: try the check again in a minute.' }; }
    const j = await r.json(), a = j.lighthouseResult?.audits || {}, f = j.loadingExperience?.metrics;
    const sec = v => v == null ? null : Math.round(v / 100) / 10;
    const field = f && f.LARGEST_CONTENTFUL_PAINT_MS ? {
      lcp: sec(f.LARGEST_CONTENTFUL_PAINT_MS.percentile), lcpCat: f.LARGEST_CONTENTFUL_PAINT_MS.category,
      inp: f.INTERACTION_TO_NEXT_PAINT?.percentile ?? null, inpCat: f.INTERACTION_TO_NEXT_PAINT?.category || null,
      cls: f.CUMULATIVE_LAYOUT_SHIFT_SCORE ? f.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100 : null, clsCat: f.CUMULATIVE_LAYOUT_SHIFT_SCORE?.category || null,
      overall: j.loadingExperience.overall_category || null,
    } : null;
    return {
      score: j.lighthouseResult?.categories?.performance?.score != null ? Math.round(j.lighthouseResult.categories.performance.score * 100) : null,
      lcp: sec(a['largest-contentful-paint']?.numericValue), fcp: sec(a['first-contentful-paint']?.numericValue),
      weight: a['total-byte-weight']?.numericValue ? Math.round(a['total-byte-weight'].numericValue / 1024) : null,
      field, // null: Google has too few real visits recorded for this site
    };
  } catch { return { error: 'Google took too long to test the page: try again.' }; }
  finally { clearTimeout(t); }
}

export async function scan(l, speed) {
  if (!l.site) throw fail('This lead has no website address to read.');
  const start = new URL(/^https?:\/\//i.test(l.site) ? l.site : 'https://' + l.site);
  const t0 = Date.now();
  const ps = speed ? pageSpeed(start.href) : null;
  let got;
  try { got = await publicFetch(start.href); } catch (e) {
    if (start.protocol === 'https:') { try { start.protocol = 'http:'; got = await publicFetch(start.href); } catch { /* below */ } }
    if (!got) throw fail(e.status ? e.message : 'Their website did not answer.', 502);
  }
  const { r, url } = got, ms = Date.now() - t0;
  if (!r.ok) throw fail(`Their website answered with an error (${r.status}).`, 502);
  const html = (await r.text()).slice(0, 2000000);
  const [checks, sp] = await Promise.all([seoChecks(html, url, ms), ps]);
  return { socials: socialsIn(html, url), seo: { url, at: new Date().toISOString().slice(0, 10), checks, speed: sp } };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const id = String(b.lead || '');
    if (!/^[\w-]{1,80}$/.test(id)) throw fail('Bad lead');
    const { state } = await readState();
    const l = state.leads?.[id];
    if (!l) throw fail('That lead does not exist', 404);
    if (!isAdmin(who) && (l.kind === 'tender' || (l.owner && l.owner !== who.user))) throw fail('That lead belongs to someone else', 403);
    res.status(200).json(await scan(l, b.speed === true));
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not read their website' });
  }
}
