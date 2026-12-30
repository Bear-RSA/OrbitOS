(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Signature: the orbit. Their WDS monogram's two rings lie flat, then swing into the crossed
  // position (rotate only, once) when the welcome is well on screen; the letters settle in after.
  // Without JS or under reduced motion the mark is simply shown crossed (see world.css).
  var orbit = document.querySelector('.orbit');
  if (orbit) {
    var done = function () { orbit.classList.add('is-in'); };
    if (reduce || !('IntersectionObserver' in window)) done();
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { setTimeout(done, 150); io.disconnect(); } });
      }, { threshold: 0.5 });
      io.observe(orbit);
    }
  }

  // The treatment menu: tabs (WAI-ARIA tabs pattern). Without JS every panel shows, one after another.
  var tabs = [].slice.call(document.querySelectorAll('.menu .tab'));
  if (!tabs.length) return;
  function pick(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab, p = document.getElementById(t.getAttribute('aria-controls'));
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      if (p) { p.hidden = !on; p.classList.toggle('is-shown', on); }
    });
    if (focus) tab.focus();
    // keep the picked chip in view in the phone swipe row
    var row = tab.parentElement;
    if (row.scrollWidth > row.clientWidth) row.scrollTo({ left: tab.offsetLeft - 20, behavior: reduce ? 'auto' : 'smooth' });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () {
      var was = t.getAttribute('aria-selected') === 'true';
      pick(t, false);
      // on a phone, bring the top of the list back under the sticky row after switching
      if (!was && window.innerWidth <= 640) {
        var panels = document.querySelector('.menu .panels');
        var r = panels.getBoundingClientRect(), bar = t.parentElement.getBoundingClientRect();
        if (r.top < bar.bottom) window.scrollBy({ top: r.top - bar.bottom - 8, behavior: reduce ? 'auto' : 'smooth' });
      }
    });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
      else if (k === 'ArrowLeft' || k === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (k === 'Home') n = tabs[0];
      else if (k === 'End') n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); pick(n, true); }
    });
  });
  pick(tabs[0], false);
  document.querySelector('.panels .panel').classList.remove('is-shown');
})();
