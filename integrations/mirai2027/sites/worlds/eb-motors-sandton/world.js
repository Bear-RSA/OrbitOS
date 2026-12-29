(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Stock filters: body type, make and price band. Touch and keyboard.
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
      list.classList.toggle('is-filtered', n !== cars.length);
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
  var go = function (form, field, val, focusName) {
    if (!form || !field) return false;
    field.value = val;
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector(focusName); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    return true;
  };
  document.querySelectorAll('[data-car]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (go(document.getElementById('enquire'), document.getElementById('fin-car'), a.getAttribute('data-car'), 'input[name="name"]')) e.preventDefault();
    });
  });
  document.querySelectorAll('[data-td]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (go(document.getElementById('testdrive'), document.getElementById('td-car'), a.getAttribute('data-td'), 'input[name="td-day"]')) e.preventDefault();
    });
  });

  // The turntable: their own angle photos of one car, stacked; the slider and the view buttons pick one.
  var tt = document.querySelector('[data-tt]');
  if (tt) {
    var views = [].slice.call(tt.querySelectorAll('.tt-v'));
    var btns = [].slice.call(tt.querySelectorAll('.tt-b'));
    var range = tt.querySelector('[data-tt-range]');
    var show = function (i) {
      views.forEach(function (v, k) { v.classList.toggle('is-on', k === i); v.setAttribute('aria-hidden', String(k !== i)); });
      btns.forEach(function (b, k) { b.setAttribute('aria-pressed', String(k === i)); });
      range.value = i; range.setAttribute('aria-valuetext', btns[i] ? btns[i].textContent : String(i));
    };
    show(0);
    range.addEventListener('input', function () { show(+range.value); });
    btns.forEach(function (b, k) { b.addEventListener('click', function () { show(k); }); });
  }
})();
