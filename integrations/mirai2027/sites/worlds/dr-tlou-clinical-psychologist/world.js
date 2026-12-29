(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The 17:00 light: three slow breaths of the low sun, then it rests. A pause button while it runs.
  var hero = document.querySelector('.hero');
  var glow = hero && hero.querySelector('.glow');
  var tog = hero && hero.querySelector('.glow-t');
  if (glow && tog && !reduce) {
    tog.hidden = false;
    tog.addEventListener('click', function () {
      var held = hero.classList.toggle('is-held');
      tog.setAttribute('aria-pressed', held ? 'true' : 'false');
      tog.setAttribute('aria-label', held ? 'Play the moving light' : 'Pause the moving light');
    });
    glow.addEventListener('animationend', function () { tog.hidden = true; });
  }

  // "Request ..." buttons pick that service (and, for corporate, the payer) in the form and take you to it.
  var form = document.getElementById('enquire');
  var svc = form && form.querySelector('select[name="service"]');
  var pay = form && form.querySelector('select[name="pay"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!svc) return;
      svc.value = b.dataset.pick;
      if (pay && b.dataset.pay) pay.value = b.dataset.pay;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || svc).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });
})();
