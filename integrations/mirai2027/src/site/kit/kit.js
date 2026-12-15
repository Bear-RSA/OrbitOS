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
})();
