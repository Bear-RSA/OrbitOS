(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask about ..." picks that matter in the consultation form and takes the visitor to it.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="matter"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      if (select) select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // Signature: the 200 m line draws from Suite 612 to the High Court, then the route through the
  // eleven districts draws down and each stop arrives along it (decelerating gaps, not a uniform stagger).
  var stops = document.querySelectorAll('.stops li');
  var n = stops.length;
  stops.forEach(function (li, i) {
    var t = n > 1 ? i / (n - 1) : 0;
    li.style.setProperty('--i', Math.round(260 + 1050 * (1 - Math.pow(1 - t, 1.8))));
  });
  var blocks = document.querySelectorAll('.measure[data-reveal], .route[data-reveal]');
  if (!('IntersectionObserver' in window) || reduce) {
    blocks.forEach(function (b) { b.classList.add('is-in'); });
    return;
  }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -18% 0px', threshold: 0.2 });
  blocks.forEach(function (b) { io.observe(b); });
})();
