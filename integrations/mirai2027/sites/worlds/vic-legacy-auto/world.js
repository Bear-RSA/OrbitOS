(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Stock filters: body type, make and price band. Buttons and selects, so touch and keyboard both work.
  var list = document.getElementById('cars');
  if (list) {
    var cars = [].slice.call(list.querySelectorAll('.car'));
    var segs = [].slice.call(document.querySelectorAll('.seg-b'));
    var make = document.getElementById('f-make'), price = document.getElementById('f-price');
    var count = document.getElementById('f-count'), none = document.getElementById('f-none');
    var body = 'all', timer = null;
    var apply = function () {
      var m = make.value, band = price.value.split('-'), lo = +band[0], hi = +band[1], n = 0;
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
      clearTimeout(timer);
      timer = setTimeout(function () { apply(); list.classList.remove('is-swap'); }, 160);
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

  // "Apply for finance on this car" puts the car in the pre-approval form (and the test drive) and goes there.
  var form = document.getElementById('enquire');
  var carField = document.getElementById('fin-car');
  document.querySelectorAll('[data-car]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!form || !carField) return;
      e.preventDefault();
      carField.value = a.getAttribute('data-car');
      var td = document.getElementById('td-car'); if (td && !td.value) td.value = a.getAttribute('data-car');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });
})();
