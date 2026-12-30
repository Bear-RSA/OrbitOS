(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Signature: the two route cards. When a card's route is well on screen, the rail fills from the
  // first stop to the last, each stop's ring pops in as the line reaches it, and a small kayak or bike
  // marker rides down the line (transform only, once). Reduced motion or no IntersectionObserver:
  // the finished route is shown at once (marker resting on the last stop).
  var tracks = [].slice.call(document.querySelectorAll('[data-track]'));
  function measure(t) {
    var lis = t.querySelectorAll('li'), last = lis[lis.length - 1];
    if (!last) return;
    t.style.setProperty('--run', last.offsetTop + 'px');
    t.style.setProperty('--rail-h', (last.offsetTop + 2) + 'px');
  }
  tracks.forEach(measure);
  window.addEventListener('resize', function () { tracks.forEach(measure); });
  if (reduce || !('IntersectionObserver' in window)) tracks.forEach(function (t) { t.classList.add('is-run'); });
  else {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var t = e.target; measure(t);
        setTimeout(function () { t.classList.add('is-run'); }, 120);
        io.unobserve(t);
      });
    }, { threshold: 0.55 });
    tracks.forEach(function (t) { io.observe(t); });
  }

  // The beach board: tabs (WAI-ARIA tabs pattern). Panels share one grid cell; the unpicked ones are
  // hidden with visibility so their photos still load. Without JS every panel shows, stacked.
  var tabs = [].slice.call(document.querySelectorAll('.board .tab'));
  if (!tabs.length) return;
  var panelsBox = document.querySelector('.board .panels');
  if (panelsBox) panelsBox.style.display = 'grid';
  function pick(tab, focus, animate) {
    tabs.forEach(function (t) {
      var on = t === tab, p = document.getElementById(t.getAttribute('aria-controls'));
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (p) { p.classList.toggle('is-off', !on); p.classList.toggle('is-shown', on && animate); }
    });
    if (focus) tab.focus();
    var row = tab.parentElement;
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: tab.offsetLeft - 20, behavior: reduce ? 'auto' : 'smooth' });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () {
      var was = t.getAttribute('aria-selected') === 'true';
      pick(t, false, !was);
      // on a phone, bring the top of the panel back under the sticky chip row after switching
      if (!was && window.innerWidth <= 640 && panelsBox) {
        var r = panelsBox.getBoundingClientRect(), bar = t.parentElement.getBoundingClientRect();
        if (r.top < bar.bottom) window.scrollBy({ top: r.top - bar.bottom - 8, behavior: reduce ? 'auto' : 'smooth' });
      }
    });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
      else if (k === 'ArrowLeft' || k === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (k === 'Home') n = tabs[0];
      else if (k === 'End') n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); pick(n, true, true); }
    });
  });
  pick(tabs[0], false, false);
})();
