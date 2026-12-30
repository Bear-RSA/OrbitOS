(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask about ..." fills in the appointment request and takes the patient to it.
  var form = document.getElementById('enquire');
  var reason = form && form.querySelector('select[name="reason"]');
  [].slice.call(document.querySelectorAll('[data-pick]')).forEach(function (b) {
    b.addEventListener('click', function () {
      if (!reason) return;
      reason.value = b.getAttribute('data-pick');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var f = form.querySelector('input[name="name"]'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 650);
    });
  });

  // Signature: the level arc. The logo's fan of dot arcs, one ring per level of the body. As each
  // level is read (scrolled to on a computer, swiped to on a phone), its ring and the ones outside it
  // fill dot by dot. Rings never empty again. Transform and opacity only; under reduced motion, or
  // without IntersectionObserver, every ring shows at once and the caption simply follows along.
  var sec = document.querySelector('.levels');
  if (!sec) return;
  var rings = [].slice.call(sec.querySelectorAll('.arc .ring'));
  var items = [].slice.call(sec.querySelectorAll('.lv'));
  var capN = sec.querySelector('[data-cap-n]'), capT = sec.querySelector('[data-cap-t]');
  var list = sec.querySelector('.lv-list');
  var reached = 0;
  function show(k) {
    if (k < 1) return;
    if (capN) capN.textContent = k;
    var h = items[k - 1] && items[k - 1].querySelector('h3');
    if (capT && h) capT.textContent = h.textContent;
    if (k > reached) {
      reached = k;
      rings.forEach(function (r) { if (+r.getAttribute('data-ring') <= k) r.classList.add('on'); });
    }
  }
  if (reduce || !('IntersectionObserver' in window)) {
    rings.forEach(function (r) { r.classList.add('on'); });
    reached = rings.length;
  } else {
    sec.classList.add('w-arc');
    // first ring as soon as the arc comes into view
    var first = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { show(1); first.disconnect(); } });
    }, { threshold: 0.4 });
    first.observe(sec.querySelector('.lv-fig'));
  }
  var io = null;
  function watch() {
    if (io) io.disconnect();
    if (!('IntersectionObserver' in window)) return;
    var phone = window.matchMedia('(max-width: 640px)').matches;
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) show(+e.target.getAttribute('data-level')); });
    }, phone ? { root: list, threshold: 0.6 } : { rootMargin: '-38% 0px -50% 0px' });
    items.forEach(function (it) { io.observe(it); });
  }
  watch();
  var t;
  window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(watch, 200); }, { passive: true });
})();
