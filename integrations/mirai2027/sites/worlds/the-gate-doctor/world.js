(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- every service button picks the right "Service needed" option, then takes you to the form ----
  var form = document.getElementById('enquire');
  var sel = document.getElementById('f-service');
  [].forEach.call(document.querySelectorAll('[data-pick]'), function (el) {
    el.addEventListener('click', function (e) {
      if (!form || !sel) return;
      sel.value = el.getAttribute('data-pick');
      if (el.tagName === 'BUTTON') {
        e.preventDefault();
        form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
      form.classList.remove('is-picked'); void form.offsetWidth; form.classList.add('is-picked');
      var first = form.querySelector('input');
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, reduce ? 0 : 650);
    });
  });

  // ---- signature: the sliding-gate reveal. The track draws, then the charcoal leaf with the red cross
  //      slides off along it and opens on a gate from their workshop. Once only, transform only. ----
  var slide = document.querySelector('[data-slide]');
  if (slide) {
    if (reduce || !('IntersectionObserver' in window)) { slide.classList.add('is-open'); }
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) {
          if (en.isIntersecting && en.intersectionRatio > 0.45) { slide.classList.add('is-open'); io.disconnect(); }
        });
      }, { threshold: [0, 0.45, 0.7] });
      io.observe(slide);
    }
    addEventListener('beforeprint', function () { slide.classList.add('is-open'); });
  }
})();
