// MiraiStack premium kit runtime (vanilla, ~1 kB). Reveal once and never re-hide; before/after wipe.
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // P3 curtain and any [data-reveal]: add .is-in once, when a third of it is on screen
  var els = document.querySelectorAll('.k-curtain, [data-reveal]');
  if (!('IntersectionObserver' in window) || reduce) els.forEach(function (e) { e.classList.add('is-in'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { threshold: 0.3 });
    els.forEach(function (e) { io.observe(e); });
    // A fully clipped lazy img may never count as visible, so start curtain images loading ~800px early
    var pre = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.querySelectorAll('img[loading=lazy]').forEach(function (i) { i.loading = 'eager'; });
        pre.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px 800px 0px' });
    document.querySelectorAll('.k-curtain').forEach(function (e) { pre.observe(e); });
  }

  // P6 before/after: a range input drives --pos (keyboard and touch work natively)
  document.querySelectorAll('.k-wipe').forEach(function (w) {
    var r = w.querySelector('input[type=range]');
    if (!r) return;
    var set = function () { w.style.setProperty('--pos', r.value + '%'); };
    r.addEventListener('input', set); set();
  });

  // P12b Background loop video (owner decision 5). The poster renders first and is the LCP image;
  // the video loads after the page, never under reduced motion, Save-Data or 2G/3G, plays only
  // while on screen, and gets a pause button (WCAG 2.2.2: moving content over 5 s must be pausable).
  var conn = navigator.connection || {};
  var lowData = !!conn.saveData || /(^|-)2g$|^3g$/.test(conn.effectiveType || '');
  var vids = document.querySelectorAll('[data-k-video]');
  if (vids.length && !reduce && !lowData && 'IntersectionObserver' in window) {
    var ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="k-pause" d="M4 2h3v12H4zM9 2h3v12H9z"/><path class="k-play" d="M4 2l10 6-10 6z"/></svg>';
    var startVideos = function () {
      vids.forEach(function (box) {
        var v = box.querySelector('video'); if (!v) return;
        var mobile = matchMedia(box.getAttribute('data-mq') || '(max-width: 760px)').matches;
        if (mobile && v.getAttribute('data-pos-m')) v.style.objectPosition = v.getAttribute('data-pos-m');
        (box.getAttribute(mobile ? 'data-src-m' : 'data-src') || '').split('|').forEach(function (u) {
          if (!u) return;
          var s = document.createElement('source'); s.src = u; s.type = /\.webm$/.test(u) ? 'video/webm' : 'video/mp4'; v.appendChild(s);
        });
        // on the poster hero itself (above its copy layer, top corner), else the video's own frame
        var bg = box.parentElement, host = (bg.parentElement && bg.parentElement.classList.contains('k-poster')) ? bg.parentElement : bg;
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'k-vtoggle'; b.hidden = true; b.innerHTML = ICON;
        b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Pause background video');
        host.appendChild(b);
        var userPaused = false, visible = false;
        var sync = function () {
          if (visible && !userPaused && !document.hidden) { var p = v.play(); if (p && p.catch) p.catch(function () {}); }
          else v.pause();
        };
        v.addEventListener('playing', function () { box.classList.add('is-playing'); b.hidden = false; });
        b.addEventListener('click', function () {
          userPaused = !userPaused;
          b.setAttribute('aria-pressed', String(userPaused));
          b.setAttribute('aria-label', userPaused ? 'Play background video' : 'Pause background video');
          sync();
        });
        new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { threshold: 0.05 }).observe(box);
        document.addEventListener('visibilitychange', sync);
        v.preload = 'auto'; v.load();
      });
    };
    var later = function () { setTimeout(startVideos, 250); };
    if (document.readyState === 'complete') later(); else addEventListener('load', later);
  }

  // P13 Story Reel: the client's own photos cross-fade with a slow push. Two passes while on
  // screen, then it rests on the first photo (no endless loop). Pause button for WCAG 2.2.2.
  // Static first photo under reduced motion, Save-Data and 2G/3G.
  var reels = document.querySelectorAll('[data-k-reel]');
  if (reels.length && !reduce && !lowData && 'IntersectionObserver' in window) {
    var ICON2 = '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="k-pause" d="M4 2h3v12H4zM9 2h3v12H9z"/><path class="k-play" d="M4 2l10 6-10 6z"/></svg>';
    var ORIGINS = ['50% 40%', '30% 60%', '70% 35%', '40% 70%', '60% 50%', '35% 30%'];
    var startReels = function () {
      reels.forEach(function (box) {
        var imgs = [].slice.call(box.querySelectorAll('img'));
        if (imgs.length < 2) return;
        var mobile = matchMedia('(max-width: 760px)').matches;
        imgs.forEach(function (im, i) {
          im.loading = 'eager';
          im.style.setProperty('--k-o', im.getAttribute('data-origin') || ORIGINS[i % ORIGINS.length]);
          if (mobile && im.getAttribute('data-pos-m')) im.style.objectPosition = im.getAttribute('data-pos-m');
        });
        var dur = parseFloat(getComputedStyle(box).getPropertyValue('--k-reel-dur')) || 5600;
        var bg = box.parentElement && box.parentElement.classList.contains('k-poster') ? box.parentElement : box;
        var bar = document.createElement('div'); bar.className = 'k-reel-bar'; bar.setAttribute('aria-hidden', 'true');
        bar.innerHTML = imgs.map(function () { return '<i></i>'; }).join('');
        bg.appendChild(bar);
        var segs = bar.children;
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'k-vtoggle k-reel-toggle'; b.innerHTML = ICON2;
        b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Pause the photo reel');
        bg.appendChild(b);
        var at = 0, shown = 0, total = imgs.length * 2, timer = null, left = dur, started = 0, held = false, visible = false, done = false;
        var paint = function () {
          imgs.forEach(function (im, i) { im.classList.toggle('is-on', i === at); im.classList.toggle('is-held', held && i === at); });
          [].forEach.call(segs, function (s, i) { s.classList.toggle('is-on', i === at && !done); s.classList.toggle('is-done', i < at || done); });
          bar.classList.toggle('is-held', held);
        };
        var next = function () {
          timer = null; shown++;
          if (shown >= total) { done = true; at = 0; paint(); b.hidden = true; bar.hidden = true; return; }
          var n = (at + 1) % imgs.length, tries = 0;
          while (!(imgs[n].complete && imgs[n].naturalWidth) && tries++ < imgs.length) n = (n + 1) % imgs.length;   // skip photos still loading
          if (n === at && imgs.length > 1) { shown--; }
          at = n;
          // replay the push and the bar segment from the start
          imgs[at].style.animation = 'none'; void imgs[at].offsetWidth; imgs[at].style.animation = '';
          if (at === 0) [].forEach.call(segs, function (s) { s.classList.remove('is-done'); });
          paint(); left = dur; run();
        };
        var run = function () {
          if (done || held || !visible || document.hidden || timer) return;
          started = Date.now(); timer = setTimeout(next, left);
        };
        var stop = function () { if (timer) { clearTimeout(timer); timer = null; left = Math.max(400, left - (Date.now() - started)); } };
        var sync = function () { if (visible && !held && !document.hidden) run(); else stop(); };
        b.addEventListener('click', function () {
          held = !held;
          b.setAttribute('aria-pressed', String(held));
          b.setAttribute('aria-label', held ? 'Play the photo reel' : 'Pause the photo reel');
          paint(); sync();
        });
        new IntersectionObserver(function (es) { visible = es[0].isIntersecting; sync(); }, { threshold: 0.2 }).observe(box);
        document.addEventListener('visibilitychange', sync);
        box.classList.add('is-run'); paint();
      });
    };
    if (document.readyState === 'complete') setTimeout(startReels, 150); else addEventListener('load', function () { setTimeout(startReels, 150); });
  }
})();
