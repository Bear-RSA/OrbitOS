// Brought over from the standalone desk (Mirai2027 platform/api/_premium.js).
// Only change: media is also accepted from OrbitOS's Cloudinary desk folder.
// Premium concept-site templates. One render engine, twenty-two templates: each sets
// its own type pairing, palette, hero treatment, section order, section variants
// and signature motion. Rules (from Hallmark, Impeccable, taste-skill, /awwwards,
// /jury, Scrollcraft and oil-motion):
// - every hero carries the business's video or photo; one h1; CTA on the first screen
// - no eyebrows, no counters or invented figures, no purple, no gradient washes,
//   no captions on photos, no fade-up on every section
// - motion is transform / opacity / clip-path only, one rAF loop, and the
//   reduced-motion page is complete and still
// - every button the team ticked appears automatically: header, hero, contact
//   list, phone bar
// - content is fully visible with scripting off

// Fonts all come from Google Fonts.
// OrbitOS's Cloudinary account, desk media only (see app/api/desk/media/route.ts).
const CLD_NAME = String(process.env.CLOUDINARY_CLOUD_NAME || '').replace(/[^\w-]/g, '');
const CLD = CLD_NAME
  ? new RegExp(`^https://res\\.cloudinary\\.com/${CLD_NAME}/(image|video)/upload/(v\\d+/)?orbitos/desk/[\\w-]+/sites/`)
  : /^$(?!)/;

export const TEMPLATES = {
  counsel: {
    name: 'Counsel', mood: 'Quiet authority. Caslon headlines, a slow cinematic hero, a statement that lights up word by word.',
    fits: 'Attorneys, accountants, financial advisers', fam: ['legal', 'pro'],
    h: "'Libre Caslon Display', Georgia, serif", b: "'Hanken Grotesk', system-ui, sans-serif", q: 'family=Libre+Caslon+Display&family=Hanken+Grotesk:wght@400;500;600',
    dw: 400, tr: '-.01em', lh: .98, accent: '#1d3a6e', rad: 2, rbtn: 2,
    pal: { g: '#f2f3f1', t: '#12171c', m: '#4b545c', l: '#d3d8da', s: '#ffffff', d: '#0f1a26', od: '#eef1f3', odm: '#aab4bd' },
    hero: 'cinema', parts: ['about:statement', 'services:index', 'how:pinned', 'gallery:wall', 'find:split'], sig: [],
  },
  clinic: {
    name: 'Clinic Light', mood: 'Calm and reassuring. Daylight photo framed under the headline, slow breathing zoom, clear booking.',
    fits: 'Doctors, dentists, physios, vets', fam: ['health'],
    h: "'Host Grotesk', system-ui, sans-serif", b: "'Host Grotesk', system-ui, sans-serif", q: 'family=Host+Grotesk:wght@400;500;600&family=Newsreader:ital,opsz@1,6..72',
    dw: 500, tr: '-.03em', lh: 1, accent: '#0f766e', rad: 20, rbtn: 999,
    pal: { g: '#f4f8f7', t: '#0f1f1d', m: '#476361', l: '#d4e1df', s: '#ffffff', d: '#0d2725', od: '#eef6f5', odm: '#a5c3c0' },
    hero: 'frame', parts: ['services:columns', 'about:develops', 'how:line', 'gallery:strip', 'find:split'], sig: ['kenburns'],
  },
  table: {
    name: 'Table', mood: 'Warm and appetising. Dark room, full-screen food video, the menu pans sideways as you scroll.',
    fits: 'Restaurants, cafes, bakeries, caterers', fam: ['food'],
    h: "'Young Serif', Georgia, serif", b: "'Schibsted Grotesk', system-ui, sans-serif", q: 'family=Young+Serif&family=Schibsted+Grotesk:wght@400;500;600',
    dw: 400, tr: '-.015em', lh: 1, accent: '#e0a43a', rad: 6, rbtn: 999, dark: true,
    pal: { g: '#15110f', t: '#f3ece4', m: '#b8aa9b', l: '#3a302a', s: '#1e1916', d: '#0d0a09', od: '#f3ece4', odm: '#b8aa9b' },
    hero: 'cinema', parts: ['about:plain', 'services:pan', 'gallery:chapters', 'how:big', 'find:finale'], sig: [],
  },
  atelier: {
    name: 'Atelier', mood: 'Fashion-soft and intimate. Thin display type, photo beside the words, a service list that previews pictures.',
    fits: 'Salons, barbers, nails, beauty, boutiques', fam: ['wellness', 'retail'],
    h: "'Italiana', Georgia, serif", b: "'Instrument Sans', system-ui, sans-serif", q: 'family=Italiana&family=Instrument+Sans:wght@400;500;600',
    dw: 400, tr: '0em', lh: .98, accent: '#8c2f45', rad: 0, rbtn: 999,
    pal: { g: '#eeecea', t: '#1a1716', m: '#5c5653', l: '#d6d2ce', s: '#f8f7f5', d: '#1a1716', od: '#f3f0ee', odm: '#b7afab' },
    hero: 'split', parts: ['about:statement', 'services:index', 'gallery:wall', 'how:line', 'find:finale'], sig: ['roll'],
  },
  siteworks: {
    name: 'Site Works', mood: 'Industrial and solid. Huge condensed headline over site footage, services stacked like steel plates.',
    fits: 'Builders, roofers, electricians, plumbers, landscapers', fam: ['build'],
    h: "'Big Shoulders Display', system-ui, sans-serif", b: "'Host Grotesk', system-ui, sans-serif", q: 'family=Big+Shoulders+Display:wght@700;800&family=Host+Grotesk:wght@400;500;600',
    dw: 800, tr: '-.01em', lh: .9, upper: true, accent: '#f2b705', rad: 0, rbtn: 0, dark: true,
    pal: { g: '#141516', t: '#f1f1ee', m: '#a9aba6', l: '#34373a', s: '#1d1f21', d: '#0b0c0d', od: '#f1f1ee', odm: '#a9aba6' },
    hero: 'poster', parts: ['services:stack', 'how:big', 'gallery:wall', 'about:plain', 'find:split'], sig: [],
  },
  expedition: {
    name: 'Expedition', mood: 'Vast and adventurous. Wide expanded type, the landscape breathes and drifts, the itinerary pans.',
    fits: 'Tour operators, lodges, safaris, charters', fam: ['tour', 'stay'],
    h: "'Archivo', system-ui, sans-serif", b: "'Archivo', system-ui, sans-serif", q: 'family=Archivo:wdth,wght@62..125,400;62..125,500;62..125,800',
    dw: 800, tr: '-.02em', lh: .92, wdth: 125, accent: '#d9a441', rad: 4, rbtn: 4, dark: true,
    pal: { g: '#0f1714', t: '#eef0ea', m: '#a8b3aa', l: '#2b3832', s: '#16211d', d: '#0a100e', od: '#eef0ea', odm: '#a8b3aa' },
    hero: 'center', parts: ['about:statement', 'services:pan', 'gallery:chapters', 'how:pinned', 'find:finale'], sig: ['kenburns'],
  },
  campus: {
    name: 'Campus', mood: 'Bright and hopeful. Friendly grotesk that swells as you scroll, a day told in pinned chapters.',
    fits: 'Schools, creches, academies, tutors, training', fam: ['edu', 'ngo'],
    h: "'Bricolage Grotesque', system-ui, sans-serif", b: "'Hanken Grotesk', system-ui, sans-serif", q: 'family=Bricolage+Grotesque:opsz,wght@12..96,300..800&family=Hanken+Grotesk:wght@400;500;600',
    dw: 700, tr: '-.03em', lh: .95, accent: '#1f5fd0', rad: 18, rbtn: 999,
    pal: { g: '#f7f8fb', t: '#121a2b', m: '#4a5670', l: '#d9deea', s: '#ffffff', d: '#121a2b', od: '#f1f4fb', odm: '#a9b4cc' },
    hero: 'split', parts: ['about:statement', 'how:pinned', 'services:columns', 'gallery:strip', 'find:split'], sig: ['swell'],
  },
  shopfront: {
    name: 'Shopfront', mood: 'Tactile retail. The headline sits on the page, then the shop photo expands to fill the screen as you scroll.',
    fits: 'Shops, hardware, florists, printers, showrooms', fam: ['retail', 'print'],
    h: "'Funnel Display', system-ui, sans-serif", b: "'Geist', system-ui, sans-serif", q: 'family=Funnel+Display:wght@500;700&family=Geist:wght@400;500;600',
    dw: 500, tr: '-.035em', lh: .95, accent: '#c2410c', rad: 12, rbtn: 12,
    pal: { g: '#f3f1ee', t: '#161412', m: '#57514b', l: '#dcd7d1', s: '#ffffff', d: '#161412', od: '#f6f3ef', odm: '#b9b1a8' },
    hero: 'expand', parts: ['services:index', 'gallery:strip', 'about:develops', 'how:line', 'find:split'], sig: [],
  },
  monolith: {
    name: 'Monolith', mood: 'A bold typographic poster. Black ground, mega type, a marquee of services that speeds up with your scroll.',
    fits: 'Gyms, studios, auto detailers, agencies, events', fam: ['pro', 'logistics'],
    h: "'Anton', system-ui, sans-serif", b: "'Host Grotesk', system-ui, sans-serif", q: 'family=Anton&family=Host+Grotesk:wght@400;500;600',
    dw: 400, tr: '0em', lh: .9, upper: true, accent: '#e8ff5a', rad: 0, rbtn: 0, dark: true,
    pal: { g: '#0b0b0c', t: '#f4f4f2', m: '#9d9d98', l: '#2a2a2c', s: '#141416', d: '#000000', od: '#f4f4f2', odm: '#9d9d98' },
    hero: 'poster', parts: ['marquee', 'services:index', 'how:big', 'gallery:wall', 'find:finale'], sig: ['magnetic'],
  },
  sanctuary: {
    name: 'Sanctuary', mood: 'Slow and breathing. Soft serif, the hero photo breathes, treatments stack like cards.',
    fits: 'Spas, wellness, guesthouses, yoga, therapy', fam: ['wellness', 'stay'],
    h: "'Gloock', Georgia, serif", b: "'Hanken Grotesk', system-ui, sans-serif", q: 'family=Gloock&family=Hanken+Grotesk:wght@400;500;600',
    dw: 400, tr: '-.01em', lh: 1, accent: '#3f6f5c', rad: 24, rbtn: 999,
    pal: { g: '#eef2ee', t: '#172420', m: '#4f625b', l: '#d2ddd7', s: '#f8faf8', d: '#172420', od: '#eef4f0', odm: '#a9bdb4' },
    hero: 'center', parts: ['about:statement', 'services:stack', 'gallery:chapters', 'how:line', 'find:split'], sig: ['kenburns'],
  },
  ledger: {
    name: 'Ledger', mood: 'Precise and Swiss. Tight grotesk with mono details, framed photo, a crisp services index.',
    fits: 'Consultants, insurance, property, logistics, IT', fam: ['pro', 'logistics', 'legal'],
    h: "'Schibsted Grotesk', system-ui, sans-serif", b: "'Schibsted Grotesk', system-ui, sans-serif", mono: "'DM Mono', ui-monospace, monospace", q: 'family=Schibsted+Grotesk:wght@400;500;700&family=DM+Mono:wght@400;500',
    dw: 500, tr: '-.04em', lh: .95, accent: '#0e5bd8', rad: 4, rbtn: 4,
    pal: { g: '#f6f7f8', t: '#0e1116', m: '#4d5560', l: '#d7dbe0', s: '#ffffff', d: '#0e1116', od: '#f2f4f7', odm: '#a8b0bb' },
    hero: 'frame', parts: ['about:plain', 'services:index', 'how:pinned', 'gallery:strip', 'find:split'], sig: [],
  },
  harvest: {
    name: 'Harvest', mood: 'Warm and earthy. Grounded serif, the page colour drifts between sections, products pan past.',
    fits: 'Farms, delis, wineries, makers, markets', fam: ['food', 'retail'],
    h: "'Hedvig Letters Serif', Georgia, serif", b: "'Host Grotesk', system-ui, sans-serif", q: 'family=Hedvig+Letters+Serif:opsz@12..24&family=Host+Grotesk:wght@400;500;600',
    dw: 400, tr: '-.02em', lh: 1, accent: '#6b7d2a', rad: 8, rbtn: 999,
    pal: { g: '#f1efe6', t: '#1d1c15', m: '#58564a', l: '#d8d4c4', s: '#faf9f4', d: '#22261a', od: '#f1f0e6', odm: '#b9b8a4' },
    hero: 'cinema', parts: ['about:develops', 'services:pan', 'how:big', 'gallery:wall', 'find:finale'], sig: ['drift'],
  },
  // ---- the second ten: heavier signature motion ----
  noir: {
    name: 'Noir', mood: 'Black-tie luxury. Their video plays through the name in giant letters, then the camera flies through them.',
    fits: 'Luxury property, car dealers, cocktail bars, fashion, jewellers', fam: ['retail', 'pro'],
    h: "'Bodoni Moda', Georgia, serif", b: "'Manrope', system-ui, sans-serif", q: 'family=Bodoni+Moda:opsz,wght@6..96,400..700&family=Manrope:wght@400;500;600',
    dw: 500, tr: '-.015em', lh: .95, accent: '#c9a96a', rad: 0, rbtn: 0, dark: true,
    pal: { g: '#0a0a0a', t: '#f2ede4', m: '#a39d92', l: '#2a2826', s: '#121110', d: '#000000', od: '#f2ede4', odm: '#a39d92' },
    hero: 'knockout', parts: ['about:statement', 'services:accordion', 'gallery:pan', 'how:line', 'find:marquee'], sig: ['intro', 'cursor', 'chars', 'footreveal'],
  },
  estate: {
    name: 'Estate', mood: 'Calm architectural luxury. The full-screen photo settles into a framed print; photo columns drift at different speeds.',
    fits: 'Estate agents, architects, interior designers, developers', fam: ['pro', 'build'],
    h: "'Instrument Serif', Georgia, serif", b: "'Inter Tight', system-ui, sans-serif", q: 'family=Instrument+Serif&family=Inter+Tight:wght@400;500;600',
    dw: 400, tr: '-.02em', lh: .95, accent: '#7a5c3e', rad: 4, rbtn: 999,
    pal: { g: '#f3f0ea', t: '#1b1a17', m: '#5e5a52', l: '#ddd7cc', s: '#fbf9f5', d: '#1f1d19', od: '#f3efe7', odm: '#b5ad9f' },
    hero: 'shrink', parts: ['about:split', 'services:tiles', 'gallery:masonry', 'how:pinned', 'find:split'], sig: ['progress', 'footreveal'],
  },
  pulse: {
    name: 'Pulse', mood: 'High energy. Shutters snap open on the training video, letters punch in, cards tilt under the cursor.',
    fits: 'Gyms, CrossFit boxes, martial arts, sports clubs, coaches', fam: ['wellness'],
    h: "'Barlow Condensed', system-ui, sans-serif", b: "'Barlow', system-ui, sans-serif", q: 'family=Barlow+Condensed:wght@700;800&family=Barlow:wght@400;500;600',
    dw: 800, tr: '-.005em', lh: .88, upper: true, accent: '#ff5a1f', rad: 6, rbtn: 6, dark: true,
    pal: { g: '#0d0d0f', t: '#f5f5f3', m: '#a1a1a6', l: '#2a2a2e', s: '#161619', d: '#050506', od: '#f5f5f3', odm: '#a1a1a6' },
    hero: 'blinds', parts: ['marquee', 'services:tiles', 'how:big', 'gallery:pan', 'find:marquee'], sig: ['chars', 'magnetic', 'progress', 'cursor'],
  },
  coast: {
    name: 'Coast', mood: 'Sun and salt. The hero cross-fades through their photos with a slow drift; rooms and trips open like drawers.',
    fits: 'Guesthouses, beach hotels, charters, surf schools, coastal venues', fam: ['stay', 'tour'],
    h: "'DM Serif Display', Georgia, serif", b: "'DM Sans', system-ui, sans-serif", q: 'family=DM+Serif+Display&family=DM+Sans:opsz,wght@9..40,400..600',
    dw: 400, tr: '-.01em', lh: 1, accent: '#0f6f78', rad: 14, rbtn: 999,
    pal: { g: '#f4efe6', t: '#14262b', m: '#4c6166', l: '#dcd4c6', s: '#fbf8f2', d: '#0f2a30', od: '#eef3f2', odm: '#a9bfc1' },
    hero: 'slides', parts: ['about:develops', 'services:accordion', 'gallery:masonry', 'how:line', 'find:finale'], sig: ['intro', 'footreveal'],
  },
  studio: {
    name: 'Studio', mood: 'Gallery white and confident. The video shows through giant cut-out type, a custom cursor, work floating in columns.',
    fits: 'Photographers, agencies, designers, architects, galleries', fam: ['pro', 'print'],
    h: "'Syne', system-ui, sans-serif", b: "'Inter', system-ui, sans-serif", q: 'family=Syne:wght@600;700;800&family=Inter:wght@400;500;600',
    dw: 700, tr: '-.03em', lh: .92, accent: '#e8412f', rad: 0, rbtn: 999,
    pal: { g: '#efefec', t: '#0e0e0e', m: '#55554f', l: '#d6d6d0', s: '#f8f8f5', d: '#0e0e0e', od: '#efefec', odm: '#a3a39c' },
    hero: 'knockout', parts: ['services:index', 'gallery:masonry', 'about:statement', 'how:big', 'find:marquee'], sig: ['cursor', 'chars', 'progress'],
  },
  vitality: {
    name: 'Vitality', mood: 'Clinical calm with a premium finish. The logo opens the page, the hero settles into a soft frame, treatments open with a photo.',
    fits: 'Dentists, aesthetic clinics, medspas, optometrists, specialists', fam: ['health'],
    h: "'Plus Jakarta Sans', system-ui, sans-serif", b: "'Plus Jakarta Sans', system-ui, sans-serif", q: 'family=Plus+Jakarta+Sans:wght@400;500;600;700',
    dw: 600, tr: '-.035em', lh: .98, accent: '#0b6e99', rad: 22, rbtn: 999,
    pal: { g: '#f5f7f9', t: '#0f1a24', m: '#4b5b69', l: '#d8e0e7', s: '#ffffff', d: '#0c2233', od: '#eef4f8', odm: '#a3b6c4' },
    hero: 'shrink', parts: ['services:accordion', 'about:split', 'how:line', 'gallery:strip', 'find:split'], sig: ['intro', 'progress'],
  },
  motorworks: {
    name: 'Motorworks', mood: 'Machined and fast. Shutters rip open on the footage, a red line tracks your scroll, cards tilt like panels.',
    fits: 'Car dealers, panel beaters, detailers, mechanics, tyre shops', fam: ['logistics', 'retail'],
    h: "'Chakra Petch', system-ui, sans-serif", b: "'Inter', system-ui, sans-serif", q: 'family=Chakra+Petch:wght@600;700&family=Inter:wght@400;500;600',
    dw: 700, tr: '-.01em', lh: .95, upper: true, accent: '#e11d2e', rad: 2, rbtn: 2, dark: true,
    pal: { g: '#0e0f11', t: '#f1f2f4', m: '#9ea3ab', l: '#2b2e33', s: '#16181b', d: '#08090a', od: '#f1f2f4', odm: '#9ea3ab' },
    hero: 'blinds', parts: ['services:tiles', 'about:split', 'gallery:pan', 'how:big', 'find:split'], sig: ['chars', 'cursor', 'progress', 'magnetic'],
  },
  heritage: {
    name: 'Heritage', mood: 'Old-world romance. A slow slideshow behind classic serif type, photos glide sideways, the footer opens like a curtain.',
    fits: 'Wedding and event venues, wine estates, fine dining, boutique hotels', fam: ['food', 'stay'],
    h: "'Cormorant', Georgia, serif", b: "'Jost', system-ui, sans-serif", q: 'family=Cormorant:wght@500;600&family=Jost:wght@400;500',
    dw: 500, tr: '-.01em', lh: .95, accent: '#8a6a2f', rad: 0, rbtn: 0,
    pal: { g: '#f4efe4', t: '#1d231c', m: '#5a6155', l: '#ddd5c3', s: '#fbf8f1', d: '#1b2a20', od: '#f2eee2', odm: '#b4b9a5' },
    hero: 'slides', parts: ['about:statement', 'gallery:pan', 'services:accordion', 'how:pinned', 'find:finale'], sig: ['intro', 'footreveal', 'chars'],
  },
  practice: {
    name: 'Practice', mood: 'Established and exact. Letters set themselves like type on a press, practice areas open one at a time.',
    fits: 'Law firms, wealth managers, auditors, advisory firms', fam: ['legal', 'pro'],
    h: "'Newsreader', Georgia, serif", b: "'Inter Tight', system-ui, sans-serif", q: 'family=Newsreader:opsz,wght@6..72,400..500&family=Inter+Tight:wght@400;500;600',
    dw: 400, tr: '-.02em', lh: 1, accent: '#7b2d26', rad: 2, rbtn: 2,
    pal: { g: '#f5f3ee', t: '#141b2b', m: '#4f5668', l: '#d9d5cb', s: '#fcfbf8', d: '#121a2c', od: '#eef0f5', odm: '#a5acbf' },
    hero: 'split', parts: ['about:split', 'services:accordion', 'how:line', 'gallery:strip', 'find:split'], sig: ['chars', 'footreveal', 'progress'],
  },
  kinetic: {
    name: 'Kinetic', mood: 'Engineered and current. The footage settles into a framed screen, a cursor that reacts, a line that tracks progress.',
    fits: 'IT and tech, solar, engineering, security, logistics', fam: ['logistics', 'pro', 'build'],
    h: "'Space Grotesk', system-ui, sans-serif", b: "'Space Grotesk', system-ui, sans-serif", mono: "'JetBrains Mono', ui-monospace, monospace", q: 'family=Space+Grotesk:wght@400;500;700&family=JetBrains+Mono:wght@400;500',
    dw: 500, tr: '-.035em', lh: .95, accent: '#22d3ee', rad: 10, rbtn: 10, dark: true,
    pal: { g: '#0b0d10', t: '#e8edf2', m: '#93a0ad', l: '#232a32', s: '#11151a', d: '#06080a', od: '#e8edf2', odm: '#93a0ad' },
    hero: 'shrink', parts: ['services:tiles', 'about:statement', 'how:pinned', 'gallery:pan', 'find:marquee'], sig: ['cursor', 'progress', 'chars', 'magnetic'],
  },
};
// Richer motion on the first twelve too.
for (const [k, s] of Object.entries({ counsel: ['intro', 'footreveal'], table: ['intro', 'cursor'], atelier: ['cursor'], siteworks: ['progress', 'chars'], expedition: ['intro'], monolith: ['cursor', 'chars', 'progress'], sanctuary: ['intro', 'footreveal'], ledger: ['progress', 'footreveal'], clinic: ['progress'], campus: ['progress'], shopfront: ['cursor'] })) TEMPLATES[k].sig.push(...s);

