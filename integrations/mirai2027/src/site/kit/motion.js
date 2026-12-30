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
// Where the solid block that holds the H1 sits over the hero's photo, reel or video, it becomes
// frosted glass: its own colour at ~70% with a blur, so the imagery shows through and the text
// stays readable. Where it does not sit over imagery (a phone card stacked under the photo) it
// stays solid. Rechecked on resize. Opt out with <html data-glass="off"> or data-glass="off" on
// the block; skipped without backdrop-filter, under prefers-reduced-transparency, and for blocks
// whose background is a gradient or image.
(function () {
  var doc = document.documentElement, site = document.getElementById('site');
  if (!site || doc.dataset.glass === 'off' || !window.CSS || !CSS.supports) return;
  var BF = CSS.supports('backdrop-filter', 'blur(2px)') ? 'backdropFilter' : CSS.supports('-webkit-backdrop-filter', 'blur(2px)') ? 'webkitBackdropFilter' : '';
  if (!BF || matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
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
  var last = '';
  function apply() {
    if (!plate) return;
    var b = band(), key = b ? b.a + ',' + b.z + ',' + Math.round(b.h) : '';
    if (key === last) return;
    last = key;
    plate.classList.toggle('k-glass', !!b);
    if (!b) { plate.style.backgroundColor = solid; plate.style.backgroundImage = ''; plate.style[BF] = ''; plate.style.boxShadow = ''; return; }
    var dark = (0.2126 * base.r + 0.7152 * base.g + 0.0722 * base.b) / 255 < 0.5;
    var S = 'rgb(' + base.r + ',' + base.g + ',' + base.b + ')', G = 'rgba(' + base.r + ',' + base.g + ',' + base.b + ',' + (dark ? 0.7 : 0.74) + ')', F = 56;
    // glass over the imagery, fading back to solid where the block runs past it onto the page
    var stops = [];
    if (b.a > 0) stops.push(S + ' 0px', S + ' ' + b.a + 'px', G + ' ' + (b.a + F) + 'px'); else stops.push(G + ' 0px');
    if (b.z < b.h - 1) stops.push(G + ' ' + Math.max(b.a, b.z - F) + 'px', S + ' ' + b.z + 'px', S + ' 100%'); else stops.push(G + ' 100%');
    plate.style.backgroundColor = 'transparent';
    plate.style.backgroundImage = 'linear-gradient(180deg,' + stops.join(',') + ')';
    plate.style[BF] = 'blur(20px) saturate(1.35) ' + (dark ? 'brightness(.78)' : 'brightness(1.08)');
    plate.style.boxShadow = (shadow && shadow !== 'none' ? shadow + ', ' : '') + 'inset 0 0 0 1px rgba(255,255,255,' + (dark ? 0.16 : 0.5) + ')';
  }
  find();
  if (!plate || plate.closest('[data-glass="off"]')) return;
  apply();
  var t; addEventListener('resize', function () { clearTimeout(t); t = setTimeout(apply, 150); }, { passive: true });
  addEventListener('load', function () { apply(); setTimeout(apply, 1800); });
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
      line.style.cssText = 'position:absolute;left:0;top:0;height:3px;width:100%;transform-origin:left;pointer-events:none;z-index:2;border-radius:3px;background:' + ink;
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
