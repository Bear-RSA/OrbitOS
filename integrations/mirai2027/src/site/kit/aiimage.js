// Generate an image through OpenRouter (needs OPENROUTER_API_KEY, in the environment or integrations/mirai2027/.env).
// usage: node src/site/kit/aiimage.js <out.jpg> "<prompt>" [--aspect 16:9] [--model bytedance-seed/seedream-4.5] [--res 2K]
//        node src/site/kit/aiimage.js --models          (lists the image models OpenRouter offers)
// Writes the image as a JPEG plus <out>.json with the prompt, model and date, for CREDITS.txt.
// RULES (sites/PREMIUM-WORKFLOW.md): an AI image is a mood image only. Never a client's premises, staff, stock,
// products, food, work or customers, never a logo, never text in the image, never a real person's likeness.
// Mark it in world.json as "mood": true with credit { what, by: "AI-generated (<model>)", licence: "generated for this concept" }.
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
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i > -1 ? argv[i + 1] : d; };
(async () => {
  const key = env('OPENROUTER_API_KEY');
  if (!key) { console.error('No OPENROUTER_API_KEY: add it to integrations/mirai2027/.env (gitignored).'); process.exit(3); }
  const H = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'X-Title': 'MiraiStack concept builder' };
  if (argv[0] === '--models') {
    const r = await fetch('https://openrouter.ai/api/v1/images/models', { headers: H });
    const d = await r.json();
    for (const m of d.data || []) console.log(m.id.padEnd(44), m.name);
    return;
  }
  const [out, prompt] = argv;
  if (!out || !prompt) { console.error('usage: node src/site/kit/aiimage.js <out.jpg> "<prompt>" [--aspect 16:9] [--model <id>] [--res 2K]'); process.exit(2); }
  const model = opt('--model', 'bytedance-seed/seedream-4.5');
  const body = { model, prompt, n: 1, aspect_ratio: opt('--aspect', '16:9'), resolution: opt('--res', '2K'), response_format: 'b64_json' };
  const r = await fetch('https://openrouter.ai/api/v1/images/generations', { method: 'POST', headers: H, body: JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) { console.error(`OpenRouter ${r.status}: ${text.slice(0, 300)}`); process.exit(1); }
  const d = JSON.parse(text);
  const item = (d.data || [])[0] || {};
  let buf;
  if (item.b64_json) buf = Buffer.from(item.b64_json, 'base64');
  else if (item.url) buf = Buffer.from(await (await fetch(item.url)).arrayBuffer());
  else { console.error('No image in the response: ' + text.slice(0, 300)); process.exit(1); }
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const meta = await sharp(buf).jpeg({ quality: 90, mozjpeg: true }).toFile(out);
  fs.writeFileSync(out + '.json', JSON.stringify({ prompt, model, aspect: body.aspect_ratio, resolution: body.resolution, made: new Date().toISOString(), w: meta.width, h: meta.height,
    credit: { by: `AI-generated (${model})`, licence: 'generated for this concept' } }, null, 2));
  console.log(`ok ${out}  ${meta.width}x${meta.height}  model ${model}`);
})().catch(e => { console.error(e.message); process.exit(1); });
