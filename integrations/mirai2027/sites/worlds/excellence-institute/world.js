(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Ask about engineering", "Study online" and the rest pick that option in the enquiry and take the visitor there.
  var form = document.getElementById('enquire');
  document.querySelectorAll('[data-set]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      var sel = form.querySelector('select[name="' + b.dataset.set + '"]');
      if (sel) { sel.value = b.dataset.value; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      var next = form.querySelector('select:invalid') || form.querySelector('input[name="name"]');
      setTimeout(function () { if (next) next.focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // What you can study: the field under the pointer, in focus or tapped opens its material in the frame,
  // wiping up over the last one (transition-panel idea, rebuilt in a few lines). All three photos stay in
  // the page, so nothing waits on a hidden lazy image.
  var rows = document.querySelectorAll('.rows li[data-f]'), slides = document.querySelectorAll('.stage .slide');
  var cur = '0';
  function show(f) {
    if (f === cur) return;
    slides.forEach(function (s) {
      s.classList.remove('was', 'go');
      if (s.dataset.f === cur) { s.classList.remove('is-on'); s.classList.add('was'); }
      if (s.dataset.f === f) { void s.offsetWidth; s.classList.add('is-on', 'go'); }
    });
    rows.forEach(function (r) { r.classList.toggle('is-on', r.dataset.f === f); });
    cur = f;
  }
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  rows.forEach(function (r) {
    if (fine) r.addEventListener('pointerenter', function () { show(r.dataset.f); });
    r.addEventListener('focusin', function () { show(r.dataset.f); });
    r.addEventListener('click', function () { show(r.dataset.f); });
  });
})();