// Which template to suggest for a desk sector family.
export const SUGGEST = { legal: 'counsel', health: 'clinic', wellness: 'sanctuary', food: 'table', stay: 'expedition', tour: 'expedition', edu: 'campus', build: 'siteworks', print: 'shopfront', logistics: 'ledger', retail: 'shopfront', ngo: 'campus', pro: 'ledger' };

function luminance(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0); }
const contrast = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

export function premiumPage(c) {
  const { l, g, t, id, esc, svg, digits, name, acts, social, phone, email, addr, hours, services, steps, facts, m, poster, review, issues, domain, ld, noticeBar, CHROME_CSS, CHROME_JS } = c;
  const P = t.pal;
  let accent = /^#[0-9a-f]{6}$/i.test(g.accent || '') ? g.accent : t.accent;
  // An accent that disappears on the ground is swapped for the template's own.
  if (contrast(accent, P.g) < 1.6) accent = t.accent;
  const onA = luminance(accent) > .4 ? '#111312' : '#fbfaf7';
  const okUrl = u => /^https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\//.test(u || '') || CLD.test(u || '');
  const gallery = (Array.isArray(g.gallery) ? g.gallery : []).filter(x => x && okUrl(x.url)).slice(0, 8);
  const heroImg = poster || (m.kind === 'image' ? m.url : '');
  const pics = gallery.length ? gallery.map(x => x.url) : (heroImg ? [heroImg] : []);
  const pic = i => pics.length ? pics[i % pics.length] : '';
  const about = String(g.about || '').trim();
  const T = (k, d) => esc(String(g[k] || '').trim() || d);
  const main = acts[0], second = acts[1];
  const formAct = acts.find(a => a.href === '#contact');
  const anyAi = (m && m.ai) || gallery.some(x => x.ai);
  const stock = [m, ...gallery].filter(x => x && x.credit && !x.ai).map(x => x.credit);
  // The client's own logo: white over photos and dark grounds, or original colours on a white tile.
  const logo = g.logo && okUrl(g.logo.url) ? g.logo : null;
  const lgCls = logo ? (logo.mode === 'original' ? ' lg-orig' : ' lg-auto') : '';
  const brand = logo ? `<a class="brand has-lg" href="#top"><img src="${esc(logo.url)}" alt="${esc(name)}" decoding="async"></a>` : `<a class="brand" href="#top">${esc(name)}</a>`;
  const sig = c.embed ? t.sig.filter(x => x !== 'intro' && x !== 'cursor') : t.sig;
  // The word the knockout hero cuts out of the page: the first real word of the name.
  const kw = (String(name).split(/\s+/).find(w => w.replace(/[^\p{L}\p{N}]/gu, '').length >= 4) || String(name)).replace(/[^\p{L}\p{N}&'-]/gu, '').slice(0, 12) || 'Welcome';

  const btn = (a, cls, extra = '') => `<a class="btn ${cls}" href="${esc(a.href)}" data-fix="${a.k}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}${extra}>${a.k !== 'form' && a.k !== 'custom' ? svg(a.k) : ''}<span class="bl"><span>${esc(a.label)}</span>${t.sig.includes('roll') ? `<span aria-hidden="true">${esc(a.label)}</span>` : ''}</span></a>`;
  const ctas = (big) => `<div class="acts">${main ? btn(main, 'pri' + (big ? ' lg' : ''), t.sig.includes('magnetic') ? ' data-mag' : '') : ''}${second ? btn(second, 'ghost' + (big ? ' lg' : '')) : ''}</div>`;
  const socialRow = cls => social.length ? `<ul class="${cls}" data-fix="social" aria-label="${esc(name)} on social media">${social.map(s => `<li><a href="${esc(s.href)}" target="_blank" rel="noopener" data-goal="social_click">${svg(s.k)}<span>${esc(s.n)}</span></a></li>`).join('')}</ul>` : '';
  const media = (cls, attrs = '') => m.kind === 'video'
    ? `<video class="${cls}" id="bgv" autoplay muted loop playsinline preload="auto"${poster ? ` poster="${esc(poster)}"` : ''} aria-hidden="true"${attrs}><source src="${esc(m.url)}" type="video/mp4"></video>`
    : `<img class="${cls}" src="${esc(m.url)}" alt="" fetchpriority="high" decoding="async"${attrs}>`;
  const vt = m.kind === 'video' ? '<button class="vt" id="vt" type="button" aria-label="Pause background video">Pause</button>' : '';
  const h1 = `<h1 data-lines>${esc(g.headline || name)}</h1>`;
  const lead = g.intro ? `<p class="lead">${esc(g.intro)}</p>` : '';
  const factList = facts.length ? `<ul class="facts">${facts.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';

  // ---------- hero ----------
  const HERO = {
    cinema: () => `<section class="hero h-cinema on-media" data-fix="hero"><div class="hm-wrap" data-par="0.18">${media('hm')}</div><div class="wrap hc">${h1}${lead}${ctas()}${factList}</div>${vt}</section>`,
    poster: () => `<section class="hero h-poster on-media" data-fix="hero"><div class="hm-wrap" data-par="0.12">${media('hm')}</div><div class="wrap hc"><div class="hp-top">${lead}${ctas()}</div>${h1}${factList}</div>${vt}</section>`,
    center: () => `<section class="hero h-center on-media" data-fix="hero"><div class="hm-wrap" data-par="0.22">${media('hm kb')}</div><div class="wrap hc">${h1}${lead}${ctas()}${factList}</div>${vt}</section>`,
    split: () => `<section class="hero h-split" data-fix="hero"><div class="hs-copy"><div class="hs-in">${h1}${lead}${ctas()}${factList}</div></div><div class="hs-media" data-clip>${media('hm')}${vt}</div></section>`,
    frame: () => `<section class="hero h-frame" data-fix="hero"><div class="wrap hf-top">${h1}<div class="hf-side">${lead}${ctas()}</div></div><div class="wrap"><div class="hf-media" data-clip>${media('hm' + (t.sig.includes('kenburns') ? ' kb' : ''))}${vt}</div>${factList}</div></section>`,
    expand: () => `<section class="hero h-expand" data-fix="hero"><div class="wrap he-top">${h1}<div class="he-side">${lead}${ctas()}</div></div><div class="xp" data-expand><div class="xp-stage"><div class="xp-frame">${media('hm')}</div></div></div><div class="wrap">${factList}</div>${vt}</section>`,
    // the video plays inside giant cut-out letters; scrolling flies through them
    knockout: () => `<section class="hero h-knock" data-fix="hero" data-knock><div class="kn-stage"><div class="kn-media">${media('hm')}</div><div class="kn-mask" aria-hidden="true" style="--kc:${Math.max(4, kw.length)}"><span>${esc(kw)}</span></div><div class="wrap kn-copy">${h1}${lead}${ctas()}${factList}</div>${vt}</div></section>`,
    // full-screen media that settles into a framed print as you scroll
    shrink: () => `<section class="hero h-shrink on-media" data-fix="hero" data-shrink><div class="sh-stage"><div class="sh-frame">${media('hm')}</div><div class="wrap hc">${h1}${lead}${ctas()}${factList}</div>${vt}</div></section>`,
    // shutters snap open on the footage
    blinds: () => `<section class="hero h-cinema h-blinds on-media" data-fix="hero"><div class="hm-wrap" data-par="0.16">${media('hm')}</div><div class="bln" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map(n => `<i style="--n:${n}"></i>`).join('')}</div><div class="wrap hc">${h1}${lead}${ctas()}${factList}</div>${vt}</section>`,
    // a slow cross-fading slideshow of the hero and the gallery
    slides: () => {
      const more = gallery.map(x => x.url).filter(u => u !== heroImg && u !== m.url).slice(0, 4);
      const nav = more.length ? `<div class="sl-nav" role="group" aria-label="Photos">${[0, ...more.map((_, i) => i + 1)].map(i => `<button type="button" data-sl="${i}" aria-label="Photo ${i + 1}"${i ? '' : ' aria-current="true"'}><i></i></button>`).join('')}<button type="button" class="sl-p" aria-pressed="false">Pause</button></div>` : '';
      return `<section class="hero h-cinema h-slides on-media" data-fix="hero"${more.length ? ' data-slides' : ''}><div class="hm-wrap">${media('hm sl on' + (more.length ? '' : ' kb'))}${more.map(u => `<img class="hm sl" src="${esc(u)}" alt="" decoding="async">`).join('')}</div><div class="wrap hc">${h1}${lead}${ctas()}${factList}</div>${nav}${vt}</section>`;
    },
  };

  // ---------- sections ----------
  const svcTitle = T('servicesTitle', 'What we do');
  const SERVICES = {
    index: () => `<section class="sec sv-index" id="services" data-fix="services"><div class="wrap"><h2 data-rv>${svcTitle}</h2><ul class="idx" data-preview>${services.map((s, i) => `<li data-img="${esc(pic(i))}"><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</li>`).join('')}</ul></div><img class="pv" alt="" aria-hidden="true"></section>`,
    columns: () => `<section class="sec sv-cols" id="services" data-fix="services"><div class="wrap cols"><div class="cols-h"><h2 data-rv>${svcTitle}</h2>${g.intro ? `<p class="lede">${esc(String(g.intro).split('. ')[0].replace(/\.?$/, '.'))}</p>` : ''}</div><ul class="cl">${services.map(s => `<li data-rv><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</li>`).join('')}</ul></div></section>`,
    stack: () => `<section class="sec sv-stack" id="services" data-fix="services"><div class="wrap"><h2 data-rv>${svcTitle}</h2><div class="stk">${services.map((s, i) => `<article class="sc" style="--i:${i}"><div class="sc-t"><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</div>${pic(i) ? `<div class="sc-i"><img src="${esc(pic(i))}" alt="" loading="lazy" decoding="async" data-ip></div>` : ''}</article>`).join('')}</div></div></section>`,
    tiles: () => `<section class="sec sv-tiles" id="services" data-fix="services"><div class="wrap"><h2 data-rv>${svcTitle}</h2><ul class="tl">${services.map((s, i) => `<li class="ti" data-tilt>${pic(i) ? `<div class="ti-i"><img src="${esc(pic(i))}" alt="" loading="lazy" decoding="async" data-ip></div>` : ''}<div class="ti-t"><h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</div></li>`).join('')}</ul></div></section>`,
    accordion: () => `<section class="sec sv-acc" id="services" data-fix="services"><div class="wrap acc-w"><h2 data-rv>${svcTitle}</h2><div class="acc">${services.map((s, i) => `<details class="ac" name="svc"${i ? '' : ' open'}><summary><h3>${esc(s.t)}</h3><span class="pm" aria-hidden="true"></span></summary><div class="ac-b">${s.d ? `<p>${esc(s.d)}</p>` : '<p></p>'}${pic(i) ? `<img src="${esc(pic(i))}" alt="" loading="lazy" decoding="async">` : ''}</div></details>`).join('')}</div></div></section>`,
    pan: () => `<section class="sec sv-pan" id="services" data-fix="services" data-pan><div class="pan-stage"><div class="wrap"><h2 data-rv>${svcTitle}</h2></div><div class="pan-track">${services.map((s, i) => `<article class="pc">${pic(i) ? `<div class="pc-i"><img src="${esc(pic(i))}" alt="" loading="lazy" decoding="async"></div>` : ''}<h3>${esc(s.t)}</h3>${s.d ? `<p>${esc(s.d)}</p>` : ''}</article>`).join('')}</div></div></section>`,
  };
  const ABOUT = {
    statement: () => about ? `<section class="sec ab-st" id="about"><div class="wrap"><h2 class="ab-h">${T('aboutTitle', 'About ' + name)}</h2><p class="stmt" data-words>${esc(about)}</p></div></section>` : '',
    develops: () => about ? `<section class="sec ab-dv" id="about"><div class="wrap dv">${pic(1) ? `<div class="dv-i" data-develop><img src="${esc(pic(1))}" alt="" loading="lazy" decoding="async" data-ip></div>` : ''}<div class="dv-t"><h2 data-rv>${T('aboutTitle', 'About ' + name)}</h2><p class="lede" data-rv>${esc(about)}</p>${hours ? `<p class="hrs" data-rv>${esc(hours)}</p>` : ''}</div></div></section>` : '',
    split: () => about ? `<section class="sec ab-sp" id="about"><div class="wrap sp">${pic(1) ? `<div class="sp-i"><img src="${esc(pic(1))}" alt="" loading="lazy" decoding="async" data-ip></div>` : ''}<div class="sp-t"><h2 data-rv>${T('aboutTitle', 'About ' + name)}</h2><p class="stmt sp-s" data-words>${esc(about)}</p>${hours ? `<p class="hrs">${esc(hours)}</p>` : ''}</div></div></section>` : '',
    plain: () => about ? `<section class="sec ab-pl" id="about"><div class="wrap pl"><h2 data-rv>${T('aboutTitle', 'About ' + name)}</h2><p class="lede" data-rv>${esc(about)}</p></div></section>` : '',
  };
  const stepParts = s => { const [a, ...b] = String(s).split('|'); return { h: a.trim(), p: b.join('|').trim() }; };
  const howTitle = T('howTitle', 'How it works');
  const HOW = {
    pinned: () => steps.length ? `<section class="sec how-pin" id="how"><div class="wrap pin"><div class="pin-stage" aria-hidden="true">${steps.map((s, i) => pic(i + 2) || pic(i) ? `<img src="${esc(pic(i + 2) || pic(i))}" alt="" loading="lazy" decoding="async" data-step="${i}"${i ? '' : ' class="on"'}>` : '').join('')}</div><div class="pin-copy"><h2 data-rv>${howTitle}</h2><ol class="chap">${steps.map((s, i) => { const x = stepParts(s); return `<li data-chap="${i}"><span class="n">${i + 1}</span><h3>${esc(x.h)}</h3>${x.p ? `<p>${esc(x.p)}</p>` : ''}</li>`; }).join('')}</ol></div></div></section>` : '',
    line: () => steps.length ? `<section class="sec how-line" id="how"><div class="wrap"><h2 data-rv>${howTitle}</h2><div class="rail" data-rail><span class="rail-fill"></span></div><ol class="ln3">${steps.map((s, i) => { const x = stepParts(s); return `<li data-rv><span class="n">${i + 1}</span><h3>${esc(x.h)}</h3>${x.p ? `<p>${esc(x.p)}</p>` : ''}</li>`; }).join('')}</ol></div></section>` : '',
    big: () => steps.length ? `<section class="sec how-big" id="how"><div class="wrap"><h2 data-rv>${howTitle}</h2><ol class="bg3">${steps.map((s, i) => { const x = stepParts(s); return `<li data-rv><span class="n">${i + 1}</span><div><h3>${esc(x.h)}</h3>${x.p ? `<p>${esc(x.p)}</p>` : ''}</div></li>`; }).join('')}</ol></div></section>` : '',
  };
  const galTitle = T('galleryTitle', 'A closer look');
  const GALLERY = {
    wall: () => gallery.length >= 2 ? `<section class="sec gal-wall" id="gallery"><div class="wrap"><h2 data-rv>${galTitle}</h2><div class="wall">${gallery.slice(0, 6).map((x, i) => `<figure class="wi w${i % 6}" data-clip><img src="${esc(x.url)}" alt="${esc(x.alt || '')}" loading="lazy" decoding="async" data-ip></figure>`).join('')}</div></div></section>` : '',
    strip: () => gallery.length >= 2 ? `<section class="sec gal-strip" id="gallery"><div class="wrap"><h2 data-rv>${galTitle}</h2></div><div class="strip" tabindex="0" aria-label="Photos of ${esc(name)}, scroll sideways">${gallery.map(x => `<figure><img src="${esc(x.url)}" alt="${esc(x.alt || '')}" loading="lazy" decoding="async"></figure>`).join('')}</div></section>` : '',
    pan: () => gallery.length >= 3 ? `<section class="sec gal-pan" id="gallery" data-pan><div class="pan-stage"><div class="wrap"><h2 data-rv>${galTitle}</h2></div><div class="pan-track">${gallery.map((x, i) => `<figure class="gp${i % 2 ? ' wd' : ''}"><img src="${esc(x.url)}" alt="${esc(x.alt || '')}" loading="lazy" decoding="async"></figure>`).join('')}</div></div></section>` : GALLERY.strip(),
    masonry: () => gallery.length >= 3 ? `<section class="sec gal-mas" id="gallery"><div class="wrap"><h2 data-rv>${galTitle}</h2><div class="mas${gallery.length >= 6 ? '' : ' two'}">${(gallery.length >= 6 ? [0, 1, 2] : [0, 1]).map(c => `<div class="mc" data-colpar="${[-.05, .06, -.02][c]}">${gallery.filter((_, i) => i % (gallery.length >= 6 ? 3 : 2) === c).map((x, j) => `<figure class="mf${(c + j) % 2 ? ' tall' : ''}"><img src="${esc(x.url)}" alt="${esc(x.alt || '')}" loading="lazy" decoding="async"></figure>`).join('')}</div>`).join('')}</div></div></section>` : GALLERY.wall(),
    chapters: () => gallery.length >= 2 ? `<section class="gal-ch" id="gallery" aria-label="${galTitle}">${gallery.slice(0, 4).map(x => `<figure class="chp"><img src="${esc(x.url)}" alt="${esc(x.alt || '')}" loading="lazy" decoding="async"></figure>`).join('')}</section>` : '',
  };
  const ways = `<ul class="ways">${acts.filter(a => a.href !== '#contact').map(a => `<li><a href="${esc(a.href)}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}>${svg(a.k)}<span>${esc(a.label)}</span><small>${esc(a.detail || '')}</small></a></li>`).join('')}${hours ? `<li data-fix="hours"><div>${svg('book')}<span>Opening hours</span><small>${esc(hours)}</small></div></li>` : ''}</ul>`;
  const q = encodeURIComponent(name + (addr ? ', ' + addr : ', Durban'));
  const map = `<div class="map"><iframe title="Map showing ${esc(name)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${q}&z=15&output=embed"></iframe></div>`;
  const form = formAct ? `<form class="ask" id="contact" data-fix="form" onsubmit="event.preventDefault();this.querySelector('.note').textContent='This is a concept: once the site is live, this form sends straight to your inbox.'" data-goal="form_submit"><h3>${T('askTitle', 'Send us a message')}</h3>
<label>Your name<input name="name" autocomplete="name" required></label><label>Phone or email<input name="contact" autocomplete="tel" required></label><label>How can we help?<textarea name="msg"></textarea></label>
<button class="btn pri" type="submit"><span class="bl"><span>${esc(formAct.label)}</span>${t.sig.includes('roll') ? `<span aria-hidden="true">${esc(formAct.label)}</span>` : ''}</span></button><p class="note" role="status"></p></form>` : '';
  const contactTitle = T('contactTitle', 'Find us and get in touch');
  const FIND = {
    split: () => `<section class="sec find" id="find" data-fix="find"><div class="wrap fd"><div><h2 data-rv>${contactTitle}</h2><p class="lede">${addr ? esc(addr) : 'Call or message us for directions.'}</p>${ways}${socialRow('social')}</div>${map}</div>${form ? `<div class="wrap fd-form">${form}</div>` : ''}</section>`,
    finale: () => `<section class="sec finale" id="find" data-fix="find"><div class="wrap"><h2 class="fin-h" data-lines>${esc(g.finale || g.headline || name)}</h2>${ctas(true)}</div><div class="wrap fd"><div><h3 class="fd-h">${contactTitle}</h3><p class="lede">${addr ? esc(addr) : 'Call or message us for directions.'}</p>${ways}${socialRow('social')}</div>${map}</div>${form ? `<div class="wrap fd-form">${form}</div>` : ''}</section>`,
  };
FIND.marquee = () => main ? `<section class="sec finale fm" id="find" data-fix="find"><div class="mq bigmq"><a class="bigmq-a" href="${esc(main.href)}" data-goal="${main.goal}"${main.ext ? ' target="_blank" rel="noopener"' : ''} aria-label="${esc(main.label)}"><span class="mq-track">${[0, 1].map(r => `<span class="mq-row" aria-hidden="true">${[0, 1, 2].map(() => `<span>${esc(main.label)}</span><i></i>`).join('')}</span>`).join('')}</span></a><button class="mq-p" type="button" aria-pressed="false">Pause</button></div><div class="wrap fd"><div><h2 class="fd-h" data-rv>${contactTitle}</h2><p class="lede">${addr ? esc(addr) : 'Call or message us for directions.'}</p>${ways}${socialRow('social')}</div>${map}</div>${form ? `<div class="wrap fd-form">${form}</div>` : ''}</section>` : FIND.finale();
  const MARQUEE = () => services.length ? `<section class="mq" aria-label="Services"><div class="mq-track"><div class="mq-row">${services.map(s => `<span>${esc(s.t)}</span>`).join('')}</div><div class="mq-row" aria-hidden="true">${services.map(s => `<span>${esc(s.t)}</span>`).join('')}</div></div><button class="mq-p" type="button" aria-pressed="false">Pause</button></section>` : '';

  const body = t.parts.map(p => {
    const [k, v] = p.split(':');
    if (k === 'marquee') return MARQUEE();
    if (k === 'services') return services.length ? SERVICES[v]() : '';
    if (k === 'about') return ABOUT[v]();
    if (k === 'how') return HOW[v]();
    if (k === 'gallery') return GALLERY[v]();
    if (k === 'find') return FIND[v]();
    return '';
  }).join('\n');
  const nav = [services.length && ['#services', 'Services'], about && ['#about', 'About'], steps.length && ['#how', howTitle.length < 18 ? howTitle : 'How it works'], gallery.length >= 2 && ['#gallery', 'Gallery'], ['#find', 'Visit']].filter(Boolean);
  const credits = [stock.length ? (m.kind === 'video' && m.credit && !m.ai ? 'Video' : 'Photos') + ' from Pixabay (' + [...new Set(stock)].slice(0, 3).join(', ') + ').' : '', anyAi ? 'Some images were created with AI for this concept and are not photographs of ' + name + '.' : ''].filter(Boolean).join(' ');

  const headerOnMedia = /^(cinema|poster|center|blinds|slides|shrink)$/.test(t.hero);
  const dock = acts.filter(a => a.k !== 'custom').slice(0, 3);
  const SHORT = { form: 'Enquire', call: 'Call', whatsapp: 'WhatsApp', email: 'Email', book: 'Book', directions: 'Directions' };

  return `<!DOCTYPE html><html lang="en-ZA" class="tp-${id}${t.dark ? ' dark' : ''}${lgCls}${sig.map(x => ' sig-' + x).join('')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)}${main ? ' | ' + esc(main.label) : ''}</title>
<meta name="robots" content="noindex,nofollow"><meta name="description" content="${esc(String(g.intro || g.headline || name).slice(0, 158))}">
<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(g.headline || '')}"><meta name="theme-color" content="${P.g}">${heroImg ? `<meta property="og:image" content="${esc(heroImg)}">` : ''}
<script>document.documentElement.classList.add('js')</script>${logo ? `<link rel="icon" href="${esc(logo.url)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?${t.q}&display=swap" rel="stylesheet">
${heroImg ? `<link rel="preload" as="image" href="${esc(heroImg)}" fetchpriority="high">` : ''}
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<style>
/* Premium concept template: ${t.name} · hero ${t.hero} · ${t.parts.join(' · ')} */
:root{--a:${accent};--oa:${onA};--g:${P.g};--t:${P.t};--m:${P.m};--l:${P.l};--s:${P.s};--d:${P.d};--od:${P.od};--odm:${P.odm};
--fh:${t.h};--fb:${t.b};--fm:${t.mono || t.b};--dw:${t.dw};--tr:${t.tr};--lh:${t.lh};--wdth:${t.wdth || 100};--tt:${t.upper ? 'uppercase' : 'none'};--rad:${t.rad}px;--rbtn:${t.rbtn}px;
--accent:${accent};--on-accent:${onA};--ink:#14181a;--ink-2:#3d4547;--paper:#f6f5f2;--paper-2:#ecebe6;--card:#ffffff;--on-dark:#f3f1ec;--on-dark-2:#c9cdcc;--line:#d9d6cf;--line-dark:#3a4244;--scrim:#0c1113;--shadow:#14181a26;--r:${Math.min(t.rad, 16)}px;--r-btn:${t.rbtn}px;--ease:cubic-bezier(.22,1,.36,1);
--gut:clamp(20px,4vw,56px);--t-mega:clamp(3.2rem,1rem + 9vw,10rem);--t-xl:clamp(2.6rem,1.2rem + 5vw,6.2rem);--t-l:clamp(1.9rem,1.2rem + 2.4vw,3.4rem);--t-m:clamp(1.25rem,1.1rem + .6vw,1.7rem);--pad:clamp(80px,11vw,168px)}
${CHROME_CSS}
${BASE_CSS}
</style></head><body>
<a class="skip" href="#top">Skip to the page</a>
${noticeBar(name, domain, review, issues.length)}
${sig.includes('intro') ? `<div class="intro" aria-hidden="true"><div class="intro-m">${logo ? `<img src="${esc(logo.url)}" alt="">` : `<span>${esc(name)}</span>`}</div></div>` : ''}${sig.includes('progress') ? '<div class="spb" aria-hidden="true"></div>' : ''}${sig.includes('cursor') ? '<div class="cur" aria-hidden="true"></div>' : ''}
<div id="site" tabindex="-1">
<header class="hdr${headerOnMedia ? ' over' : ''}"><div class="wrap hdr-in">${brand}<nav aria-label="Main">${nav.map(([h, n]) => `<a class="ln" href="${h}">${esc(n)}</a>`).join('')}${main ? btn(main, 'pri sm') : ''}</nav></div></header>
<main id="top">
${HERO[t.hero]()}
${body}
</main>
<footer class="ft"><div class="wrap ft-in"><div>${logo ? `<img class="ft-lg" src="${esc(logo.url)}" alt="${esc(name)}" loading="lazy">` : `<b class="ft-n">${esc(name)}</b>`}<p>${esc(g.intro ? String(g.intro).split('. ')[0].replace(/\.?$/, '.') : '')}</p>${socialRow('social')}</div><div><b>Visit</b><p>${addr ? esc(addr) : 'Durban, KwaZulu-Natal'}${hours ? `<br>${esc(hours)}` : ''}</p></div><div><b>Contact</b><p>${phone ? `<a href="tel:${esc(digits(phone))}">${esc(phone)}</a><br>` : ''}${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : ''}</p></div>
<div class="fine"><span>&copy; ${new Date().getFullYear()} ${esc(name)}</span><span>${esc(credits)} Concept website by MiraiStack.</span></div></div></footer>
${dock.length ? `<div class="dock">${dock.map((a, i) => `<a class="btn ${i ? 'ghost' : 'pri'}" href="${esc(a.href)}" data-goal="${a.goal}"${a.ext ? ' target="_blank" rel="noopener"' : ''}>${a.k !== 'form' ? svg(a.k) : ''}<span>${esc(a.label.length > 9 ? SHORT[a.k] : a.label)}</span></a>`).join('')}</div>` : ''}
</div>
${review}
<script>
(()=>{${CHROME_JS}
})();
${MOTION_JS}
</script>
</body></html>`;
}

// Shared layout and component CSS. Template tokens: --g ground, --t text, --m muted,
// --l line, --s surface, --d dark band, --a accent.
const BASE_CSS = String.raw`
*{box-sizing:border-box}html,body{overflow-x:clip}html{scroll-behavior:smooth}
body{margin:0;background:var(--g);color:var(--t);font:400 clamp(1rem,.95rem + .2vw,1.125rem)/1.6 var(--fb);-webkit-font-smoothing:antialiased;transition:background-color .9s var(--ease)}
::selection{background:var(--a);color:var(--oa)}
img,video{display:block;max-width:100%}
a{color:inherit}
.wrap{width:min(1280px,100% - 2*var(--gut));margin-inline:auto}
h1,h2,h3{font-family:var(--fh);font-weight:var(--dw);line-height:var(--lh);letter-spacing:var(--tr);text-transform:var(--tt);font-variation-settings:"wdth" var(--wdth);margin:0;text-wrap:balance;overflow-wrap:break-word;min-width:0}
h2{font-size:var(--t-xl);max-width:16ch;margin-bottom:clamp(32px,5vw,72px)}
h3{font-size:var(--t-m);line-height:1.15}
p{text-wrap:pretty;margin:0}
.lede{color:var(--m);font-size:clamp(1.05rem,1rem + .3vw,1.3rem);max-width:52ch;line-height:1.55}
.ic{width:20px;height:20px;flex:none}
.skip{position:absolute;left:12px;top:-60px;z-index:99;padding:12px 16px;background:var(--t);color:var(--g);border-radius:8px}.skip:focus{top:12px}
:focus-visible{outline:3px solid var(--a);outline-offset:3px;transition:none}
/* buttons: fill grows from the side the pointer enters */
.btn{position:relative;isolation:isolate;overflow:clip;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:52px;padding:0 26px;border-radius:var(--rbtn);font:500 16px/1 var(--fb);text-decoration:none;white-space:nowrap;border:1.5px solid currentColor;transition:transform .35s var(--ease),color .35s var(--ease),border-color .35s var(--ease)}
.btn::before{content:"";position:absolute;inset:0;z-index:-1;background:var(--t);clip-path:circle(0% at var(--mx,50%) var(--my,50%));transition:clip-path .6s var(--ease)}
.btn.pri{background:var(--a);border-color:var(--a);color:var(--oa)}
.btn.ghost{color:inherit}
.btn.lg{min-height:64px;padding:0 36px;font-size:18px}.btn.sm{min-height:44px;padding:0 20px;font-size:15px}
@media(hover:hover){.btn:hover::before{clip-path:circle(150% at var(--mx,50%) var(--my,50%))}.btn:hover{color:var(--g);border-color:var(--t)}.btn:hover .ic{transform:translateX(2px)}}
.btn:active{transform:scale(.985)}.btn .ic{transition:transform .35s var(--ease)}
.bl{display:inline-grid;overflow:clip;line-height:1.2}.bl>span{grid-area:1/1;transition:transform .5s var(--ease)}.bl>span+span{transform:translateY(110%)}
@media(hover:hover){.btn:hover .bl>span:first-child{transform:translateY(-110%)}.btn:hover .bl>span+span{transform:none}}
.on-media .btn.ghost,.hdr.over:not(.solid) .btn.ghost{color:#fff}
/* header */
.hdr{position:sticky;top:0;z-index:40;color:var(--t);transition:background-color .4s var(--ease),color .4s var(--ease),box-shadow .4s var(--ease)}
.hdr.over{margin-bottom:-76px;color:#fff}
.hdr.solid{background:var(--g);color:var(--t);box-shadow:0 1px 0 var(--l)}
.hdr-in{display:flex;align-items:center;justify-content:space-between;gap:24px;min-height:76px}
.brand{font:var(--dw) clamp(18px,1.4vw,22px)/1.1 var(--fh);letter-spacing:var(--tr);text-transform:var(--tt);text-decoration:none;max-width:22ch}
nav{display:flex;align-items:center;gap:28px}
.ln{text-decoration:none;font-size:15px;font-weight:500;background:linear-gradient(currentColor 0 0) left bottom/0% 1px no-repeat;padding-bottom:2px;transition:background-size .45s var(--ease)}
.ln:hover{background-size:100% 1px}
/* heroes */
.hero{position:relative;isolation:isolate}
.hm{width:100%;height:100%;object-fit:cover}
.hm-wrap{position:absolute;inset:0;z-index:-2;overflow:clip}
.hm-wrap .hm{transform:scale(1.06);will-change:transform}
.on-media{min-height:max(620px,100svh);display:grid;align-items:end;color:#fff;background:var(--d)}
.on-media h1,.on-media .lead,.on-media .facts{text-shadow:0 1px 24px #0006}
.hc{padding:128px 0 clamp(40px,6vw,80px)}
.hero h1{font-size:clamp(2.6rem,1rem + 4.6vw,6.4rem);max-width:15ch}
.lead{font-size:clamp(1.1rem,1rem + .45vw,1.4rem);max-width:44ch;margin:28px 0 36px;line-height:1.5}
.on-media .lead{color:#f2f2f0}
.acts{display:flex;flex-wrap:wrap;gap:12px}
.facts{list-style:none;display:flex;flex-wrap:wrap;gap:8px 32px;margin:40px 0 0;padding:0;font-size:15px;opacity:.88}
.h-cinema::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(to top,#000c 0%,#0007 38%,#0000 62%),linear-gradient(to right,#0008,#0000 55%)}
.h-poster::after{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(to top,#000e 8%,#0004 50%,#0006)}
.h-poster h1{font-size:clamp(3rem,1rem + 6.6vw,8.6rem);max-width:20ch;line-height:.88}
.hp-top{display:flex;flex-wrap:wrap;align-items:end;justify-content:space-between;gap:24px;margin-bottom:clamp(24px,4vw,56px)}.hp-top .lead{margin:0}
.h-center{place-items:center;text-align:center}.h-center .hc{padding-block:140px 96px}.h-center h1{margin-inline:auto}.h-center .lead{margin-inline:auto}.h-center .acts,.h-center .facts{justify-content:center}
.h-center::after{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(70% 60% at 50% 55%,#0009,#0003 70%,#0002)}
.kb{animation:kb 22s ease-in-out infinite alternate}
@keyframes kb{to{transform:scale(1.14) translate3d(-1.5%,-1%,0)}}
.h-split{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);min-height:max(640px,100svh)}
.hs-copy{display:grid;align-items:end;padding:120px var(--gut) clamp(48px,6vw,88px)}
.hs-in{max-width:620px;margin-left:auto;width:100%}
.h-split h1{font-size:clamp(2.4rem,1rem + 3.4vw,5rem)}
.hero h1{hyphens:auto;-webkit-hyphens:auto}
.hs-media{position:relative;overflow:clip;min-height:420px}
.hs-media .hm{position:absolute;inset:0}
.h-frame{padding-top:clamp(108px,10vw,136px)}
.hf-top,.he-top{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,4fr);gap:clamp(24px,4vw,64px);align-items:end;margin-bottom:clamp(24px,3vw,44px)}
.hf-top h1,.he-top h1{font-size:clamp(2.4rem,1rem + 3.8vw,5.4rem);max-width:15ch}
.hf-side .lead,.he-side .lead{margin-top:0;color:var(--m)}
.hf-media{position:relative;aspect-ratio:16/8;border-radius:var(--rad);overflow:clip;background:var(--l)}
.hf-media .hm{position:absolute;inset:0}
.hf-media+.facts,.h-expand .facts{color:var(--m);opacity:1}
.h-expand{padding-top:clamp(108px,10vw,136px)}
.xp{height:190vh;margin-top:8px}
.xp-stage{position:sticky;top:0;height:100svh;display:grid;place-items:center;overflow:clip}
.xp-frame{position:relative;width:100%;height:100%;clip-path:inset(var(--xi,12%) var(--xs,22%) round var(--xr,18px));will-change:clip-path}
.xp-frame .hm{position:absolute;inset:0;transform:scale(var(--xm,1.25))}
.vt{position:absolute;right:var(--gut);bottom:24px;z-index:3;min-height:40px;padding:0 16px;border-radius:999px;border:1px solid #fff9;background:#0008;color:#fff;font:500 14px/1 var(--fb);cursor:pointer}
.vt:hover{background:#000c}
/* line-mask headline entrance */
.lm{display:block;overflow:clip;padding-bottom:.08em;margin-bottom:-.08em}
.li{display:block}
.js.go-ready [data-lines] .li{transform:translateY(108%)}
.js.go [data-lines] .li{transform:none;transition:transform .9s var(--ease) calc(var(--i) * 90ms + 120ms)}
.js.go-ready .hero .lead,.js.go-ready .hero .acts,.js.go-ready .hero .facts,.js.go-ready .hf-side,.js.go-ready .he-side{opacity:0;transform:translateY(14px)}
.js.go .hero .lead,.js.go .hero .acts,.js.go .hero .facts,.js.go .hf-side,.js.go .he-side{opacity:1;transform:none;transition:opacity .7s var(--ease) .45s,transform .7s var(--ease) .45s}
/* reveals: few, and never hidden without script */
.js [data-rv]{opacity:0;transform:translateY(18px);transition:opacity .9s var(--ease),transform .9s var(--ease)}
.js [data-rv].in{opacity:1;transform:none}
.js [data-clip]{clip-path:inset(100% 0 0 0);transition:clip-path 1.3s var(--ease)}
.js [data-clip].in{clip-path:inset(0)}
.js [data-develop] img{filter:grayscale(1) contrast(.7) brightness(1.25);transform:scale(1.04);transition:filter 1.8s var(--ease),transform 1.8s var(--ease)}
.js [data-develop].in img{filter:none;transform:none}
/* sections */
.sec{padding:var(--pad) 0}
.dark .sec:nth-of-type(even),.sec.alt{background:var(--s)}
.idx{list-style:none;margin:0;padding:0;border-top:1px solid var(--l)}
.idx li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:baseline;padding:clamp(22px,3vw,36px) 0;border-bottom:1px solid var(--l);transition:padding .5s var(--ease)}
.idx h3{font-size:var(--t-l);line-height:1;background:linear-gradient(var(--a) 0 0) left 92%/0% 2px no-repeat;transition:background-size .5s var(--ease)}
.idx p{color:var(--m);max-width:44ch}
@media(hover:hover){.idx li:hover h3{background-size:100% 2px}}
.pv{position:fixed;left:0;top:0;width:280px;aspect-ratio:4/5;object-fit:cover;border-radius:var(--rad);pointer-events:none;z-index:30;opacity:0;transform:translate3d(-999px,-999px,0) scale(.9);transition:opacity .3s var(--ease);will-change:transform}
.pv.on{opacity:1}
.cols{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,6vw,96px);align-items:start}
.cols-h{position:sticky;top:110px}.cols-h h2{font-size:var(--t-l);margin-bottom:20px}
.cl{list-style:none;margin:0;padding:0}
.cl li{padding:28px 0;border-top:1px solid var(--l)}.cl li:last-child{border-bottom:1px solid var(--l)}
.cl h3{margin-bottom:8px}.cl p{color:var(--m)}
.stk{display:grid;gap:clamp(16px,3vw,28px)}
.sc{position:sticky;top:calc(96px + var(--i) * 18px);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:min(64vh,560px);background:var(--s);border:1px solid var(--l);border-radius:var(--rad);overflow:clip;transform-origin:50% 0;will-change:transform}
.sc-t{padding:clamp(28px,4vw,56px);display:flex;flex-direction:column;justify-content:space-between;gap:24px}
.sc-t h3{font-size:var(--t-l)}.sc-t p{color:var(--m);max-width:40ch}
.sc-i{position:relative}.sc-i img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.sv-pan{padding-bottom:0}
.pan-track{display:flex;gap:clamp(16px,2vw,28px);padding:0 var(--gut) var(--pad);overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}
.pan-track::-webkit-scrollbar{display:none}
.pc{flex:0 0 min(78vw,420px);scroll-snap-align:start}
.pc-i{aspect-ratio:4/5;border-radius:var(--rad);overflow:clip;margin-bottom:20px;background:var(--l)}.pc-i img{width:100%;height:100%;object-fit:cover;transition:transform .8s var(--ease)}
@media(hover:hover){.pc:hover .pc-i img{transform:scale(1.03)}}
.pc h3{margin-bottom:8px}.pc p{color:var(--m)}
.pan-on .pan-track{overflow:visible;scroll-snap-type:none;will-change:transform}
.pan-on .pan-stage{position:sticky;top:0;height:100svh;display:flex;flex-direction:column;justify-content:center;padding-top:76px;overflow:clip}
.pan-on .pan-stage h2{margin-bottom:clamp(24px,3vw,48px)}
.ab-h{font:500 16px/1.4 var(--fb);letter-spacing:0;text-transform:none;color:var(--m);margin-bottom:28px;max-width:none}
.stmt{font:var(--dw) var(--t-l)/1.16 var(--fh);letter-spacing:var(--tr);text-transform:none;font-variation-settings:"wdth" var(--wdth);max-width:28ch}
.stmt .wd{color:color-mix(in srgb,var(--t) calc(var(--p,1) * 100%),var(--l));transition:color .3s linear}
.dv{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);gap:clamp(32px,6vw,96px);align-items:center}
.dv-i{aspect-ratio:4/5;border-radius:var(--rad);overflow:clip}.dv-i img{width:100%;height:100%;object-fit:cover}
.dv-t h2{font-size:var(--t-l)}.hrs{margin-top:24px;font-weight:500}
.pl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,6vw,96px);align-items:start}.pl h2{font-size:var(--t-l)}
.pin{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,6vw,96px)}
.pin-stage{position:sticky;top:96px;height:calc(100svh - 140px);border-radius:var(--rad);overflow:clip;background:var(--l)}
.pin-stage img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transform:scale(1.04);transition:opacity .9s var(--ease),transform 1.4s var(--ease)}
.pin-stage img.on{opacity:1;transform:none}
.pin-copy h2{font-size:var(--t-l)}
.chap{list-style:none;margin:0;padding:0}
.chap li{min-height:62vh;display:flex;flex-direction:column;justify-content:center;gap:12px;opacity:.35;transition:opacity .6s var(--ease)}
.chap li.on,.chap li:first-child:not(.off){opacity:1}
.n{font:500 14px/1 var(--fm);color:var(--a)}
.chap h3{font-size:var(--t-l)}.chap p{color:var(--m);max-width:40ch}
.rail{height:2px;background:var(--l);margin-bottom:40px;overflow:clip}
.rail-fill{display:block;height:100%;background:var(--a);transform-origin:0 50%;transform:scaleX(var(--p,1))}
.ln3,.bg3{list-style:none;margin:0;padding:0;display:grid;gap:clamp(24px,4vw,56px)}
.ln3{grid-template-columns:repeat(3,minmax(0,1fr))}
.ln3 h3{margin:16px 0 8px}.ln3 p{color:var(--m)}
.bg3 li{display:grid;grid-template-columns:minmax(80px,2fr) minmax(0,8fr);gap:24px;align-items:start;padding-top:28px;border-top:1px solid var(--l)}
.bg3 .n{font:var(--dw) var(--t-xl)/.8 var(--fh);color:var(--a)}
.bg3 h3{font-size:var(--t-l);margin-bottom:10px}.bg3 p{color:var(--m);max-width:52ch}
.wall{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:clamp(12px,1.6vw,24px)}
.wi{margin:0;border-radius:var(--rad);overflow:clip;background:var(--l)}.wi img{width:100%;height:100%;object-fit:cover;transition:transform .8s var(--ease)}
@media(hover:hover){.wi:hover img{transform:scale(1.03)}}
.w0{grid-column:1/8;aspect-ratio:7/5}.w1{grid-column:8/13;aspect-ratio:4/5;align-self:end}.w2{grid-column:2/6;aspect-ratio:4/5}.w3{grid-column:6/13;aspect-ratio:3/2}.w4{grid-column:1/7;aspect-ratio:3/2}.w5{grid-column:7/12;aspect-ratio:1}
.strip{display:flex;gap:16px;overflow-x:auto;padding:0 var(--gut);scroll-snap-type:x mandatory;scrollbar-width:thin}
.strip figure{margin:0;flex:0 0 min(70vw,520px);aspect-ratio:4/3;border-radius:var(--rad);overflow:clip;scroll-snap-align:start}.strip img{width:100%;height:100%;object-fit:cover}
.gal-ch{position:relative}
.chp{margin:0;position:sticky;top:0;height:100svh;overflow:clip}.chp img{width:100%;height:100%;object-fit:cover}
.mq{position:relative;border-block:1px solid var(--l);padding:clamp(20px,3vw,36px) 0;overflow:clip}
.mq-track{display:flex;width:max-content;animation:mq 32s linear infinite}
.mq-row{display:flex;gap:clamp(28px,4vw,64px);padding-right:clamp(28px,4vw,64px)}
.mq-row span{font:var(--dw) var(--t-l)/1 var(--fh);text-transform:var(--tt);white-space:nowrap}
.mq-row span:nth-child(even){color:var(--a)}
@keyframes mq{to{transform:translateX(-50%)}}
.mq.paused .mq-track{animation-play-state:paused}
.mq-p{position:absolute;right:var(--gut);bottom:8px;min-height:32px;padding:0 12px;border-radius:999px;border:1px solid var(--l);background:var(--g);color:var(--t);font:500 13px/1 var(--fb);cursor:pointer}
.fd{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(32px,5vw,80px);align-items:stretch}
.fd h2{font-size:var(--t-l)}.fd-h{font-size:var(--t-l);margin-bottom:12px}
.finale .fin-h{font-size:var(--t-xl);max-width:16ch;margin-bottom:40px}
.finale .acts{margin-bottom:var(--pad)}
.map{border-radius:var(--rad);overflow:clip;border:1px solid var(--l);min-height:380px;background:var(--l)}.map iframe{width:100%;height:100%;min-height:380px;border:0;display:block}
.dark .map iframe{filter:grayscale(.6) invert(.9) hue-rotate(180deg)}
.ways{list-style:none;padding:0;margin:32px 0 0}
.ways li{border-bottom:1px solid var(--l)}.ways li:first-child{border-top:1px solid var(--l)}
.ways a,.ways div{display:flex;align-items:center;gap:16px;padding:16px 0;text-decoration:none;min-height:60px}
.ways a span,.ways div span{font-weight:500}.ways small{margin-left:auto;color:var(--m);font-size:15px;text-align:right}
.ways .ic{color:var(--a);transition:transform .35s var(--ease)}
@media(hover:hover){.ways a:hover .ic{transform:translateX(4px)}.ways a:hover span{text-decoration:underline;text-underline-offset:5px;text-decoration-color:var(--a)}}
.social{list-style:none;padding:0;margin:24px 0 0;display:flex;flex-wrap:wrap;gap:8px}
.social a{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:1px solid var(--l);border-radius:999px;text-decoration:none;font-size:15px;font-weight:500;transition:border-color .3s var(--ease),transform .3s var(--ease)}
.social a:hover{border-color:var(--t);transform:translateY(-2px)}
.fd-form{margin-top:clamp(40px,6vw,80px)}
.ask{display:grid;gap:16px;max-width:720px;padding:clamp(24px,4vw,48px);border:1px solid var(--l);border-radius:var(--rad);background:var(--s)}
.ask h3{margin-bottom:8px}
.ask label{display:grid;gap:8px;font-weight:500;font-size:15px}
.ask input,.ask textarea{font:inherit;font-size:16px;padding:14px 16px;border:1px solid var(--l);border-radius:calc(var(--rad) / 2 + 4px);background:var(--g);color:var(--t);transition:border-color .3s}
.ask input:hover,.ask textarea:hover{border-color:var(--m)}.ask input:focus-visible,.ask textarea:focus-visible{outline:3px solid var(--a);outline-offset:1px;border-color:var(--a)}
.ask textarea{min-height:120px;resize:vertical}.ask .btn{justify-self:start}
.ask .note{font-size:14px;color:var(--m);min-height:1lh}
.ft{background:var(--d);color:var(--odm);padding:clamp(56px,8vw,96px) 0 120px;font-size:15px}
.ft-in{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr);gap:40px}
.ft b{display:block;color:var(--od);margin-bottom:10px;font-weight:500}.ft .ft-n{font:var(--dw) var(--t-m)/1.1 var(--fh);text-transform:var(--tt)}
.ft p{margin:0 0 8px}.ft a{text-decoration:none}.ft a:hover{text-decoration:underline}
.ft .social a{border-color:#ffffff2e;color:var(--od)}
.fine{grid-column:1/-1;border-top:1px solid #ffffff22;padding-top:20px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px 24px;font-size:13px}
#review{background:var(--paper);color:var(--ink);--g:var(--paper);--t:var(--ink);--m:var(--ink-2);--l:var(--line);--s:var(--card)}
.dock{position:fixed;inset:auto 0 0;z-index:45;display:none;gap:8px;padding:8px 12px calc(8px + env(safe-area-inset-bottom));background:var(--g);border-top:1px solid var(--l)}
.dock .btn{flex:1;min-height:48px;padding:0 10px;font-size:15px;gap:6px}
.dock{transition:transform .45s var(--ease),visibility 0s}.dock.wait{transform:translateY(110%);visibility:hidden;transition:transform .45s var(--ease),visibility 0s .45s}
.tp-campus h1,.tp-campus .stmt{font-variation-settings:"wght" var(--sw,700)}
.tp-ledger .n,.tp-ledger .facts{font-family:var(--fm)}
/* ---- client logo ---- */
.brand.has-lg{display:block;line-height:0}
.brand.has-lg img{height:clamp(30px,2.6vw,42px);width:auto;max-width:min(210px,42vw);object-fit:contain;transition:filter .4s var(--ease)}
.lg-auto .hdr.over:not(.solid) .brand img,.lg-auto.dark .brand img,.lg-auto .ft-lg,.lg-auto .intro img{filter:brightness(0) invert(1)}
.lg-orig .hdr.over:not(.solid) .brand img,.lg-orig.dark .brand img,.lg-orig .ft-lg,.lg-orig .intro img{background:#fff;padding:6px 10px;border-radius:8px}
.ft-lg{display:block;height:46px;width:auto;max-width:230px;object-fit:contain;margin-bottom:16px}
/* ---- intro screen: their logo, then a wipe up ---- */
.intro{display:none}
.js .intro{display:grid;position:fixed;inset:0;z-index:100;place-items:center;background:var(--d);color:var(--od);clip-path:inset(0 0 0 0);transition:clip-path 1.1s cubic-bezier(.76,0,.24,1);animation:intro-safety 0s 4.5s forwards}
.intro.out{clip-path:inset(0 0 100% 0)}
@keyframes intro-safety{to{visibility:hidden}}
.intro-m{animation:intro-in 1s var(--ease) both}
.intro-m img{height:clamp(52px,8vw,96px);width:auto;max-width:64vw;object-fit:contain}
.intro-m span{font:var(--dw) var(--t-l)/1 var(--fh);letter-spacing:var(--tr);text-transform:var(--tt)}
@keyframes intro-in{from{opacity:0;transform:translateY(18px) scale(.97)}}
/* ---- scroll progress line and cursor ---- */
.spb{position:fixed;inset:0 0 auto;height:3px;z-index:60;background:var(--a);transform-origin:0 50%;transform:scaleX(0);pointer-events:none}
.cur{position:fixed;left:0;top:0;z-index:90;width:38px;height:38px;margin:-19px 0 0 -19px;border:1.5px solid #fff;border-radius:50%;pointer-events:none;mix-blend-mode:difference;opacity:0;transition:width .35s var(--ease),height .35s var(--ease),margin .35s var(--ease),opacity .3s,background-color .35s}
.cur.on{opacity:1}.cur.big{width:76px;height:76px;margin:-38px 0 0 -38px;background:#fff}
/* ---- knockout hero (static by default: phones, reduced motion, no script) ---- */
.h-knock{background:var(--g)}
.kn-stage{position:relative;padding-top:84px}
.kn-media,.kn-mask{position:absolute;left:0;right:0;top:84px;height:min(56svh,580px)}
.kn-media{overflow:clip}.kn-media .hm{position:absolute;inset:0}
.kn-mask{display:grid;place-items:center;background:var(--g);mix-blend-mode:screen;overflow:clip}
.dark .kn-mask{mix-blend-mode:multiply}
.kn-mask span{display:block;font:var(--dw) min(calc(158vw / var(--kc)),44svh)/.82 var(--fh);letter-spacing:-.045em;text-transform:uppercase;font-variation-settings:"wdth" var(--wdth);color:#000;white-space:nowrap;transform-origin:50% 52%}
.dark .kn-mask span{color:#fff}
.kn-copy{position:relative;padding:calc(min(56svh,580px) + 40px) 0 clamp(48px,6vw,88px)}
.kn-live .h-knock{height:250vh}
.kn-live .kn-stage{position:sticky;top:0;height:100svh;padding:0;overflow:clip}
.kn-live .kn-media,.kn-live .kn-mask{inset:0;height:auto}
.kn-live .kn-mask{place-items:start center;padding-top:max(96px,13svh)}
.kn-live .kn-mask span{font-size:min(calc(150vw / var(--kc)),40svh);will-change:transform}
.kn-live .kn-copy{position:absolute;left:0;right:0;bottom:0;padding:0 0 clamp(28px,4vw,56px);transition:color .6s var(--ease)}
.kn-live .h-knock h1{font-size:clamp(2.2rem,1rem + 2.8vw,4.4rem);max-width:18ch}
.kn-live .h-knock .lead{margin:16px 0 24px;max-width:52ch}
.kn-live .h-knock .facts{margin-top:24px}
.h-knock.kn-open .kn-copy{color:#fff}.h-knock.kn-open .kn-copy :is(h1,.lead,.facts){text-shadow:0 1px 24px #0007}.h-knock.kn-open .btn.ghost{color:#fff}
/* ---- shrink hero ---- */
.sh-frame{position:absolute;inset:0;z-index:-2;overflow:clip}
.sh-frame::after{content:"";position:absolute;inset:0;background:linear-gradient(to top,#000b 0%,#0006 40%,#0000 66%),linear-gradient(to right,#0007,#0000 55%)}
.sh-frame .hm{position:absolute;inset:0}
.h-shrink .hc{position:relative}
.sh-live .h-shrink{display:block;height:175vh;min-height:0;background:var(--g)}
.sh-live .sh-stage{position:sticky;top:0;height:100svh;display:grid;align-items:end;overflow:clip}
.sh-live .sh-frame{clip-path:inset(var(--si,0%) var(--ss,0%) round var(--sr,0px));will-change:clip-path}
.sh-live .sh-frame .hm{transform:scale(var(--sm,1.12))}
.sh-live .h-shrink .hc{transform:translate3d(0,var(--sy,0px),0);padding-inline:clamp(24px,4vw,64px)}
/* ---- shutters ---- */
.bln{display:none}
.go-ready .bln{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));position:absolute;inset:0;z-index:0;pointer-events:none}
.bln i{background:var(--g);transform-origin:50% 0}.bln i:nth-child(even){transform-origin:50% 100%}
.go .bln i{transform:scaleY(0);transition:transform 1.15s cubic-bezier(.76,0,.24,1) calc(var(--n) * 70ms)}
.h-blinds .hc{position:relative;z-index:1}
/* ---- slideshow hero ---- */
.h-slides .sl{position:absolute;inset:0;opacity:0;transition:opacity 1.8s var(--ease);animation:kb 24s ease-in-out infinite alternate}
.h-slides .sl.on{opacity:1}
.sl-nav{position:absolute;right:var(--gut);top:50%;transform:translateY(-50%);z-index:2;display:grid;gap:6px;justify-items:center}
.sl-nav button[data-sl]{width:28px;height:40px;display:grid;place-items:center;background:none;border:0;cursor:pointer;padding:0}
.sl-nav button[data-sl] i{width:3px;height:26px;border-radius:2px;background:#fff6;transition:background-color .4s,height .4s var(--ease)}
.sl-nav button[aria-current] i{background:#fff;height:34px}
.sl-p{margin-top:8px;min-height:32px;padding:0 12px;border-radius:999px;border:1px solid #fff9;background:#0008;color:#fff;font:500 13px/1 var(--fb);cursor:pointer}
/* ---- headings reveal line by line; letters punch in on sig-chars ---- */
.js .lr[data-rv]{opacity:1;transform:none}
.js .lr .li{transform:translateY(108%)}
.js .lr.in .li{transform:none;transition:transform 1.05s var(--ease) calc(var(--i) * 90ms)}
.wc{display:inline-block;white-space:nowrap}.ch{display:inline-block}
.sig-chars.go-ready .hero [data-lines] .li{transform:none}
.sig-chars.go-ready .hero [data-lines] .ch{transform:translateY(112%) rotate(7deg);opacity:0}
.sig-chars.go .hero [data-lines] .ch{transform:none;opacity:1;transition:transform .95s var(--ease) calc(var(--i) * 70ms + var(--c) * 20ms + 80ms),opacity .5s var(--ease) calc(var(--i) * 70ms + var(--c) * 20ms + 80ms)}
/* ---- photos drift inside their frames ---- */
.ip-live [data-ip]{scale:1.14;will-change:translate}
/* ---- services: tilting tiles ---- */
.tl{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(14px,1.6vw,24px)}
.ti{position:relative;display:flex;flex-direction:column;background:var(--s);border:1px solid var(--l);border-radius:var(--rad);overflow:clip;transform-style:preserve-3d;will-change:transform;transition:border-color .4s var(--ease)}
.ti:hover{border-color:var(--a)}
.ti::after{content:"";position:absolute;inset:0;pointer-events:none;background:radial-gradient(420px circle at var(--gx,50%) var(--gy,50%),#ffffff1c,#fff0 45%);opacity:0;transition:opacity .4s}
.ti:hover::after{opacity:1}
.ti-i{aspect-ratio:4/3;overflow:clip;background:var(--l)}.ti-i img{width:100%;height:100%;object-fit:cover}
.ti-t{padding:clamp(22px,2.4vw,32px);display:grid;gap:10px}.ti-t p{color:var(--m)}
/* ---- services: accordion with a photo ---- */
:root{interpolate-size:allow-keywords}
.acc-w{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:clamp(32px,6vw,96px);align-items:start}
.acc-w>h2{position:sticky;top:110px;font-size:var(--t-l)}
.acc{border-top:1px solid var(--l)}
.ac{border-bottom:1px solid var(--l)}
.ac summary{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:clamp(20px,2.4vw,32px) 0;cursor:pointer;list-style:none}
.ac summary::-webkit-details-marker{display:none}
.ac summary h3{font-size:var(--t-m);transition:color .3s,transform .5s var(--ease)}
.ac summary:hover h3{color:var(--a);transform:translateX(6px)}
.pm{position:relative;flex:none;width:22px;height:22px}.pm::before,.pm::after{content:"";position:absolute;left:0;right:0;top:50%;height:2px;margin-top:-1px;background:currentColor;transition:transform .5s var(--ease)}.pm::after{transform:rotate(90deg)}
.ac[open] .pm::after{transform:rotate(0)}
.ac::details-content{block-size:0;overflow:clip;transition:block-size .7s var(--ease),content-visibility .7s allow-discrete}
.ac[open]::details-content{block-size:auto}
.ac-b{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:start;padding:0 0 clamp(24px,3vw,40px)}
.ac-b p{color:var(--m);max-width:42ch}.ac-b img{width:100%;aspect-ratio:16/11;object-fit:cover;border-radius:var(--rad)}
/* ---- about: sticky photo beside the story ---- */
.sp{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:clamp(32px,6vw,96px);align-items:start}
.sp-i{position:sticky;top:100px;height:min(78svh,720px);border-radius:var(--rad);overflow:clip;background:var(--l)}.sp-i img{width:100%;height:100%;object-fit:cover}
.sp-t{padding-block:clamp(0px,8vw,120px)}.sp-t h2{font-size:var(--t-l)}.sp-s{font-size:var(--t-m);line-height:1.35;max-width:34ch}
/* ---- gallery: sideways and floating columns ---- */
.gal-pan{padding-bottom:0}
.gp{flex:0 0 auto;margin:0;height:min(60svh,540px);aspect-ratio:4/5;border-radius:var(--rad);overflow:clip;background:var(--l)}.gp.wd{aspect-ratio:3/2}.gp img{width:100%;height:100%;object-fit:cover}
.mas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(12px,1.6vw,24px);align-items:start}
.mas.two{grid-template-columns:repeat(2,minmax(0,1fr));max-width:1040px;margin-inline:auto}.mas.two .mc:nth-child(2){padding-top:clamp(40px,8vw,120px)}
.mc{display:grid;gap:clamp(12px,1.6vw,24px);will-change:translate}
.mf{margin:0;aspect-ratio:4/3;border-radius:var(--rad);overflow:clip;background:var(--l)}.mf.tall{aspect-ratio:4/5}.mf img{width:100%;height:100%;object-fit:cover;transition:transform .9s var(--ease)}
@media(hover:hover){.mf:hover img{transform:scale(1.04)}}
/* ---- finale: giant moving call to action ---- */
.fm{padding-top:0}
.bigmq{border-block:1px solid var(--l);padding:0;margin-bottom:var(--pad)}
.bigmq-a{display:block;text-decoration:none;padding:clamp(24px,4vw,56px) 0;color:var(--t)}
.bigmq .mq-row{align-items:center}
.bigmq .mq-row span{font:var(--dw) clamp(3.4rem,1rem + 8vw,9.5rem)/1 var(--fh);letter-spacing:var(--tr);text-transform:var(--tt);transition:color .4s var(--ease)}
.bigmq .mq-row i{flex:none;width:clamp(16px,2vw,28px);height:clamp(16px,2vw,28px);border-radius:50%;background:var(--a)}
.bigmq .mq-row span:nth-child(even){color:inherit}
@media(hover:hover){.bigmq-a:hover .mq-row span{color:var(--a)}}
.bigmq .mq-track{animation-duration:26s}
/* ---- footer revealed like a curtain ---- */
@media(min-width:901px){.sig-footreveal main{position:relative;z-index:1;background:var(--g);box-shadow:0 30px 60px -30px #0005}.sig-footreveal .ft{position:sticky;bottom:0;z-index:0}}
@media(max-width:900px){
 nav .ln{display:none}.hdr .btn{display:none}.dock{display:flex}
 .h-split{grid-template-columns:minmax(0,1fr);min-height:0}.hs-copy{padding:28px var(--gut) 104px}.hs-in{margin:0}.hs-media{min-height:40svh;order:-1}.h-split .hs-copy{order:1}.h-split h1{font-size:clamp(2.2rem,9.5vw,3.4rem)}
 .hc{padding-bottom:104px}.h-center .hc{padding-block:120px 104px}.on-media{min-height:max(560px,100svh)}.hero h1{font-size:clamp(2.3rem,10vw,3.6rem)}
 .hf-top,.he-top,.cols,.dv,.pl,.pin,.fd,.ft-in{grid-template-columns:minmax(0,1fr)}
 .cols-h{position:static}.pin-stage{position:relative;top:0;height:56svh}.chap li{min-height:auto;padding:28px 0;opacity:1}
 .idx li{grid-template-columns:minmax(0,1fr)}.sc{grid-template-columns:minmax(0,1fr);position:relative;top:0}.sc-i{aspect-ratio:16/10}
 .ln3{grid-template-columns:minmax(0,1fr)}.bg3 li{grid-template-columns:minmax(0,1fr)}
 .wall{grid-template-columns:repeat(2,minmax(0,1fr))}.wi{grid-column:auto!important;aspect-ratio:4/5!important}
 .hf-media{aspect-ratio:4/5}.xp{height:auto}.xp-stage{position:relative;height:70svh}
 .h-poster h1{font-size:clamp(3rem,15vw,6rem)}.h-poster .hc{display:flex;flex-direction:column;gap:20px}.h-poster .hc>h1{order:-1;margin:0}.ft{padding-bottom:140px}
 .acc-w,.sp,.ac-b{grid-template-columns:minmax(0,1fr)}.acc-w>h2{position:static}.sp-i{position:relative;top:0;height:56svh}.sp-t{padding:0}
 .mas{grid-template-columns:repeat(2,minmax(0,1fr))}.mc:nth-child(3){display:contents}
 .kn-stage{padding-top:76px}.kn-media,.kn-mask{top:76px;height:44svh}.kn-copy{padding-top:calc(44svh + 28px);padding-bottom:104px}.kn-mask span{font-size:min(calc(150vw / var(--kc)),34svh)}
 .sl-nav{top:auto;bottom:118px;transform:none;grid-auto-flow:column;align-items:center}.sl-nav button[data-sl]{width:36px;height:28px}.sl-nav button[data-sl] i{width:24px;height:3px}.sl-nav button[aria-current] i{width:32px;height:3px}.sl-p{margin:0 0 0 6px}
 .gp{height:52svh}.bigmq .mq-row span{font-size:clamp(2.6rem,13vw,4.6rem)}
}
@media(prefers-reduced-motion:reduce){
 *,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
 .js [data-rv],.js [data-clip],.js [data-develop] img,.js.go-ready [data-lines] .li,.js.go-ready .hero .lead,.js.go-ready .hero .acts,.js.go-ready .hero .facts,.js.go-ready .hf-side,.js.go-ready .he-side{opacity:1!important;transform:none!important;clip-path:none!important;filter:none!important}
 .intro,.bln,.cur{display:none!important}.js .lr .li,.sig-chars .hero .ch{transform:none!important;opacity:1!important}[data-ip],.mc{translate:none!important;scale:none!important}.ti{transform:none!important}.h-slides .sl{transition:none}
 .hm-wrap .hm,.xp-frame .hm{transform:none!important}.xp-frame{clip-path:none!important}.chap li{opacity:1}.stmt .wd{color:var(--t)}
}`;

// One motion engine for every template. Scroll and pointer only record values;
// all writes happen in one requestAnimationFrame loop.
const MOTION_JS = String.raw`(()=>{
const R=matchMedia('(prefers-reduced-motion: reduce)').matches,FINE=matchMedia('(hover:hover) and (pointer:fine)').matches,WIDE=()=>innerWidth>900;
const $$=(s,r=document)=>[...r.querySelectorAll(s)],H=document.documentElement,E=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),ss=x=>x*x*(3-2*x);
// the phone action bar waits until the hero's own buttons have scrolled away, so the same buttons never show twice
{const dk=document.querySelector('.dock'),hs=document.querySelector('main>:first-child'),ha=$$('main>:first-child .btn').pop();if(dk&&ha&&hs){let q=0,lim=0;const u=()=>{q=0;const r=ha.getBoundingClientRect();if(r.height)lim=r.bottom+scrollY;dk.classList.toggle('wait',scrollY<(lim||hs.offsetTop+hs.offsetHeight))};u();setTimeout(u,1600);addEventListener('scroll',()=>{if(!q)q=requestAnimationFrame(u)},{passive:true})}}
// header turns solid once the hero is behind it
const hdr=document.querySelector('.hdr');
// video pause button (WCAG 2.2.2)
const v=document.getElementById('bgv'),vt=document.getElementById('vt');
if(v&&vt){const set=p=>{p?v.pause():v.play().catch(()=>{});vt.textContent=p?'Play':'Pause';vt.setAttribute('aria-label',(p?'Play':'Pause')+' background video')};if(R)set(true);vt.addEventListener('click',()=>set(!v.paused))}
// buttons: fill grows from where the pointer came in
$$('.btn').forEach(b=>b.addEventListener('pointerenter',e=>{const r=b.getBoundingClientRect();b.style.setProperty('--mx',(e.clientX-r.left)+'px');b.style.setProperty('--my',(e.clientY-r.top)+'px')}));
// marquee pause
$$('.mq').forEach(q=>{const p=q.querySelector('.mq-p');p.addEventListener('click',()=>{const on=q.classList.toggle('paused');p.textContent=on?'Play':'Pause';p.setAttribute('aria-pressed',String(on))});if(R)p.click()});
// slideshow hero: advances every 6.5s, never with reduced motion, always pausable
$$('[data-slides]').forEach(h=>{const sl=$$('.sl',h),bs=$$('[data-sl]',h),pb=h.querySelector('.sl-p');let i=0,paused=R,tm;
 const go=n=>{i=(n+sl.length)%sl.length;sl.forEach((s,j)=>s.classList.toggle('on',j===i));bs.forEach((b,j)=>j===i?b.setAttribute('aria-current','true'):b.removeAttribute('aria-current'))};
 const tick=()=>{clearTimeout(tm);if(!paused)tm=setTimeout(()=>{go(i+1);tick()},6500)};
 bs.forEach((b,j)=>b.addEventListener('click',()=>{go(j);tick()}));
 const setP=p=>{paused=p;if(pb){pb.textContent=p?'Play':'Pause';pb.setAttribute('aria-pressed',String(p))}tick()};
 if(pb)pb.addEventListener('click',()=>setP(!paused));setP(paused)});
const intro=document.querySelector('.intro');if(intro&&R)intro.remove();
// the knockout word always fits the screen, whatever the font's width
const fitKnock=()=>document.querySelectorAll('.kn-mask span').forEach(sp=>{sp.style.fontSize='';const w=sp.parentElement.clientWidth*.94,have=sp.scrollWidth;if(have>w)sp.style.fontSize=(parseFloat(getComputedStyle(sp).fontSize)*w/have).toFixed(1)+'px'});
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(fitKnock);addEventListener('resize',fitKnock);
if(R)return;
// headline line masks, split after fonts load so lines measure true
const split=(el,chars)=>{const txt=el.textContent.trim().replace(/\s+/g,' ');el.setAttribute('aria-label',txt);el.innerHTML=txt.split(' ').map(w=>'<span class="w">'+E(w)+'</span>').join(' ');const ws=$$('.w',el),lines=[];let cur=[],top=null;ws.forEach(w=>{const t=w.offsetTop;if(top!==null&&t>top+4){lines.push(cur);cur=[]}top=t;cur.push(w.textContent)});lines.push(cur);let c=0;el.innerHTML=lines.map((l,i)=>'<span class="lm" aria-hidden="true"><span class="li" style="--i:'+i+'">'+(chars?l.map(w=>'<span class="wc">'+[...w].map(x=>'<span class="ch" style="--c:'+(c++)+'">'+E(x)+'</span>').join('')+'</span>').join(' '):E(l.join(' ')))+'</span></span>').join('')};
H.classList.add('go-ready');
const heads=$$('[data-lines]'),h2s=$$('h2[data-rv]'),CH=H.classList.contains('sig-chars');
const start=()=>H.classList.add('go');
const lift=()=>{if(!intro||intro.classList.contains('out'))return;intro.classList.add('out');setTimeout(start,380);setTimeout(()=>intro.remove(),1300)};
(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>{heads.forEach(h=>split(h,CH&&!!h.closest('.hero')));h2s.forEach(h=>{split(h);h.classList.add('lr')});
 if(intro)setTimeout(lift,850);else requestAnimationFrame(()=>requestAnimationFrame(start))});
setTimeout(()=>{lift();start()},3000);
// one-shot reveals
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.18,rootMargin:'0px 0px -6% 0px'});
$$('[data-rv],[data-develop]').forEach(el=>io.observe(el));
// clip-path counts against visibility in IntersectionObserver, so clipped items use threshold 0
const ioc=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');ioc.unobserve(e.target)}}),{threshold:0,rootMargin:'0px 0px -8% 0px'});
$$('[data-clip]').forEach(el=>ioc.observe(el));
// statement words light up as they pass
const words=[];$$('[data-words]').forEach(el=>{const t=el.textContent.trim().split(/\s+/);el.setAttribute('aria-label',el.textContent.trim());el.innerHTML=t.map(w=>'<span class="wd" aria-hidden="true">'+E(w)+'</span>').join(' ');words.push({el,ws:$$('.wd',el)})});
// pinned chapters swap the stage picture
$$('.pin').forEach(p=>{const imgs=$$('.pin-stage img',p),ch=$$('[data-chap]',p);const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const i=+e.target.dataset.chap;ch.forEach(c=>{c.classList.toggle('on',c===e.target);c.classList.toggle('off',c!==e.target)});imgs.forEach(im=>im.classList.toggle('on',+im.dataset.step===i))}}),{rootMargin:'-45% 0px -45% 0px'});ch.forEach(c=>o.observe(c))});
// page colour drifts between sections (Harvest)
if(H.classList.contains('tp-harvest')){const tones=['#f1efe6','#ece8d6','#e7ecdc','#f1e9dc'];const secs=$$('main>section');const o=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)document.body.style.backgroundColor=tones[secs.indexOf(e.target)%tones.length]}),{rootMargin:'-50% 0px -50% 0px'});secs.forEach(s=>o.observe(s))}
// horizontal pan (wide screens only; phones keep native swipe)
const pans=$$('[data-pan]').map(s=>({s,tr:s.querySelector('.pan-track'),on:false}));
const fitPans=()=>pans.forEach(p=>{const over=p.tr.scrollWidth-innerWidth;const want=WIDE()&&over>innerWidth*.35;p.on=want;p.s.classList.toggle('pan-on',want);p.s.style.height=want?(over+innerHeight)+'px':'';if(!want)p.tr.style.transform='';p.over=over});
// cursor preview on service index
const pv=document.querySelector('.pv');let px=0,py=0,tx=0,ty=0,pvOn=false;
if(pv&&FINE){$$('[data-preview] li').forEach(li=>{li.addEventListener('pointerenter',()=>{const u=li.dataset.img;if(!u)return;if(pv.getAttribute('src')!==u)pv.src=u;pvOn=true;pv.classList.add('on')});li.addEventListener('pointerleave',()=>{pvOn=false;pv.classList.remove('on')})});addEventListener('pointermove',e=>{tx=e.clientX+24;ty=e.clientY-140},{passive:true})}
// magnetic primary button
const mags=FINE?$$('[data-mag]'):[];let mx=0,my=0;mags.forEach(b=>{b.addEventListener('pointermove',e=>{const r=b.getBoundingClientRect();b._x=(e.clientX-r.left-r.width/2)*.28;b._y=(e.clientY-r.top-r.height/2)*.28});b.addEventListener('pointerleave',()=>{b._x=0;b._y=0});b._cx=0;b._cy=0});
// knockout and shrink heroes run live on wide screens only
const knocks=$$('[data-knock]').map(s=>({s,sp:s.querySelector('.kn-mask span'),mk:s.querySelector('.kn-mask')}));
const shrinks=$$('[data-shrink]').map(s=>({s,f:s.querySelector('.sh-frame')}));
const lives=()=>{H.classList.toggle('kn-live',WIDE()&&knocks.length>0);H.classList.toggle('sh-live',WIDE()&&shrinks.length>0);H.classList.toggle('ip-live',WIDE())};lives();
addEventListener('resize',lives);
// photos drift inside their frames; gallery columns float at different speeds
const ips=$$('[data-ip]'),cols=$$('[data-colpar]').map(el=>({el,k:+el.dataset.colpar}));
const spb=document.querySelector('.spb');
// tiles tilt toward the pointer
const tilts=FINE?$$('[data-tilt]').map(el=>{const o={el,x:0,y:0,cx:0,cy:0};el.addEventListener('pointermove',e=>{const r=el.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;o.x=(px-.5)*7;o.y=(.5-py)*7;el.style.setProperty('--gx',(px*100).toFixed(1)+'%');el.style.setProperty('--gy',(py*100).toFixed(1)+'%')});el.addEventListener('pointerleave',()=>{o.x=0;o.y=0});return o}):[];
// a soft cursor ring that grows over anything you can press
const cur=document.querySelector('.cur');let ccx=-200,ccy=-200,ckx=-200,cky=-200;
if(cur&&FINE){addEventListener('pointermove',e=>{ckx=e.clientX;cky=e.clientY;cur.classList.add('on')},{passive:true});document.documentElement.addEventListener('pointerleave',()=>cur.classList.remove('on'));addEventListener('pointerover',e=>cur.classList.toggle('big',!!e.target.closest('a,button,summary,[data-tilt],input,textarea,select')),{passive:true})}else if(cur)cur.remove();
// scroll state
let sy=scrollY,dirty=true,vel=0,last=scrollY;
addEventListener('scroll',()=>{sy=scrollY;dirty=true},{passive:true});
addEventListener('resize',()=>{fitPans();dirty=true});
const par=$$('[data-par]').map(el=>({el,k:+el.dataset.par,m:el.querySelector('.hm')}));
const exps=$$('[data-expand]').map(s=>({s,f:s.querySelector('.xp-frame')}));
const stacks=$$('.sc');
const rails=$$('[data-rail]');
const mqs=$$('.mq-track').map(t=>t.getAnimations?t.getAnimations()[0]:null).filter(Boolean);
const swell=H.classList.contains('tp-campus');
const prog=(el,a=0)=>{const r=el.getBoundingClientRect();return clamp((innerHeight-r.top-a)/(r.height+innerHeight-2*a))};
const frame=()=>{
 vel+=((sy-last)-vel)*.12;last=sy;
 if(dirty){dirty=false;
  if(hdr)hdr.classList.toggle('solid',sy>Math.max(40,innerHeight*.6-76));
  if(spb)spb.style.transform='scaleX('+clamp(sy/Math.max(1,H.scrollHeight-innerHeight)).toFixed(4)+')';
  knocks.forEach(k=>{if(!H.classList.contains('kn-live')){k.sp.style.transform='';k.mk.style.opacity='';k.s.classList.remove('kn-open');return}const r=k.s.getBoundingClientRect(),e=clamp(-r.top/(r.height-innerHeight)),z=ss(clamp(e/.62));k.sp.style.transform='scale('+(1+z*z*11).toFixed(3)+')';k.mk.style.opacity=(1-ss(clamp((e-.28)/.34))).toFixed(3);k.s.classList.toggle('kn-open',e>.4)});
  shrinks.forEach(x=>{if(!H.classList.contains('sh-live'))return;const r=x.s.getBoundingClientRect(),e=ss(clamp(-r.top/(r.height-innerHeight)));x.f.style.setProperty('--si',(4.5*e).toFixed(2)+'%');x.f.style.setProperty('--ss',(5.5*e).toFixed(2)+'%');x.f.style.setProperty('--sr',(28*e).toFixed(1)+'px');x.f.style.setProperty('--sm',(1.12-.12*e).toFixed(3));x.s.style.setProperty('--sy',(-40*e).toFixed(1)+'px')});
  if(WIDE()){ips.forEach(el=>{const r=el.getBoundingClientRect();if(r.bottom<-50||r.top>innerHeight+50)return;const p=(r.top+r.height/2)/innerHeight-.5;el.style.translate='0 '+(-p*r.height*.1).toFixed(1)+'px'});
   cols.forEach(c=>{const r=c.el.parentElement.getBoundingClientRect();if(r.bottom<-100||r.top>innerHeight+100)return;const p=(r.top+r.height/2-innerHeight/2)/innerHeight;c.el.style.translate='0 '+(-p*c.k*innerHeight).toFixed(1)+'px'})}
  else{ips.forEach(el=>el.style.translate='');cols.forEach(c=>c.el.style.translate='')}
  par.forEach(p=>{const r=p.el.parentElement.getBoundingClientRect();if(r.bottom<0)return;const y=-r.top*p.k;p.m.style.transform='translate3d(0,'+y.toFixed(1)+'px,0) scale(1.06)'});
  exps.forEach(x=>{if(!WIDE()){x.f.style.cssText='';return}const r=x.s.getBoundingClientRect(),e=ss(clamp(-r.top/(r.height-innerHeight)));x.f.style.setProperty('--xi',(12*(1-e)).toFixed(2)+'%');x.f.style.setProperty('--xs',(22*(1-e)).toFixed(2)+'%');x.f.style.setProperty('--xr',(18*(1-e)).toFixed(1)+'px');x.f.style.setProperty('--xm',(1.25-.25*e).toFixed(3))});
  words.forEach(w=>{const r=w.el.getBoundingClientRect(),p=clamp((innerHeight*.85-r.top)/(r.height+innerHeight*.35)),n=w.ws.length;w.ws.forEach((s,i)=>s.style.setProperty('--p',clamp(p*n-i+.6).toFixed(2)))});
  pans.forEach(p=>{if(!p.on)return;const r=p.s.getBoundingClientRect(),q=clamp(-r.top/(r.height-innerHeight));p.tr.style.transform='translate3d('+(-q*(p.over+48)).toFixed(1)+'px,0,0)'});
  if(WIDE())stacks.forEach((c,i)=>{const nx=stacks[i+1];if(!nx){c.style.transform='';return}const a=c.getBoundingClientRect(),b=nx.getBoundingClientRect(),q=clamp((a.bottom-b.top)/a.height);c.style.transform='scale('+(1-.06*q).toFixed(3)+')'});
  rails.forEach(r=>r.style.setProperty('--p',ss(clamp(prog(r,innerHeight*.15)*1.6)).toFixed(3)));
  if(swell){const h=document.querySelector('.hero h1');if(h)h.style.setProperty('--sw',Math.round(800-clamp(sy/innerHeight)*420))}
 }
 if(mqs.length){const rate=1+Math.min(5,Math.abs(vel)*.08);mqs.forEach(a=>{if(Math.abs(a.playbackRate-rate)>.02)a.playbackRate+=(rate-a.playbackRate)*.15})}
 if(pv&&pvOn){px+=(tx-px)*.16;py+=(ty-py)*.16;pv.style.transform='translate3d('+px.toFixed(1)+'px,'+py.toFixed(1)+'px,0) scale(1)'}
 mags.forEach(b=>{b._cx+=(b._x-b._cx)*.18;b._cy+=(b._y-b._cy)*.18;if(Math.abs(b._cx)>.05||Math.abs(b._cy)>.05||b._x)b.style.transform='translate3d('+b._cx.toFixed(1)+'px,'+b._cy.toFixed(1)+'px,0)'});
 tilts.forEach(o=>{o.cx+=(o.x-o.cx)*.12;o.cy+=(o.y-o.cy)*.12;if(Math.abs(o.cx)+Math.abs(o.cy)>.01||o.x)o.el.style.transform='perspective(1000px) rotateX('+o.cy.toFixed(2)+'deg) rotateY('+o.cx.toFixed(2)+'deg)'});
 if(cur&&FINE){ccx+=(ckx-ccx)*.2;ccy+=(cky-ccy)*.2;cur.style.transform='translate3d('+ccx.toFixed(1)+'px,'+ccy.toFixed(1)+'px,0)'}
 requestAnimationFrame(frame)};
fitPans();requestAnimationFrame(frame);
})();`;
