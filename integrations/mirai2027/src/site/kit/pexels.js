// Search Pexels photos (needs PEXELS_API_KEY, in the environment or integrations/mirai2027/.env) and build a
// numbered contact sheet, like stock.js does for Wikimedia Commons.
// usage: node src/site/kit/pexels.js <outdir> "<query>" [portrait|landscape|square]
// Then view <outdir>/<query>.jpg and pick by number from <outdir>/<query>.json. Each row has the large2x/original
// URL, the photographer and the Pexels page. Pexels License: free to use, no attribution required, but credit
// anyway in CREDITS.txt ("Photo by <name> on Pexels"). Pexels photos are mood images only: never the client's
// premises, staff, stock or work (world.json "mood": true, with a credit).
const fs = require('fs'), path = require('path');
const sharp = require('sharp');
const ROOT = path.join(__dirname, '..', '..', '..');
function env(k) {
  if (process.env[k]) return process.env[k].trim();
  const f = path.join(ROOT, '.env');
  if (!fs.existsSync(f)) return '';
  const m = fs.readFileSync(f, 'utf8').match(new RegExp(`^\\s*${k}\\s*=\\s*["']?([^"'\\r\\n]+)`, 'm'));
  return m ? m[1].trim() : '';
}
const [out, q, orientation = 'landscape'] = process.argv.slice(2);
(async () => {
  if (!out || !q) { console.error('usage: node src/site/kit/pexels.js <outdir> "<query>" [portrait|landscape|square]'); process.exit(2); }
  const key = env('PEXELS_API_KEY');
  if (!key) { console.error('No PEXELS_API_KEY: add it to integrations/mirai2027/.env (gitignored). Falling back is up to you: stock.js (Wikimedia) or the client\'s own photos.'); process.exit(3); }
  fs.mkdirSync(out, { recursive: true });
  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=40&orientation=${orientation}`, { headers: { Authorization: key } });
  if (!r.ok) { console.error(`Pexels ${r.status}: ${(await r.text()).slice(0, 200)}`); process.exit(1); }
  const d = await r.json();
  const rows = (d.photos || []).filter(p => Math.max(p.width, p.height) >= 1600).map((p, i) => ({
    i, id: p.id, w: p.width, h: p.height, alt: p.alt || '', url: p.src.original, large: p.src.large2x, thumb: p.src.medium,
    creator: p.photographer, creatorUrl: p.photographer_url, page: p.url, license: 'Pexels License', licenseUrl: 'https://www.pexels.com/license/',
    credit: `Photo by ${p.photographer} on Pexels`,
  }));
  const tiles = [];
  for (const row of rows) {
    try {
      const buf = Buffer.from(await (await fetch(row.thumb)).arrayBuffer());
      const label = Buffer.from(`<svg width="300" height="30"><rect width="300" height="30" fill="#000"/><text x="6" y="21" font-size="17" font-family="Arial" fill="#fff">${row.i}  ${row.w}x${row.h}</text></svg>`);
      const img = await sharp(buf).resize(300, 210, { fit: 'cover' }).toBuffer();
      tiles.push(await sharp({ create: { width: 300, height: 240, channels: 3, background: '#222' } }).composite([{ input: img, top: 0, left: 0 }, { input: label, top: 210, left: 0 }]).png().toBuffer());
    } catch { tiles.push(null); }
  }
  const cols = 5, W = 300, H = 240, n = Math.max(1, Math.ceil(tiles.length / cols));
  const comp = tiles.map((t, i) => t && { input: t, left: (i % cols) * W, top: Math.floor(i / cols) * H }).filter(Boolean);
  const base = path.join(out, q.replace(/[^\w]+/g, '-').slice(0, 60));
  await sharp({ create: { width: cols * W, height: n * H, channels: 3, background: '#111' } }).composite(comp).jpeg({ quality: 80 }).toFile(base + '.jpg');
  fs.writeFileSync(base + '.json', JSON.stringify(rows, null, 2));
  console.log(`ok ${rows.length} photos  sheet ${base}.jpg  list ${base}.json`);
})().catch(e => { console.error(e.message); process.exit(1); });
