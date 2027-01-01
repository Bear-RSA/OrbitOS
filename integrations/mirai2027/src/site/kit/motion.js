// P15 Block Motion (owner request 29 Dec 2026: "the blocks should be animated and motion
// graphics should be used"). Runs on every kit site, with no world changes:
//   1. the hero block (the solid plate or phone card that holds the H1) wipes up into place,
//      an accent line sweeps across its top, the H1 rises, the proof chips pop in one by one
//      and their numbers count up, then the actions arrive;
//   2. every block below the fold (headings, cards, stock, forms, the visit block, and the
//      review tab's sections) rises into place as it reaches the screen, siblings in a stagger.
// Content is never hidden without JS: blocks are only held back once this script has run, and
// only those below the fold. A world opts out with <html data-motion="off"> or opts a block out
// with data-motion="off". Never under reduced motion. Elements a world already animates
// ([data-enter], [data-reveal], .k-curtain, .k-window, .k-drift) are left to the world.
// P16 Glass hero (owner request 30 Dec 2026: the hero block should be see-through, not solid).
// The solid block that holds the H1 becomes frosted glass: its own colour at ~70% with a blur, so
// the imagery shows through. Where the photo, reel or video runs across the block's full width
// (a phone card lifted over the media) the glass covers that band and fades to solid below it.
// Anywhere else (a desktop block half over the photo, or beside it) the whole block is glass.
// The tint never drops below what keeps the block's text at 4.5:1 over a white (dark block) or
// black (light block) backdrop. A reel's progress bar that would run under the block is moved
// to start past it. Rechecked on resize. Opt out with <html data-glass="off"> or data-glass="off" on
// the block; skipped without backdrop-filter, under prefers-reduced-transparency, and for blocks
// whose background is a gradient or image.
(function () {
  var doc = document.documentElement, site = document.getElementById('site');
  if (!site || doc.dataset.glass === 'off' || !window.CSS || !CSS.supports) return;
  var BF = CSS.supports('backdrop-filter', 'blur(2px)') ? 'backdropFilter' : CSS.supports('-webkit-backdrop-filter', 'blur(2px)') ? 'webkitBackdropFilter' : '';
  // without backdrop-filter, or under reduced transparency, there is no glass; phones still get the P18 melt, in solid colour
  var SOLID = !BF || matchMedia('(prefers-reduced-transparency: reduce)').matches;
  var h1 = site.querySelector('main h1, h1');
  var hero = h1 && h1.closest('section, .k-poster, header, [data-hero]');
  if (!hero) return;
  function rgb(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; var p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  var plate = null, base = null, solid = '', shadow = '';
  function find() {
    var w = hero.getBoundingClientRect().width;
    for (var el = h1.parentElement; el && el !== hero; el = el.parentElement) {
      var cs = getComputedStyle(el), c = rgb(cs.backgroundColor);
      if (c && c.a > 0.6 && cs.backgroundImage === 'none' && el.getBoundingClientRect().width < w * 0.985) { plate = el; base = c; solid = el.style.backgroundColor; shadow = cs.boxShadow; }
    }
  }
  // the band of the block (px from its top) that has imagery behind it across its full width
  function band() {
    var p = plate.getBoundingClientRect();
    if (!p.width || !p.height) return null;
    var top = Infinity, bot = -Infinity;
    [].slice.call(hero.querySelectorAll('img, video, picture, canvas, [style*="background-image"]')).forEach(function (m) {
      if (plate.contains(m)) return;
      var r = m.getBoundingClientRect();
      if (Math.min(p.right, r.right) - Math.max(p.left, r.left) < p.width * 0.9) return;
      var a = Math.max(p.top, r.top), z = Math.min(p.bottom, r.bottom);
      if (z - a > 0) { top = Math.min(top, a); bot = Math.max(bot, z); }
    });
    if (bot - top < p.height * 0.15) return null;
    return { a: Math.max(0, Math.round(top - p.top)), z: Math.round(bot - p.top), h: p.height };
  }
  // relative luminance and the lowest tint that keeps the block's own text at 4.5:1 over the worst backdrop
  function lum(c) { return [c.r, c.g, c.b].reduce(function (s, v, i) { v /= 255; v = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return s + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  function ratio(x, y) { var a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); }
  function tint(dark) {
    var ink = rgb(getComputedStyle(plate).color) || (dark ? { r: 255, g: 255, b: 255 } : { r: 17, g: 17, b: 17 });
    var back = dark ? 199 : 0;   // white through brightness(.78), or black
    for (var a = dark ? 0.7 : 0.82; a < 0.9; a += 0.02) {   // light glass below ~.8 turns muddy grey over dark imagery
      var mix = { r: base.r * a + back * (1 - a), g: base.g * a + back * (1 - a), b: base.b * a + back * (1 - a) };
      if (ratio(ink, mix) >= 4.5) return a;
    }
    return 0.9;
  }
  // a reel progress bar must not run under (and over the buttons of) the block
  function bars() {
    var p = plate.getBoundingClientRect();
    [].slice.call(hero.querySelectorAll('.k-reel-bar')).forEach(function (bar) {
      bar.style.left = ''; bar.style.display = ''; bar.style.top = ''; bar.style.bottom = '';
      var r = bar.getBoundingClientRect(), box = bar.offsetParent && bar.offsetParent.getBoundingClientRect();
      if (!box || !r.width || r.left >= p.right || r.right <= p.left || r.top > p.bottom + 8 || r.bottom < p.top - 8) return;
      if (p.left - r.left > 120) return;   // the block sits on the right of the bar: leave it
      if (r.right - p.right >= 160) { bar.style.left = Math.round(p.right - box.left + 24) + 'px'; return; }
      // the block covers the bar's width (a phone card over the media): lift the bar above the block
      var y = Math.round(p.top - box.top - 22);
      if (y > 8) { bar.style.top = y + 'px'; bar.style.bottom = 'auto'; } else bar.style.display = 'none';
    });
    // the pause / play control for the reel or video: keep it on the media, never on the card's text
    [].slice.call(hero.querySelectorAll('.k-reel-toggle, .k-vtoggle')).forEach(function (t) {
      t.style.top = ''; t.style.bottom = '';
      var r = t.getBoundingClientRect(), box = t.offsetParent && t.offsetParent.getBoundingClientRect();
      if (!box || !r.width || r.left >= p.right || r.right <= p.left || r.top >= p.bottom || r.bottom <= p.top) return;
      var y = Math.round(p.top - box.top - r.height - 12);
      if (y > 4) { t.style.top = y + 'px'; t.style.bottom = 'auto'; }
    });
  }
  // phones: a card stacked straight under the media has nothing behind it to frost, so lift it
  // part-way over the media (as P14 does for poster heroes). Undone above 640px.
  var lifted = false;
  function lift() {
    if (lifted) { plate.style.removeProperty('margin-top'); plate.style.position = ''; plate.style.zIndex = ''; lifted = false; }
    if (innerWidth > 640 || band()) return;
    var p = plate.getBoundingClientRect(), m = null;
    [].slice.call(hero.querySelectorAll('img, video, picture, canvas, [style*="background-image"]')).forEach(function (el) {
      if (plate.contains(el)) return;
      var r = el.getBoundingClientRect();
      if (r.height < 120 || Math.min(p.right, r.right) - Math.max(p.left, r.left) < p.width * 0.9) return;
      // media ending just above the card, or tucked under its top edge by less than a thin strip
      if (r.top < p.top && r.bottom - p.top < 64 && p.top - r.bottom < 48 && (!m || r.bottom > m.bottom)) m = r;
    });
    if (!m) return;
    var cs = getComputedStyle(plate), L = Math.round(Math.min(120, innerHeight * 0.15, m.height * 0.35));
    // important: worlds pin the phone card's margin with !important, and only an inline !important beats that
    plate.style.setProperty('margin-top', (parseFloat(cs.marginTop) - L - (p.top - m.bottom)) + 'px', 'important');
    if (cs.position === 'static') plate.style.position = 'relative';
    plate.style.zIndex = '3';
    lifted = true;
  }
  // P18 hero melt (owner request 1 Jan 2027: phones looked "blocky and generic"). On a phone, a card
  // that sits over or just under the photo loses its box: no rounded frame, border or shadow, edge to
  // edge, and a fade added above its text so the photo melts into it. The text never moves and stays
  // on the contrast-safe glass. Undone above 640px. Opt out with data-phone="off" on <html> or the card.
  var MELT = 64, melted = false, keep = null;
  function unmelt() {
    if (!melted) return;
    ['margin-left', 'margin-right', 'width', 'max-width', 'padding-left', 'padding-right', 'padding-top', 'box-sizing', 'border-radius', 'border-color', 'mask-image', '-webkit-mask-image'].forEach(function (p) { plate.style.removeProperty(p); });
    if (keep) { if (keep.mt) plate.style.setProperty('margin-top', keep.mt, 'important'); else plate.style.removeProperty('margin-top'); }
    plate.classList.remove('k-melt'); delete plate.dataset.kMelt; melted = false;
  }
  function melt(stops) {
    var r = plate.getBoundingClientRect(), cs = getComputedStyle(plate), edge = document.documentElement.clientWidth;
    keep = { mt: plate.style.getPropertyValue('margin-top') };
    var set = function (p, v) { plate.style.setProperty(p, v, 'important'); };
    set('box-sizing', 'border-box');
    set('max-width', 'none');
    set('width', edge + 'px');
    set('margin-left', (parseFloat(cs.marginLeft) - r.left) + 'px');
    set('margin-right', (parseFloat(cs.marginRight) - (edge - r.right)) + 'px');
    set('padding-left', Math.max(parseFloat(cs.paddingLeft), 22) + 'px');
    set('padding-right', Math.max(parseFloat(cs.paddingRight), 22) + 'px');
    // grow upward into the photo: the extra top padding is the fade, and the text stays where it was
    set('padding-top', (parseFloat(cs.paddingTop) + MELT) + 'px');
    if (cs.position !== 'absolute' || cs.top !== 'auto') set('margin-top', (parseFloat(cs.marginTop) - MELT) + 'px');
    set('border-radius', '0');
    set('border-color', 'transparent');
    var m = 'linear-gradient(180deg, transparent 0, #000 ' + MELT + 'px)';
    set('mask-image', m); set('-webkit-mask-image', m);
    plate.style.boxShadow = 'none';
    // re-measure and correct: centring, a parent's padding or a late scrollbar can leave it off by a few px
    var r2 = plate.getBoundingClientRect();
    if (Math.abs(r2.left) > 0.5) set('margin-left', (parseFloat(getComputedStyle(plate).marginLeft) - r2.left) + 'px');
    plate.classList.add('k-melt'); plate.dataset.kMelt = String(MELT); melted = true;
    var G = stops[0].replace(/ 0px$/, '');
    return [G + ' 0px', G + ' ' + MELT + 'px'].concat(stops.slice(1).map(function (s) {
      return s.replace(/ (\d+(?:\.\d+)?)px$/, function (_, n) { return ' ' + (+n + MELT) + 'px'; });
    }));
  }
  function apply() {
    if (!plate) return;
    unmelt();
    lift();
    bars();
    var b = band();
    var phone = innerWidth <= 640 && doc.dataset.phone !== 'off' && !plate.closest('[data-phone="off"]');
    if (SOLID && !phone) { plate.classList.remove('k-glass'); plate.style.backgroundImage = ''; plate.style.backgroundColor = solid; plate.style.boxShadow = ''; return; }
    plate.classList.add('k-glass');
    var dark = (0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b) / 255 < 0.5;
    var S = 'rgb(' + base.r + ',' + base.g + ',' + base.b + ')', G = 'rgba(' + base.r + ',' + base.g + ',' + base.b + ',' + (SOLID ? 1 : tint(dark)).toFixed(2) + ')', F = 56;
    var stops = [];
    if (!b) stops.push(G + ' 0px', G + ' 100%');   // the whole block is glass
    else {
      // glass over the imagery, fading back to solid where the block runs past it onto the page
      if (b.a > 0) stops.push(S + ' 0px', S + ' ' + b.a + 'px', G + ' ' + (b.a + F) + 'px'); else stops.push(G + ' 0px');
      if (b.z < b.h - 1) stops.push(G + ' ' + Math.max(b.a, b.z - F) + 'px', S + ' ' + b.z + 'px', S + ' 100%'); else stops.push(G + ' 100%');
    }
    plate.style.backgroundColor = 'transparent';
    if (!SOLID) plate.style[BF] = 'blur(20px) saturate(1.35) ' + (dark ? 'brightness(.78)' : 'brightness(1.08)');
    if (!SOLID) plate.style.boxShadow = (shadow && shadow !== 'none' ? shadow + ', ' : '') + 'inset 0 0 0 1px rgba(255,255,255,' + (dark ? 0.16 : 0.5) + ')';
    if (phone && (b ? b.a === 0 : lifted)) { stops = melt(stops); bars(); }
    plate.style.backgroundImage = 'linear-gradient(180deg,' + stops.join(',') + ')';
  }
  find();
  if (!plate || plate.closest('[data-glass="off"]')) return;
  apply();
  var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(apply, 150); }, { passive: true });
  addEventListener('load', function () { apply(); setTimeout(apply, 1800); });
})();

// P18 Phone polish (owner request 1 Jan 2027: "the mobile versions ... look blocky and generic").
// Phones only (640px and under), no world changes, undone when the screen widens:
//   1. floating dock: the action bar fixed along the bottom floats as a rounded glass bar with a gap
//      all round, instead of a flat full-width strip;
//   2. sheet sections: where the page changes colour between top-level sections, the later one slides
//      over the earlier with rounded top corners and a soft shadow, instead of a square cut.
// (The hero card's melt lives in P16.) Opt out with data-phone="off" on <html> or the element.
(function () {
  var doc = document.documentElement, site = document.getElementById('site');
  if (!site || doc.dataset.phone === 'off') return;
  var BF = !window.CSS || !CSS.supports ? '' : CSS.supports('backdrop-filter', 'blur(2px)') ? 'backdrop-filter' : CSS.supports('-webkit-backdrop-filter', 'blur(2px)') ? '-webkit-backdrop-filter' : '';
  var clear = matchMedia('(prefers-reduced-transparency: reduce)').matches;
  function rgb(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; var p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  function off(el) { return !!el.closest('[data-phone="off"]'); }
  var touched = [];
  function set(el, p, v) { el.style.setProperty(p, v, 'important'); touched.push([el, p]); }
  function undo() { touched.forEach(function (t) { t[0].style.removeProperty(t[1]); }); touched = []; [].forEach.call(document.querySelectorAll('.k-dockf, .k-sheet'), function (e) { e.classList.remove('k-dockf', 'k-sheet'); }); }

  // 1. the bottom action bar
  function dock() {
    var W = document.documentElement.clientWidth, H = innerHeight, found = null;
    var all = site.querySelectorAll('nav, div, aside, footer, section, ul, p');
    for (var i = 0; i < all.length && !found; i++) {
      var el = all[i], cs = getComputedStyle(el);
      if (cs.position !== 'fixed' || off(el) || el.closest('dialog')) continue;
      var r = el.getBoundingClientRect();
      if (r.width >= W * 0.9 && r.height >= 40 && r.height <= 140 && r.bottom >= H - 4 && el.querySelector('a, button')) found = el;
    }
    if (!found) return;
    var cs2 = getComputedStyle(found), c = rgb(cs2.backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
    var dark = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 < 0.5;
    found.classList.add('k-dockf');
    set(found, 'left', '10px'); set(found, 'right', '10px'); set(found, 'width', 'auto');
    set(found, 'bottom', 'calc(10px + env(safe-area-inset-bottom, 0px))');
    set(found, 'padding', '7px');
    set(found, 'border-radius', '24px');
    set(found, 'border', '0');
    set(found, 'background-color', BF && !clear ? 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + (dark ? 0.8 : 0.78) + ')' : 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')');
    if (BF && !clear) set(found, BF, 'blur(18px) saturate(1.5)');
    set(found, 'box-shadow', '0 12px 32px -8px rgba(0,0,0,' + (dark ? 0.45 : 0.22) + '), inset 0 0 0 1px rgba(255,255,255,' + (dark ? 0.12 : 0.6) + ')');
    // square buttons inside a rounded bar look like a mistake: round them to match (pills stay pills)
    [].forEach.call(found.querySelectorAll('a, button'), function (a) {
      if (parseFloat(getComputedStyle(a).borderTopLeftRadius) < 14) set(a, 'border-radius', '17px');
    });
  }

  // 2. colour changes between sections
  function paint(el) {
    for (var e = el; e && e !== document.documentElement; e = e.parentElement) {
      var cs = getComputedStyle(e);
      if (cs.backgroundImage !== 'none') return 'img:' + cs.backgroundImage.slice(0, 60);
      var c = rgb(cs.backgroundColor);
      if (c && c.a > 0.5) return Math.round(c.r / 6) + ',' + Math.round(c.g / 6) + ',' + Math.round(c.b / 6);
    }
    return 'page';
  }
  function sheets() {
    var main = site.querySelector('main') || site;
    var secs = [].filter.call(main.querySelectorAll('section, footer'), function (s) { return !(s.parentElement && s.parentElement.closest('main section, main footer')); });
    var foot = site.querySelector('footer');
    if (foot && secs.indexOf(foot) < 0 && !main.contains(foot)) secs.push(foot);
    var R = 28, z = 1;
    for (var i = 1; i < secs.length; i++) {
      var s = secs[i], prev = secs[i - 1], cs = getComputedStyle(s);
      if (off(s) || cs.position === 'fixed' || cs.position === 'sticky' || s.getBoundingClientRect().height < 120) continue;
      if (paint(s) === paint(prev) || /^img:/.test(paint(s))) continue;
      var pr = prev.getBoundingClientRect(), sr = s.getBoundingClientRect();
      if (Math.abs(sr.top - pr.bottom) > 2) continue;   // not touching: there is page between them
      // the earlier section's last R+8px must be empty space, or the overlap would cover content
      var last = 0;
      [].forEach.call(prev.querySelectorAll('*'), function (k) { var kr = k.getBoundingClientRect(); if (kr.height && kr.width && getComputedStyle(k).position !== 'fixed') last = Math.max(last, kr.bottom); });
      if (pr.bottom - last < R + 8) continue;
      if (s.querySelector('[style*="position: fixed"], .k-dockf')) continue;
      s.classList.add('k-sheet');
      // a section that takes its colour from the page must carry it, or the earlier section shows through the overlap
      var own = rgb(cs.backgroundColor);
      if (!own || own.a <= 0.5) {
        for (var e = s.parentElement, fill = ''; e && !fill; e = e.parentElement) { var c = rgb(getComputedStyle(e).backgroundColor); if (c && c.a > 0.5) fill = 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')'; }
        set(s, 'background-color', fill || '#fff');
      }
      set(s, 'margin-top', (parseFloat(cs.marginTop) - R) + 'px');
      set(s, 'border-top-left-radius', R + 'px'); set(s, 'border-top-right-radius', R + 'px');
      if (cs.position === 'static') set(s, 'position', 'relative');
      set(s, 'z-index', String(++z));
      set(s, 'box-shadow', '0 -14px 30px -18px rgba(0,0,0,.28)');
      // anything full-bleed in the top corners is clipped to the curve
      var kid = [].some.call(s.children, function (k) { var kr = k.getBoundingClientRect(); return kr.top < sr.top + R && (kr.left < sr.left + R || kr.right > sr.right - R); });
      if (kid) set(s, 'overflow', 'clip');
    }
  }
  function run() { undo(); if (innerWidth > 640) return; dock(); sheets(); }
  var t, w = innerWidth;
  addEventListener('resize', function () { if (innerWidth === w) return; w = innerWidth; clearTimeout(t); t = setTimeout(run, 200); }, { passive: true });
  if (document.readyState === 'complete') run(); else addEventListener('load', run);
})();

(function () {
  var doc = document.documentElement;
  if (doc.dataset.motion === 'off' || !('animate' in Element.prototype)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var OUT = 'cubic-bezier(.23,1,.32,1)', INOUT = 'cubic-bezier(.77,0,.175,1)';
  var OWNED = '[data-enter],[data-reveal],.k-curtain,.k-window,.k-drift,[data-motion="off"]';
  var site = document.getElementById('site');
  if (!site) return;

  function owned(el) { return !!el.closest(OWNED); }
  function alpha(c) { var m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return 0; var p = m[1].split(/[\s,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; }
  function shown(el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }

  // ---------- 1. hero block -------------------------------------------------
  var h1 = site.querySelector('main h1, h1');
  var hero = h1 && h1.closest('section, .k-poster, header, [data-hero]');
  if (h1 && hero) {
    var heroW = hero.getBoundingClientRect().width;
    var plate = null;
    for (var el = h1.parentElement; el && el !== hero; el = el.parentElement) {
      var cs = getComputedStyle(el);
      if ((alpha(cs.backgroundColor) > 0.6 || el.classList.contains('k-glass')) && el.getBoundingClientRect().width < heroW * 0.985) plate = el;
    }
    var box = plate || h1.parentElement;
    var t = 120;
    if (plate && !owned(plate)) {
      var rad = getComputedStyle(plate).borderRadius || '0px';
      plate.animate([
        { clipPath: 'inset(100% 0 0 0 round ' + rad + ')', transform: 'translateY(36px)' },
        { clipPath: 'inset(0 0 0 0 round ' + rad + ')', transform: 'none' }
      ], { duration: 950, easing: INOUT, delay: t, fill: 'backwards' });
      // the accent line: the colour of the hero's first solid action
      var act = [].slice.call(hero.querySelectorAll('a, button')).filter(function (a) { return alpha(getComputedStyle(a).backgroundColor) > 0.8 && shown(a); })[0];
      var ink = act ? getComputedStyle(act).backgroundColor : 'currentColor';
      if (getComputedStyle(plate).position === 'static') plate.style.position = 'relative';
      var line = document.createElement('span');
      line.setAttribute('aria-hidden', 'true');
      line.style.cssText = 'position:absolute;left:0;top:' + (plate.dataset.kMelt || 0) + 'px;height:3px;width:100%;transform-origin:left;pointer-events:none;z-index:2;border-radius:3px;background:' + ink;
      plate.appendChild(line);
      line.animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: 0.55 }, { transform: 'scaleX(1)', opacity: 0 }],
        { duration: 1700, easing: OUT, delay: t + 500, fill: 'both' }).onfinish = function () { line.remove(); };
      t += 300;
    }
    if (!owned(h1)) { h1.animate([{ opacity: 0, transform: 'translateY(26px)' }, { opacity: 1, transform: 'none' }], { duration: 800, easing: OUT, delay: t, fill: 'backwards' }); }
    t += 220;
    // chips, the lede and the actions, in reading order
    var later = [].slice.call(box.querySelectorAll('p, li, a, button')).filter(function (e) {
      return e !== h1 && !h1.contains(e) && !owned(e) && shown(e) && !e.closest('nav') && !(e.tagName === 'A' && e.closest('li'));
    });
    later.slice(0, 14).forEach(function (e, i) {
      var chip = e.tagName === 'LI';
      e.animate(chip ? [{ opacity: 0, transform: 'translateY(10px) scale(.86)' }, { opacity: 1, transform: 'none' }]
                     : [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
        { duration: chip ? 560 : 700, easing: OUT, delay: t + i * 65, fill: 'backwards' });
      if (chip) countUp(e, t + i * 65 + 120);
    });
    // proof chips that sit outside the plate (or that the world animates in itself) still count up
    [].slice.call(hero.querySelectorAll('.k-proof li')).forEach(function (li, i) {
      if (later.indexOf(li) < 0 && shown(li)) countUp(li, t + 300 + i * 65);
    });
  }

  // a chip's number counts up once: "116 cars listed today", "4.6 on Google, 211 reviews" (the 211)
  function countUp(li, delay) {
    var walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT), node;
    while ((node = walker.nextNode())) {
      // times ("7:30", "08:00 to 16:00", "7.30am", "8h30") and phone numbers are never counted
      if (/\d\s?[:h]\s?\d{2}(?!\d)|\d[.:]\d{2}\s?(am|pm)\b|\b0\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/i.test(node.nodeValue)) continue;
      var m = /(^|[^\d.,A-QS-Za-z])(\d{1,3}(?:[ ,]\d{3})+|\d{2,5})(?![\d.,]?\d)(?![A-Za-z]\d)/.exec(node.nodeValue);   // codes like "A30" or "30B2" stay put; prices like "R999" still count
      if (!m) continue;
      var raw = m[2], n = +raw.replace(/[ ,]/g, '');
      if (n < 10 || (n >= 1900 && n <= 2099 && raw.length === 4)) continue;   // years stay put
      var sep = /,/.test(raw) ? ',' : ' ';
      var before = node.nodeValue.slice(0, m.index + m[1].length), after = node.nodeValue.slice(m.index + m[0].length);
      var span = document.createElement('span'); span.textContent = raw; span.style.fontVariantNumeric = 'tabular-nums';
      var full = node.nodeValue;
      li.setAttribute('aria-label', li.textContent.trim());
      // keep the text one inline run: the chip li is a flex row with a gap, so loose text/span/text siblings would each become a flex item and double the spaces
      var run = document.createElement('span');
      if (before) run.appendChild(document.createTextNode(before));
      run.appendChild(span);
      if (after) run.appendChild(document.createTextNode(after));
      node.parentNode.replaceChild(run, node);
      var fmt = function (v) { return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, raw.length > 3 ? sep : ''); };
      span.textContent = fmt(0);
      setTimeout(function () {
        var t0 = null, d = 1100;
        (function step(ts) { t0 = t0 || ts; var k = Math.min(1, (ts - t0) / d), e = 1 - Math.pow(1 - k, 3);
          span.textContent = fmt(Math.round(n * e)); if (k < 1) requestAnimationFrame(step); else li.removeAttribute('aria-label'); })(performance.now());
      }, delay);
      void full;
      return;
    }
  }

  // ---------- 2. blocks below the fold --------------------------------------
  if (!('IntersectionObserver' in window)) return;
  var vh = innerHeight;
  function blocksIn(root) {
    var w = root, guard = 0;
    while (w.children.length === 1 && guard++ < 4) w = w.children[0];
    var out = [];
    [].forEach.call(w.children, function (ch) {
      if (/^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(ch.tagName) || owned(ch) || ch.querySelector(OWNED.replace('[data-motion="off"]', '[data-reveal]'))) return;
      var cs = getComputedStyle(ch);
      if (cs.position === 'fixed' || cs.position === 'sticky' || cs.display === 'none') return;
      var kids = [].filter.call(ch.children, function (k) { return k.getBoundingClientRect().height > 60 && !/^(SCRIPT|STYLE)$/.test(k.tagName); });
      var grid = (cs.display.indexOf('grid') > -1 || cs.display.indexOf('flex') > -1) && kids.length >= 2 && ch.children.length <= 24;
      if (grid) out.push(kids.filter(function (k) { return !owned(k); }));
      else out.push([ch]);
    });
    return out;
  }
  var groups = [];
  var hostSection = hero;
  [].forEach.call(site.querySelectorAll('main section, main > article, footer'), function (sec) {
    if (sec === hostSection || (hostSection && (hostSection.contains(sec) || sec.contains(hostSection))) || owned(sec)) return;
    if (sec.parentElement && sec.parentElement.closest('main section')) return;   // only top-level sections
    groups = groups.concat(blocksIn(sec));
  });
  var rv = document.querySelector('#review .ms-wrap');
  if (rv) [].forEach.call(rv.children, function (ch) { if (!ch.classList.contains('pq') && !ch.classList.contains('ms-foot')) groups.push([ch]); });

  function reveal(el) {
    io.unobserve(el);
    if (!el.classList.contains('k-m') || el.classList.contains('k-m-in')) return;
    el.style.transitionDelay = (+el.dataset.kmI || 0) * 75 + 'ms';
    el.classList.add('k-m-in');
    var done = function () { el.classList.remove('k-m', 'k-m-in'); el.style.transitionDelay = ''; delete el.dataset.kmI; };
    setTimeout(done, 1300 + (+el.dataset.kmI || 0) * 75);
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) reveal(e.target); });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  // a short block flush with the end of the page can never cross the -6% line: reveal what is left once the page bottoms out
  var atEnd = function () {
    if (innerHeight + scrollY < document.documentElement.scrollHeight - 4) return;
    [].forEach.call(document.querySelectorAll('.k-m:not(.k-m-in)'), function (el) { if (el.getBoundingClientRect().top < innerHeight) reveal(el); });
  };
  addEventListener('scroll', atEnd, { passive: true });
  groups.forEach(function (g) {
    g.slice(0, 24).forEach(function (el, i) {
      var r = el.getBoundingClientRect();
      if (r.height < 8 || (r.top < vh * 0.94 && r.bottom > 0 && !el.closest('[hidden]'))) return;   // already on screen: leave it
      el.dataset.kmI = String(Math.min(i, 6));
      el.classList.add('k-m');
      io.observe(el);
    });
  });
  addEventListener('beforeprint', function () { [].forEach.call(document.querySelectorAll('.k-m'), function (el) { el.classList.add('k-m-in'); }); });
})();

