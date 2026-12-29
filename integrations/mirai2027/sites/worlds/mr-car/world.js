(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var cards = $$('.car[data-id]');
  var byId = {}; cards.forEach(function (c) { byId[c.dataset.id] = c; });
  var go = function (el, focusEl) {
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    if (focusEl) setTimeout(function () { focusEl.focus({ preventScroll: true }); }, reduce ? 0 : 560);
  };

  // ---- stock filters: make, price band, body (radio chips, work with thumbs and keys) ----
  var f = $('[data-filters]'), count = $('[data-count]'), none = $('[data-none]');
  var apply = function () {
    var make = f.make.value, body = f.body.value, pr = (f.price.value || '0-99999999').split('-').map(Number), n = 0;
    cards.forEach(function (c) {
      var p = +c.dataset.price;
      var show = (!make || c.dataset.make === make) && (!body || c.dataset.body === body) && p >= pr[0] && p <= pr[1];
      c.hidden = !show; if (show) n++;
    });
    count.textContent = n === cards.length ? 'Showing all ' + n + ' cars' : 'Showing ' + n + ' of ' + cards.length + ' cars';
    none.hidden = n > 0;
  };
  if (f) { f.addEventListener('change', apply); f.addEventListener('submit', function (e) { e.preventDefault(); }); }

  // ---- "Apply for finance on this car": fill the car, show its ticket, set the estimate ----
  var form = $('#enquire'), carField = $('[data-car-field]'), ticket = $('[data-ticket]'), est = $('[data-est]');
  var pickFinance = function (id) {
    var c = byId[id]; if (!c || !form) return;
    carField.value = c.dataset.name + ', ' + c.dataset.label;
    $('[data-ticket-name]').textContent = c.dataset.name;
    $('[data-ticket-km]').textContent = c.dataset.km;
    $('[data-ticket-price]').textContent = c.dataset.label;
    var ph = $('[data-ticket-ph]'), img = $('.car-ph picture', c);
    ph.innerHTML = ''; if (img) ph.appendChild(img.cloneNode(true));
    ticket.hidden = false;
    if (est) { est.querySelector('[name=ep]').value = c.dataset.price; calc(); }
    go(ticket, form.querySelector('input[name=name]'));
  };
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-fin]'); if (b) { pickFinance(b.dataset.fin); return; }
    var d = e.target.closest('[data-drive]');
    if (d) {
      var c = byId[d.dataset.drive], sel = $('[data-drive-field]');
      if (c && sel) { sel.value = c.dataset.name; go($('#drive'), $('#drive input[name=day]')); }
    }
  });

  // ---- repayment estimate (the buyer enters the rate; nothing is presented as a real quote) ----
  var out = $('[data-est-out]');
  var calc = function () {
    if (!est) return;
    var v = function (n) { return parseFloat(est.querySelector('[name=' + n + ']').value); };
    var P = (v('ep') || 0) - (v('ed') || 0), r = v('er') / 1200, n = v('et');
    if (!(P > 0) || !(r >= 0) || isNaN(r)) { out.textContent = 'Fill in a price and an interest rate.'; return; }
    var m = r === 0 ? P / n : P * r / (1 - Math.pow(1 + r, -n));
    out.innerHTML = 'About <strong>R' + Math.round(m).toLocaleString('en-ZA') + '</strong> a month over ' + n + ' months';
  };
  if (est) est.addEventListener('input', calc);

  // ---- hero price plate follows the reel: name, km and price of the car on screen ----
  var plate = $('.plate'), reelImgs = $$('.hero .k-reel img');
  if (plate && reelImgs.length) {
    var current = 'hilux-dc';
    var show = function (id) {
      var c = byId[id]; if (!c || id === current) return;
      current = id;
      plate.classList.add('swap');
      setTimeout(function () {
        $('[data-plate=name]', plate).textContent = c.dataset.name;
        $('[data-plate=km]', plate).textContent = c.dataset.km;
        $('[data-plate=price]', plate).textContent = c.dataset.label;
        $('[data-plate=fin]', plate).dataset.fin = id;
        plate.classList.remove('swap');
      }, reduce ? 0 : 200);
    };
    var mo = new MutationObserver(function () {
      var on = reelImgs.filter(function (i) { return i.classList.contains('is-on'); })[0];
      if (on) show(on.getAttribute('data-car'));
    });
    reelImgs.forEach(function (i) { mo.observe(i, { attributes: true, attributeFilter: ['class'] }); });
  }
})();
