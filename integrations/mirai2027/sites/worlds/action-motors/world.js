(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Yard filters: body type, make and price band. Touch and keyboard friendly.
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

  // "Apply for finance on this car" fills the car into the form and takes the buyer there.
  var form = document.getElementById('enquire');
  var carField = document.getElementById('fin-car');
  var priceField = document.getElementById('c-price');
  document.querySelectorAll('[data-car]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!form || !carField) return;
      e.preventDefault();
      var car = a.getAttribute('data-car');
      carField.value = car;
      var td = document.getElementById('td-car'); if (td && !td.value) td.value = car;
      var m = car.match(/R([\d,]+)$/); if (m && priceField) { priceField.value = m[1].replace(/,/g, ''); calc(); }
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // Repayment estimate: the buyer supplies the rate; nothing is presented as a quote.
  var out = document.getElementById('c-out');
  var num = function (id) { var el = document.getElementById(id); return el ? parseFloat(String(el.value).replace(/[^\d.]/g, '')) : NaN; };
  function calc() {
    if (!out) return;
    var p = num('c-price'), d = num('c-dep') || 0, n = num('c-term'), r = num('c-rate');
    if (!(p > 0) || !(r > 0) || !(n > 0) || d >= p) { out.textContent = 'Enter a rate to see an estimate'; return; }
    var i = r / 1200, a = p - d, m = a * i / (1 - Math.pow(1 + i, -n));
    out.textContent = 'About R' + Math.round(m).toLocaleString('en-ZA').replace(/\u00a0|\s/g, ',') + ' a month over ' + n + ' months';
  }
  ['c-price', 'c-dep', 'c-term', 'c-rate'].forEach(function (id) {
    var el = document.getElementById(id); if (el) { el.addEventListener('input', calc); el.addEventListener('change', calc); }
  });
})();
