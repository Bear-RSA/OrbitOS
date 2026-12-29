(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- stock filters: body type chips, make, price band ----
  var cars = [].slice.call(document.querySelectorAll('#grid .car'));
  var chips = [].slice.call(document.querySelectorAll('.chip[data-body]'));
  var make = document.getElementById('f-make'), band = document.getElementById('f-band');
  var count = document.getElementById('f-count'), none = document.getElementById('f-none');
  var body = 'all';
  function apply() {
    var n = 0;
    cars.forEach(function (c) {
      var show = (body === 'all' || c.dataset.body === body) &&
        (!make || make.value === 'all' || c.dataset.make === make.value) &&
        (!band || band.value === 'all' || c.dataset.band === band.value);
      if (show && c.hidden) { c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); }
      c.hidden = !show; if (show) n++;
    });
    if (count) count.textContent = 'Showing ' + n + (n === 1 ? ' car' : ' cars');
    if (none) none.hidden = n > 0;
  }
  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      body = b.dataset.body;
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      apply();
    });
  });
  if (make) make.addEventListener('change', apply);
  if (band) band.addEventListener('change', apply);
  var clear = document.getElementById('f-clear');
  if (clear) clear.addEventListener('click', function () {
    body = 'all'; chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o.dataset.body === 'all')); });
    if (make) make.value = 'all'; if (band) band.value = 'all'; apply();
  });

  // ---- "Apply for finance on this car": fill the car and the estimator, then go to the form ----
  var form = document.getElementById('enquire');
  var carIn = document.getElementById('fin-car');
  var ePrice = document.getElementById('e-price');
  document.querySelectorAll('[data-fin]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (carIn) carIn.value = b.dataset.fin;
      if (ePrice && b.dataset.price) { ePrice.value = b.dataset.price; calc(); }
      var drive = document.getElementById('drive-car');
      if (drive) [].forEach.call(drive.options, function (o) { if (b.dataset.fin.indexOf(o.text) === 0) drive.value = o.value || o.text; });
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var f = form.querySelector('input[name="name"]'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // ---- repayment estimate: the visitor supplies the rate; nothing is assumed ----
  var eDep = document.getElementById('e-dep'), eRate = document.getElementById('e-rate'), eTerm = document.getElementById('e-term'), out = document.getElementById('e-out');
  function fmt(n) { return 'R ' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function calc() {
    if (!out) return;
    var p = parseFloat(ePrice.value) || 0, d = parseFloat(eDep.value) || 0, r = parseFloat(eRate.value), n = parseInt(eTerm.value, 10) || 72;
    var loan = p - d;
    if (!(loan > 0) || !(r >= 0) || isNaN(r)) { out.textContent = 'R ...'; return; }
    var i = r / 1200, m = i === 0 ? loan / n : loan * i / (1 - Math.pow(1 + i, -n));
    out.textContent = fmt(m);
  }
  [ePrice, eDep, eRate, eTerm].forEach(function (el) { if (el) el.addEventListener('input', calc); });
})();
