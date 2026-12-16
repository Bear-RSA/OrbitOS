// AI help for the concept-website generator, through OpenRouter.
// POST {action:'copy', lead}            -> website copy written from the lead and its current website
// POST {action:'image', lead, prompt, aspect, slot} -> a generated photo, stored in the public media store
// The key lives only in the OPENROUTER_API_KEY environment variable on Vercel.
import { put } from '@vercel/blob';
import { whoIs, readState } from './_store.js';
import logoHandler from './_logo.js';
import scanHandler from './_scan.js';
import { isAdmin } from './_access.js';

const KEY = () => process.env.OPENROUTER_API_KEY || '';
const TEXT_MODEL = () => process.env.OPENROUTER_TEXT_MODEL || 'anthropic/claude-sonnet-5.5';
const IMAGE_MODEL = () => process.env.OPENROUTER_IMAGE_MODEL || 'google/gemini-nano-banana-3';
const MEDIA_TOKEN = () => process.env.MEDIA_READ_WRITE_TOKEN || '';
const OR = 'https://openrouter.ai/api/v1';
const headers = () => ({ Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json', 'HTTP-Referer': 'https://miraistack-desk.vercel.app', 'X-Title': 'MiraiStack desk' });
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });

async function orError(r) {
  const j = await r.json().catch(() => null);
  const m = j?.error?.message || ('HTTP ' + r.status);
  if (r.status === 401) return fail('The OpenRouter key was refused. Check OPENROUTER_API_KEY on Vercel.', 502);
  if (r.status === 402) return fail('The OpenRouter key is out of credit.', 502);
  if (r.status === 429) return fail('OpenRouter is busy; try again in a minute.', 503);
  return fail('OpenRouter: ' + String(m).slice(0, 200), 502);
}

// Plain text of the business's current website, so the copy uses their real services.
async function siteText(url) {
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : 'https://' + url);
    if (!/^https?:$/.test(u.protocol)) return '';
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 9000);
    const r = await fetch(u.href, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MiraiStackConcept/1.0)' }, redirect: 'follow' });
    clearTimeout(t);
    if (!r.ok || !/text\/html/i.test(r.headers.get('content-type') || '')) return '';
    const html = (await r.text()).slice(0, 600000);
    return html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().slice(0, 9000);
  } catch { return ''; }
}

const COPY_RULES = `You write the copy for a one-page concept website that a Durban web studio (MiraiStack) shows a local South African business as part of a sales proposal.
Rules:
- Use only facts present in the business data or their current website text. Never invent prices, years in business, awards, client counts, ratings, testimonials, staff names, qualifications or statistics.
- If the website text lists their services, use those services and their real names. Otherwise write services typical for the sector, plainly described.
- South African English (colour, centre). Plain, warm, specific. No hype words (elevate, unlock, seamless, cutting-edge, world-class, bespoke, journey, solutions). No em dashes. No exclamation marks.
- headline: at most 9 words; say what they do and for whom or where. Not a slogan.
- intro: one or two sentences, at most 34 words.
- about: 2 to 3 sentences about the business, from the facts given; if almost nothing is known, describe how they work with customers without inventing facts.
- services: 4 to 6 items, each {"t": title (2-5 words), "d": one sentence, at most 18 words}.
- steps: exactly 3 strings, each "Short title|one sentence".
- facts: up to 3 short true facts shown under the hero buttons (area, hours, languages, a real service promise from their site), each a complete phrase under 55 characters (name at most four areas). No numbers you were not given.
- servicesTitle, aboutTitle, howTitle, contactTitle: short section headings in the business's voice.
- imagePrompt: a prompt for a photorealistic, wide 16:9 hero photograph for this business's sector in Durban. No text, no logos, no recognisable faces looking at camera, no signage. Describe light, setting and mood.
Reply with JSON only, no commentary: {"headline":"","intro":"","about":"","aboutTitle":"","servicesTitle":"","services":[{"t":"","d":""}],"howTitle":"","steps":["",""],"facts":[""],"contactTitle":"","imagePrompt":""}`;

