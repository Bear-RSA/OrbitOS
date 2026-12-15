'use strict';
/**
 * Premium ban-list lint (sites/PREMIUM-WORKFLOW.md section 7), run on a built site.
 *   node src/site/kit/lint.js <slug> [slug ...]
 * Reads sites-dist/<slug>/index.html (only the #site part a visitor reads), world.css and world.json.
 * FAIL lines break the build gate; WARN lines need a human look.
 */
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');

const BANNED_FONTS = ['Inter', 'Roboto', 'Poppins', 'Montserrat', 'Open Sans', 'Lato', 'Space Grotesk', 'DM Sans', 'Outfit', 'Plus Jakarta',
  'IBM Plex', 'Fraunces', 'Playfair', 'Cormorant', 'Lora', 'Newsreader', 'Syne', 'Instrument'];
const HYPE = /\b(unlock|unleash|elevate|seamless(ly)?|world-class|cutting-edge|state-of-the-art|revolutionary|next-level|game-chang\w*|nestled|journey|bespoke|curated|indulge|discover the|experience the)\b/i;

function siteText(html) {
  const m = html.match(/<div id="site"[^>]*>([\s\S]*?)<\/div>\s*<\w+[^>]+id="review"/) || html.match(/<div id="site"[^>]*>([\s\S]*)$/);
  return m ? m[1] : html;
}
const visible = h => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ');

