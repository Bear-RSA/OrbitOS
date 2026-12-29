(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var go = function (el, block) { el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: block || 'start' }); };

  // ---- stock filters: body type, make, price band ----
  var cards = $$('.car'), state = { body: 'all', make: 'all', band: 'all' };
  var make = $('#f-make'), band = $('#f-band'), n = $('#f-n'), none = $('.none');
  function apply() {
    var shown = 0;
    cards.forEach(function (c) {
      var ok = (state.body === 'all' || c.dataset.body === state.body) && (state.make === 'all' || c.dataset.make === state.make) && (state.band === 'all' || c.dataset.band === state.band);
      c.hidden = !ok; if (ok) shown++;
    });
    if (n) n.textContent = shown;
    if (none) none.hidden = shown > 0;
  }
  function setBody(v) {
    state.body = v;
    $$('.seg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.body === v)); });
    apply();
  }
  $$('.seg button').forEach(function (b) { b.addEventListener('click', function () { setBody(b.dataset.body); }); });
  if (make) make.addEventListener('change', function () { state.make = make.value; apply(); });
  if (band) band.addEventListener('change', function () { state.band = band.value; apply(); });
  $$('[data-clear]').forEach(function (b) { b.addEventListener('click', function () {
    state.make = state.band = 'all'; if (make) make.value = 'all'; if (band) band.value = 'all'; setBody('all');
  }); });
  // hero finder: jump to the grid with that body type picked
  $$('[data-go]').forEach(function (b) { b.addEventListener('click', function () {
    setBody(b.dataset.go); go($('#cars'));
  }); });

  // ---- "Apply for finance on this car": fill the form, then take the buyer to it ----
  var form = $('#enquire'), carIn = form && form.querySelector('input[name="car"]'), ePrice = $('#e-price');
  function flash(f, input) {
    f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash');
    if (input) { input.classList.remove('filled'); void input.offsetWidth; input.classList.add('filled'); }
  }
  $$('[data-fin]').forEach(function (b) { b.addEventListener('click', function () {
    if (!form || !carIn) return;
    carIn.value = b.dataset.fin;
    var price = b.closest('.car') && b.closest('.car').dataset.price;
    if (ePrice && price) { ePrice.value = price; est(); }
    go(form); flash(form, carIn);
    setTimeout(function () { (form.querySelector('input[name="name"]') || carIn).focus({ preventScroll: true }); }, reduce ? 0 : 560);
  }); });

  // ---- "Book a test drive": pick the car in the test drive form ----
  var drive = $('#drive'), dSel = drive && drive.querySelector('select[name="car"]');
  $$('[data-td]').forEach(function (b) { b.addEventListener('click', function () {
    if (!drive || !dSel) return;
    dSel.value = b.dataset.td; go(drive); flash(drive);
    setTimeout(function () { var d = drive.querySelector('input[name="day"]'); if (d) d.focus({ preventScroll: true }); }, reduce ? 0 : 560);
  }); });

  // ---- repayment estimate: the buyer enters the rate; nothing is assumed ----
  var eDep = $('#e-dep'), eRate = $('#e-rate'), eTerm = $('#e-term'), out = $('#e-out');
  var rand = function (v) { return 'R' + Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  function est() {
    if (!out) return;
    var p = parseFloat(ePrice.value) || 0, d = parseFloat(eDep.value) || 0, r = parseFloat(eRate.value), t = parseInt(eTerm.value, 10);
    var amt = p - d;
    if (!p || !(r >= 0) || isNaN(r)) { out.textContent = 'Enter a price and a rate to see an estimate.'; return; }
    if (amt <= 0) { out.textContent = 'Your deposit covers the price.'; return; }
    var m = r / 1200, pm = m ? amt * m / (1 - Math.pow(1 + m, -t)) : amt / t;
    out.textContent = 'About ' + rand(pm) + ' a month over ' + t + ' months';
  }
  [ePrice, eDep, eRate, eTerm].forEach(function (el) { if (el) el.addEventListener('input', est); });
})();
