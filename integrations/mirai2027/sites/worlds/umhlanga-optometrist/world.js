(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Service buttons pick that visit in the form and take you to it.
  var form = document.getElementById('enquire');
  var visit = form && form.querySelector('select[name="visit"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!visit) return;
      visit.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || visit).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // Signature: "one or two?" The lighthouse sits soft behind lens 1 and clicks sharp on lens 2.
  // Opacity only (a pre-blurred copy fades over the sharp photo). Without JS or with reduced motion
  // the sharp photo shows; the buttons still compare the two.
  var lens = document.querySelector('[data-lens]');
  if (lens) {
    var btns = lens.querySelectorAll('[data-lens-pick]');
    var set = function (n) {
      lens.dataset.state = n;
      btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.lensPick === n)); });
    };
    btns.forEach(function (x) { x.addEventListener('click', function () { lens.classList.add('is-touched'); set(x.dataset.lensPick); }); });
    if (!reduce && 'IntersectionObserver' in window) {
      set('1');
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          io.disconnect();
          setTimeout(function () { if (!lens.classList.contains('is-touched')) set('2'); }, 900);
        });
      }, { threshold: 0.55 });
      io.observe(lens);
    } else {
      set('2');
    }
  }
})();
