(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var go = function (el) { el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); };
  var flash = function (f) { f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); };

  // Signature: the reel names the car on screen, with its listed price and a WhatsApp link that follows it.
  var reel = document.querySelector('[data-k-reel]');
  var spot = document.querySelector('.spot'), now = document.querySelector('.now');
  if (reel && spot && now) {
    var dirHref = (spot.querySelector('[data-dir]') || {}).href;
    var link = spot.querySelector('.spot-a');
    var last = null;
    var show = function () {
      var on = reel.querySelector('img.is-on') || reel.querySelector('img');
      if (!on || on === last) return;
      last = on;
      var p = (on.getAttribute('data-cap') || '').split('|');
      var name = p[0] || '', line = p[1] || '', wa = p[2] || '';
      spot.querySelector('.spot-n').textContent = name;
      spot.querySelector('.spot-p').textContent = line;
      now.querySelector('.now-n').textContent = name;
      now.querySelector('.now-p').textContent = line;
      if (wa) { link.href = wa; link.textContent = 'WhatsApp about this car'; }
      else { link.href = dirHref; link.textContent = 'Get directions'; }
      spot.classList.remove('is-swap'); void spot.offsetWidth; spot.classList.add('is-swap');
    };
    if ('MutationObserver' in window) new MutationObserver(show).observe(reel, { attributes: true, subtree: true, attributeFilter: ['class'] });
  }

  // Stock filters: body type, make and price band. Cards show or hide; nothing animates.
  var cars = [].slice.call(document.querySelectorAll('.car'));
  var chips = [].slice.call(document.querySelectorAll('[data-body-f]'));
  var make = document.getElementById('f-make'), bandSel = document.getElementById('f-band');
  var count = document.getElementById('f-n'), none = document.getElementById('none');
  var body = 'all';
  var apply = function () {
    var n = 0;
    cars.forEach(function (c) {
      var ok = (body === 'all' || c.dataset.body === body) && (make.value === 'all' || c.dataset.make === make.value) && (bandSel.value === 'all' || c.dataset.band === bandSel.value);
      c.hidden = !ok; if (ok) n++;
    });
    count.textContent = n;
    none.hidden = n > 0;
  };
  chips.forEach(function (b) {
    b.addEventListener('click', function () {
      body = b.dataset.bodyF;
      chips.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      apply();
    });
  });
  if (make && bandSel) { make.addEventListener('change', apply); bandSel.addEventListener('change', apply); }

  // "Apply for finance on this car" fills in the car and takes the buyer to the finance form.
  var fin = document.getElementById('enquire'), finCar = document.getElementById('fin-car');
  document.querySelectorAll('[data-finance]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!fin || !finCar) return;
      finCar.value = b.dataset.finance;
      go(fin); flash(fin);
      setTimeout(function () { (fin.querySelector('input[name="name"]') || finCar).focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // "Book a test drive" (cash-only cars) picks the car in the test drive form.
  var drive = document.getElementById('drive'), driveCar = document.getElementById('drive-car');
  document.querySelectorAll('[data-drive]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!drive || !driveCar) return;
      driveCar.value = b.dataset.drive;
      go(drive); flash(drive);
      setTimeout(function () { (drive.querySelector('input[name="day"]') || driveCar).focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });
})();
