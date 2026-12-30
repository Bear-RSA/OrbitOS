(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask about ..." buttons pick the matter in the consultation form and take the visitor to it.
  var form = document.getElementById('enquire');
  var matter = form && form.querySelector('select[name="matter"]');
  function pick(value) {
    if (!form) return;
    if (matter && value) matter.value = value;
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
  }
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () { pick(b.dataset.pick); });
  });
  document.querySelectorAll('[data-pick-link]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); pick(a.dataset.pickLink); });
  });

  // Practice areas: tabs. The orange ribbon slides to the chosen practice (desktop); on phones the tabs are a swipe row.
  var list = document.querySelector('.tabs');
  if (list) {
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    var ribbon = list.querySelector('.tab-ribbon');
    var place = function (t) {
      if (!ribbon) return;
      ribbon.style.setProperty('--ty', t.offsetTop + 'px');
      ribbon.style.height = t.offsetHeight + 'px';
    };
    var select = function (t, focus) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute('aria-selected', on ? 'true' : 'false');
        x.tabIndex = on ? 0 : -1;
        var p = document.getElementById(x.getAttribute('aria-controls'));
        if (p) p.classList.toggle('is-on', on);
      });
      place(t);
      if (focus) t.focus();
      // keep the chosen chip in view in the phone swipe row
      if (list.scrollWidth > list.clientWidth + 4) {
        var left = t.offsetLeft - 20;
        list.scrollTo({ left: left, behavior: reduce ? 'auto' : 'smooth' });
      }
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t, false); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = null;
        if (k === 'ArrowDown' || k === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
        if (k === 'ArrowUp' || k === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
        if (k === 'Home') n = tabs[0];
        if (k === 'End') n = tabs[tabs.length - 1];
        if (n) { e.preventDefault(); select(n, true); }
      });
    });
    var current = function () { return tabs.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || tabs[0]; };
    place(current());
    window.addEventListener('resize', function () { place(current()); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { place(current()); });
  }

  // Signature: the office ribbon runs out from Umhlanga to La Lucia and on to Alberton; each office arrives
  // as the ribbon reaches it (delays follow where each office sits along the line, not a uniform stagger).
  var route = document.querySelector('.route[data-reveal]');
  if (!route) return;
  var line = route.querySelector('.route-line');
  var offices = route.querySelectorAll('.office');
  var DRAW = 1500;
  function timings() {
    var vertical = window.matchMedia('(max-width: 900px)').matches;
    var r = route.getBoundingClientRect();
    offices.forEach(function (o) {
      var b = o.getBoundingClientRect();
      var t = vertical ? (b.top - r.top) / Math.max(1, r.height) : (b.left - r.left) / Math.max(1, r.width);
      // invert the in-out ease roughly so the office lands when the ribbon passes its pin
      var eased = t < 0.5 ? Math.cbrt(t / 4) : 1 - Math.cbrt((1 - t) / 4);
      o.style.setProperty('--d', Math.round(60 + DRAW * eased));
      var pin = o.querySelector('.pin');
      if (pin) pin.style.setProperty('--d', Math.round(60 + DRAW * eased));
    });
  }
  timings();
  if (!('IntersectionObserver' in window) || reduce) { route.classList.add('is-in'); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { timings(); route.classList.add('is-in'); io.disconnect(); } });
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0.12 });
  io.observe(route);
  // never leave the offices hidden if the page is printed or the observer never fires
  window.addEventListener('beforeprint', function () { route.classList.add('is-in'); });
  if (line) line.addEventListener('transitionend', function () { route.classList.add('is-done'); });
})();