// P17 Product viewer (owner request 30 Dec 2026: "the concept websites need to be clickable: if it's
// cars the user should be able to click and see the different pictures of the vehicle, same for
// hardware or any site with multiple product images"). Runs on every kit site, with no world changes.
// A product card is one of three or more siblings that each hold a photo and a heading (cars,
// products, rooms, treatments). Its photo gets a "View photos" chip and opens a viewer: the photo
// zooms out of the card, the card's details and main button sit beside it, arrows / swipe / keys
// move through the photos and on to the next product. More photos for a card: put them in
// <template class="k-more">{{pic:a}}{{pic:b}}</template> inside the card. Opt out with
// data-viewer="off" on <html>, a grid or a card. Under reduced motion it fades instead of zooming.
(function () {
  var doc = document.documentElement, site = document.getElementById('site');
  if (!site || doc.dataset.viewer === 'off' || typeof HTMLDialogElement !== 'function') return;
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SKIP = 'a, button, input, select, textarea, label, summary, [data-no-lb], [role="button"]:not(.k-lb-hit)';
  function bigPic(el) { return el.tagName === 'IMG' ? el : el.querySelector('img'); }
  function photos(card) {
    var out = [];
    [].slice.call(card.querySelectorAll('picture, img')).forEach(function (el) {
      if (el.tagName === 'IMG' && el.parentElement.tagName === 'PICTURE') return;
      var im = bigPic(el); if (!im) return;
      var w = im.getAttribute('width'), r = im.getBoundingClientRect();
      if ((+w && +w < 200) || (r.width && r.width < 90)) return;   // logos, icons
      out.push(el);
    });
    [].slice.call(card.querySelectorAll('template.k-more')).forEach(function (t) {
      [].slice.call(t.content.children).forEach(function (el) { if (el.matches('picture, img')) out.push(el); });
    });
    return out;
  }
  // find the product grids: 3+ siblings of one tag, each with a photo and a heading, outside the hero and the review
  var hero = (site.querySelector('main h1, h1') || site).closest('section, header, [data-hero]');
  // the box the photo's button covers: a block-level wrapper of the first photo, inside the card and about its size
  function hostFor(card) {
    var first = photos(card)[0]; if (!first || first.closest('template')) return null;
    var im = bigPic(first), ir = im.getBoundingClientRect(), cr = card.getBoundingClientRect();
    if (!ir.width || !ir.height) return null;
    for (var el = first.closest('figure') || first; el; el = el.parentElement) {
      if (el.tagName === 'IMG') continue;
      var cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (cs.display === 'inline' || cs.display === 'contents' || !r.width) { if (el === card) return null; continue; }
      if (r.width * r.height > ir.width * ir.height * 2.2) return el === card && r.width * r.height < ir.width * ir.height * 3.5 ? el : null;   // that box holds more than the photo
      if (el !== card && (r.left < cr.left - 4 || r.right > cr.right + 4 || r.top < cr.top - 4 || r.bottom > cr.bottom + 4)) {
        // a photo the world shows beside its card (a department board): the button goes on the photo only
        if (/absolute|fixed/.test(cs.position)) { el.dataset.lbAside = '1'; return el; }
        return null;
      }
      return el;
    }
    return null;
  }
  // a card is a small thing: not a page section, not taller than a screen and a half, one or two headings
  function isCard(c) {
    if (/^(SECTION|MAIN|HEADER|FOOTER|NAV|ASIDE|FORM|UL|OL)$/.test(c.tagName)) return false;
    if (c.querySelectorAll('h1, h2, h3, h4').length > 2) return false;
    var r = c.getBoundingClientRect(); return !(r.height > innerHeight * 1.5);
  }
  var groups = [], seen = new Set();
  [].slice.call(site.querySelectorAll('h2, h3, h4, figcaption')).forEach(function (h) {
    var card = h.parentElement;
    while (card && card !== site && !(card.parentElement && card.parentElement.children.length >= 3 && card.querySelector('picture, img'))) card = card.parentElement;
    if (!card || card === site || seen.has(card.parentElement)) return;
    var grid = card.parentElement; seen.add(grid);
    if ((hero && hero.contains(grid)) || grid.closest('nav, footer, form, #review, [hidden], [data-viewer="off"], dialog')) return;
    var cards = [].slice.call(grid.children).filter(function (c) {
      return c.tagName === card.tagName && !c.matches('[data-viewer="off"]') && c.querySelector('h2, h3, h4, figcaption') && photos(c).length && isCard(c);
    });
    if (cards.length < 3) return;
    cards = cards.filter(function (c) {   // a card that is one big link already goes somewhere
      if (c.tagName === 'A') return false;
      var a = c.querySelector('a'), cr = c.getBoundingClientRect(), ar = a && a.getBoundingClientRect();
      return !(ar && cr.width && ar.width * ar.height > cr.width * cr.height * 0.6);
    });
    // cards stacked on top of each other are a world's own tabs or slides: leave them to the world
    var rs = cards.map(function (c) { return c.getBoundingClientRect(); });
    var stacked = rs.some(function (r, i) { return rs.some(function (q, k) { return k > i && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 8 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 8; }); });
    if (stacked) return;
    cards = cards.filter(function (c) { return hostFor(c); });
    if (cards.length >= 3) groups.push(cards);
  });
  if (!groups.length) return;

  var dlg = document.createElement('dialog');
  dlg.className = 'k-lb';
  dlg.setAttribute('aria-label', 'Photo viewer');
  dlg.innerHTML = '<div class="k-lb-in"><div class="k-lb-stage"><div class="k-lb-frame"></div>' +
    '<button type="button" class="k-lb-nav k-lb-prev" aria-label="Previous photo">&#8249;</button>' +
    '<button type="button" class="k-lb-nav k-lb-next" aria-label="Next photo">&#8250;</button>' +
    '<p class="k-lb-count" aria-live="polite"></p></div>' +
    '<div class="k-lb-side"><div class="k-lb-info"></div><div class="k-lb-thumbs" role="group" aria-label="Photos"></div>' +
    '<div class="k-lb-acts"></div><div class="k-lb-items"><button type="button" class="k-lb-item k-lb-iprev"></button><button type="button" class="k-lb-item k-lb-inext"></button></div></div>' +
    '<button type="button" class="k-lb-x" aria-label="Close">&#215;</button></div>';
  document.body.appendChild(dlg);
  // the viewer lives outside #site: carry the site's own type into it
  var bodyF = getComputedStyle(site.querySelector('main p') || site).fontFamily, headF = getComputedStyle(groups[0][0].querySelector('h2, h3, h4, figcaption')).fontFamily;
  dlg.style.fontFamily = bodyF; dlg.style.setProperty('--k-lb-hfont', headF);
  var frame = dlg.querySelector('.k-lb-frame'), info = dlg.querySelector('.k-lb-info'), thumbs = dlg.querySelector('.k-lb-thumbs'),
    acts = dlg.querySelector('.k-lb-acts'), count = dlg.querySelector('.k-lb-count'), iprev = dlg.querySelector('.k-lb-iprev'), inext = dlg.querySelector('.k-lb-inext');
  var cur = null, list = [], pics = [], at = 0;

  function words(el) { return [].map.call(el.childNodes, function (n) { return n.nodeType === 3 ? n.textContent : n.nodeType === 1 ? ' ' + words(n) + ' ' : ''; }).join('').replace(/\s+/g, ' ').trim(); }
  function name(card) { var h = card.querySelector('h2, h3, h4, figcaption'); return h ? words(h) : 'this item'; }
  function big(el) {
    var c = el.cloneNode(true);
    [].slice.call(c.querySelectorAll ? c.querySelectorAll('source, img') : []).concat(c.tagName === 'IMG' ? [c] : []).forEach(function (s) {
      if (s.hasAttribute('sizes')) s.setAttribute('sizes', '(min-width: 900px) 66vw, 100vw');
      if (s.tagName === 'IMG') { s.removeAttribute('loading'); s.removeAttribute('fetchpriority'); s.style.objectPosition = ''; s.decoding = 'async'; }
    });
    return c;
  }
  function show(i, dir) {
    at = (i + pics.length) % pics.length;
    var old = frame.firstElementChild, el = big(pics[at]);
    el.classList.add('k-lb-pic');
    frame.appendChild(el);
    if (old) {
      if (still || !dir) old.remove();
      else {
        old.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(' + (-dir * 40) + 'px)' }], { duration: 260, easing: 'ease-in' }).onfinish = function () { old.remove(); };
        el.animate([{ opacity: 0, transform: 'translateX(' + (dir * 56) + 'px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.23,1,.32,1)' });
      }
    }
    count.textContent = pics.length > 1 ? (at + 1) + ' / ' + pics.length : '';
    [].forEach.call(thumbs.children, function (t, k) { t.setAttribute('aria-current', k === at ? 'true' : 'false'); });
    var one = pics.length < 2;
    dlg.querySelector('.k-lb-prev').setAttribute('aria-label', one ? 'Previous item' : 'Previous photo');
    dlg.querySelector('.k-lb-next').setAttribute('aria-label', one ? 'Next item' : 'Next photo');
  }
  function load(card) {
    cur = card; list = groups.filter(function (g) { return g.indexOf(card) > -1; })[0]; pics = photos(card);
    // details: the card's own words, without its photos and controls
    var c = card.cloneNode(true);
    [].slice.call(c.querySelectorAll('picture, img, template, button, a, input, select, form, svg, .k-lb-hit, video')).forEach(function (n) { n.remove(); });
    [].slice.call(c.querySelectorAll('[id]')).forEach(function (n) { n.removeAttribute('id'); });
    [].slice.call(c.querySelectorAll('figure, div, span, p')).reverse().forEach(function (n) { if (!n.textContent.trim()) n.remove(); });   // frames left empty by the photos
    [].slice.call(c.querySelectorAll('p, strong, span, div')).forEach(function (n) { if (!n.children.length && /^(from\s)?R\s?\d[\d\s,.]*(\/\w+)?$/i.test(n.textContent.trim())) n.classList.add('k-lb-price'); });
    [].slice.call(c.querySelectorAll('[data-enter], [data-reveal]')).forEach(function (n) { n.removeAttribute('data-enter'); n.removeAttribute('data-reveal'); });
    c.querySelectorAll('h2, h3, h4, figcaption').forEach(function (h, k) { if (!k) { var t = document.createElement('h2'); t.className = 'k-lb-h'; t.id = 'k-lb-h'; t.textContent = words(h); h.replaceWith(t); } });
    info.innerHTML = ''; info.appendChild(c); c.className = 'k-lb-card'; c.removeAttribute('style');
    dlg.setAttribute('aria-labelledby', 'k-lb-h');
    // the card's buttons and links, as proxies that close the viewer and press the real one
    acts.innerHTML = '';
    [].slice.call(card.querySelectorAll('button, a[href]')).filter(function (b) { return !b.closest('template') && !b.classList.contains('k-lb-hit') && b.offsetParent; }).slice(0, 2).forEach(function (b, k) {
      var p = document.createElement('button'); p.type = 'button'; p.className = 'k-lb-act' + (k ? '' : ' k-lb-main');
      var lb = b.querySelector('.l-long') || b; p.textContent = ((lb.innerText || '').trim() || lb.getAttribute('aria-label') || lb.textContent).replace(/\s+/g, ' ').trim();   // visible label only: some buttons hold two states
      p.addEventListener('click', function () { close(true); setTimeout(function () { b.click(); }, still ? 0 : 280); });
      acts.appendChild(p);
    });
    thumbs.innerHTML = '';
    if (pics.length > 1) pics.forEach(function (pc, k) {
      var t = document.createElement('button'); t.type = 'button'; t.className = 'k-lb-th'; t.setAttribute('aria-label', 'Photo ' + (k + 1) + ' of ' + pics.length);
      var im = bigPic(pc).cloneNode(); im.removeAttribute('srcset'); im.removeAttribute('sizes'); im.alt = ''; im.loading = 'lazy'; im.style.objectPosition = '';
      t.appendChild(im); t.addEventListener('click', function () { show(k, k > at ? 1 : -1); }); thumbs.appendChild(t);
    });
    var n = list.indexOf(card), pv = list[(n - 1 + list.length) % list.length], nx = list[(n + 1) % list.length];
    iprev.innerHTML = '<small>Previous</small>' + esc(name(pv)); iprev.onclick = function () { swap(pv, -1); };
    inext.innerHTML = '<small>Next</small>' + esc(name(nx)); inext.onclick = function () { swap(nx, 1); };
    frame.innerHTML = '';
    show(0, 0);
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function swap(card, dir) {
    var side = dlg.querySelector('.k-lb-side');
    if (still) { load(card); return; }
    side.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(10px)' }], { duration: 160, easing: 'ease-in' }).onfinish = function () {
      var old = frame.firstElementChild; load(card);
      side.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.23,1,.32,1)' });
      frame.firstElementChild.animate([{ opacity: 0, transform: 'translateX(' + (dir * 70) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.23,1,.32,1)' });
    };
  }
  // zoom from the card's photo to the viewer (and back)
  function flip(from, to, back) {
    if (still || !from || !to) return null;
    var a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (!a.width || !b.width || a.bottom < 0 || a.top > innerHeight) return null;
    var t = 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + a.width / b.width + ',' + a.height / b.height + ')';
    var k = [{ transform: t, transformOrigin: '0 0', borderRadius: '10px' }, { transform: 'none', transformOrigin: '0 0', borderRadius: '0px' }];
    return to.animate(back ? k.reverse() : k, { duration: back ? 340 : 520, easing: back ? 'cubic-bezier(.4,0,.6,1)' : 'cubic-bezier(.2,.9,.2,1)', fill: 'both' });
  }
  var opener = null;
  function open(card) {
    opener = document.activeElement;
    load(card);
    doc.classList.add('k-lb-open');
    dlg.showModal();
    if (!still) {
      dlg.animate([{ backgroundColor: 'rgb(8 10 12 / 0)' }, { backgroundColor: 'rgb(8 10 12 / .92)' }], { duration: 380, easing: 'ease-out' });
      dlg.querySelector('.k-lb-side').animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 160, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' });
      flip(bigPic(pics[0]), frame.firstElementChild);
    }
  }
  function close(quick) {
    if (!dlg.open) return;
    var done = function () { dlg.close(); doc.classList.remove('k-lb-open'); dlg.style.opacity = ''; if (opener && opener.focus && !quick) opener.focus({ preventScroll: true }); };
    if (still) return done();
    var z = at === 0 && !quick ? flip(bigPic(pics[0]), frame.firstElementChild, true) : null;
    dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: z ? 340 : 220, easing: 'ease-in', fill: 'forwards' }).onfinish = function () { done(); dlg.getAnimations().forEach(function (a) { a.cancel(); }); };
  }
  function step(d) { if (pics.length > 1) show(at + d, d); else { var n = list.indexOf(cur); swap(list[(n + d + list.length) % list.length], d); } }
  dlg.querySelector('.k-lb-prev').addEventListener('click', function () { step(-1); });
  dlg.querySelector('.k-lb-next').addEventListener('click', function () { step(1); });
  dlg.querySelector('.k-lb-x').addEventListener('click', function () { close(); });
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  // Chrome can close a dialog on Escape without a cancel event: always unlock the page when it closes
  dlg.addEventListener('close', function () { doc.classList.remove('k-lb-open'); dlg.getAnimations().forEach(function (x) { x.cancel(); }); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.classList.contains('k-lb-in')) close(); });
  dlg.addEventListener('keydown', function (e) {
    if (e.target.closest('input, textarea, select')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });
  var sx = null, sy = 0;
  frame.parentElement.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') { sx = e.clientX; sy = e.clientY; } });
  frame.parentElement.addEventListener('pointerup', function (e) {
    if (sx === null) return; var dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) step(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) close();
  });

  // mark the cards: the photo becomes a button with a chip, the rest of the card stays as it was
  groups.forEach(function (cards) {
    cards.forEach(function (card) {
      var host = hostFor(card);
      if (!host) return;
      var n = photos(card).length;
      card.classList.add('k-lb-card-on');
      host.classList.add('k-lb-host');
      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      var hit = document.createElement('button');
      hit.type = 'button'; hit.className = 'k-lb-hit';
      hit.setAttribute('aria-label', (n > 1 ? 'View ' + n + ' photos of ' : 'View the photo of ') + name(card));
      hit.setAttribute('aria-haspopup', 'dialog');
      hit.innerHTML = '<span class="k-lb-chip" aria-hidden="true"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>' + (n > 1 ? n + ' photos' : 'View') + '</span>';
      host.appendChild(hit);
      hit.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(card); });
      // a click anywhere on the card's quiet parts opens it too, never on its own buttons or links
      if (host.dataset.lbAside) { card.classList.remove('k-lb-card-on'); return; }   // the card itself stays the world's control
      card.addEventListener('click', function (e) { if (e.defaultPrevented || e.target.closest(SKIP) || getSelection().toString()) return; open(card); });
    });
  });
})();
