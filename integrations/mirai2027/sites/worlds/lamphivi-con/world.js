(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="service"]');
  var trades = document.querySelectorAll('[data-trade]');
  var sheet = document.getElementById('sheet');
  var canSheet = sheet && typeof sheet.showModal === 'function';
  var EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  var from = null;

  // Fallback without <dialog>: put the trade on the main quote form and take the visitor there.
  function toForm(b) {
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 560);
  }

  // Signature: the trade's row opens into a short quote sheet (motion-primitives morphing dialog, vanilla port).
  function open(b) {
    var t = b.dataset.trade;
    sheet.querySelector('[data-sheet-trade]').textContent = t.toLowerCase();
    sheet.querySelector('input[name="service"]').value = t;
    from = b;
    sheet.showModal();
    var panel = sheet.querySelector('.sheet-in');
    if (reduce || !panel.animate) return;
    var a = b.getBoundingClientRect(), z = panel.getBoundingClientRect();
    var dx = (a.left + a.width / 2) - (z.left + z.width / 2), dy = (a.top + a.height / 2) - (z.top + z.height / 2);
    panel.animate([
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + (a.width / z.width) + ',' + (a.height / z.height) + ')', opacity: 0.4 },
      { transform: 'none', opacity: 1 }
    ], { duration: 420, easing: EASE });
    sheet.querySelector('.sheet-form').animate([{ opacity: 0 }, { opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'linear' });
  }
  function close() {
    var panel = sheet.querySelector('.sheet-in');
    if (reduce || !panel.animate) { sheet.close(); return; }
    panel.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(16px) scale(.97)', opacity: 0 }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
      .onfinish = function () { sheet.close(); };
  }

  trades.forEach(function (b) {
    b.setAttribute('aria-pressed', 'false');
    if (canSheet) b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', function () {
      if (select) select.value = b.dataset.trade;
      trades.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      if (canSheet) open(b); else if (form) toForm(b);
    });
  });

  if (canSheet) {
    sheet.querySelector('[data-sheet-close]').addEventListener('click', close);
    sheet.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    sheet.addEventListener('click', function (e) { if (e.target === sheet) close(); });
    sheet.addEventListener('close', function () { if (from) from.focus({ preventScroll: true }); });
  }
})();
