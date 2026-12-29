(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- stock filters: body type chips, make and price band (work with one thumb on a phone) ----
  var cards = [].slice.call(document.querySelectorAll('#grid .car'));
  var chips = [].slice.call(document.querySelectorAll('.chip[data-body]'));
  var make = document.getElementById('f-make'), price = document.getElementById('f-price');
  var count = document.getElementById('f-count'), empty = document.getElementById('f-empty');
  var body = 'all';
  function apply() {
    var band = (price && price.value !== 'all') ? price.value.split('-').map(Number) : null;
    var shown = 0;
    cards.forEach(function (c) {
      var p = +c.dataset.price;
      var ok = (body === 'all' || c.dataset.body === body) &&
        (!make || make.value === 'all' || c.dataset.make === make.value) &&
        (!band || (p >= band[0] && p < band[1]));
      var was = !c.hidden;
      c.hidden = !ok;
      if (ok) {
        // matching cards settle in, a row at a time (not one uniform stagger)
        if (!was && !reduce) { c.classList.remove('is-new'); void c.offsetWidth; c.style.setProperty('--row', Math.floor(shown / 4)); c.classList.add('is-new'); }
        shown++;
      }
    });
    if (count) count.textContent = shown === cards.length ? 'Showing all ' + shown + ' cars' : 'Showing ' + shown + ' of ' + cards.length + ' cars';
    if (empty) empty.hidden = shown !== 0;
  }
  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      body = b.dataset.body;
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      apply();
    });
  });
  if (make) make.addEventListener('change', apply);
  if (price) price.addEventListener('change', apply);
  var clear = document.getElementById('f-clear');
  if (clear) clear.addEventListener('click', function () {
    body = 'all'; chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o.dataset.body === 'all')); });
    if (make) make.value = 'all'; if (price) price.value = 'all'; apply();
  });

  // ---- "Apply for finance on this car" and "Book a test drive": fill in the car, go to the form ----
  function goTo(form, select, value, focusSel) {
    if (!form) return;
    if (select) select.value = value;
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var f = form.querySelector(focusSel); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 560);
  }
  var fin = document.getElementById('enquire'), finCar = document.getElementById('fin-car');
  var td = document.getElementById('test-drive'), tdCar = document.getElementById('td-car');
  document.querySelectorAll('[data-finance]').forEach(function (b) {
    b.addEventListener('click', function () { goTo(fin, finCar, b.dataset.finance, 'input[name="name"]'); });
  });
  document.querySelectorAll('[data-td]').forEach(function (b) {
    b.addEventListener('click', function () { goTo(td, tdCar, b.dataset.td, 'input[name="day"]'); });
  });
})();
