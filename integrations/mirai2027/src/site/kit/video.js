'use strict';
/**
 * Background loop video for kit sites (owner decision 5, 13 Dec 2026: hero backgrounds are
 * looped videos from the client's own field, e.g. a needle stitching for a sewing-machine shop).
 *
 * world.json  "videos": [{
 *   name, src            URL or project path of the source clip (downloads are cached)
 *   start, duration      seconds: the stretch of the source to loop (keep it free of faces, hands, brands)
 *   fade?                crossfade seconds that hide the loop seam (default 0.8)
 *   width?               desktop width (default 1280, never upscaled)
 *   flip?                mirror horizontally, to move the subject to the side the copy leaves open
 *   fps?, crf?, crfM?    frame rate (default 30) and x264 quality for desktop (27) and phone (29); WebM uses crf + 11/12.
 *                        Busy textures (fabric, water, foliage) need fps 25 and crf 30-31 to meet the budget.
 *   focus?               object-position for desktop, e.g. "60% 40%"
 *   mobile?              { aspect: "16:9" | "4:3" | "1:1" | "3:4" | "9:16", width: 640, x: 0.5 }  crop for phones
 *   mq?                  media query that gets the mobile file (default "(max-width: 760px)")
 *   alt                  what it shows (used in credits and the poster's alt; the video itself is decorative)
 *   priority?            the poster is the LCP image
 *   sizes?               poster sizes attribute
 *   mood: true, credit: { what, by, licence, licenceUrl, page, via }   required for stock footage
 * }]
 *
 * Output per video in assets/: <name>.mp4 + .webm (desktop), <name>-m.mp4 + -m.webm (phones),
 * and a poster image set (<name>-poster-*.avif/webp) that renders first and stays for reduced
 * motion, Save-Data and slow connections. Placeholder in site.html: {{video:name}}.
 * Budgets (lint): desktop file <= 2.5 MB, phone file <= 1 MB.
 */
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..', '..');
const CACHE = path.join(ROOT, 'sites', 'assets', '.video-cache');
const UA = 'MiraiStackSiteBuilder/1.0 (concept-site builder)';
const ENC = 6;   // bump when encoder settings change, to invalidate the cache

const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
const probe = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', f]).toString()).streams[0];

async function source(src) {
  if (!/^https?:/i.test(src)) return path.isAbsolute(src) ? src : path.join(ROOT, src);
  fs.mkdirSync(CACHE, { recursive: true });
  const f = path.join(CACHE, 'src-' + crypto.createHash('sha1').update(src).digest('hex').slice(0, 16) + path.extname(new URL(src).pathname));
  if (!fs.existsSync(f)) {
    const res = await fetch(src, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`${res.status} ${src}`);
    fs.writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  }
  return f;
}

// ffmpeg eq filter from the site's photo grade, so video and stills match
function eq(grade) {
  if (!grade) return '';
  const p = [];
  if (grade.saturation) p.push(`saturation=${grade.saturation}`);
  if (grade.contrast) p.push(`contrast=${grade.contrast}`);
  if (grade.brightness) p.push(`brightness=${((grade.brightness - 1) * 0.5).toFixed(3)}`);
  if (grade.gamma) p.push(`gamma=${grade.gamma}`);
  return p.length ? `,eq=${p.join(':')}` : '';
}

/**
 * Seamless loop: take [start, start+D+F]; play F..D+F and crossfade its last F seconds into
 * the first F seconds, so the final frame flows back into the first.
 */
function loopFilter(D, F, crop, scale, grade, fps = 30) {
  return `[0:v]fps=${fps},${crop}scale=${scale}:flags=lanczos,setsar=1${eq(grade)},format=yuv420p,split[a][b];` +
    `[a]trim=${F}:${D + F},setpts=PTS-STARTPTS[main];[b]trim=0:${F},setpts=PTS-STARTPTS[head];` +
    `[main][head]xfade=transition=fade:duration=${F}:offset=${D - F}[v]`;
}

function cropFor(srcW, srcH, aspect, x = 0.5) {
  if (!aspect) return '';
  const [aw, ah] = aspect.split(':').map(Number);
  let w = srcW, h = Math.round(srcW * ah / aw);
  if (h > srcH) { h = srcH; w = Math.round(srcH * aw / ah); }
  w -= w % 2; h -= h % 2;
  const left = Math.round(Math.max(0, Math.min(srcW - w, (srcW - w) * x)));
  const top = Math.round((srcH - h) / 2);
  return `crop=${w}:${h}:${left}:${top},`;
}