async function writeCopy(l) {
  const web = l.site ? await siteText(l.site) : '';
  const data = {
    name: l.gen?.d?.name || l.name, sector: l.sector || '', area: l.address || l.area || 'Durban', phone: !!l.phone, whatsapp: !!l.wa,
    hours: l.gen?.d?.hours || '', notes_on_what_they_offer: String(l.services || '').slice(0, 400),
    current_website_url: l.site || '', current_website_text: web || '(not available)',
  };
  // A long website can make a reply that is cut off or wrapped oddly; one quieter second try fixes most.
  let c = null, cost = null;
  for (const temperature of [0.6, 0.3]) {
    const r = await fetch(OR + '/chat/completions', {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ model: TEXT_MODEL(), max_tokens: 3000, temperature, messages: [{ role: 'system', content: COPY_RULES }, { role: 'user', content: 'Business data:\n' + JSON.stringify(data, null, 1) }] }),
    });
    if (!r.ok) throw await orError(r);
    const j = await r.json();
    cost = (cost ?? 0) + (j.usage?.cost ?? 0);
    const m = String(j.choices?.[0]?.message?.content || '').match(/\{[\s\S]*\}/);
    try { c = m ? JSON.parse(m[0]) : null; } catch { c = null; }
    if (c) break;
  }
  if (!c) throw fail('The AI reply could not be read; try again.', 502);
  // long answers end at a whole word, never on a dangling "and" or comma
  const s = (v, n) => { const t = String(v ?? '').replace(/—/g, ',').replace(/\s+/g, ' ').trim(); if (t.length <= n) return t; let c = t.slice(0, n + 1); c = c.slice(0, Math.max(c.lastIndexOf(' '), Math.floor(n * .6))); return c.replace(/(\s+(and|or|the|a|an|of|for|to|with|in|on|at|&|whole|entire|all|our|your|their|its))+$/i, '').replace(/[\s,;:(&-]+$/, ''); };
  return {
    copy: {
      headline: s(c.headline, 90), intro: s(c.intro, 260), about: s(c.about, 600), aboutTitle: s(c.aboutTitle, 60), servicesTitle: s(c.servicesTitle, 60), howTitle: s(c.howTitle, 60), contactTitle: s(c.contactTitle, 60),
      services: (Array.isArray(c.services) ? c.services : []).slice(0, 6).map(x => ({ t: s(x?.t, 50), d: s(x?.d, 160) })).filter(x => x.t),
      steps: (Array.isArray(c.steps) ? c.steps : []).slice(0, 3).map(x => s(x, 140)).filter(Boolean),
      facts: (Array.isArray(c.facts) ? c.facts : []).slice(0, 3).map(x => s(x, 60)).filter(Boolean),
      imagePrompt: s(c.imagePrompt, 600),
    },
    usedWebsite: !!web, model: TEXT_MODEL(), cost: cost || null,
  };
}

async function makeImage(leadId, prompt, aspect) {
  const full = `${prompt}\nPhotorealistic editorial photograph, natural light, ${aspect === '4:5' ? 'portrait 4:5' : aspect === '1:1' ? 'square' : 'wide 16:9'} framing. No text, no letters, no logos, no watermarks, no signage.`;
  const r = await fetch(OR + '/images', { method: 'POST', headers: headers(), body: JSON.stringify({ model: IMAGE_MODEL(), prompt: full, response_format: 'b64_json', aspect_ratio: aspect }) });
  if (!r.ok) throw await orError(r);
  const j = await r.json();
  const img = (j.data || [])[0];
  let buf, type = img?.media_type || 'image/png';
  if (img?.b64_json) buf = Buffer.from(img.b64_json, 'base64');
  else if (img?.url) { const d = await fetch(img.url); if (!d.ok) throw fail('Could not download the generated image', 502); buf = Buffer.from(await d.arrayBuffer()); type = d.headers.get('content-type') || type; }
  if (!buf || buf.length < 1000) throw fail('No image came back; try a different description.', 502);
  if (!/^image\/(png|jpeg|webp)$/.test(type)) type = 'image/png';
  const ext = type === 'image/jpeg' ? 'jpg' : type === 'image/webp' ? 'webp' : 'png';
  const b = await put(`sites/${leadId}/ai-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`, buf, { access: 'public', token: MEDIA_TOKEN(), contentType: type, allowOverwrite: true, cacheControlMaxAge: 31536000 });
  return { media: { kind: 'image', url: b.url, poster: b.url, credit: '', ai: true }, model: IMAGE_MODEL(), cost: j.usage?.cost ?? null };
}

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  // Logo find and upload share this function (the Hobby plan allows 12 functions).
  { let pb = req.body; try { if (typeof pb === 'string') pb = JSON.parse(pb || '{}'); } catch { pb = {}; }
    if (pb && (pb.action === 'find' || pb.action === 'upload')) return logoHandler(req, res);
    // Reading their website for social links and SEO uses no AI and no key.
    if (pb && pb.action === 'scan') return scanHandler(req, res); }
  const who = await whoIs(req);
  if (!who.ok) return res.status(401).json({ error: 'Wrong password' });
  if (!KEY()) return res.status(503).json({ error: 'AI is not connected yet: add OPENROUTER_API_KEY on Vercel.' });
  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const id = String(b.lead || '');
    if (!/^[\w-]{1,80}$/.test(id)) throw fail('Bad lead');
    const { state } = await readState();
    const l = state.leads?.[id];
    if (!l) throw fail('That lead does not exist', 404);
    if (!isAdmin(who) && (l.kind === 'tender' || (l.owner && l.owner !== who.user))) throw fail('That lead belongs to someone else', 403);
    if (b.action === 'copy') return res.status(200).json(await writeCopy(l));
    if (b.action === 'image') {
      if (!MEDIA_TOKEN()) throw fail('Media storage is not set up', 500);
      const prompt = String(b.prompt || '').trim().slice(0, 900);
      if (prompt.length < 12) throw fail('Describe the picture in a sentence or two');
      const aspect = ['16:9', '4:5', '1:1'].includes(b.aspect) ? b.aspect : '16:9';
      return res.status(200).json(await makeImage(id, prompt, aspect));
    }
    throw fail('Unknown action');
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'AI request failed' });
  }
}
