(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Ask about scleral lenses" and "Book a myopia assessment" pick that service in the form and take you to it.
  var form = document.getElementById('enquire');
  var svc = form && form.querySelector('select[name="service"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!svc) return;
      svc.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || svc).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });
})();