async function stageVideo(v, dir, grade, stageSet) {
  const src = await source(v.src);
  const D = v.duration, F = v.fade ?? 0.8;
  if (!(D > F * 2)) throw new Error(`video ${v.name}: duration must exceed twice the fade`);
  const s = probe(src);
  const deskW = Math.min(v.width || 1280, s.width); const deskW2 = deskW - deskW % 2;
  const mob = v.mobile || { aspect: '16:9', width: 640 };
  const key = crypto.createHash('sha1').update(JSON.stringify([ENC, v.src, v.start, D, F, deskW2, mob, grade, v.fps, v.crf, v.crfM, v.flip].concat(v.aspect || v.x != null ? [v.aspect, v.x] : []))).digest('hex').slice(0, 16);
  const cdir = path.join(CACHE, 'out-' + key);
  const outs = { mp4: `${v.name}.mp4`, webm: `${v.name}.webm`, mp4m: `${v.name}-m.mp4`, webmm: `${v.name}-m.webm`, poster: `${v.name}-poster.jpg`, posterm: `${v.name}-poster-m.jpg` };
  if (!fs.existsSync(path.join(cdir, 'done'))) {
    fs.mkdirSync(cdir, { recursive: true });
    const inp = ['-ss', String(v.start), '-t', String(D + F + 0.2), '-i', src];
    const x264 = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
    const vp9 = ['-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '2'];
    const flip = v.flip ? 'hflip,' : '';
    const desk = loopFilter(D, F, flip + cropFor(s.width, s.height, v.aspect, v.x), `${deskW2}:-2`, grade, v.fps);
    ff([...inp, '-filter_complex', desk, '-map', '[v]', ...x264, '-crf', String(v.crf ?? 27), path.join(cdir, outs.mp4)]);
    ff([...inp, '-filter_complex', desk, '-map', '[v]', ...vp9, '-crf', String((v.crf ?? 27) + 11), path.join(cdir, outs.webm)]);
    const mw = Math.min(mob.width || 640, s.width); const mw2 = mw - mw % 2;
    const mf = loopFilter(D, F, flip + cropFor(s.width, s.height, mob.aspect, mob.x ?? 0.5), `${mw2}:-2`, grade, v.fps);
    ff([...inp, '-filter_complex', mf, '-map', '[v]', ...x264, '-crf', String(v.crfM ?? 29), path.join(cdir, outs.mp4m)]);
    ff([...inp, '-filter_complex', mf, '-map', '[v]', ...vp9, '-crf', String((v.crfM ?? 29) + 12), path.join(cdir, outs.webmm)]);
    // posters: the loop's first frame, so the swap from poster to video does not jump
    ff(['-i', path.join(cdir, outs.mp4), '-frames:v', '1', '-q:v', '2', path.join(cdir, outs.poster)]);
    ff(['-i', path.join(cdir, outs.mp4m), '-frames:v', '1', '-q:v', '2', path.join(cdir, outs.posterm)]);
    fs.writeFileSync(path.join(cdir, 'done'), '');
  }
  for (const k of ['mp4', 'webm', 'mp4m', 'webmm']) fs.copyFileSync(path.join(cdir, outs[k]), path.join(dir, outs[k]));
  // posters go through the normal image pipeline (AVIF/WebP srcset); grade is already baked in
  const common = { alt: v.alt || '', grade: false, quality: 70, mood: v.mood, credit: v.credit };
  const poster = await stageSet({ ...common, name: `${v.name}-poster`, src: path.join(cdir, outs.poster), max: deskW2, priority: v.priority, sizes: v.sizes || '100vw', focus: v.focus }, dir, null);
  const posterM = await stageSet({ ...common, name: `${v.name}-poster-m`, src: path.join(cdir, outs.posterm), max: mob.width || 640, priority: v.priority, sizes: '100vw', focus: mob.focus }, dir, null);
  const size = f => fs.statSync(path.join(dir, f)).size;
  // browsers take the first source they can play: list the smaller file first
  const order = (w, m) => size(w) <= size(m) ? [w, m] : [m, w];
  return { video: true, meta: v, poster, posterM, files: outs, src: order(outs.webm, outs.mp4), srcM: order(outs.webmm, outs.mp4m),
    bytes: { desk: Math.max(size(outs.mp4), size(outs.webm)), mob: Math.max(size(outs.mp4m), size(outs.webmm)) } };
}

/**
 * The poster is a <picture> that switches to the phone crop under the same media query, then the
 * <video> fades in over it once kit.js decides the connection and settings allow it.
 */
function videoHtml(a, name, attrs, esc) {
  const x = a[name]; if (!x || !x.video) return `<!-- missing video ${name} -->`;
  const v = x.meta, mq = v.mq || '(max-width: 760px)';
  const ss = (p, ext) => p.set.map(s => `assets/${p.meta.name}-${s.w}.${ext} ${s.w}w`).join(', ');
  const mid = p => (p.set.find(s => s.w >= 1080) || p.set[p.set.length - 1]);
  const load = v.priority ? ' fetchpriority="high" loading="eager"' : ' loading="lazy"';
  const pos = (f, el) => f ? ` style="object-position:${esc(f)}"` : '';
  const P = x.poster, M = x.posterM, sizes = esc(v.sizes || '100vw');
  return `<div class="k-video" data-k-video data-mq="${esc(mq)}" data-src="${x.src.map(f => 'assets/' + f).join('|')}" data-src-m="${x.srcM.map(f => 'assets/' + f).join('|')}"${attrs ? ' ' + attrs.trim() : ''}>` +
    `<picture class="k-pic"><source media="${esc(mq)}" type="image/avif" srcset="${ss(M, 'avif')}" sizes="100vw"><source media="${esc(mq)}" type="image/webp" srcset="${ss(M, 'webp')}" sizes="100vw">` +
    `<source type="image/avif" srcset="${ss(P, 'avif')}" sizes="${sizes}"><img src="assets/${P.meta.name}-${mid(P).w}.webp" srcset="${ss(P, 'webp')}" sizes="${sizes}" width="${P.w}" height="${P.h}" alt="${esc(v.alt || '')}" decoding="async"${load}${pos(v.focus)}></picture>` +
    `<video muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true" tabindex="-1"${pos(v.focus)} data-pos-m="${esc(v.mobile?.focus || '')}"></video></div>`;
}

module.exports = { stageVideo, videoHtml };
