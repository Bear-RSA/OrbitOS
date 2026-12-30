/* Malvern Dental Care: the road line draws the story up Main Road as you scroll (signature), and
   the treatments list is brochure rows on computers and an accordion on phones. */
(function () {
  var site = document.getElementById('site');
  if (!site) return;

  // 1. Up Main Road: the line grows with scroll (transform only) and never shrinks back; each stop's
  //    tile turns from the logo's tilt to straight when the line reaches it.
  var road = site.querySelector('.road');
  if (road) {
    var line = road.querySelector('.road-line');
    var stops = [].slice.call(road.querySelectorAll('.stop'));
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var done = function () { road.classList.add('is-done'); line.style.setProperty('--p', 1); stops.forEach(function (s) { s.classList.add('is-on'); }); };
    if (reduce || !('IntersectionObserver' in window)) { done(); }
    else {
      var max = 0, ticking = false, live = false;
      line.style.setProperty('--p', 0);
      var tick = function () {
        ticking = false;
        // layout box of the line (its transform would report a zero height)
        var rr = road.getBoundingClientRect(), r = { top: rr.top + line.offsetTop, height: line.offsetHeight };
        if (!r.height) return;
        var p = Math.min(1, Math.max(0, (innerHeight * 0.72 - r.top) / r.height));
        if (p <= max) return;
        max = p;
        line.style.setProperty('--p', p.toFixed(4));
        var reach = r.top + r.height * p;
        stops.forEach(function (s) {
          var t = s.querySelector('.tile').getBoundingClientRect();
          if (t.top + t.height / 2 <= reach + 4) s.classList.add('is-on');
        });
        if (p >= 0.999) { done(); removeEventListener('scroll', onScroll); }
      };
      var onScroll = function () { if (live && !ticking) { ticking = true; requestAnimationFrame(tick); } };
      new IntersectionObserver(function (es) { live = es[0].isIntersecting; if (live) onScroll(); }, { rootMargin: '0px 0px 10% 0px' }).observe(road);
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll, { passive: true });
      // page end: never leave it half drawn
      addEventListener('scroll', function end() {
        if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) { done(); removeEventListener('scroll', end); }
      }, { passive: true });
    }
  }

  // 2. Treatments: all open on computers (summary inert), accordion on phones (first open).
  var mq = matchMedia('(max-width: 640px)');
  var items = [].slice.call(site.querySelectorAll('.tr'));
  function setMode() {
    items.forEach(function (d, i) {
      var s = d.querySelector('summary');
      if (mq.matches) { d.open = i === 0; s.removeAttribute('tabindex'); }
      else { d.open = true; s.setAttribute('tabindex', '-1'); }
    });
  }
  items.forEach(function (d) {
    d.querySelector('summary').addEventListener('click', function (e) { if (!mq.matches) e.preventDefault(); });
  });
  setMode();
  if (mq.addEventListener) mq.addEventListener('change', setMode);
})();
