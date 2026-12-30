(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Conditions on phones: two tabs. Panels share one grid cell; the unpicked one is
  // visibility:hidden, never display:none. On wider screens both panels show side by side.
  var tabs = [].slice.call(document.querySelectorAll('.treat [role="tab"]'));
  function pick(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var p = document.getElementById(t.getAttribute('aria-controls'));
      if (p) p.classList.toggle('is-on', on);
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
      else if (k === 'ArrowLeft' || k === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (k === 'Home') n = tabs[0];
      else if (k === 'End') n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); pick(n, true); }
    });
  });

  // "Ask about this" fills in the appointment request and takes the patient to it.
  var form = document.getElementById('enquire');
  var reason = form && form.querySelector('select[name="reason"]');
  [].slice.call(document.querySelectorAll('[data-pick]')).forEach(function (b) {
    b.addEventListener('click', function () {
      if (!reason) return;
      reason.value = b.getAttribute('data-pick');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var f = form.querySelector('input[name="name"]'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 650);
    });
  });

  // Signature: the splits board. Each stage of Debra's career fills its lane like a lap bar on a
  // running watch, in the order the years ran. Transform and opacity only; shown at once under
  // reduced motion or without IntersectionObserver. It never re-hides.
  var board = document.querySelector('.splits');
  if (!board) return;
  if (reduce || !('IntersectionObserver' in window)) { board.classList.add('is-in'); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { board.classList.add('is-in'); io.disconnect(); } });
  }, { threshold: 0.35 });
  io.observe(board);
})();
