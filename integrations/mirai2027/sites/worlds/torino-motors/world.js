(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- stock filters: body type, make, price band ----
  var cars = [].slice.call(document.querySelectorAll('#cars .car'));
  var segs = [].slice.call(document.querySelectorAll('.seg button'));
  var fMake = document.getElementById('f-make'), fPrice = document.getElementById('f-price');
  var count = document.getElementById('f-count'), none = document.getElementById('f-none');
  var body = 'all';
  function apply() {
    var make = fMake ? fMake.value : 'all', band = fPrice ? fPrice.value : 'all', lo = 0, hi = Infinity, shown = 0;
    if (band !== 'all') { var p = band.split('-'); lo = +p[0]; hi = +p[1]; }
    cars.forEach(function (c) {
      var price = +c.dataset.price;
      var ok = (body === 'all' || c.dataset.body === body) && (make === 'all' || c.dataset.make === make) && price >= lo && price <= hi;
      var was = !c.hidden;
      c.hidden = !ok;
      c.classList.remove('is-in');
      if (ok) { shown++; if (!was) { void c.offsetWidth; c.classList.add('is-in'); } }
    });
    if (count) count.textContent = shown === cars.length ? 'Showing all ' + cars.length + ' cars' : 'Showing ' + shown + ' of ' + cars.length + ' cars';
    if (none) none.hidden = shown > 0;
  }
  segs.forEach(function (b) {
    b.addEventListener('click', function () {
      body = b.dataset.body;
      segs.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      apply();
    });
  });
  if (fMake) fMake.addEventListener('change', apply);
  if (fPrice) fPrice.addEventListener('change', apply);

  // ---- "Apply for finance on this car": fill the car and price, then go to the form ----
  var form = document.getElementById('enquire');
  var carIn = document.getElementById('fin-car');
  var cPrice = document.getElementById('c-price');
  var driveSel = document.getElementById('drive-car');
  var fmt = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  document.querySelectorAll('[data-fin]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      if (carIn) carIn.value = b.dataset.fin;
      if (cPrice && b.dataset.price) { cPrice.value = fmt(+b.dataset.price); calc(); }
      if (driveSel) driveSel.value = b.dataset.fin;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // ---- repayment estimate: the visitor enters the rate; nothing is assumed ----
  var cDep = document.getElementById('c-dep'), cRate = document.getElementById('c-rate'), cTerm = document.getElementById('c-term'), out = document.getElementById('c-out');
  var num = function (el) { return el ? parseFloat(String(el.value).replace(/[^\d.]/g, '')) : NaN; };
  function calc() {
    if (!out) return;
    var P = num(cPrice) - (num(cDep) || 0), r = num(cRate) / 1200, n = +(cTerm && cTerm.value);
    if (!(P > 0) || !(r > 0) || !n) { out.textContent = 'Fill in the price, rate and term to see an estimate.'; return; }
    var m = P * r / (1 - Math.pow(1 + r, -n));
    out.innerHTML = '<b>About R ' + fmt(m) + ' a month</b>over ' + n + ' months on R ' + fmt(P) + ' financed, before bank fees.';
  }
  [cPrice, cDep, cRate, cTerm].forEach(function (el) { if (el) el.addEventListener('input', calc); });
  if (cTerm) cTerm.addEventListener('change', calc);
  if (carIn && cPrice) carIn.addEventListener('change', function () {
    var b = document.querySelector('[data-fin="' + carIn.value.replace(/"/g, '\\"') + '"]');
    if (b) { cPrice.value = fmt(+b.dataset.price); calc(); }
  });
})();
