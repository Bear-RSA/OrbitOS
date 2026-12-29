(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The signature, second time: the room photo's blinds open once as it scrolls in.
  var fig = document.querySelector('.room-fig');
  if (fig) {
    if (reduce || !('IntersectionObserver' in window)) fig.classList.add('is-open');
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { fig.classList.add('is-open'); io.disconnect(); } });
      }, { threshold: 0.35 });
      io.observe(fig);
    }
  }

  // "Book a check-up" and the other treatment buttons pick that reason in the booking form.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="reason"]');
  document.querySelectorAll('[data-reason]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      if (!select) return;
      ev.preventDefault();
      select.value = a.dataset.reason;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });
})();
