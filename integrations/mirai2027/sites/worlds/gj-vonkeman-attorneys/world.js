(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask about ..." picks the matter in the consultation form and takes the visitor to it.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="matter"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // Signature: the leadlight door lights up pane by pane, once, as it reaches the screen.
  var door = document.querySelector('.leadlight');
  if (!door) return;
  if (reduce || !('IntersectionObserver' in window)) { door.classList.add('is-lit'); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (e.isIntersecting) { door.classList.add('is-lit'); io.disconnect(); }
    });
  }, { threshold: 0.35 });
  io.observe(door);
})();
