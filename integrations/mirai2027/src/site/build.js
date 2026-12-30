'use strict';
/**
 * Concept rebuild generator: one content pack in, one deployable static site out.
 *
 *   node src/site/build.js sites/<slug>.json            -> sites-dist/<slug>/
 *   node src/site/build.js sites/                       -> every pack in the folder
 *
 * The site has two tabs: the rebuilt website in the client's own logo and
 * colours, and a "Website review" tab (pain point / what we found / our fix,
 * with a before-and-after slider). Every page carries a concept-preview bar,
 * noindex, and forms that never send, so it cannot pass for the real site.
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..', '..');
const DIST = path.join(ROOT, 'sites-dist');
const PRICING = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'miraistack-pricing.json'), 'utf8'));
// The full-size logo lives on the original build machine; fall back to the copy in the repo.
const MS_LOGO = [process.env.MIRAISTACK_LOGO, 'C:/Users/user/Desktop/Miraistack/Miraistack Logo/logo.png', path.join(ROOT, 'sites', 'assets', 'miraistack-logo.png')]
  .find(p => p && fs.existsSync(p));
const { stageVideo, videoHtml } = require('./kit/video');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

// ---------- colour --------------------------------------------------------
const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const rgb2hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const lum = h => { const [r, g, b] = hex2rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const mix = (a, b, t) => rgb2hex(hex2rgb(a).map((v, i) => v + (hex2rgb(b)[i] - v) * t));
function darkenTo(h, against, ratio) { let c = h; for (let i = 0; i < 40 && contrast(c, against) < ratio; i++) c = mix(c, '#000000', 0.06); return c; }

function palette(primary) {
  const brand = primary.toLowerCase();
  const light = lum(brand) > 0.42;                                   // yellows, pale greens: dark text reads better
  const onBrand = light ? '#141414' : '#ffffff';
  const brandForButtons = light ? brand : darkenTo(brand, '#ffffff', 4.5);
  const brandInk = darkenTo(brand, '#ffffff', 5.2);                 // brand as text on white
  const ink = mix(darkenTo(brand, '#ffffff', 14), '#1a1a1a', 0.55);  // dark derived from the brand
  const panel = contrast(brand, '#ffffff') >= 3 ? darkenTo(brand, '#ffffff', 7) : mix(brand, '#000000', 0.72);
  return {
    '--brand': brandForButtons, '--brand-deep': mix(brandForButtons, '#000000', 0.18), '--on-brand': onBrand,
    '--brand-ink': brandInk, '--brand-panel': panel, '--on-panel': '#ffffff',
    '--ink': ink, '--ink-2': mix(ink, '#ffffff', 0.28), '--paper': '#ffffff', '--card': '#ffffff',
    '--tint': mix(brand, '#ffffff', 0.93), '--line': mix(brand, '#e6e7e9', 0.82), '--line-strong': mix(brand, '#c5c8cc', 0.75),
    '--focus': brandInk, '--rv-ground': '#f3f4f6',
    '--warn': '#c2410c', '--warn-ink': '#9a3412', '--warn-soft': '#fdeee5', '--ok': '#15803d',
  };
}

// ---------- fonts per sector family ------------------------------------------
const FONTS = {
  legal: { css: 'family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&family=Public+Sans:wght@400;500;600;700', head: "'Newsreader', Georgia, serif", body: "'Public Sans', system-ui, sans-serif" },
  health: { css: 'family=Atkinson+Hyperlegible:wght@400;700', head: "'Atkinson Hyperlegible', system-ui, sans-serif", body: "'Atkinson Hyperlegible', system-ui, sans-serif" },
  trade: { css: 'family=Barlow+Condensed:wght@600;700&family=Barlow:wght@400;500;600;700', head: "'Barlow Condensed', 'Arial Narrow', sans-serif", body: "'Barlow', system-ui, sans-serif" },
  hospitality: { css: 'family=Gloock&family=Karla:wght@400;500;600;700', head: "'Gloock', Georgia, serif", body: "'Karla', system-ui, sans-serif" },
  services: { css: 'family=Schibsted+Grotesk:wght@400;500;600;700', head: "'Schibsted Grotesk', system-ui, sans-serif", body: "'Schibsted Grotesk', system-ui, sans-serif" },
};

// ---------- helpers ---------------------------------------------------------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const money = n => 'R' + Math.round(n).toLocaleString('en-ZA').replace(/[\s\u00a0]/g, ',');
const ICON = {
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  wa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2m0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2m4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.4a.5.5 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.2-.3-.2-.5-.3"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  form: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 4h16v16H4z"/><path d="M8 9h8M8 13h8M8 17h5"/></svg>',
  chev: '<svg class="ms-chev" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  drag: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m9 6-6 6 6 6M15 6l6 6-6 6"/></svg>',
};
const telHref = p => 'tel:' + String(p).replace(/[^\d+]/g, '').replace(/^0/, '+27');
const waHref = p => 'https://wa.me/' + String(p).replace(/[^\d]/g, '').replace(/^0/, '27');
const poss = n => (/s$/i.test(n) ? n + "'" : n + "'s");

// ---------- premium quote (review tab of a premium concept site) ---------
// The client builds their own quote: the premium build and care plan, plus any
// extras they tick, then accepts it, books a callback or asks a question. It posts
// to the desk at /s/<lead>/respond, which prices the ticks from the offer saved on
// the lead (scripts: attach the site with the same config/premiumOffer). If the
// desk can't be reached, the same quote goes by email instead.
const DESK_URL = process.env.DESK_URL || 'https://www.orbit-os.co.za';
const leadIdOf = c => c.leadId || 'w-' + c.slug;
function premiumOffer() {
  const o = PRICING.premiumOffer;
  if (!o) throw new Error('config: premiumOffer is missing');
  return o;
}
function premiumQuote(c) {
  const o = premiumOffer(), lead = leadIdOf(c);
  // wording: the pack's own offer.includes / offer.why first, then the schema type's variant (AutoDealer), then the neutral default
  const variant = (o.bySchema || {})[c.schemaType] || {}, own = c.offer || {};
  // a schema type can carry its own build and care price (dealers: R9,999 + R799)
  const pkg = Object.assign({}, o.package, variant.package || {}), care = Object.assign({}, o.care, variant.care || {});
  const includes = Array.isArray(own.includes) && own.includes.length ? own.includes : variant.includes || pkg.includes;
  const why = x => (own.why || {})[x.id] || (variant.why || {})[x.id] || x.why || '';
  const unit = x => x.unit === 'month' ? 'a month' : x.monthly ? '+ ' + money(x.monthly) + ' a month' : 'once-off';
  const extras = o.extras.map((x, i) => `
        <label class="pq-x" style="--n:${i}"><input type="checkbox" value="${i}" data-once="${x.unit === 'month' ? 0 : x.price}" data-mo="${x.unit === 'month' ? x.price : (x.monthly || 0)}" data-n="${esc(x.name)}"><span class="pq-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><span class="pq-xt"><b>${esc(x.name)}</b><small>${esc(why(x))}</small></span><em><b>${money(x.price)}</b><small>${esc(unit(x))}</small></em></label>`).join('');
  const hp = '<label class="pq-hp" aria-hidden="true">Leave empty<input name="website" tabindex="-1" autocomplete="off"></label>';
  return `<section class="pq" id="quote" aria-labelledby="pq-h" data-api="${esc(DESK_URL + '/s/' + encodeURIComponent(lead) + '/respond')}" data-mail="${esc(PRICING.company.email)}" data-biz="${esc(c.name)}" data-once="${pkg.price}" data-mo="${care.price}">
    <div class="pq-head">
      <p class="pq-kick">Your quote</p>
      <h2 id="pq-h">Build your quote</h2>
      <p class="pq-lede">Everything on the New website tab is built and working. Start with the website and care plan, add anything that would help, then send it to us. We finish with your final content, connect your domain and email, and go live in ${esc(pkg.buildDays)}.</p>
    </div>
    <div class="pq-grid">
      <div class="pq-build">
        <div class="pq-base">
          <div class="pq-row"><div><b>${esc(pkg.name)}</b><ul>${includes.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div><em><b>${money(pkg.price)}</b><small>once-off</small></em></div>
          <div class="pq-row"><div><b>${esc(care.name)}</b><p>${esc(care.includes)}</p></div><em><b>${money(care.price)}</b><small>a month</small></em></div>
        </div>
        <fieldset class="pq-extras"><legend>Add to your quote</legend><p class="pq-note">Tick what you would like. The totals update as you go, and what you tick is part of the quote you send.</p>${extras}
        </fieldset>
      </div>
      <aside class="pq-sum" aria-label="Your quote so far">
        <div class="pq-card">
          <h3>${esc(c.name)}</h3>
          <ul class="pq-lines" aria-live="polite"><li><span>${esc(pkg.name)}</span><b>${money(pkg.price)}</b></li><li><span>${esc(care.name)}</span><b>${money(care.price)}/mo</b></li></ul>
          <div class="pq-tot"><span>Once-off</span><b data-t="once">${money(pkg.price)}</b></div>
          <div class="pq-tot pq-mo"><span>Then each month</span><b data-t="mo">${money(care.price)}</b></div>
          <p class="pq-dep">A 50% deposit of <b data-t="dep">${money(Math.round(pkg.price / 2))}</b> starts the work.</p>
          <div class="pq-acts" id="pq-send" role="group" aria-label="Send your quote">
            <button type="button" class="pq-btn pq-pri" data-qa="accept" aria-expanded="false" aria-controls="pq-accept">Accept this quote</button>
            <button type="button" class="pq-btn" data-qa="callback" aria-expanded="false" aria-controls="pq-callback">Book a callback</button>
            <button type="button" class="pq-btn" data-qa="feedback" aria-expanded="false" aria-controls="pq-feedback">Ask a question</button>
          </div>
          <form class="pq-f" id="pq-accept" data-k="accept" hidden><label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label class="pq-chk"><input type="checkbox" name="agree" required><span>I accept this quote. A 50% deposit starts the work and the balance is due before the site goes live.</span></label>${hp}<button class="pq-btn pq-pri" type="submit">Send my acceptance to MiraiStack</button></form>
          <form class="pq-f" id="pq-callback" data-k="callback" hidden><label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label>Phone number<input name="phone" type="tel" autocomplete="tel" required maxlength="30"></label><label>When should <span class="pq-who">we</span> call?<select name="slot" required><option value="">Loading free times</option></select></label><label>Anything we should know? (optional)<textarea name="note" rows="2" maxlength="500"></textarea></label>${hp}<button class="pq-btn pq-pri" type="submit">Book the call</button></form>
          <form class="pq-f" id="pq-feedback" data-k="feedback" hidden><label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label>Email or phone<input name="contact" autocomplete="email" maxlength="120"></label><label>Your question or what you would change<textarea name="message" rows="3" required maxlength="2000"></textarea></label>${hp}<button class="pq-btn pq-pri" type="submit">Send to MiraiStack</button></form>
          <p class="pq-msg" role="status" tabindex="-1" hidden></p>
          <a class="pq-mail" href="mailto:${esc(PRICING.company.email)}" data-mailto>${ICON.mail}Or email this quote to MiraiStack</a>
        </div>
      </aside>
    </div>
    <div class="pq-bar" aria-hidden="true"><div><b data-t="once">${money(pkg.price)}</b><small>once-off, then <span data-t="mo">${money(care.price)}</span> a month</small></div><a href="#pq-send" tabindex="-1">Send my quote</a></div>
    <p class="pq-terms">Prices in ZAR. ${esc(PRICING.paymentTerms.slice(0, 2).join('. '))}. The care plan is billed monthly and can be cancelled with 30 days' notice.</p>
  </section>`;
}
const initials = n => n.split(/\s+/).filter(w => /^[A-Z]/.test(w) && !/^(Dr|Mr|Ms|Mrs|Prof)\.?$/.test(w)).slice(0, 2).map(w => w[0]).join('');

async function fetchBuf(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Referer: url }, redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return { buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') || '' };
}
async function localOrFetch(src) {
  if (/^https?:/i.test(src)) return fetchBuf(src);
  const p = path.isAbsolute(src) ? src : path.join(ROOT, src);
  return { buf: fs.readFileSync(p), type: /\.svg$/i.test(p) ? 'image/svg+xml' : '' };
}

async function stageLogo(src, dir, crop) {
  let { buf, type } = await localOrFetch(src);
  // SVGs often carry only a viewBox and collapse to 0px in a flex header: rasterise them
  if (/svg/.test(type) || /\.svg($|\?)/i.test(src)) buf = await sharp(buf, { density: 400 }).png().toBuffer();
  if (crop) {   // fractions, e.g. { bottom: .45 } keeps only the wordmark row of a stacked logo
    const m = await sharp(buf).metadata();
    const t = Math.round((crop.top || 0) * m.height), b = Math.round((crop.bottom || 0) * m.height), l = Math.round((crop.left || 0) * m.width), r = Math.round((crop.right || 0) * m.width);
    buf = await sharp(buf).extract({ left: l, top: t, width: m.width - l - r, height: m.height - t - b }).toBuffer();
  }
  const out = await sharp(await knockout(buf)).trim({ threshold: 4 }).resize({ height: 160, withoutEnlargement: true })
    .png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
  fs.writeFileSync(path.join(dir, 'logo.png'), out.data);
  return { file: 'assets/logo.png', w: out.info.width, h: out.info.height };
}
// Logos saved on a solid box (JPGs, or PNGs with a white, grey or black ground) get that ground
// made transparent, so the mark sits on the page instead of in a tile. Only when all four
// corners agree, so artwork that runs to the edge is left alone.
async function knockout(buf) {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info, px = (x, y) => (y * w + x) * 4;
  const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)].map(i => [data[i], data[i + 1], data[i + 2], data[i + 3]]);
  if (corners.some(c => c[3] < 250)) return buf;                          // already transparent
  const bg = corners[0], dist = (r, g, b) => Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
  if (corners.some(c => dist(c[0], c[1], c[2]) > 14)) return buf;          // not a uniform box
  for (let i = 0; i < data.length; i += 4) {
    const d = dist(data[i], data[i + 1], data[i + 2]);
    if (d < 22) data[i + 3] = 0; else if (d < 60) data[i + 3] = Math.round(data[i + 3] * (d - 22) / 38);
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

async function stageImage(src, dir, name, width = 1400, crop) {
  const { buf } = await localOrFetch(src);
  let img = sharp(buf).rotate();
  if (crop) {   // fractions of the original, e.g. { top: .28 } trims text baked into the client's own banner
    const m = await sharp(buf).metadata();
    const t = Math.round((crop.top || 0) * m.height), b = Math.round((crop.bottom || 0) * m.height);
    const l = Math.round((crop.left || 0) * m.width), r = Math.round((crop.right || 0) * m.width);
    img = sharp(await img.extract({ left: l, top: t, width: m.width - l - r, height: m.height - t - b }).toBuffer());
  }
  const out = await img.resize({ width, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer({ resolveWithObject: true });
  fs.writeFileSync(path.join(dir, name + '.webp'), out.data);
  return { file: `assets/${name}.webp`, w: out.info.width, h: out.info.height };
}

// Premium kit image set: AVIF + WebP at several widths for srcset, with one shared grade per site.
//   img: { name, src, max?, crop?, grade?: false, alt, sizes?, priority?, focus?, mood?, credit? }
//   grade (site-wide, world.json): { saturation, brightness, hue, lightness, gamma, contrast }
const SET_WIDTHS = [480, 768, 1080, 1440, 1920, 2400];
async function stageSet(img, dir, grade) {
  const { buf } = await localOrFetch(img.src);
  let base = sharp(buf).rotate();
  if (img.crop) {
    const m = await sharp(buf).rotate().metadata();
    const W = m.autoOrient?.width || m.width, H = m.autoOrient?.height || m.height, c = img.crop;
    const t = Math.round((c.top || 0) * H), b = Math.round((c.bottom || 0) * H), l = Math.round((c.left || 0) * W), r = Math.round((c.right || 0) * W);
    base = sharp(await base.extract({ left: l, top: t, width: W - l - r, height: H - t - b }).toBuffer());
  }
  const g = img.grade === false ? null : { ...(grade || {}), ...(img.grade || {}) };
  if (g && Object.keys(g).length) {
    const mod = {}; for (const k of ['saturation', 'brightness', 'hue', 'lightness']) if (g[k] != null) mod[k] = g[k];
    if (Object.keys(mod).length) base = base.modulate(mod);
    if (g.gamma) base = base.gamma(g.gamma);
    if (g.contrast) base = base.linear(g.contrast, Math.round(128 * (1 - g.contrast)));
  }
  const master = await base.toBuffer();
  const meta = await sharp(master).metadata();
  const top = Math.min(meta.width, img.max || 1920);
  const widths = [...new Set([...SET_WIDTHS.filter(w => w < top), top])];
  const set = [];
  for (const w of widths) {
    const r = sharp(master).resize({ width: w, withoutEnlargement: true });
    const webp = await r.clone().webp({ quality: img.quality || 74 }).toBuffer({ resolveWithObject: true });
    const avif = await r.clone().avif({ quality: img.avifQuality || 52, effort: 4 }).toBuffer();
    fs.writeFileSync(path.join(dir, `${img.name}-${w}.webp`), webp.data);
    fs.writeFileSync(path.join(dir, `${img.name}-${w}.avif`), avif);
    set.push({ w, h: webp.info.height, webpKB: Math.round(webp.data.length / 1024), avifKB: Math.round(avif.length / 1024) });
  }
  const big = set[set.length - 1];
  fs.copyFileSync(path.join(dir, `${img.name}-${big.w}.webp`), path.join(dir, `${img.name}.webp`));   // {{asset:x}} keeps working
  return { file: `assets/${img.name}.webp`, w: big.w, h: big.h, set, meta: img };
}
function picture(a, name, attrs = '') {
  const x = a[name]; if (!x || !x.set) return `<!-- missing image ${name} -->`;
  // sizes="..." in the placeholder overrides world.json (a photo reused full-bleed in a P13 reel)
  const so = attrs.match(/\ssizes="([^"]*)"/); if (so) attrs = attrs.replace(so[0], '');
  const m = x.meta, sizes = so ? so[1] : (m.sizes || '100vw');
  const ss = ext => x.set.map(s => `assets/${name}-${s.w}.${ext} ${s.w}w`).join(', ');
  const mid = x.set.find(s => s.w >= 1080) || x.set[x.set.length - 1];
  const load = m.priority ? ' fetchpriority="high" loading="eager"' : ' loading="lazy"';
  const style = m.focus && !/style=/.test(attrs) ? ` style="object-position:${esc(m.focus)}"` : '';
  return `<picture class="k-pic"><source type="image/avif" srcset="${ss('avif')}" sizes="${esc(sizes)}"><img src="assets/${name}-${mid.w}.webp" srcset="${ss('webp')}" sizes="${esc(sizes)}" width="${x.w}" height="${x.h}" alt="${esc(m.alt || '')}" decoding="async"${load}${style}${attrs ? ' ' + attrs.trim() : ''}></picture>`;
}
function credits(c, w) {
  const mood = [...(w.images || []), ...(w.videos || [])].filter(i => i.mood && i.credit);
  if (!mood.length) return '';
  const anyVideo = (w.videos || []).some(v => v.mood);
  const item = i => `${esc(i.credit.what)} by ${esc(i.credit.by)}, <a href="${esc(i.credit.page)}" rel="noopener">${esc(i.credit.licence)}</a>${i.credit.via ? `, via ${esc(i.credit.via)}` : ''}`;
  const own = (w.images || []).some(i => !i.mood);
  return `<p class="k-credits">Mood ${anyVideo ? 'video and photography' : 'photography'}, not of ${esc(c.name)}: ${mood.map(item).join('; ')}.${own ? ` All other photos are from ${esc(c.domain)}.` : ''}</p>`;
}

// ---------- page ------------------------------------------------------------
function render(c, a, w) {
  const f = FONTS[c.family] || FONTS.services;
  const vars = Object.entries(palette(c.brand.primary)).map(([k, v]) => `${k}:${v}`).join(';') + `;--font-head:${f.head};--font-body:${f.body}`;
  const ct = c.contact || {};
  const tel = ct.phone ? telHref(ct.phone) : null;
  const wa = ct.whatsapp ? waHref(ct.whatsapp) : null;
  const primaryCta = c.cta?.primary || 'Call us';
  const issues = c.review?.issues || [];
  // header logo height from its shape: wide marks get less height, square marks more, so each reads at ~230px wide
  const logoH = c.brand.logoHeight || (a.logo ? Math.round(Math.min(64, Math.max(40, 230 / (a.logo.w / a.logo.h)))) : 52);
  const wide = a.hero && (c.hero.layout === 'wide' || (c.hero.layout !== 'split' && a.hero.w / a.hero.h > 1.3));
  const nav = c.nav || [['#services', c.services?.navLabel || 'Services'], ['#about', 'About'], ['#visit', 'Contact']];
  const formFields = c.cta?.fields || [
    { name: 'name', label: 'Your name', type: 'text', auto: 'name' },
    { name: 'phone', label: 'Phone number', type: 'tel', auto: 'tel' },
    { name: 'need', label: c.cta?.needLabel || 'How can we help?', type: 'textarea' },
  ];
  const fieldHtml = formFields.map(x => `<div class="field"><label for="f-${x.name}">${esc(x.label)}</label>${x.type === 'textarea'
    ? `<textarea id="f-${x.name}" name="${x.name}"></textarea>`
    : x.type === 'select' ? `<select id="f-${x.name}" name="${x.name}">${x.options.map(o => `<option>${esc(o)}</option>`).join('')}</select>`
    : `<input id="f-${x.name}" name="${x.name}" type="${x.type}" ${x.auto ? `autocomplete="${x.auto}"` : ''}>`}</div>`).join('');
  const form = `<form class="card brand" data-preview data-fix="form enquiry booking" id="enquire" aria-labelledby="enq-h">
      <h3 id="enq-h">${esc(c.cta?.formTitle || 'Send an enquiry')}</h3>
      <p class="note">${esc(c.cta?.formNote || 'Three quick fields. We reply on the same working day.')}</p>
      ${fieldHtml}
      <button class="btn btn-primary" type="submit" style="background:var(--on-panel);color:var(--brand-panel)">${esc(c.cta?.submit || 'Send enquiry')}</button>
      <p class="form-msg" role="status" tabindex="-1" hidden>Preview only: nothing was sent. On the live site this goes straight to ${esc(poss(c.name))} inbox.</p>
    </form>`;

  const heroMedia = a.hero ? `<figure class="hero-media reveal" style="--i:4;margin:0"><img src="${a.hero.file}" width="${a.hero.w}" height="${a.hero.h}" alt="${esc(c.hero.imageAlt || c.name)}" fetchpriority="high"${c.hero.focus ? ` style="object-position:${esc(c.hero.focus)}"` : ''}></figure>` : form;
  const facts = (c.hero.facts || []).map(x => `<li>${ICON[x.icon] || ICON.pin}<span>${esc(x.text)}</span></li>`).join('');

  const services = c.services ? `<section class="band" id="services" data-fix="services pages seo">
    <div class="wrap"><div class="head"><h2>${esc(c.services.heading)}</h2>${c.services.intro ? `<p class="lede">${esc(c.services.intro)}</p>` : ''}</div>
    <div class="services">${c.services.items.map(s => `<div class="svc"><h3>${esc(s.name)}</h3>${s.line ? `<p>${esc(s.line)}</p>` : ''}</div>`).join('')}</div></div></section>` : '';

  const people = (c.about?.people || []).map(p => `<li><span class="initials" aria-hidden="true">${esc(initials(p.name))}</span><div><strong>${esc(p.name)}</strong><span>${esc(p.role || '')}</span></div></li>`).join('');
  const about = c.about ? `<section class="band alt" id="about" data-fix="about team trust">
    <div class="wrap split"><div><h2>${esc(c.about.heading)}</h2></div>
    <div>${(c.about.paras || []).map(p => `<p>${esc(p)}</p>`).join('')}${people ? `<ul class="people">${people}</ul>` : ''}</div></div></section>` : '';

  let extra = '';
  if (c.extra) {
    const x = c.extra;
    const body = x.type === 'chips' ? `<ul class="chips">${x.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`
      : x.type === 'gallery' ? `<div class="gallery">${a.gallery.map(g => `<img src="${g.file}" width="${g.w}" height="${g.h}" loading="lazy" alt="${esc(g.alt)}">`).join('')}</div>`
      : x.type === 'branches' ? `<div class="branches">${x.items.map(b => `<div class="card"><h3>${esc(b.name)}</h3><p style="margin:.4rem 0">${esc(b.address || '')}</p>${b.phone ? `<a class="btn btn-ghost" href="${telHref(b.phone)}">${ICON.phone}${esc(b.phone)}</a>` : ''}</div>`).join('')}</div>` : '';
    extra = `<section class="band" id="${esc(x.id || 'more')}" data-fix="${esc(x.fix || 'more')}"><div class="wrap"><div class="head"><h2>${esc(x.heading)}</h2>${x.intro ? `<p class="lede">${esc(x.intro)}</p>` : ''}</div>${body}</div></section>`;
  }

  const quotes = (c.quotes || []).length ? `<section class="band alt" id="quotes" data-fix="trust testimonials"><div class="wrap"><div class="head"><h2>${esc(c.quotesHeading || 'What customers say')}</h2></div>
    <div class="quotes">${c.quotes.map(q => `<figure><blockquote>${esc(q.text)}</blockquote>${q.name ? `<figcaption>${esc(q.name)}</figcaption>` : ''}</figure>`).join('')}</div></div></section>` : '';
  const hours = (ct.hours || []).map(([d, t]) => `<dt>${esc(d)}</dt><dd>${esc(t)}</dd>`).join('');
  const visit = `<section class="band ${c.about ? '' : 'alt'}" id="visit" data-fix="contact address map hours">
    <div class="wrap"><div class="head"><h2>${esc(c.visit?.heading || 'Find us')}</h2>${c.visit?.intro ? `<p class="lede">${esc(c.visit.intro)}</p>` : ''}</div>
    <div class="visit"><div><dl>
      ${ct.address ? `<dt>Address</dt><dd>${esc(ct.address)}</dd>` : ''}
      ${ct.phone ? `<dt>Phone</dt><dd><a href="${tel}">${esc(ct.phone)}</a></dd>` : ''}
      ${ct.whatsapp ? `<dt>WhatsApp</dt><dd><a href="${wa}">${esc(ct.whatsapp)}</a></dd>` : ''}
      ${ct.email ? `<dt>Email</dt><dd><a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a></dd>` : ''}
      ${hours}
    </dl>
    <div class="actions">${tel ? `<a class="btn btn-primary" href="${tel}">${ICON.phone}Call ${esc(ct.phone)}</a>` : ''}<a class="btn btn-ghost" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ct.mapQuery || ct.address || c.name)}" rel="noopener">${ICON.pin}Get directions</a></div></div>
    <div class="map"><button class="btn btn-ghost" type="button" data-map="${esc(ct.mapQuery || ct.address || c.name)}">${ICON.pin}Show the map</button></div></div></div></section>`;

  const logo = a.logo
    ? `<img src="${a.logo.file}" width="${a.logo.w}" height="${a.logo.h}" alt="${esc(c.name)}">`
    : `<span class="word">${esc(c.brand.wordmark || c.name)}</span>`;

  // --- review tab ---------------------------------------------------------
  const premium = !!(w && w.kit && c.offer.premium);
  const pkg = PRICING.websitePackages.find(p => p.id === c.offer.package);
  const hostingPlan = PRICING.hosting.find(h => h.id === (c.offer.hosting || 'business'));
  const addOns = (c.offer.addOns || []).map(n => { const k = (n.name || n).toLowerCase(); const x = PRICING.addOns.find(a => a.name.toLowerCase() === k); if (!x) throw new Error(`${c.slug}: unknown add-on ${k}`); return x; });
  // a percentage offer from the price list, off the website package only: NPO (30%) wins over the launch special (20%)
  const deal = c.offer.npo ? PRICING.offers.find(o => o.id === 'npo') : c.offer.launch ? PRICING.offers.find(o => o.id === 'launch') : null;
  const dealLabel = deal ? (deal.id === 'npo' ? 'Non-profit discount' : 'Launch special') : '';
  const subtotal = pkg.price + addOns.reduce((s, x) => s + x.price, 0);
  const discount = deal ? Math.round(pkg.price * deal.value / 100) : 0;
  const total = subtotal - discount;
  const issueHtml = issues.map((x, i) => `
    <div><button class="ms-issue" type="button" aria-expanded="${i === 0}" aria-controls="d-${i}"><span class="ms-n">${i + 1}</span><strong>${esc(x.title)}</strong>${ICON.chev}</button>
    <div class="ms-detail${i === 0 ? ' ms-open' : ''}" id="d-${i}"><div><div class="ms-inner">
      <div class="ms-pane ms-pain"><h3>Pain point</h3><p>${esc(x.pain)}</p></div>
      <div class="ms-pane ms-now"><h3>What we found on ${esc(c.domain)}</h3><p>${esc(x.now)}</p>${x.evidence ? `<code>${esc(x.evidence)}</code>` : ''}</div>
      <div class="ms-pane ms-fix"><h3>Our fix</h3><p>${esc(x.fix)}</p>${x.target ? `<button type="button" data-goto="${esc(x.target)}">Show me on the new site</button>` : ''}</div>
    </div></div></div></div>`).join('');
  const compare = a.before && a.after ? `<div><div class="ms-compare" style="--split:50%">
      <img src="${a.before.file}" alt="${esc(c.domain)} today, on a phone" width="${a.before.w}" height="${a.before.h}">
      <img class="ms-after" src="${a.after.file}" alt="The new ${esc(c.name)} website, on a phone" width="${a.after.w}" height="${a.after.h}">
      <span class="ms-tag ms-l">Today</span><span class="ms-tag ms-r">New</span>
      <div class="ms-handle"><button type="button" role="slider" aria-label="Compare today and the new site" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">${ICON.drag}</button></div>
    </div><p class="ms-compare-note">Drag to compare, on a phone screen</p></div>` : '<div></div>';

  const review = `<main id="review" tabindex="-1" hidden aria-label="Website review">
  <div class="ms-wrap">
    <div class="rv-head">
      <h1>What we changed on ${esc(poss(c.name))} website, and why</h1>
      <p class="ms-lede">On ${esc(c.date)} we looked at ${esc(c.domain)} the way a ${esc(c.review.visitor || 'potential client')} would, on a phone and on a computer. Below is each problem we found, the evidence, and how the new site fixes it. Tap a problem to see the fix, then jump straight to it on the new site.</p>
      <div class="ms-scores">
        <div class="ms-score ms-before"><b>${esc(c.review.scoreBefore)}/100</b><span>${esc(c.domain)} today, on our conversion audit</span></div>
        ${c.review.scoreAfter ? `<div class="ms-score ms-after"><b>${esc(c.review.scoreAfter)}/100</b><span>this new site, same audit</span></div>` : ''}
      </div>
    </div>
    <div class="ms-compare-wrap">${compare}<div><h2>What we found, and how the new site fixes it</h2><div class="ms-issues">${issueHtml}</div></div></div>
    ${premium ? premiumQuote(c) : `<div class="rv-offer">
      <div><h2>Make this your website</h2>
        <p style="margin-top:.8rem">Everything on the New website tab is built and working. We finish it with your final content and photos, connect your domain and email, and go live in ${esc(pkg.buildDays)}.</p>
        <p>Reply to the email this came with, or write to <a href="mailto:${PRICING.company.email}">${PRICING.company.email}</a>, and we will book a 20-minute call.</p>
        <div><a class="ms-btn" href="mailto:${PRICING.company.email}?subject=${encodeURIComponent(c.name + ': new website')}">${ICON.mail}Email MiraiStack</a></div>
      </div>
      <table><tbody>
        <tr><td>${esc(pkg.name)} website package<br><small>${esc(pkg.features.slice(0, 5).join(', '))}</small></td><td>${money(pkg.price)}</td></tr>
        ${addOns.map(x => `<tr><td>${esc(x.name)}</td><td>${money(x.price)}</td></tr>`).join('')}
        <tr><td>Hosting, ${esc(hostingPlan.name)} plan<br><small>SSL, daily backups, ${esc(String(hostingPlan.mailboxes))} mailboxes</small></td><td>${money(hostingPlan.price)}/mo</td></tr>
        ${deal ? `<tr><td>${dealLabel}, ${deal.value}% off the website package</td><td>-${money(discount)}</td></tr>` : ''}
        <tr class="ms-total"><td>Once-off build</td><td>${money(total)}</td></tr>
      </tbody></table>
    </div>`}
    <div class="ms-foot"><img src="assets/miraistack.png" alt="MiraiStack" width="160" height="44"><span>Prepared by MiraiStack, ${PRICING.company.web}. Prices in ZAR. This preview is a concept, not ${esc(poss(c.name))} official website.</span></div>
  </div></main>`;

  const ld = { '@context': 'https://schema.org', '@type': c.schemaType || 'LocalBusiness', name: c.name, telephone: ct.phone, email: ct.email, address: ct.address, url: 'https://' + c.domain };

  if (w) return renderWorld(c, a, w, { vars, review, ld, issues, tel, wa, ct, logoH });
  return `<!doctype html>
<html lang="en-ZA" data-family="${esc(c.family)}" style="${vars}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.seo?.title || c.name)}</title>
<meta name="description" content="${esc(c.seo?.description || c.hero.lede)}">
<meta name="robots" content="noindex, nofollow">
<meta property="og:title" content="${esc(c.name)}: new website concept by MiraiStack">
<meta property="og:description" content="${esc(c.seo?.description || c.hero.lede)}">
<meta name="theme-color" content="${palette(c.brand.primary)['--brand-panel']}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${f.css}&display=swap">
<link rel="stylesheet" href="site.css">
<link rel="stylesheet" href="shell.css">
${a.hero ? `<link rel="preload" as="image" href="${a.hero.file}">` : ''}
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body>
<a class="ms-skip" href="#main">Skip to content</a>
<div class="ms-concept"><div class="ms-wrap">
  <p><strong>Concept preview by MiraiStack</strong><span class="ms-long"> for ${esc(c.name)}. Not the official website: the live site is ${esc(c.domain)}.</span><span class="ms-short">, not the official ${esc(c.domain)} site.</span></p>
  <div class="ms-tabs" role="tablist" aria-label="Preview sections">
    <button type="button" role="tab" data-tab="site" aria-selected="true">New website</button>
    <button type="button" role="tab" data-tab="review" aria-selected="false">Website review<span class="ms-count">${issues.length}</span></button>
  </div>
</div></div>

<div id="site" tabindex="-1">
<header class="top"><div class="wrap">
  <a class="brandmark${c.brand.logoOnDark ? ' on-dark' : ''}" href="#main" data-fix="logo brand"${a.logo ? ` style="--logo-h:${logoH}px"` : ''}>${logo}</a>
  <nav class="nav" aria-label="Main">${nav.map(([h, l]) => `<a href="${h}">${esc(l)}</a>`).join('')}</nav>
  ${tel ? `<a class="btn btn-primary" href="${tel}" data-fix="call phone">${ICON.phone}<span class="btn-label">${esc(ct.phone)}</span></a>` : ''}
</div></header>

<main id="main">
${wide ? `<section class="hero wide" data-fix="mobile speed">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <div><span class="rule" aria-hidden="true"></span>
      <h1 class="reveal" style="--i:0" data-fix="headline value-prop title">${esc(c.hero.headline)}</h1></div>
      <div class="aside">
      <p class="lede reveal" style="--i:1">${esc(c.hero.lede)}</p>
      <div class="actions reveal" style="--i:2">
        ${c.cta?.primaryHref ? `<a class="btn btn-primary" href="${esc(c.cta.primaryHref)}">${ICON.form}${esc(primaryCta)}</a>` : tel ? `<a class="btn btn-primary" href="${tel}" data-fix="call phone">${ICON.phone}${esc(primaryCta)}</a>` : ''}
        ${wa ? `<a class="btn btn-wa" href="${wa}" data-fix="whatsapp">${ICON.wa}WhatsApp us</a>` : c.cta?.primaryHref && tel ? `<a class="btn btn-ghost" href="${tel}" data-fix="call phone">${ICON.phone}${esc(c.cta?.secondary || 'Call us')}</a>` : a.hero ? `<a class="btn btn-ghost" href="#enquire">${ICON.form}${esc(c.cta?.secondary || 'Send an enquiry')}</a>` : ''}
      </div>
      ${facts ? `<ul class="facts reveal" style="--i:3">${facts}</ul>` : ''}
      </div>
    </div>
    <figure class="hero-media reveal" style="--i:4;margin:0;--ar:${a.hero.w} / ${a.hero.h}"><img src="${a.hero.file}" width="${a.hero.w}" height="${a.hero.h}" alt="${esc(c.hero.imageAlt || c.name)}" fetchpriority="high"${c.hero.focus ? ` style="object-position:${esc(c.hero.focus)}"` : ''}></figure>
  </div>
</section>` : `<section class="hero" data-fix="mobile speed">
  <div class="wrap hero-grid">
    <div>
      <span class="rule" aria-hidden="true"></span>
      <h1 class="reveal" style="--i:0" data-fix="headline value-prop title">${esc(c.hero.headline)}</h1>
      <p class="lede reveal" style="--i:1">${esc(c.hero.lede)}</p>
      <div class="actions reveal" style="--i:2">
        ${c.cta?.primaryHref ? `<a class="btn btn-primary" href="${esc(c.cta.primaryHref)}">${ICON.form}${esc(primaryCta)}</a>` : tel ? `<a class="btn btn-primary" href="${tel}" data-fix="call phone">${ICON.phone}${esc(primaryCta)}</a>` : ''}
        ${wa ? `<a class="btn btn-wa" href="${wa}" data-fix="whatsapp">${ICON.wa}WhatsApp us</a>` : c.cta?.primaryHref && tel ? `<a class="btn btn-ghost" href="${tel}" data-fix="call phone">${ICON.phone}${esc(c.cta?.secondary || 'Call us')}</a>` : a.hero ? `<a class="btn btn-ghost" href="#enquire">${ICON.form}${esc(c.cta?.secondary || 'Send an enquiry')}</a>` : ''}
      </div>
      ${facts ? `<ul class="facts reveal" style="--i:3">${facts}</ul>` : ''}
    </div>
    ${a.hero ? heroMedia : `<div class="reveal" style="--i:3">${form}</div>`}
  </div>
</section>`}
${services}
${extra}
${about}
${quotes}
${a.hero ? `<section class="band alt"><div class="wrap split"><div><h2>${esc(c.cta?.formTitle || 'Send an enquiry')}</h2><p class="lede" style="margin-top:1rem">${esc(c.cta?.formLead || 'Tell us what you need and we will get back to you.')}</p></div>${form}</div></section>` : ''}
${visit}
<section class="cta-band"><div class="wrap"><h2>${esc(c.closing?.heading || 'Ready when you are')}</h2>${c.closing?.text ? `<p style="margin-top:1rem;opacity:.9">${esc(c.closing.text)}</p>` : ''}
  <div class="actions">${tel ? `<a class="btn btn-primary" href="${tel}">${ICON.phone}Call ${esc(ct.phone)}</a>` : ''}${ct.email ? `<a class="btn btn-ghost" href="mailto:${esc(ct.email)}">${ICON.mail}Email us</a>` : ''}</div></div></section>
</main>
<footer class="site-foot"><div class="wrap"><span>${esc(c.name)}${ct.address ? `, ${esc(ct.address)}` : ''}</span><span>Concept website by MiraiStack</span></div></footer>
<nav class="dock" aria-label="Quick actions" data-fix="mobile">
  ${tel ? `<a href="${tel}">${ICON.phone}Call</a>` : ''}
  ${wa ? `<a href="${wa}">${ICON.wa}WhatsApp</a>` : ct.email ? `<a href="mailto:${esc(ct.email)}">${ICON.mail}Email</a>` : ''}
  <a href="#enquire">${ICON.form}${esc(c.cta?.dock || 'Enquire')}</a>
</nav>
</div>
${review}
<script src="site.js" defer></script>
</body>
</html>`;
}

// ---------- client worlds ---------------------------------------------------
// A world is a bespoke design for one client, in sites/worlds/<slug>/:
//   site.html  everything inside #site (header, page, footer, dock); placeholders below
//   world.css  its own stylesheet (fonts, palette, layout, motion)
//   head.html  optional extra <head> lines (font links, preloads)
//   world.js   optional motion/interaction for that world
//   world.json optional { images: [{ name, src, width?, crop? }] } staged to assets/<name>.webp
// The shell keeps everything MiraiStack owns: concept bar, review tab, noindex, preview forms.
function loadWorld(slug) {
  const d = path.join(ROOT, 'sites', 'worlds', slug);
  if (!fs.existsSync(path.join(d, 'site.html'))) return null;
  const rd = f => fs.existsSync(path.join(d, f)) ? fs.readFileSync(path.join(d, f), 'utf8') : '';
  const meta = rd('world.json') ? JSON.parse(rd('world.json')) : {};
  return { html: rd('site.html'), css: rd('world.css'), js: rd('world.js'), head: rd('head.html'), images: meta.images || [], videos: meta.videos || [], kit: !!meta.kit, grade: meta.grade };
}

function renderWorld(c, a, w, x) {
  const ct = c.contact || {};
  const fill = s => s
    .replace(/\{\{tel\}\}/g, x.tel || '#enquire')
    .replace(/\{\{wa\}\}/g, x.wa || '#enquire')
    .replace(/\{\{phone\}\}/g, esc(ct.phone || ''))
    .replace(/\{\{whatsapp\}\}/g, esc(ct.whatsapp || ''))
    .replace(/\{\{email\}\}/g, esc(ct.email || ''))
    .replace(/\{\{address\}\}/g, esc(ct.address || ''))
    .replace(/\{\{name\}\}/g, esc(c.name))
    .replace(/\{\{logo\}\}/g, a.logo ? `<img src="${a.logo.file}" width="${a.logo.w}" height="${a.logo.h}" alt="${esc(c.name)}">` : `<span class="wordmark">${esc(c.brand.wordmark || c.name)}</span>`)
    .replace(/\{\{logoSrc\}\}/g, a.logo ? a.logo.file : '')
    .replace(/\{\{asset:([\w-]+)\}\}/g, (m, n) => a[n] ? a[n].file : `assets/${n}.webp`)
    .replace(/\{\{size:([\w-]+)\}\}/g, (m, n) => a[n] ? `width="${a[n].w}" height="${a[n].h}"` : '')
    .replace(/\{\{pic:([\w-]+)((?:\s[^}]*)?)\}\}/g, (m, n, attrs) => picture(a, n, attrs || ''))
    .replace(/\{\{video:([\w-]+)((?:\s[^}]*)?)\}\}/g, (m, n, attrs) => videoHtml(a, n, attrs || '', esc))
    .replace(/\{\{credits\}\}/g, () => credits(c, w))
    .replace(/\{\{formmsg\}\}/g, `<p class="form-msg" role="status" tabindex="-1" hidden>Preview only: nothing was sent. On the live site this goes straight to ${esc(poss(c.name))} inbox.</p>`);
  return `<!doctype html>
<html lang="en-ZA" style="${x.vars}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(c.seo?.title || c.name)}</title>
<meta name="description" content="${esc(c.seo?.description || c.hero.lede)}">
<meta name="robots" content="noindex, nofollow">
<meta property="og:title" content="${esc(c.name)}: new website concept by MiraiStack">
<meta property="og:description" content="${esc(c.seo?.description || c.hero.lede)}">
${fill(w.head)}
<link rel="stylesheet" href="shell.css">
${w.kit ? '<link rel="stylesheet" href="kit.css">\n' : ''}<link rel="stylesheet" href="world.css">
<script type="application/ld+json">${JSON.stringify(x.ld)}</script>
</head>
<body>
<a class="ms-skip" href="#main">Skip to content</a>
<div class="ms-concept"><div class="ms-wrap">
  <p><strong>Concept preview by MiraiStack</strong><span class="ms-long"> for ${esc(c.name)}. Not the official website: the live site is ${esc(c.domain)}.</span><span class="ms-short">, not the official ${esc(c.domain)} site.</span></p>
  <div class="ms-tabs" role="tablist" aria-label="Preview sections">
    <button type="button" role="tab" data-tab="site" aria-selected="true">New website</button>
    <button type="button" role="tab" data-tab="review" aria-selected="false">Website review<span class="ms-count">${x.issues.length}</span></button>
  </div>
</div></div>
<div id="site" tabindex="-1">
${fill(w.html)}
</div>
${x.review}
<script src="site.js" defer></script>
${w.kit && c.offer.premium ? '<script src="quote.js" defer></script>\n' : ''}${w.kit ? '<script src="kit.js" defer></script>\n<script src="motion.js" defer></script>\n' : ''}${w.js ? '<script src="world.js" defer></script>' : ''}
</body>
</html>`;
}

async function build(packFile) {
  const c = JSON.parse(fs.readFileSync(packFile, 'utf8'));
  const out = path.join(DIST, c.slug); const adir = path.join(out, 'assets');
  if (loadWorld(c.slug)?.kit && fs.existsSync(adir)) fs.rmSync(adir, { recursive: true, force: true });   // kit sites: no stale files
  fs.mkdirSync(adir, { recursive: true });
  const a = { gallery: [] };
  if (c.brand.logo) { try { a.logo = await stageLogo(c.brand.logo, adir, c.brand.logoCrop); } catch (e) { console.warn(`  ! ${c.slug}: logo failed (${e.message}), using wordmark`); } }
  if (c.hero.image) { try { a.hero = await stageImage(c.hero.image, adir, 'hero', 1400, c.hero.crop); } catch (e) { console.warn(`  ! ${c.slug}: hero image failed (${e.message})`); } }
  if (c.extra?.type === 'gallery') {
    for (const [i, g] of c.extra.items.entries()) { try { a.gallery.push({ ...(await stageImage(g.src, adir, 'g' + i, 900, g.crop)), alt: g.alt }); } catch (e) { console.warn(`  ! ${c.slug}: gallery ${i} failed`); } }
  }
  const shots = path.join(ROOT, 'output', c.researchSlug || c.slug, 'screenshots');
  if (fs.existsSync(path.join(shots, 'mobile-fold.png'))) a.before = await stageImage(path.join(shots, 'mobile-fold.png'), adir, 'before', 780);
  if (fs.existsSync(path.join(out, 'after-src.png'))) a.after = await stageImage(path.join(out, 'after-src.png'), adir, 'after', 780);
  await sharp(MS_LOGO).resize({ height: 88 }).png().toFile(path.join(adir, 'miraistack.png'));
  fs.copyFileSync(path.join(__dirname, 'site.css'), path.join(out, 'site.css'));
  fs.copyFileSync(path.join(__dirname, 'site.js'), path.join(out, 'site.js'));
    const w = loadWorld(c.slug);
  if (w) {
    for (const img of (w.images || [])) {
      try { a[img.name] = w.kit ? await stageSet(img, adir, w.grade) : await stageImage(img.src, adir, img.name, img.width || 1600, img.crop); }
      catch (e) { console.warn(`  ! ${c.slug}: world image ${img.name} failed (${e.message})`); }
    }
    for (const v of (w.videos || [])) {
      if (!w.kit) { console.warn(`  ! ${c.slug}: videos need "kit": true`); break; }
      try { a[v.name] = await stageVideo(v, adir, w.grade, stageSet); console.log(`  video ${v.name}: desktop ${Math.round(a[v.name].bytes.desk / 1024)} KB, phone ${Math.round(a[v.name].bytes.mob / 1024)} KB`); }
      catch (e) { console.warn(`  ! ${c.slug}: video ${v.name} failed (${e.message})`); }
    }
    if (w.kit) {
      for (const f of ['kit.css', 'kit.js', 'motion.js']) fs.copyFileSync(path.join(__dirname, 'kit', f), path.join(out, f));
      if (c.offer.premium) fs.copyFileSync(path.join(__dirname, 'quote.js'), path.join(out, 'quote.js'));
      const mood = [...w.images, ...w.videos].filter(i => i.mood);
      fs.writeFileSync(path.join(out, 'assets', 'CREDITS.txt'), mood.length ? mood.map(i => `${i.name}: ${i.credit?.what} by ${i.credit?.by}, ${i.credit?.licence} (${i.credit?.licenceUrl || ''}), source ${i.credit?.page}. Used for mood only; not ${c.name}'s premises, staff or work.`).join('\n') + '\n' : `All photos are from ${c.domain}.\n`);
    }
    fs.copyFileSync(path.join(__dirname, 'shell.css'), path.join(out, 'shell.css'));
    fs.writeFileSync(path.join(out, 'world.css'), w.css);
    if (w.js) fs.writeFileSync(path.join(out, 'world.js'), w.js);
  } else fs.copyFileSync(path.join(__dirname, 'shell.css'), path.join(out, 'shell.css'));
  fs.writeFileSync(path.join(out, 'index.html'), render(c, a, w));
  fs.writeFileSync(path.join(out, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  fs.writeFileSync(path.join(out, 'vercel.json'), JSON.stringify({ headers: [{ source: '/(.*)', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }] }, null, 2));
  const kb = Math.round(fs.readdirSync(adir).reduce((s, f) => s + fs.statSync(path.join(adir, f)).size, 0) / 1024);
  console.log(`built ${c.slug}  (${a.logo ? 'logo' : 'wordmark'}, ${a.hero ? 'photo hero' : 'form hero'}, before ${a.before ? 'yes' : 'no'}, after ${a.after ? 'yes' : 'no'}, assets ${kb} KB)`);
}

if (require.main === module) {
  (async () => {
    const t = process.argv[2];
    const files = fs.statSync(t).isDirectory() ? fs.readdirSync(t).filter(f => f.endsWith('.json')).map(f => path.join(t, f)) : [t];
    for (const f of files) await build(f);
  })().catch(e => { console.error(e); process.exit(1); });
}
module.exports = { build, palette, premiumOffer, leadIdOf };
