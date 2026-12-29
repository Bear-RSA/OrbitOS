(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Book a check-up", "Ask about aligners" and the rest pick that visit in the booking form and take the patient to it.
  var form = document.getElementById('enquire');
  var visit = form && form.querySelector('select[name="visit"]');
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-pick]');
    if (!b || !visit) return;
    visit.value = b.getAttribute('data-pick');
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
  });
})();
