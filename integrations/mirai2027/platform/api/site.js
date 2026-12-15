// Public concept website for a lead, generated from the sales desk.
// Renders only public-safe fields: the business details and copy typed into
// the generator, the buttons the team chose, and nothing from research notes,
// pains or call scripts.
// Design rules (hallmark floor): every colour and face through :root tokens,
// a 4px spacing scale, no eyebrows, status dots, marquees or gradient washes,
// content visible with scripting off, transform/opacity motion only, and a
// reduced-motion fallback.
import { readState } from './_store.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : d);
const digits = s => String(s || '').replace(/[^\d+]/g, '');
const intl = s => { const d = digits(s).replace(/^\+/, ''); return d.startsWith('0') ? '27' + d.slice(1) : d; };
const httpsUrl = u => { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

const FONTS = {
  editorial: { h: "'Fraunces', Georgia, serif", b: "'Instrument Sans', system-ui, sans-serif", q: 'family=Fraunces:opsz,wght@9..144,600&family=Instrument+Sans:wght@400;600', r: 12 },
  modern: { h: "'Bricolage Grotesque', system-ui, sans-serif", b: "'Instrument Sans', system-ui, sans-serif", q: 'family=Bricolage+Grotesque:opsz,wght@12..96,700&family=Instrument+Sans:wght@400;600', r: 16 },
  warm: { h: "'DM Serif Display', Georgia, serif", b: "'DM Sans', system-ui, sans-serif", q: 'family=DM+Serif+Display&family=DM+Sans:opsz,wght@9..40,400;9..40,600', r: 20 },
  bold: { h: "'Archivo', system-ui, sans-serif", b: "'Archivo', system-ui, sans-serif", q: 'family=Archivo:wdth,wght@62..125,400;62..125,600;62..125,800', r: 4 },
};

// Social platforms: a link is shown only when it is https and on the platform's own domain.
export const SOCIAL = {
  facebook: { n: 'Facebook', host: /(^|\.)facebook\.com$|(^|\.)fb\.com$/, p: 'M14 8h3V4h-3c-2.8 0-4 1.7-4 4.5V11H7v4h3v9h4v-9h3l1-4h-4V8.8c0-.5.3-.8 1-.8z' },
  instagram: { n: 'Instagram', host: /(^|\.)instagram\.com$/, s: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>' },
  tiktok: { n: 'TikTok', host: /(^|\.)tiktok\.com$/, p: 'M16 3c.4 2.6 2 4.2 4.5 4.4v3.4c-1.6 0-3.1-.5-4.4-1.3v6.2A6 6 0 1 1 10 9.8v3.5a2.6 2.6 0 1 0 2.6 2.6V3z' },
  linkedin: { n: 'LinkedIn', host: /(^|\.)linkedin\.com$/, p: 'M4 9h3.6v11H4zM5.8 3.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM9.6 9H13v1.6c.5-.9 1.7-1.9 3.5-1.9 3.7 0 4.4 2.4 4.4 5.6V20h-3.6v-5c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V20H9.6z' },
  youtube: { n: 'YouTube', host: /(^|\.)youtube\.com$|(^|\.)youtu\.be$/, p: 'M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8zM10 15V9l5.2 3z' },
  x: { n: 'X', host: /(^|\.)x\.com$|(^|\.)twitter\.com$/, p: 'M17.8 3h3.2l-7 8 8.2 10h-6.4l-5-6.2L5 21H1.8l7.5-8.6L1.4 3h6.6l4.5 5.7zM16.7 19.2h1.8L7.4 4.7H5.5z' },
  google: { n: 'Google reviews', host: /(^|\.)google\.[a-z.]+$|(^|\.)g\.page$|(^|\.)goo\.gl$/, p: 'M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.9h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.4 3-7.4zM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22zM6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9zM12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.8 9.4 6 12 6z' },
};
const ICON = {
  call: '<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  whatsapp: '<path d="M12 3a9 9 0 0 0-7.8 13.4L3 21l4.7-1.2A9 9 0 1 0 12 3z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 1c-1.2-.5-2.3-1.6-2.8-2.8l1-1-1-2z"/>',
  email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 7 8.5-7"/>',
  directions: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  book: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  form: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  custom: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  chev: '<path d="m6 9 6 6 6-6"/>',
};
const svg = (k, cls = 'ic') => {
  const s = SOCIAL[k];
  if (s) return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${s.p ? `<path d="${s.p}" fill="currentColor"/>` : `<g fill="none" stroke="currentColor" stroke-width="1.8">${s.s}</g>`}</svg>`;
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k] || ''}</g></svg>`;
};

// Text colour on the accent: dark ink on light accents, paper on dark ones.
function onAccent(h) {
  const n = parseInt(h.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const L = .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  return L > .4 ? '#14181a' : '#fbfaf7';
}

// The buttons the team picked, in display order with the main one first.
export const ACTIONS = ['form', 'call', 'whatsapp', 'email', 'book', 'directions', 'custom'];
export function actionsFor(l) {
  const g = l.gen || {}, d = g.d || {};
  const phone = (String(d.phone ?? l.phone ?? '').split(/[;,/]| or /)[0] || '').trim();
  const waNum = intl(d.wa ?? l.wa ?? '');
  const email = (String(d.email ?? l.email ?? '').match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [''])[0];
  const addr = String(d.address ?? l.address ?? '').trim();
  const name = String(d.name || l.name);
  const maps = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(name + (addr ? ', ' + addr : ', Durban'));
  // Older sites saved before the button picker: the form, then WhatsApp or a call, then directions.
  const b = g.btn || { form: { on: true, label: g.cta || 'Get in touch' }, whatsapp: { on: !!waNum }, call: { on: !!digits(phone) }, email: { on: !!email }, directions: { on: true } };
  const main = g.main && b[g.main]?.on ? g.main : 'form';
  const out = [];
  for (const k of ACTIONS) {
    const x = b[k];
    if (!x || !x.on) continue;
    const label = String(x.label || '').trim();
    let a = null;
    if (k === 'form') a = { href: '#contact', label: label || 'Get in touch', goal: 'cta_click' };
    if (k === 'call') { const t = digits(x.v || phone); if (t.replace(/\D/g, '').length >= 9) a = { href: 'tel:' + t, label: label || 'Call us', detail: x.v || phone, goal: 'call_click' }; }
    if (k === 'whatsapp') { const w = intl(x.v || waNum); if (w.length >= 10) a = { href: 'https://wa.me/' + w + (x.msg ? '?text=' + encodeURIComponent(x.msg) : ''), label: label || 'WhatsApp us', detail: 'Message us', goal: 'whatsapp_click', ext: true }; }
    if (k === 'email') { const e = (String(x.v || email).match(/[\w.+-]+@[\w-]+\.[\w.-]+/) || [''])[0]; if (e) a = { href: 'mailto:' + e, label: label || 'Email us', detail: e, goal: 'email_click' }; }
    if (k === 'book') { const u = httpsUrl(x.v); a = { href: u || '#contact', label: label || 'Book now', detail: u ? 'Online booking' : 'Send a booking request', goal: 'book_click', ext: !!u }; }
    if (k === 'directions') a = { href: maps, label: label || 'Get directions', detail: 'Open in Google Maps', goal: 'directions_click', ext: true };
    if (k === 'custom') { const u = httpsUrl(x.v); if (u && label) a = { href: u, label, detail: new URL(u).hostname.replace(/^www\./, ''), goal: 'cta_click', ext: true }; }
    if (a) out.push({ k, ...a });
  }
  out.sort((p, q) => (q.k === main) - (p.k === main));
  const social = Object.entries(g.social || {}).map(([k, u]) => { const s = SOCIAL[k], h = httpsUrl(u); if (!s || !h) return null; try { return s.host.test(new URL(h).hostname) ? { k, n: s.n, href: h } : null; } catch { return null; } }).filter(Boolean);
  return { list: out, social, phone, email, addr, name, maps };
}

// Where a "Show me on the new site" button can jump to.
export const TARGETS = { hero: 'First screen', call: 'Call button', whatsapp: 'WhatsApp button', email: 'Email button', form: 'Enquiry form', book: 'Booking button', directions: 'Directions', services: 'Services', find: 'Find us and contact', social: 'Social media links', hours: 'Opening hours' };
const GUESS = [
  [/whats ?app/i, 'whatsapp', 'A WhatsApp button in the first screen and in the bar at the bottom of every phone screen.'],
  [/tap|call|phone number|click-to-call|clickable/i, 'call', 'A call button in the header, the first screen and the bar at the bottom of every phone screen.'],
  [/book|appointment|reserv/i, 'book', 'A booking button in the first screen, so a visitor can book without phoning first.'],
  [/form|enquir|quote|contact us/i, 'form', 'A short enquiry form on the page itself, each answer in its own field, that sends straight to your inbox once the site is live.'],
  [/e-?mail/i, 'email', 'A tap-to-email link with your address written out in full.'],
  [/map|address|directions|find you|location/i, 'find', 'Your address, a map and a directions button, all in one place.'],
  [/facebook|instagram|social|tiktok|linkedin/i, 'social', 'Links to your social media pages, with their names, in the contact section and the footer.'],
  [/hours|open(ing)? times/i, 'hours', 'Your opening hours next to the contact details.'],
  [/service|menu|price list|what you (do|sell)|offer/i, 'services', 'Every service on the page in plain words, so nobody has to guess what you do.'],
  [/mobile|phone screen|cellphone|not built for phones|zoom/i, 'hero', 'Built for phones first: what you do and the main button fit the first screen.'],
  [/slow|heavy|speed|loads?|weight|mb/i, 'hero', 'A light page that opens quickly on mobile data.'],
  [/first screen|headline|slogan|title|heading|h1/i, 'hero', 'A headline that says what you do and where, with the main button right under it.'],
];
export function guessFix(text) { const t = String(text || ''); const m = GUESS.find(([re]) => re.test(t)); return m ? { go: m[1], fix: m[2] } : { go: 'hero', fix: '' }; }
const host = s => String(s || '').trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[\/?#].*$/, '');
const rand = n => 'R' + Math.round(+n || 0).toLocaleString('en-US');

export function page(l, prop) {
  const g = l.gen || {};
  const f = FONTS[g.font] || FONTS.modern;
  const accent = hex(g.accent, '#1f5fd0');
  const { list: acts, social, phone, email, addr, name } = actionsFor(l);
  const hours = String(g.d?.hours || '').trim();
  const services = (Array.isArray(g.services) ? g.services : []).filter(s => s && s.t).slice(0, 6);
  const steps = (Array.isArray(g.steps) ? g.steps : []).filter(Boolean).slice(0, 3);
  const facts = (g.facts || []).filter(Boolean).slice(0, 3);
  const q = encodeURIComponent(name + (addr ? ', ' + addr : ', Durban'));
  const main = acts[0], second = acts[1];
  const formAct = acts.find(a => a.href === '#contact');
  const showForm = !!formAct;
  const ld = { '@context': 'https://schema.org', '@type': 'LocalBusiness', name, telephone: phone || undefined, email: email || undefined, address: addr || undefined, openingHours: hours || undefined, sameAs: social.length ? social.map(s => s.href) : undefined };
  const mOk = u => /^https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\//.test(u || '');
  const m = g.media && mOk(g.media.url) ? g.media : null;
  const poster = m && mOk(m.poster) ? m.poster : '';
  const R = f.r;
  const link = (a, cls) => `<a class="${cls}" href="${esc(a.href)}" data-fix="${a.k}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}>${a.k !== 'form' && a.k !== 'custom' ? svg(a.k) : ''}<span>${esc(a.label)}</span></a>`;
  const socialRow = cls => social.length ? `<ul class="${cls}" data-fix="social" aria-label="${esc(name)} on social media">${social.map(s => `<li><a href="${esc(s.href)}" target="_blank" rel="noopener" data-goal="social_click">${svg(s.k)}<span>${esc(s.n)}</span></a></li>`).join('')}</ul>` : '';
  const SHORT = { form: 'Enquire', call: 'Call', whatsapp: 'WhatsApp', email: 'Email', book: 'Book', directions: 'Directions' };
  const dock = acts.filter(a => a.k !== 'custom').slice(0, 3).map(a => ({ ...a, label: a.label.length > 9 ? SHORT[a.k] : a.label }));
  // Review tab: what we found on their site today, and how the new one fixes it.
  const domain = host(l.site);
  const issues = (Array.isArray(g.issues) && g.issues.length ? g.issues : String(l.pains || '').split(/\n+/).map(s => s.trim()).filter(Boolean).map(t => ({ t, ...guessFix(t) })))
    .filter(x => x && String(x.t || '').trim()).slice(0, 8);
  const score = Number.isFinite(+g.score) && g.score !== '' && g.score != null ? Math.round(+g.score) : (typeof l.score === 'number' ? l.score : null);
  const when = String(g.auditDate || '').trim();
  const has = k => (k === 'form' ? showForm : k === 'services' ? services.length > 0 : k === 'social' ? social.length > 0 : k === 'hours' ? !!hours : k === 'hero' || k === 'find' ? true : acts.some(a => a.k === k));
  const lines = prop && Array.isArray(prop.lines) && prop.lines.length ? prop.lines : [
    l.price ? { n: l.pkg ? String(l.pkg) + ' website' : 'New website', amt: l.price } : null,
    l.host ? { n: 'Hosting, SSL and backups', amt: l.host, mo: true } : null].filter(Boolean);
  const once = prop && +prop.once > 0 ? +prop.once : lines.filter(x => !x.mo).reduce((s, x) => s + (+x.amt || 0), 0);
  const shotOk = x => x && mOk(x.url) ? x.url : '';
  const before = shotOk(g.shots?.before), after = shotOk(g.shots?.after);
  const compare = before && after ? `<div class="cmpw"><div class="cmp" style="--split:50%"><img class="cb" src="${esc(before)}" alt="${domain ? esc(domain) : 'The current website'} today, on a phone" width="390" height="844" loading="lazy"><img class="ca" src="${esc(after)}" alt="The new ${esc(name)} website, on a phone" width="390" height="844" loading="lazy"><span class="tag tl">Today</span><span class="tag tr">New</span><span class="hdl" aria-hidden="true"></span><input type="range" min="0" max="100" value="50" aria-label="Compare today's website and the new one"></div><p class="cnote">Drag to compare, on a phone screen</p></div>` : '';
  const review = issues.length ? `<main id="review" tabindex="-1" hidden aria-label="Website review"><div class="wrap rvw">
<div class="rv-head"><h1>What we changed on ${esc(name)}'s website, and why</h1>
<p class="lede">${when ? 'On ' + esc(when) + ' we' : 'We'} looked at ${domain ? esc(domain) : 'your current website'} the way a new customer would, on a phone and on a computer. Below is each problem we found, what we saw, and how the new site fixes it. Tap a problem to see the fix, then jump straight to it on the new site.</p>
${score != null ? `<div class="scores"><div class="score"><b>${score}/100</b><span>${domain ? esc(domain) + ' today' : 'Your site today'}, on our conversion audit</span></div></div>` : ''}</div>
<div class="${compare ? 'rgrid' : ''}">${compare}<div><h2>What we found, and how the new site fixes it</h2>
<div class="issues">${issues.map((x, i) => { const go = has(x.go) ? x.go : 'hero', fix = String(x.fix || '').trim() || guessFix(x.t).fix; return `<div class="issue"><button class="iss" type="button" aria-expanded="${i ? 'false' : 'true'}" aria-controls="d-${i}"><span class="n">${i + 1}</span><strong>${esc(x.t)}</strong>${svg('chev', 'ic chev')}</button>
<div class="det" id="d-${i}"${i ? ' hidden' : ''}><div class="panes">
${x.pain ? `<div class="pane"><h3>Why it costs you</h3><p>${esc(x.pain)}</p></div>` : ''}
${x.found || x.ev ? `<div class="pane"><h3>What we found${domain ? ' on ' + esc(domain) : ''}</h3>${x.found ? `<p>${esc(x.found)}</p>` : ''}${x.ev ? `<code>${esc(x.ev)}</code>` : ''}</div>` : ''}
${fix ? `<div class="pane fix"><h3>Our fix</h3><p>${esc(fix)}</p><button class="btn pri sm" type="button" data-goto="${esc(go)}">Show me on the new site</button></div>` : `<div class="pane fix"><button class="btn pri sm" type="button" data-goto="${esc(go)}">Show me on the new site</button></div>`}
</div></div></div>`; }).join('')}</div></div></div>
${lines.length ? `<div class="price"><h2>What it costs</h2><table><tbody>${lines.map(x => `<tr><td>${esc(x.n)}</td><td>${esc(rand(x.amt))}${x.mo ? ' a month' : ''}</td></tr>`).join('')}${once ? `<tr class="tot"><td>Once-off build</td><td>${esc(rand(once))}</td></tr>` : ''}</tbody></table><p class="lede">A 50% deposit starts the work and the balance is due before the site goes live. Hosting is billed monthly and can be cancelled with 30 days' notice.</p></div>` : ''}
<p class="rfoot">Prepared by MiraiStack, www.miraistack.co.za. Prices in Rand. This preview is a concept, not ${esc(name)}'s official website.</p>
</div></main>` : '';
  return `<!DOCTYPE html><html lang="en-ZA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)}${main ? ' | ' + esc(main.label) : ''}</title>
<meta name="robots" content="noindex,nofollow"><meta name="description" content="${esc(String(g.intro || g.headline || name).slice(0, 158))}">
<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(g.headline || '')}"><meta name="theme-color" content="${accent}">
<script>document.documentElement.classList.add('js')</script>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${f.q}&display=swap" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
/* Hallmark · concept site for a local business · genre: editorial · job: enquire · hero: full-bleed media under a scrim, copy left on the margin · nav: wordmark and one action · footer: three columns and the concept notice · surface: tinted paper */
/* Hallmark · dismissed 42 · a local business page is navigated by its three sections and one action; the wordmark is the business name */
/* Hallmark · pre-emit critique: P4 H4 E4 S3 R4 V4 · weakest: S, the signature is the business's own hero picture, which the team chooses per site */
:root{--accent:${accent};--on-accent:${onAccent(accent)};--ink:#14181a;--ink-2:#3d4547;--paper:#f6f4ef;--paper-2:#eeebe3;--card:#fbfaf7;--on-dark:#f3f1ec;--on-dark-2:#c9cdcc;--line:#d9d5cb;--line-dark:#3a4244;--scrim:#0c1113;--shadow:#14181a26;
--fh:${f.h};--fb:${f.b};--r:${R}px;--r-btn:${Math.min(R * 3, 999)}px;--wrap:1160px;--gap:40px;--ease:cubic-bezier(.2,.7,.2,1)}
*{box-sizing:border-box}html,body{overflow-x:clip}html{scroll-behavior:smooth;scrollbar-color:var(--ink-2) var(--paper)}
body{margin:0;font:400 17px/1.6 var(--fb);color:var(--ink);background:var(--paper);caret-color:var(--accent);-webkit-font-smoothing:antialiased}
::selection{background:var(--accent);color:var(--on-accent)}
h1,h2,h3{font-family:var(--fh);font-weight:700;line-height:1.04;margin:0;letter-spacing:-.015em;text-wrap:balance;overflow-wrap:break-word;min-width:0}p{text-wrap:pretty}a{color:inherit}
.wrap{width:min(var(--wrap),100% - 40px);margin-inline:auto}
.ic{width:20px;height:20px;flex:none}
.notice{background:var(--ink);color:var(--on-dark-2);font:400 14px/1.4 var(--fb);padding:8px 0}.notice b{color:var(--on-dark);font-weight:600}
.nbar{display:flex;align-items:center;justify-content:space-between;gap:12px 24px;flex-wrap:wrap}.nbar p{margin:0}.nshort{display:none}
.tabs{display:flex;gap:4px;padding:4px;border:1px solid var(--line-dark);border-radius:var(--r-btn)}
.tabs button{display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:0 16px;border:0;border-radius:var(--r-btn);background:transparent;color:var(--on-dark-2);font:600 14px/1 var(--fb);cursor:pointer;transition:background-color .2s,color .2s}
.tabs button:hover{color:var(--on-dark)}.tabs button[aria-selected=true]{background:var(--on-dark);color:var(--ink)}.tabs button:active{transform:scale(.97)}
.cnt{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 8px;border-radius:11px;background:var(--accent);color:var(--on-accent);font-size:12px}
#site:focus,#review:focus{outline:none}
.hl{outline:3px solid var(--accent);outline-offset:6px;animation:hl 1.2s var(--ease) 2}
@keyframes hl{50%{outline-offset:14px;outline-color:transparent}}
.rvw{padding:clamp(48px,8vw,96px) 0 112px}
.rv-head h1{font-size:clamp(36px,5.6vw,72px);max-width:20ch}
.rvw>h2,.price h2{font-variant-numeric:tabular-nums;font-size:clamp(28px,3.4vw,40px);margin:64px 0 24px}
.scores{display:flex;flex-wrap:wrap;gap:16px;margin-top:32px}
.score{display:grid;gap:4px;padding:20px 24px;border:1px solid var(--line);border-radius:var(--r);background:var(--card);min-width:240px}.score b{font:700 44px/1 var(--fh);color:var(--accent)}.score span{color:var(--ink-2);font-size:15px}
.issues{display:grid;gap:12px}
.rgrid{display:grid;grid-template-columns:minmax(0,340px) minmax(0,1fr);gap:56px;align-items:start;margin-top:64px}.rgrid h2{margin-top:0}
.cmpw{position:sticky;top:24px}
.cmp{position:relative;aspect-ratio:390/844;border-radius:28px;overflow:clip;border:1px solid var(--line);background:var(--paper-2);box-shadow:0 24px 48px var(--shadow);touch-action:pan-y;user-select:none}
.cmp img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.cmp .ca{clip-path:inset(0 0 0 var(--split))}
.hdl{position:absolute;top:0;bottom:0;left:var(--split);width:3px;margin-left:-1.5px;background:var(--on-dark);box-shadow:0 0 0 1px var(--shadow);pointer-events:none}
.hdl::after{content:"";position:absolute;top:50%;left:50%;width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:var(--on-dark);border:3px solid var(--accent);box-shadow:0 4px 12px var(--shadow)}
.cmp input{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize}
.cmp:has(input:focus-visible){outline:3px solid var(--accent);outline-offset:4px}
.tag{position:absolute;bottom:16px;padding:4px 12px;border-radius:var(--r-btn);background:var(--scrim);color:var(--on-dark);font:600 13px/1.4 var(--fb);pointer-events:none}.tl{left:16px}.tr{right:16px}
.cnote{text-align:center;font-size:14px;color:var(--ink-2);margin:12px 0 0}
.issue{border:1px solid var(--line);border-radius:var(--r);background:var(--card);overflow:clip}
.iss{display:flex;align-items:center;gap:16px;width:100%;padding:20px 24px;border:0;background:transparent;color:var(--ink);font:600 18px/1.3 var(--fb);text-align:left;cursor:pointer;min-height:64px}
.iss:hover strong{text-decoration:underline;text-decoration-color:var(--accent);text-underline-offset:4px}.iss:active{background:var(--paper-2)}
.iss .n{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:var(--accent);color:var(--on-accent);font:700 15px/1 var(--fb)}
.iss strong{flex:1;font-weight:600}.chev{transition:transform .2s var(--ease)}.iss[aria-expanded=true] .chev{transform:rotate(180deg)}
.panes{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:24px;padding:4px 24px 24px 72px}
.pane h3{font:600 15px/1.3 var(--fb);color:var(--ink-2);margin:0 0 8px}.pane p{margin:0 0 12px}
.pane code{display:block;font:400 13px/1.5 ui-monospace,Menlo,Consolas,monospace;background:var(--paper-2);border-radius:calc(var(--r) / 2 + 2px);padding:8px 12px;overflow-wrap:anywhere;color:var(--ink-2)}
.pane.fix{border-left:3px solid var(--accent);padding-left:20px}
.btn.sm{min-height:44px;padding:0 20px;font-size:15px}
.price table{width:100%;max-width:640px;border-collapse:collapse;font-size:17px}.price td{padding:16px 0;border-bottom:1px solid var(--line)}.price td:last-child{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;padding-left:16px}
.price .tot td{font-weight:700;border-bottom:2px solid var(--ink)}
.rfoot{margin:56px 0 0;padding-top:20px;border-top:1px solid var(--line);font-size:14px;color:var(--ink-2)}
header{position:sticky;top:0;z-index:20;background:var(--paper);color:var(--ink);border-bottom:1px solid var(--line)}
header .wrap{display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:68px}
.brand{font:700 20px/1.1 var(--fh);text-decoration:none}
nav{display:flex;gap:24px;align-items:center}nav a.ln{text-decoration:none;font-weight:600;font-size:15px;text-underline-offset:6px}nav a.ln:hover{text-decoration:underline;text-decoration-thickness:2px;text-decoration-color:var(--accent)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;min-height:48px;padding:0 24px;border-radius:var(--r-btn);font:600 16px/1 var(--fb);text-decoration:none;border:1.5px solid var(--ink);color:var(--ink);background:transparent;cursor:pointer;transition:transform .2s var(--ease),background-color .2s,color .2s,border-color .2s}
.btn:hover{transform:translateY(-2px)}.btn:active{transform:translateY(0) scale(.98)}.btn:disabled,.btn[aria-disabled=true]{background:var(--paper-2);border-color:var(--line);color:var(--ink-2);cursor:not-allowed;transform:none}
.btn.pri{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}.btn.pri:hover{background:var(--ink);border-color:var(--ink);color:var(--paper)}
.hero .btn{border-color:var(--on-dark);color:var(--on-dark)}.hero .btn:hover{background:var(--on-dark);color:var(--ink)}.hero .btn.pri{border-color:var(--accent);color:var(--on-accent)}.hero .btn.pri:hover{background:var(--on-dark);border-color:var(--on-dark);color:var(--ink)}
:focus-visible{outline:3px solid var(--accent);outline-offset:3px;transition:none}
/* hero: the business's own picture, full bleed, copy over a scrim */
.hero{position:relative;isolation:isolate;min-height:min(84svh,760px);display:grid;align-items:end;color:var(--on-dark);background:var(--scrim);overflow:clip}
.hero.plain{background:color-mix(in oklab,var(--accent) 34%,var(--scrim))}
.bgv{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.hero.media::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(90deg,color-mix(in oklab,var(--scrim) 88%,transparent),color-mix(in oklab,var(--scrim) 52%,transparent) 60%,color-mix(in oklab,var(--scrim) 24%,transparent)),linear-gradient(0deg,color-mix(in oklab,var(--scrim) 80%,transparent),transparent 50%)}
.hero .wrap{padding:96px 0 64px}
.hero h1{font-size:clamp(44px,7vw,92px);max-width:14ch}
.hero .lead{font-size:clamp(18px,2vw,21px);max-width:48ch;color:var(--on-dark-2);margin:24px 0 32px}
.acts{display:flex;flex-wrap:wrap;gap:12px}
.facts{list-style:none;display:flex;flex-wrap:wrap;gap:8px 32px;margin:40px 0 0;padding:0;font-size:15px;color:var(--on-dark-2)}
.vt{position:absolute;right:max(20px,calc((100% - var(--wrap))/2));bottom:24px;min-height:40px;padding:0 16px;border-radius:var(--r-btn);border:1px solid var(--on-dark-2);background:var(--scrim);color:var(--on-dark);font:600 14px/1 var(--fb);cursor:pointer}
.vt:hover{background:var(--ink-2)}.vt:active{transform:scale(.97)}
/* sections */
section.s{padding:clamp(64px,10vw,128px) 0}
.s h2{font-size:clamp(32px,4.4vw,56px);max-width:18ch}.lede{color:var(--ink-2);max-width:56ch;margin:16px 0 0;font-size:18px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px;margin-top:48px}
.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:32px 28px}
.card h3{font-size:24px;margin:0 0 12px}.card p{margin:0;color:var(--ink-2)}
.how{background:var(--ink);color:var(--on-dark)}.how .lede{color:var(--on-dark-2)}
.steps{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:var(--gap);margin:56px 0 0;counter-reset:s}
.steps li{counter-increment:s;padding-top:24px;border-top:1px solid var(--line-dark)}
.steps li::before{content:counter(s);display:block;font:700 40px/1 var(--fh);color:var(--accent);margin-bottom:16px}
.steps h3{font-size:24px;margin-bottom:8px}.steps p{margin:0;color:var(--on-dark-2)}
.find{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap);align-items:stretch}
.map{border-radius:var(--r);overflow:clip;border:1px solid var(--line);min-height:360px;background:var(--paper-2)}.map iframe{width:100%;height:100%;min-height:360px;border:0;display:block}
.ways{list-style:none;padding:0;margin:32px 0 0;display:grid}
.ways li{border-bottom:1px solid var(--line)}.ways li:first-child{border-top:1px solid var(--line)}
.ways a,.ways div{display:flex;align-items:center;gap:16px;padding:16px 0;text-decoration:none;min-height:56px}
.ways a span{font-weight:600}.ways small{margin-left:auto;color:var(--ink-2);font-size:15px;text-align:right}
.ways a .ic{color:var(--accent);transition:transform .2s var(--ease)}.ways a:hover .ic{transform:translateX(4px)}.ways a:hover span{text-decoration:underline;text-decoration-color:var(--accent);text-underline-offset:4px}.ways a:active{opacity:.7}
.social{list-style:none;padding:0;margin:24px 0 0;display:flex;flex-wrap:wrap;gap:8px}
.social a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:1px solid var(--line);border-radius:var(--r-btn);text-decoration:none;font-size:15px;font-weight:600;background:var(--card);transition:border-color .2s,transform .2s var(--ease)}
.social a:hover{border-color:var(--ink);transform:translateY(-2px)}.social a:active{transform:none}
.ask{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:var(--gap);align-items:start}
form{display:grid;gap:16px;padding:32px;border:1px solid var(--line);border-radius:var(--r);background:var(--card)}
label{display:grid;gap:8px;font-weight:600;font-size:15px}
input,textarea{font:inherit;font-size:16px;padding:12px 16px;border:1px solid var(--line);border-radius:calc(var(--r) / 2 + 4px);background:var(--paper);color:var(--ink);transition:border-color .2s}
input:hover,textarea:hover{border-color:var(--ink-2)}input:focus-visible,textarea:focus-visible{outline:3px solid var(--accent);outline-offset:1px;border-color:var(--accent)}
input:disabled,textarea:disabled{background:var(--paper-2);color:var(--ink-2);cursor:not-allowed;opacity:.7}textarea{min-height:120px;resize:vertical}
.note{font-size:14px;color:var(--ink-2);margin:0;min-height:1lh}
footer{background:var(--ink);color:var(--on-dark-2);padding:56px 0 112px;font-size:15px}
footer .wrap{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr);gap:var(--gap)}
footer b{color:var(--on-dark);display:block;margin-bottom:8px;font:700 20px/1.2 var(--fh)}footer a{text-decoration:none}footer a:hover{text-decoration:underline}
footer .social a{background:transparent;border-color:var(--line-dark);color:var(--on-dark)}footer .social a:hover{border-color:var(--on-dark)}
footer .fine{grid-column:1/-1;border-top:1px solid var(--line-dark);padding-top:20px;font-size:14px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px}
.dock{position:fixed;inset:auto 0 0;display:none;gap:8px;padding:8px 12px calc(8px + env(safe-area-inset-bottom));background:var(--paper);border-top:1px solid var(--line);z-index:30}.dock .btn{flex:1;min-height:48px;padding:0 12px}
.js .rv{opacity:0;transform:translateY(24px);transition:opacity .8s var(--ease),transform .8s var(--ease)}.js .rv.in{opacity:1;transform:none}
@media(max-width:860px){.rgrid{grid-template-columns:minmax(0,1fr);gap:40px}.cmpw{position:static;max-width:320px;margin-inline:auto;width:100%}.nlong{display:none}.nshort{display:inline}header .btn{min-height:44px;padding:0 16px;font-size:15px}.dock .btn{font-size:15px;gap:8px}.panes{padding:4px 20px 20px}.iss{padding:16px 20px}.tabs{width:100%}.tabs button{flex:1;justify-content:center}nav a.ln{display:none}.find,.ask,footer .wrap{grid-template-columns:minmax(0,1fr)}.dock{display:flex}.hero{min-height:min(560px,calc(100svh - 260px))}.hero .wrap{padding:56px 0 40px}.ways a,.ways div{flex-wrap:wrap;row-gap:0}.ways small{margin-left:36px;width:100%;text-align:left}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}.js .rv{opacity:1;transform:none}}
</style></head><body>
<div class="notice"><div class="wrap nbar"><p><b>Concept preview by MiraiStack</b><span class="nlong"> for ${esc(name)}. Not the official website${domain ? ': the live site is ' + esc(domain) : ''}.</span><span class="nshort">, not the official ${domain ? esc(domain) + ' ' : ''}site.</span></p>${review ? `<div class="tabs" role="tablist" aria-label="Preview sections"><button type="button" role="tab" data-tab="site" aria-selected="true">New website</button><button type="button" role="tab" data-tab="review" aria-selected="false">Website review<span class="cnt">${issues.length}</span></button></div>` : ''}</div></div>
<div id="site" tabindex="-1">
<header><div class="wrap"><a class="brand" href="#top">${esc(name)}</a><nav aria-label="Main">${services.length ? '<a class="ln" href="#services">Services</a>' : ''}${steps.length ? '<a class="ln" href="#how">How it works</a>' : ''}<a class="ln" href="#find">Find us</a>${main ? link(main, 'btn pri') : ''}</nav></div></header>
<main id="top">
<section class="hero ${m ? 'media' : 'plain'}" data-fix="hero">${m ? (m.kind === 'video' ? `<video class="bgv" id="bgv" autoplay muted loop playsinline preload="auto"${poster ? ` poster="${esc(poster)}"` : ''} aria-hidden="true"><source src="${esc(m.url)}" type="video/mp4"></video>` : `<img class="bgv" src="${esc(m.url)}" alt="" fetchpriority="high">`) : ''}<div class="wrap">
<h1>${esc(g.headline || name)}</h1>
${g.intro ? `<p class="lead">${esc(g.intro)}</p>` : ''}
<div class="acts">${main ? link(main, 'btn pri') : ''}${second ? link(second, 'btn') : ''}</div>
${facts.length ? `<ul class="facts">${facts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
</div>${m && m.kind === 'video' ? '<button class="vt" id="vt" type="button" aria-label="Pause background video">Pause</button>' : ''}</section>
${services.length ? `<section class="s" id="services" data-fix="services"><div class="wrap"><h2 class="rv">${esc(g.servicesTitle || 'Everything we can help you with')}</h2>
<div class="grid">${services.map(s => `<article class="card rv"><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</article>`).join('')}</div></div></section>` : ''}
${steps.length ? `<section class="s how" id="how"><div class="wrap"><h2 class="rv">${esc(g.howTitle || 'Three steps from first call to done')}</h2><ol class="steps">${steps.map(s => `<li class="rv"><h3>${esc(String(s).split('|')[0].trim())}</h3><p>${esc((String(s).split('|')[1] || '').trim())}</p></li>`).join('')}</ol></div></section>` : ''}
<section class="s" id="find" data-fix="find"><div class="wrap find"><div class="rv"><h2>${esc(g.contactTitle || 'Find us and get in touch')}</h2><p class="lede">${addr ? esc(addr) : 'Call or message us for directions.'}</p>
<ul class="ways">${acts.filter(a => a.href !== '#contact').map(a => `<li><a href="${esc(a.href)}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}>${svg(a.k)}<span>${esc(a.label)}</span><small>${esc(a.detail || '')}</small></a></li>`).join('')}${hours ? `<li data-fix="hours"><div>${svg('book')}<span>Hours</span><small>${esc(hours)}</small></div></li>` : ''}</ul>
${socialRow('social')}</div>
<div class="map rv"><iframe title="Map showing ${esc(name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${q}&z=15&output=embed"></iframe></div></div></section>
${showForm ? `<section class="s" id="contact" style="padding-top:0" data-fix="form"><div class="wrap ask"><div class="rv"><h2>${esc(g.askTitle || 'Tell us what you need')}</h2><p class="lede">${esc(g.contactLede || 'Send a short message and we will get back to you within one working day.')}</p></div>
<form class="rv" onsubmit="event.preventDefault();this.querySelector('.note').textContent='This is a concept: once the site is live, this form sends straight to your inbox.'" data-goal="form_submit">
<label>Your name<input name="name" autocomplete="name" required></label><label>Phone or email<input name="contact" autocomplete="tel" required></label><label>How can we help?<textarea name="msg"></textarea></label>
<button class="btn pri" type="submit">${esc(formAct.label)}</button><p class="note" role="status"></p></form></div></section>` : ''}
</main>
<footer><div class="wrap"><div><b>${esc(name)}</b>${esc(g.intro ? String(g.intro).split('.')[0] + '.' : '')}${socialRow('social')}</div><div><b>Visit</b>${addr ? esc(addr) : 'Durban, KwaZulu-Natal'}${hours ? `<br>${esc(hours)}` : ''}</div><div><b>Contact</b>${phone ? `<a href="tel:${esc(digits(phone))}">${esc(phone)}</a><br>` : ''}${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : ''}</div>
<div class="fine"><span>&copy; ${new Date().getFullYear()} ${esc(name)}</span><span>${m && m.credit ? `${m.kind === 'video' ? 'Video' : 'Photo'} by ${esc(m.credit)} on Pixabay. ` : ''}Concept website by MiraiStack</span></div></div></footer>
${dock.length ? `<div class="dock">${dock.map((a, i) => link(a, i ? 'btn' : 'btn pri')).join('')}</div>` : ''}
</div>
${review}
<script>
(()=>{const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
document.querySelectorAll('.rv').forEach(el=>io.observe(el));
const site=document.getElementById('site'),rvw=document.getElementById('review'),tabs=document.querySelectorAll('[data-tab]');
const show=(tab,focus)=>{if(!rvw)return;const r=tab==='review';site.hidden=r;rvw.hidden=!r;tabs.forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));if(focus)(r?rvw:site).focus({preventScroll:true})};
tabs.forEach(b=>b.addEventListener('click',()=>{history.replaceState(null,'',b.dataset.tab==='review'?'#review':location.pathname);show(b.dataset.tab,true);scrollTo(0,0)}));
const top=()=>requestAnimationFrame(()=>scrollTo(0,0));show(location.hash==='#review'?'review':'site',false);if(location.hash==='#review'){top();addEventListener('load',top)}addEventListener('hashchange',()=>{if(location.hash==='#review'){show('review',false);top()}});
document.querySelectorAll('.cmp').forEach(c=>{const i=c.querySelector('input');i.addEventListener('input',()=>c.style.setProperty('--split',i.value+'%'))});
document.querySelectorAll('.iss').forEach(b=>b.addEventListener('click',()=>{const o=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(o));document.getElementById(b.getAttribute('aria-controls')).hidden=!o}));
document.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>{history.replaceState(null,'',location.pathname);show('site',false);document.querySelectorAll('.rv').forEach(el=>el.classList.add('in'));
 const all=[...document.querySelectorAll('[data-fix~="'+b.dataset.goto+'"]')].filter(x=>x.getClientRects().length),el=all.find(x=>x.tagName==='SECTION')||all.find(x=>!x.closest('header'))||all[0]||document.querySelector('.hero');
 el.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});el.classList.remove('hl');void el.offsetWidth;el.classList.add('hl');setTimeout(()=>el.classList.remove('hl'),2600)}));
const v=document.getElementById('bgv'),t=document.getElementById('vt');if(v&&t){const set=p=>{p?v.pause():v.play().catch(()=>{});t.textContent=p?'Play':'Pause';t.setAttribute('aria-label',(p?'Play':'Pause')+' background video')};if(matchMedia('(prefers-reduced-motion: reduce)').matches)set(true);t.addEventListener('click',()=>set(!v.paused))}})();
</script>
</body></html>`;
}

export default async function handler(req, res) {
  const id = String(req.query.id || '');
  try {
    const { state } = await readState();
    const l = /^[\w-]{1,80}$/.test(id) && state.leads?.[id];
    if (!l || !l.gen) { res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8'); return res.send('<!DOCTYPE html><title>Not found</title><p style="font:18px system-ui;padding:40px">This concept website does not exist.</p>'); }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    const prop = Object.values(state.proposals || {}).filter(p => p && p.lead === id).sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
    res.status(200).send(page(l, prop));
  } catch (e) {
    res.status(500).send('Could not load this page');
  }
}
