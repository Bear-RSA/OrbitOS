(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Matter keys and "Ask about ..." links pick the matter in the consultation form and take the visitor to it.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="matter"]');
  var keys = document.querySelectorAll('.matter');
  function pick(value) {
    if (!form) return;
    if (select && value) select.value = value;
    keys.forEach(function (k) { k.classList.toggle('is-picked', k.dataset.pick === value); k.setAttribute('aria-pressed', k.dataset.pick === value ? 'true' : 'false'); });
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
  }
  keys.forEach(function (k) { k.setAttribute('aria-pressed', 'false'); });
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () { pick(b.dataset.pick); });
  });
  document.querySelectorAll('[data-pick-link]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); pick(a.dataset.pickLink); });
  });

  // Practice areas: an accordion on phones and small tablets, all open on wider screens.
  var mq = window.matchMedia('(max-width: 900px)');
  var items = document.querySelectorAll('.pa');
  function layout() {
    items.forEach(function (pa, i) {
      var open = mq.matches ? pa.classList.contains('open') : true;
      if (!mq.matches) pa.classList.add('open');
      pa.querySelector('.pa-h').setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  items.forEach(function (pa, i) {
    if (i > 0) pa.classList.remove('open');
    pa.querySelector('.pa-h').addEventListener('click', function () {
      if (!mq.matches) return;
      var now = !pa.classList.contains('open');
      pa.classList.toggle('open', now);
      this.setAttribute('aria-expanded', now ? 'true' : 'false');
    });
  });
  layout();
  if (mq.addEventListener) mq.addEventListener('change', function () {
    if (mq.matches) items.forEach(function (pa, i) { pa.classList.toggle('open', i === 0); });
    layout();
  });

  // Signature: the estate route draws down from "Reported to the Master" to "Final distribution",
  // and each stage arrives as the line reaches it (gaps follow the line's ease, not a uniform stagger).
  var route = document.querySelector('.route[data-reveal]');
  if (!route) return;
  var stops = route.querySelectorAll('li');
  var n = stops.length;
  stops.forEach(function (li, i) {
    var t = n > 1 ? i / (n - 1) : 0;
    var eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // matches --k-inout roughly
    li.style.setProperty('--i', Math.round(120 + 1400 * eased));
  });
  if (!('IntersectionObserver' in window) || reduce) { route.classList.add('is-in'); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { route.classList.add('is-in'); io.disconnect(); } });
  }, { rootMargin: '0px 0px -15% 0px', threshold: 0.15 });
  io.observe(route);
})();
