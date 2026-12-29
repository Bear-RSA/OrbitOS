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
      if (alpha(cs.backgroundColor) > 0.6 && el.getBoundingClientRect().width < heroW * 0.985) plate = el;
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
      var m = /(^|[^\d.,])(\d{1,3}(?:[ ,]\d{3})+|\d{2,5})(?![\d.,]?\d)/.exec(node.nodeValue);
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
