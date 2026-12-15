'use strict';
/**
 * Brand fidelity: the client's real logo and the client's real colours.
 *
 * A revamp mock-up has to look like THAT business, improved. Two failures made
 * the first run look machine-generated:
 *
 * 1. The logo was referenced by its URL on the prospect's own server. That
 *    breaks the moment the file is emailed, opened offline, or the host blocks
 *    hotlinking - and it could never load at all for a prospect whose hosting
 *    is suspended. So: download it.
 *
 * 2. The accent colour was chosen by ranking computed page colours by area and
 *    saturation, which promotes theme defaults over the actual brand. Marco's
 *    Italian was assigned Divi's default blue #0c71c3; Signature's candidates
 *    included #0000ee, the browser's default link colour. So: read the colour
 *    out of the LOGO, which is where a brand's colour actually lives, and
 *    blocklist the framework defaults.
 */

const fs = require('fs');
const path = require('path');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/**
 * Colours that belong to a page framework, not to a business.
 * Anything matching these is refused as an accent no matter how prominent.
 */
const FRAMEWORK_DEFAULTS = new Set([
  '#0000ee', '#0000ff', '#551a8b', '#ee0000', // browser defaults (link/visited)
  '#116dff', '#3899ec', '#2b5672',             // Wix
  '#0c71c3', '#2ea3f2', '#7ebec5',             // Divi
  '#61ce70', '#6ec1e4', '#54595f', '#7a7a7a',  // Elementor defaults
  '#007bff', '#0d6efd', '#6c757d', '#0069d9',  // Bootstrap
  '#4e7dff', '#337ab7',                         // common theme blues
  '#1e73be', '#dd3333', '#81d742', '#8224e3',  // WordPress colour picker presets
  '#eeeeee', '#dddddd', '#cccccc',             // greys that are never a brand
]);