let failed = 0;
for (const slug of process.argv.slice(2)) {
  const dist = path.join(ROOT, 'sites-dist', slug), wdir = path.join(ROOT, 'sites', 'worlds', slug);
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const css = fs.existsSync(path.join(wdir, 'world.css')) ? fs.readFileSync(path.join(wdir, 'world.css'), 'utf8') : '';
  const head = fs.existsSync(path.join(wdir, 'head.html')) ? fs.readFileSync(path.join(wdir, 'head.html'), 'utf8') : '';
  const meta = fs.existsSync(path.join(wdir, 'world.json')) ? JSON.parse(fs.readFileSync(path.join(wdir, 'world.json'), 'utf8')) : {};
  const c = JSON.parse(fs.readFileSync(path.join(ROOT, 'sites', slug + '.json'), 'utf8'));
  const site = siteText(html), text = visible(site);
  const out = [];
  const fail = (why, ex) => out.push(['FAIL', why, ex]), warn = (why, ex) => out.push(['WARN', why, ex]);

  // type and chrome
  for (const f of BANNED_FONTS) if (new RegExp(`(family=|font-family:[^;]*['"\\s,])${f.replace(' ', '[+ ]')}\\b`, 'i').test(head + css)) fail('banned font', f);
  if (/→/.test(text)) fail('arrow in copy', '→');
  if (/\s·\s/.test(text)) fail('middle-dot meta string', text.match(/.{0,30}\s·\s.{0,30}/)[0]);
  if (/—/.test(text)) fail('em dash in copy', text.match(/.{0,30}—.{0,30}/)[0]);
  const bang = text.match(/[a-z]{2,}!(\s|$)/i); if (bang) fail('exclamation mark', text.slice(Math.max(0, bang.index - 30), bang.index + 3));
  if (/learn more/i.test(text)) fail('"Learn more"', 'Learn more');
  const hype = text.match(HYPE); if (hype) fail('hype word', hype[0]);
  if (/background-clip:\s*text/i.test(css)) fail('gradient text', 'background-clip: text');
  for (const rule of css.match(/[^{}]+\{[^}]*\}/g) || []) {
    if (/text-transform:\s*uppercase/.test(rule) && /letter-spacing:\s*(0?\.(1[0-9]|[2-9])|[1-9])\d*em/.test(rule)) warn('tracked caps label (eyebrow?)', rule.split('{')[0].trim().slice(0, 60));
  }
  if (/backdrop-filter/.test(css)) warn('glass effect: is it doing a job?', 'backdrop-filter');
  if (/[\u{1F300}-\u{1FAFF}]/u.test(text)) fail('emoji in copy', '');

  // motion tells
  if (/\binfinite\b/.test(css)) fail('infinite animation (ambient loop / Ken Burns)', css.match(/.{0,40}\binfinite\b/)[0].trim());
  if (/\bease-in\b(?!-)/.test(css) || /cubic-bezier\(\s*0?\.[4-9]\d*\s*,\s*0\s*,\s*1\s*,\s*1\s*\)/.test(css)) fail('ease-in on UI', 'ease-in');
  const durs = new Set((css.match(/(?<![\w.-])\d*\.?\d+m?s\b/g) || []));
  if ((css.match(/transition|animation/g) || []).length > 6 && durs.size < 2) warn('one duration for everything', [...durs].join(','));
  if (/typewriter|count-?up|marquee/i.test(css + site)) fail('typewriter / count-up / marquee', '');

  // images: size attributes (CLS), alt, mood honesty
  for (const img of site.match(/<img\b[^>]*>/g) || []) {
    if (!/\bwidth="\d+"/.test(img) || !/\bheight="\d+"/.test(img)) fail('img without width/height (CLS)', img.slice(0, 80));
    if (!/\balt="/.test(img)) fail('img without alt', img.slice(0, 80));
  }
  const mood = (meta.images || []).filter(i => i.mood);
  for (const i of mood) {
    if (!i.credit || !i.credit.licence || !i.credit.page) fail('mood image without source/licence', i.name);
    // first distinctive word of the name (skips "Dr", "The", "A."), matched as a whole word
    const nm = (c.name.split(/[\s.&]+/).find(t => t.length > 3 && !/^(the|and)$/i.test(t)) || c.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (i.alt && new RegExp(`\\b${nm}\\b`, 'i').test(i.alt)) fail('mood image alt claims the client', `${i.name}: ${i.alt}`);
  }
  if (mood.length && !/class="k-credits"/.test(site)) fail('mood images but no credits line', '');
  // background loop videos: credited, within budget, pausable, poster present
  for (const v of meta.videos || []) {
    if (v.mood && (!v.credit || !v.credit.licence || !v.credit.page)) fail('mood video without source/licence', v.name);
    if (v.mood && v.alt) {
      const nm = (c.name.split(/[\s.&]+/).find(t => t.length > 3 && !/^(the|and)$/i.test(t)) || c.name).replace(/[.*+?^${}()|[\]\\]/g, '\\  const hero = (meta.images || []).find(i => i.priority);');
      if (new RegExp(`\\b${nm}\\b`, 'i').test(v.alt)) fail('mood video alt claims the client', `${v.name}: ${v.alt}`);
    }
    if (!new RegExp(`data-src="assets/${v.name}\\.(webm|mp4)`).test(site)) fail('video in world.json but not on the page', v.name);
    const kb = f => fs.existsSync(path.join(dist, 'assets', f)) ? fs.statSync(path.join(dist, 'assets', f)).size / 1024 : NaN;
    const desk = Math.max(kb(v.name + '.mp4'), kb(v.name + '.webm')), mob = Math.max(kb(v.name + '-m.mp4'), kb(v.name + '-m.webm'));
    if (!(desk <= 2560)) fail('desktop video over 2.5 MB', `${v.name}: ${Math.round(desk)} KB`);
    if (!(mob <= 1024)) fail('phone video over 1 MB', `${v.name}: ${Math.round(mob)} KB`);
    if (!fs.existsSync(path.join(dist, 'assets', v.name + '-poster-768.avif')) && !fs.existsSync(path.join(dist, 'assets', v.name + '-poster-640.avif'))) warn('video poster missing', v.name);
  }
  if ((meta.videos || []).some(v => v.mood) && !/class="k-credits"/.test(site)) fail('mood video but no credits line', '');
  const hero = (meta.images || []).find(i => i.priority);
  if (meta.kit && !hero && !(meta.videos || []).some(v => v.priority)) warn('no priority (LCP) image set', '');
  if (hero) {
    const f = path.join(dist, 'assets', `${hero.name}-768.avif`);
    if (fs.existsSync(f) && fs.statSync(f).size > 180 * 1024) fail('hero over 180 KB on mobile', `${Math.round(fs.statSync(f).size / 1024)} KB`);
  }

  // conversion: call, WhatsApp and the form exist
  if (!/href="tel:/.test(site)) fail('no tap-to-call link', '');
  if (c.contact?.whatsapp && !/href="https:\/\/wa\.me\//.test(site)) fail('no WhatsApp link', '');
  if (!/<form[^>]+data-preview/.test(site)) fail('no booking/enquiry form', '');

  const f = out.filter(o => o[0] === 'FAIL').length;
  console.log(`${f ? '!!' : 'ok'} ${slug}  (${f} fail, ${out.length - f} warn)`);
  for (const [lvl, why, ex] of out) console.log(`   ${lvl} ${why}${ex ? `: ${ex}` : ''}`);
  if (f) failed++;
}
process.exitCode = failed ? 1 : 0;
