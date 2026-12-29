(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- stock filters: body, price band, make ----
  var cars = Array.prototype.slice.call(document.querySelectorAll('.car'));
  var countEl = document.querySelector('[data-count]');
  var none = document.querySelector('.cars-none');
  var state = { type: '', price: '', make: '' };
  function apply() {
    var shown = 0;
    cars.forEach(function (c) {
      var p = +c.dataset.price, ok = true;
      if (state.type && c.dataset.type !== state.type) ok = false;
      if (state.make && c.dataset.make !== state.make) ok = false;
      if (state.price) { var r = state.price.split('-'); if (p < +r[0] || p >= +r[1]) ok = false; }
      c.hidden = !ok; if (ok) shown++;
    });
    if (countEl) countEl.textContent = shown;
    if (none) none.hidden = shown > 0;
  }
  document.querySelectorAll('.chips[data-filter]').forEach(function (g) {
    g.addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      g.querySelectorAll('.chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      state[g.dataset.filter] = b.dataset.v; apply();
    });
  });
  var mk = document.querySelector('select[data-filter="make"]');
  if (mk) mk.addEventListener('change', function () { state.make = mk.value; apply(); });

  // ---- "Apply for finance on this car" fills the car in the pre-approval form ----
  var form = document.getElementById('enquire');
  var carIn = form && form.querySelector('[data-car]');
  var calc = document.querySelector('[data-calc]');
  function go(target, focusSel) {
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
    setTimeout(function () { var f = target.querySelector(focusSel); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 560);
  }
  document.querySelectorAll('[data-fin]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!form || !carIn) return;
      e.preventDefault();
      carIn.value = a.dataset.fin;
      var price = (a.dataset.fin.match(/R([\d,]+)$/) || [])[1];
      if (calc && price) { calc.elements.cprice.value = price.replace(/,/g, ''); run(); }
      go(form, 'input[name="name"]');
    });
  });

  // ---- "Book a test drive" picks the car in the test-drive form ----
  var drive = document.getElementById('drive');
  var dsel = drive && drive.querySelector('[data-drive-car]');
  document.querySelectorAll('[data-drive]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!drive || !dsel) return;
      e.preventDefault();
      dsel.value = a.dataset.drive;
      go(drive, 'input[name="dday"]');
    });
  });

  // ---- repayment estimate: the visitor enters the rate; nothing is assumed ----
  var out = document.querySelector('[data-calc-out]');
  function num(v) { return parseFloat(String(v || '').replace(/[^\d.]/g, '')) || 0; }
  function run() {
    if (!calc || !out) return;
    var P = num(calc.elements.cprice.value) - num(calc.elements.cdep.value);
    var n = +calc.elements.cterm.value, rate = num(calc.elements.crate.value);
    if (P <= 0 || !rate) { out.textContent = 'Enter a price and a rate to see a monthly figure.'; return; }
    var r = rate / 1200, m = P * r / (1 - Math.pow(1 + r, -n));
    out.innerHTML = '<b>R' + Math.round(m).toLocaleString('en-ZA') + '</b> a month, roughly, over ' + n + ' months';
  }
  if (calc) { calc.addEventListener('input', run); calc.addEventListener('submit', function (e) { e.preventDefault(); run(); }); }
})();
