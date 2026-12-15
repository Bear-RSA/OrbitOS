// Search Wikimedia Commons (public API, keyless) for large, commercially usable photos; build a numbered contact sheet.
// usage: node src/site/kit/stock.js <outdir> "<query>"   (outdir: a scratch folder; view the .jpg sheet, pick by number from the .json)
const fs = require('fs'), path = require('path');
const sharp = require('sharp');
const [out, q] = process.argv.slice(2);
const UA = { 'User-Agent': 'concept-builder/1.0 (static site prototyping)' };
const OK = /^(cc0|public domain|pd|cc by(-sa)? [1-4]\.0|cc by(-sa)? 2\.5|cc by(-sa)? 3\.0)/i;
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const u = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=50'
    + '&gsrsearch=' + encodeURIComponent(q + ' filetype:bitmap') + '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=300';
  const d = await (await fetch(u, { headers: UA })).json();
  const pages = Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index);
  const rows = pages.map(p => {
    const ii = p.imageinfo?.[0] || {}, m = ii.extmetadata || {};
    const lic = (m.LicenseShortName?.value || '').trim();
    return { title: p.title, url: ii.url, thumb: ii.thumburl, w: ii.width, h: ii.height, license: lic, licenseUrl: m.LicenseUrl?.value || '',
      creator: (m.Artist?.value || '').replace(/<[^>]+>/g, '').trim(), page: ii.descriptionurl };
  }).filter(r => r.w >= 1600 && OK.test(r.license) && !/NC|ND/.test(r.license));
  const tiles = [];
  for (const [i, r] of rows.entries()) {
    r.i = i;
    try {
      const buf = Buffer.from(await (await fetch(r.thumb, { headers: UA })).arrayBuffer());
      const label = Buffer.from(`<svg width="300" height="30"><rect width="300" height="30" fill="#000"/><text x="6" y="21" font-size="17" font-family="Arial" fill="#fff">${i}  ${r.w}x${r.h}  ${r.license.replace(/&/g, '')}</text></svg>`);
      const img = await sharp(buf).resize(300, 210, { fit: 'cover' }).toBuffer();
      tiles.push(await sharp({ create: { width: 300, height: 240, channels: 3, background: '#222' } }).composite([{ input: img, top: 0, left: 0 }, { input: label, top: 210, left: 0 }]).png().toBuffer());
    } catch (e) { tiles.push(null); }
  }
  const cols = 5, W = 300, H = 240, rowsN = Math.max(1, Math.ceil(tiles.length / cols));
  const comp = tiles.map((t, i) => t && { input: t, left: (i % cols) * W, top: Math.floor(i / cols) * H }).filter(Boolean);
  const slug = q.replace(/\W+/g, '-');
  await sharp({ create: { width: cols * W, height: rowsN * H, channels: 3, background: '#111' } }).composite(comp).jpeg({ quality: 80 }).toFile(path.join(out, slug + '.jpg'));
  fs.writeFileSync(path.join(out, slug + '.json'), JSON.stringify(rows, null, 1));
  console.log(slug, rows.length);
})();