const hex2rgb = h => { const n = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16)); };
const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const relLum = ([r, g, b]) => { const c = [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const satOf = ([r, g, b]) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === 0 ? 0 : (mx - mn) / mx; };

const isFrameworkDefault = hex => FRAMEWORK_DEFAULTS.has(String(hex).toLowerCase());

/** Usable as a brand accent? Not neutral, not a framework default, not invisible. */
function isBrandCandidate(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return false;
  if (isFrameworkDefault(hex)) return false;
  const rgb = hex2rgb(hex);
  const l = relLum(rgb);
  const s = satOf(rgb);
  if (l > 0.88 || l < 0.03) return false;   // near-white / near-black
  if (s < 0.18) return false;                // grey
  return true;
}

/** Download the logo next to the mock-up so it cannot break. */
async function stageLogo(logoUrl, outDir, { log = () => {} } = {}) {
  if (!logoUrl) return null;
  const imgDir = path.join(outDir, 'images');
  fs.mkdirSync(imgDir, { recursive: true });

  // The crawler may hand back an inline SVG as a data: URI.
  if (logoUrl.startsWith('data:image/svg+xml')) {
    const svg = decodeURIComponent(logoUrl.replace(/^data:image\/svg\+xml[;,]?(utf8,)?/, ''));
    const out = path.join(imgDir, 'logo.svg');
    fs.writeFileSync(out, svg, 'utf8');
    log('  logo: inline SVG saved locally');
    return { file: out, rel: 'images/logo.svg', kind: 'svg' };
  }

  try {
    const res = await fetch(logoUrl, { headers: { 'User-Agent': UA, Referer: logoUrl }, redirect: 'follow' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = Buffer.from(await res.arrayBuffer());
    const ct = (res.headers.get('content-type') || '').toLowerCase();

    if (/svg/.test(ct) || /\.svg($|\?)/i.test(logoUrl)) {
      const out = path.join(imgDir, 'logo.svg');
      fs.writeFileSync(out, buf);
      log(`  logo: downloaded (${Math.round(buf.length / 1024)} KB SVG)`);
      return { file: out, rel: 'images/logo.svg', kind: 'svg' };
    }

    // Raster: normalise to PNG so transparency survives, and cap the height -
    // some sites ship a 2000px logo.
    let sharp;
    try { sharp = require('sharp'); } catch { sharp = null; }
    const out = path.join(imgDir, 'logo.png');
    if (sharp) {
      await sharp(buf).resize({ height: 160, withoutEnlargement: true }).png({ compressionLevel: 9 }).toFile(out);
    } else {
      fs.writeFileSync(out, buf);
    }
    log(`  logo: downloaded (${Math.round(fs.statSync(out).size / 1024)} KB)`);
    return { file: out, rel: 'images/logo.png', kind: 'png' };
  } catch (e) {
    // A suspended host cannot serve its own logo - that is a finding, not a crash.
    log(`  ! logo could not be downloaded (${e.message}) — falling back to a wordmark`);
    return null;
  }
}

const hueOf = ([r, g, b]) => {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return -1;
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
};

/**
 * Dominant brand colours inside the logo itself.
 *
 * Returns `{ colors, mono, multiHue }`. Two cases must be refused rather than
 * averaged:
 *
 *   mono     — a white or single-tone wordmark (very common: white logo on a
 *              dark header). It carries no colour BY DESIGN, and the right
 *              response is a monochrome scheme, not an invented accent.
 *   multiHue — a decorative multi-colour mark. Averaging a rainbow produces
 *              mud: one prospect's colourful stripe logo yielded #646103, a
 *              murky olive that appears nowhere in their branding.
 */
async function logoColours(file) {
  let sharp;
  try { sharp = require('sharp'); } catch { return { colors: [], mono: false, multiHue: false }; }
  try {
    const { data, info } = await sharp(file)
      .resize(64, 64, { fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const buckets = new Map();
    const hueHist = new Array(36).fill(0);   // 10-degree bins
    const ch = info.channels;
    let opaque = 0, coloured = 0;

    for (let i = 0; i < data.length; i += ch) {
      const a = ch === 4 ? data[i + 3] : 255;
      if (a < 200) continue;                       // transparent padding
      opaque++;
      const rgb = [data[i], data[i + 1], data[i + 2]];
      const l = relLum(rgb);
      const s = satOf(rgb);
      if (l > 0.9 || l < 0.05) continue;           // logo sits on white/black
      if (s < 0.2) continue;                       // greyscale mark
      coloured++;
      const h = hueOf(rgb);
      if (h >= 0) hueHist[Math.floor(h / 10) % 36]++;
      // Quantise to 5 bits per channel so shades of one colour group together.
      const key = rgb.map(v => v >> 3).join(',');
      const b = buckets.get(key) || { n: 0, r: 0, g: 0, bl: 0 };
      b.n++; b.r += rgb[0]; b.g += rgb[1]; b.bl += rgb[2];
      buckets.set(key, b);
    }

    // Almost no coloured pixels -> a white or single-tone wordmark.
    const mono = !opaque || coloured / opaque < 0.06;

    // Is there a dominant hue, or is this a decorative multi-colour mark?
    // Sum each hue bin with its neighbours to tolerate gradients.
    let best = 0;
    for (let i = 0; i < 36; i++) {
      const run = hueHist[(i + 35) % 36] + hueHist[i] + hueHist[(i + 1) % 36];
      if (run > best) best = run;
    }
    const multiHue = coloured > 0 && best / coloured < 0.45;

    const colors = (mono || multiHue) ? [] : [...buckets.values()]
      .sort((x, y) => y.n - x.n)
      .slice(0, 4)
      .map(b => ({ hex: rgb2hex(b.r / b.n, b.g / b.n, b.bl / b.n), weight: b.n, source: 'logo' }))
      .filter(c => isBrandCandidate(c.hex));

    return { colors, mono, multiHue };
  } catch {
    return { colors: [], mono: false, multiHue: false };
  }
}

/**
 * Resolve the brand a mock-up should use.
 *
 * Precedence, highest first:
 *   1. colours supplied by a content pack  (a human decided)
 *   2. colours read out of the logo        (the brand's own mark)
 *   3. page colours, framework defaults removed
 *   4. nothing - the caller falls back to a neutral scheme and should say so
 */
async function resolve(signals, outDir, { log = () => {}, contentBrand = null, suppliedLogo = null } = {}) {
  const raw = signals.brand || {};

  // A logo dropped into the asset folder outranks anything scraped: auto-
  // detection once selected a decorative stripe because its filename looked
  // like a logo, and no heuristic fixes that reliably.
  const staged = suppliedLogo || await stageLogo(raw.logoUrl, outDir, { log });

  let fromLogo = [];
  let logoInfo = { mono: false, multiHue: false };
  if (staged && /^(png|jpe?g|webp)$/i.test(staged.kind || '')) {
    logoInfo = await logoColours(staged.file);
    fromLogo = logoInfo.colors;
    if (logoInfo.mono) log('  brand: logo is a single-tone wordmark — keeping the scheme monochrome');
    if (logoInfo.multiHue) log('  brand: logo is multi-colour — not averaging it into an accent');
  }

  // Signals a human set on purpose: theme-color, named CSS custom properties,
  // the primary button's background, header background, link colour. These
  // outrank area-weighted page colours, and they are the only thing that works
  // when the logo is a white PNG on a dark header.
  const fromDeliberate = (raw.deliberate || [])
    .filter(c => isBrandCandidate(c.hex))
    .map(c => ({ ...c, source: 'deliberate:' + (c.why || '?'), weight: 1000 }));

  const fromPage = (raw.colors || [])
    .filter(c => isBrandCandidate(c.hex))
    .map(c => ({ ...c, source: 'page' }));

  const rejected = (raw.colors || [])
    .filter(c => isFrameworkDefault(c.hex))
    .map(c => c.hex);
  if (rejected.length) log(`  brand: ignored framework default${rejected.length > 1 ? 's' : ''} ${rejected.join(', ')}`);

  const supplied = (contentBrand && contentBrand.colors || []).map(c => ({ ...c, source: 'supplied' }));

  /**
   * Rank by CORROBORATION, not by source order.
   *
   * A hue that shows up as the button background AND the link colour AND in
   * the page styles is unambiguous brand evidence. A single averaged bucket
   * from a logo is weak — it produced a murky olive from a decorative rainbow
   * stripe while the site's real green sat in five separate signals.
   *
   * A content pack still wins outright: a human decided it.
   */
  const candidates = [...fromLogo, ...fromDeliberate, ...fromPage];
  const groups = [];
  for (const c of candidates) {
    const h = hueOf(hex2rgb(c.hex));
    const g = groups.find(x => Math.abs(x.hue - h) < 18 || Math.abs(x.hue - h) > 342);
    if (g) { g.support++; g.members.push(c); }
    else groups.push({ hue: h, support: 1, members: [c] });
  }
  for (const g of groups) {
    // Represent each hue group by its most saturated member.
    g.members.sort((a, b) => satOf(hex2rgb(b.hex)) - satOf(hex2rgb(a.hex)));
    g.pick = g.members[0];
    g.sources = new Set(g.members.map(m => String(m.source).split(':')[0]));
  }
  groups.sort((a, b) => b.sources.size - a.sources.size || b.support - a.support);

  const ranked = groups.map(g => ({ ...g.pick, support: g.support }));

  const seen = new Set();
  const colors = [...supplied, ...ranked].filter(c => {
    const k = c.hex.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });

  const top = colors[0];
  const origin = supplied.length ? 'content pack'
    : !top ? 'none — monochrome'
    : String(top.source).startsWith('deliberate') ? String(top.source).replace('deliberate:', '') + ` (×${top.support})`
    : top.source === 'logo' ? 'logo'
    : `page styles (×${top.support})`;
  log(`  brand: accent from ${origin}${colors.length ? ` (${colors[0].hex})` : ''}`);

  // Ink: the brand's own darkest NEUTRAL. It must not be a dark chroma — taking
  // the lowest-luminance colour outright once made a steakhouse's body text
  // dark orange (#9b6300) because that was simply the darkest hue present.
  const darks = [...(raw.deliberate || []), ...(raw.colors || [])]
    .map(c => c.hex)
    .filter(h => /^#[0-9a-f]{6}$/i.test(h))
    .filter(h => relLum(hex2rgb(h)) < 0.18 && satOf(hex2rgb(h)) < 0.35)
    .sort((a, b) => satOf(hex2rgb(a)) - satOf(hex2rgb(b)) || relLum(hex2rgb(a)) - relLum(hex2rgb(b)));

  return {
    colors,
    logo: staged,
    logoRel: staged ? staged.rel : '',
    logoMono: !!logoInfo.mono,
    logoMultiHue: !!logoInfo.multiHue,
    // True only when a real brand colour was established. When false the
    // mock-up must go monochrome rather than inventing an accent - injecting a
    // stock blue is exactly what makes a page look machine-generated.
    hasAccent: colors.length > 0,
    darkest: darks[0] || '',
    wordmark: (contentBrand && contentBrand.wordmark) || raw.wordmark || '',
    fonts: raw.fonts || [],
    origin,
    rejected,
  };
}

module.exports = { resolve, stageLogo, logoColours, isBrandCandidate, isFrameworkDefault, FRAMEWORK_DEFAULTS };
