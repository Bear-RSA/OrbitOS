(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Stock filters: body type chips, make and price selects. Plain show/hide, a live count, an empty state.
  var cars = [].slice.call(document.querySelectorAll('#cars .car'));
  var chips = [].slice.call(document.querySelectorAll('[data-body-f]'));
  var make = document.getElementById('f-make');
  var price = document.getElementById('f-price');
  var count = document.getElementById('f-count');
  var empty = document.getElementById('empty');
  var body = 'all';
  function apply() {
    var m = make ? make.value : 'all';
    var p = price ? price.value : 'all';
    var lo = 0, hi = Infinity;
    if (p !== 'all') { var r = p.split('-'); lo = +r[0]; hi = +r[1]; }
    var n = 0;
    cars.forEach(function (c) {
      var pr = +c.dataset.price;
      var ok = (body === 'all' || c.dataset.body === body) && (m === 'all' || c.dataset.make === m) && pr >= lo && pr < hi;
      var was = c.hidden;
      c.hidden = !ok;
      if (ok) { n++; if (was && !reduce) { c.classList.remove('is-in'); void c.offsetWidth; c.classList.add('is-in'); } }
    });
    if (count) count.textContent = n === cars.length ? 'Showing all ' + n + ' cars' : 'Showing ' + n + ' of ' + cars.length + ' cars';
    if (empty) empty.hidden = n !== 0;
  }
  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      body = b.dataset.bodyF;
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      apply();
    });
  });
  if (make) make.addEventListener('change', apply);
  if (price) price.addEventListener('change', apply);

  // "Apply for finance on this car" and "Book a test drive" fill the car into the form and take the buyer there.
  function prefill(formId, value) {
    var form = document.getElementById(formId);
    if (!form) return;
    var input = form.querySelector('input[name="car"]');
    if (input) input.value = value;
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () {
      var first = form.querySelector('input[name="name"]') || form.querySelector('input[name="day"]') || input;
      if (first) first.focus({ preventScroll: true });
    }, reduce ? 0 : 600);
  }
  document.querySelectorAll('[data-fin]').forEach(function (b) {
    b.addEventListener('click', function () { prefill('enquire', b.dataset.fin); });
  });
  document.querySelectorAll('[data-drive]').forEach(function (b) {
    b.addEventListener('click', function () { prefill('drive', b.dataset.drive); });
  });
})();
