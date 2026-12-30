(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = window.matchMedia('(max-width: 640px)');

  // Areas of work: on phones each group opens and closes (the first starts open); on wider
  // screens every group is always open and the heading button does nothing.
  var groups = [].slice.call(document.querySelectorAll('.grp'));
  function sync() {
    groups.forEach(function (g) {
      var b = g.querySelector('.grp-btn');
      var open = !phone.matches || g.classList.contains('is-open');
      b.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  groups.forEach(function (g) {
    var b = g.querySelector('.grp-btn');
    if (!b) return;
    b.addEventListener('click', function () {
      if (!phone.matches) return;
      g.classList.toggle('is-open');
      sync();
    });
  });
  if (phone.addEventListener) phone.addEventListener('change', sync);
  sync();

  // "Ask about this" fills in the private request and takes the visitor to it.
  var form = document.getElementById('enquire');
  var topic = form && form.querySelector('select[name="topic"]');
  [].slice.call(document.querySelectorAll('[data-pick]')).forEach(function (b) {
    b.addEventListener('click', function () {
      if (!topic) return;
      topic.value = b.getAttribute('data-pick');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var f = form.querySelector('input[name="name"]'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 700);
    });
  });

  // Signature: the spiral from the practice logo unwinds once beside the private request, arc by
  // arc from the centre outward, then the leaf. Transform and opacity only, slow ease-out, no loop.
  // Shown at once under reduced motion or without IntersectionObserver; it never re-hides.
  var book = document.querySelector('.book');
  if (!book) return;
  if (reduce || !('IntersectionObserver' in window)) { book.classList.add('is-in'); return; }
  var target = book.querySelector('.form') || book;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { book.classList.add('is-in'); io.disconnect(); } });
  }, { threshold: 0.3 });
  io.observe(target);
})();
