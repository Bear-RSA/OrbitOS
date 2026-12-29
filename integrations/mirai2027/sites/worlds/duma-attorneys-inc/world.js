(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Ask about this" on a practice area picks that matter in the consultation form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="matter"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
})();
