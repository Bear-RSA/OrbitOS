(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Stock filters: body type, make and price band. Work with touch and keyboard.
  var list = document.getElementById('cars');
  if (list) {
    var cars = [].slice.call(list.querySelectorAll('.car'));
    var segs = [].slice.call(document.querySelectorAll('.seg-b'));
    var make = document.getElementById('f-make'), price = document.getElementById('f-price');
    var count = document.getElementById('f-count'), none = document.getElementById('f-none');
    var body = 'all', t = null;
    var apply = function () {
      var m = make.value, pr = price.value.split('-'), lo = +pr[0], hi = +pr[1], n = 0;
      cars.forEach(function (c) {
        var p = +c.getAttribute('data-price');
        var show = (body === 'all' || c.getAttribute('data-body') === body) && (m === 'all' || c.getAttribute('data-make') === m) && p >= lo && p <= hi;
        c.hidden = !show; if (show) n++;
      });
      count.textContent = n === cars.length ? 'Showing all ' + n + ' cars' : 'Showing ' + n + ' of ' + cars.length + ' cars';
      none.hidden = n !== 0;
    };
    var run = function () {
      if (reduce) { apply(); return; }
      list.classList.add('is-swap');
      clearTimeout(t);
      t = setTimeout(function () { apply(); list.classList.remove('is-swap'); }, 160);
    };
    segs.forEach(function (b) {
      b.addEventListener('click', function () {
        body = b.getAttribute('data-body');
        segs.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        run();
      });
    });
    make.addEventListener('change', run);
    price.addEventListener('change', run);
  }

  // "Apply for finance on this car" and "Book a test drive" fill the car in and take the buyer to the form.
  var go = function (formId, fieldId, value, first) {
    var form = document.getElementById(formId), field = document.getElementById(fieldId);
    if (!form || !field) return false;
    field.value = value;
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector(first); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    return true;
  };
  document.querySelectorAll('[data-car]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (go('enquire', 'fin-car', a.getAttribute('data-car'), 'input[name="name"]')) e.preventDefault();
    });
  });
  document.querySelectorAll('[data-td]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (go('testdrive', 'td-car', a.getAttribute('data-td'), 'input[name="td-day"]')) e.preventDefault();
    });
  });
})();
