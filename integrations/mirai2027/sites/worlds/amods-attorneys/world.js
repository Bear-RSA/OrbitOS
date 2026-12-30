(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Signature: the five columns of the firm's mark rise one after another, then its roof and
  // line draw across, once, as the firm section reaches the screen.
  var marks = [].slice.call(document.querySelectorAll('.mark-fig'));
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -18% 0px' });
    marks.forEach(function (m) { io.observe(m); });
  } else {
    marks.forEach(function (m) { m.classList.add('is-in'); });
  }

  // "Ask about ..." picks that kind of matter in the consultation form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="matter"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      if (select) select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });
})();
