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

export function page(l) {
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
  const link = (a, cls) => `<a class="${cls}" href="${esc(a.href)}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}>${a.k !== 'form' && a.k !== 'custom' ? svg(a.k) : ''}<span>${esc(a.label)}</span></a>`;
  const socialRow = cls => social.length ? `<ul class="${cls}" aria-label="${esc(name)} on social media">${social.map(s => `<li><a href="${esc(s.href)}" target="_blank" rel="noopener" data-goal="social_click">${svg(s.k)}<span>${esc(s.n)}</span></a></li>`).join('')}</ul>` : '';
  const SHORT = { form: 'Enquire', call: 'Call', whatsapp: 'WhatsApp', email: 'Email', book: 'Book', directions: 'Directions' };
  const dock = acts.filter(a => a.k !== 'custom').slice(0, 3).map(a => ({ ...a, label: a.label.length > 12 ? SHORT[a.k] : a.label }));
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
.notice{background:var(--ink);color:var(--on-dark-2);font:400 14px/1.4 var(--fb);padding:8px 20px;text-align:center}.notice b{color:var(--on-dark);font-weight:600}
header{position:sticky;top:0;z-index:20;background:var(--paper);color:var(--ink);border-bottom:1px solid var(--line)}
header .wrap{display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:68px}
.brand{font:700 20px/1.1 var(--fh);text-decoration:none}
nav{display:flex;gap:24px;align-items:center}nav a.ln{text-decoration:none;font-weight:600;font-size:15px;text-underline-offset:6px}nav a.ln:hover{text-decoration:underline;text-decoration-thickness:2px;text-decoration-color:var(--accent)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 24px;border-radius:var(--r-btn);font:600 16px/1 var(--fb);text-decoration:none;border:1.5px solid var(--ink);color:var(--ink);background:transparent;cursor:pointer;transition:transform .2s var(--ease),background-color .2s,color .2s,border-color .2s}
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
@media(max-width:860px){nav a.ln{display:none}.find,.ask,footer .wrap{grid-template-columns:minmax(0,1fr)}.dock{display:flex}.hero{min-height:calc(100svh - 104px)}.ways a,.ways div{flex-wrap:wrap;row-gap:0}.ways small{margin-left:36px;width:100%;text-align:left}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}html{scroll-behavior:auto}.js .rv{opacity:1;transform:none}}
</style></head><body>
<div class="notice"><b>Concept website</b> prepared by MiraiStack for ${esc(name)}. Not the live site.</div>
<header><div class="wrap"><a class="brand" href="#top">${esc(name)}</a><nav aria-label="Main">${services.length ? '<a class="ln" href="#services">Services</a>' : ''}${steps.length ? '<a class="ln" href="#how">How it works</a>' : ''}<a class="ln" href="#find">Find us</a>${main ? link(main, 'btn pri') : ''}</nav></div></header>
<main id="top">
<section class="hero ${m ? 'media' : 'plain'}">${m ? (m.kind === 'video' ? `<video class="bgv" id="bgv" autoplay muted loop playsinline preload="auto"${poster ? ` poster="${esc(poster)}"` : ''} aria-hidden="true"><source src="${esc(m.url)}" type="video/mp4"></video>` : `<img class="bgv" src="${esc(m.url)}" alt="" fetchpriority="high">`) : ''}<div class="wrap">
<h1>${esc(g.headline || name)}</h1>
${g.intro ? `<p class="lead">${esc(g.intro)}</p>` : ''}
<div class="acts">${main ? link(main, 'btn pri') : ''}${second ? link(second, 'btn') : ''}</div>
${facts.length ? `<ul class="facts">${facts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
</div>${m && m.kind === 'video' ? '<button class="vt" id="vt" type="button" aria-label="Pause background video">Pause</button>' : ''}</section>
${services.length ? `<section class="s" id="services"><div class="wrap"><h2 class="rv">${esc(g.servicesTitle || 'Everything we can help you with')}</h2>
<div class="grid">${services.map(s => `<article class="card rv"><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</article>`).join('')}</div></div></section>` : ''}
${steps.length ? `<section class="s how" id="how"><div class="wrap"><h2 class="rv">${esc(g.howTitle || 'Three steps from first call to done')}</h2><ol class="steps">${steps.map(s => `<li class="rv"><h3>${esc(String(s).split('|')[0].trim())}</h3><p>${esc((String(s).split('|')[1] || '').trim())}</p></li>`).join('')}</ol></div></section>` : ''}
<section class="s" id="find"><div class="wrap find"><div class="rv"><h2>${esc(g.contactTitle || 'Find us and get in touch')}</h2><p class="lede">${addr ? esc(addr) : 'Call or message us for directions.'}</p>
<ul class="ways">${acts.filter(a => a.href !== '#contact').map(a => `<li><a href="${esc(a.href)}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}>${svg(a.k)}<span>${esc(a.label)}</span><small>${esc(a.detail || '')}</small></a></li>`).join('')}${hours ? `<li><div>${svg('book')}<span>Hours</span><small>${esc(hours)}</small></div></li>` : ''}</ul>
${socialRow('social')}</div>
<div class="map rv"><iframe title="Map showing ${esc(name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${q}&z=15&output=embed"></iframe></div></div></section>
${showForm ? `<section class="s" id="contact" style="padding-top:0"><div class="wrap ask"><div class="rv"><h2>${esc(g.askTitle || 'Tell us what you need')}</h2><p class="lede">${esc(g.contactLede || 'Send a short message and we will get back to you within one working day.')}</p></div>
<form class="rv" onsubmit="event.preventDefault();this.querySelector('.note').textContent='This is a concept: once the site is live, this form sends straight to your inbox.'" data-goal="form_submit">
<label>Your name<input name="name" autocomplete="name" required></label><label>Phone or email<input name="contact" autocomplete="tel" required></label><label>How can we help?<textarea name="msg"></textarea></label>
<button class="btn pri" type="submit">${esc(formAct.label)}</button><p class="note" role="status"></p></form></div></section>` : ''}
</main>
<footer><div class="wrap"><div><b>${esc(name)}</b>${esc(g.intro ? String(g.intro).split('.')[0] + '.' : '')}${socialRow('social')}</div><div><b>Visit</b>${addr ? esc(addr) : 'Durban, KwaZulu-Natal'}${hours ? `<br>${esc(hours)}` : ''}</div><div><b>Contact</b>${phone ? `<a href="tel:${esc(digits(phone))}">${esc(phone)}</a><br>` : ''}${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : ''}</div>
<div class="fine"><span>&copy; ${new Date().getFullYear()} ${esc(name)}</span><span>${m && m.credit ? `${m.kind === 'video' ? 'Video' : 'Photo'} by ${esc(m.credit)} on Pixabay. ` : ''}Concept website by MiraiStack</span></div></div></footer>
${dock.length ? `<div class="dock">${dock.map((a, i) => link(a, i ? 'btn' : 'btn pri')).join('')}</div>` : ''}
<script>
(()=>{const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
document.querySelectorAll('.rv').forEach(el=>io.observe(el));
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
    res.status(200).send(page(l));
  } catch (e) {
    res.status(500).send('Could not load this page');
  }
}
