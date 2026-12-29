// DH Car Sales: stock filters, "apply for finance on this car", and the hero price tag that follows the reel.
(function () {
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var grid = document.getElementById('grid');
  if (!grid) return;
  var cars = [].slice.call(grid.querySelectorAll('.car'));
  var count = document.getElementById('f-count');
  var none = document.getElementById('f-none');
  var more = document.getElementById('more');
  var priceSel = document.getElementById('f-price');
  var makeSel = document.getElementById('f-make');
  var state = { body: '' };
  var phone = matchMedia('(max-width: 640px)');

  // phones: show six cars first, the rest behind one button (until a filter is used)
  var expanded = false;
  function shortList(active) {
    var on = phone.matches && !expanded && !active && cars.length > 6;
    grid.classList.toggle('is-short', on);
    more.hidden = !on;
  }
  if (more) more.addEventListener('click', function () {
    expanded = true; shortList(true);
    var next = cars[6]; if (next) { var a = next.querySelector('a, button'); if (a) a.focus({ preventScroll: true }); }
  });

  function apply() {
    var range = (priceSel.value || '').split('-');
    var lo = +range[0] || 0, hi = range[1] ? +range[1] : Infinity;
    var make = makeSel.value, shown = 0;
    cars.forEach(function (c) {
      var p = +c.getAttribute('data-price');
      var ok = (!state.body || c.getAttribute('data-body') === state.body) && (!make || c.getAttribute('data-make') === make) && p >= lo && p < hi;
      var was = !c.hidden;
      c.hidden = !ok;
      if (ok) { shown++; if (!was && !reduce) { c.classList.remove('is-in'); void c.offsetWidth; c.classList.add('is-in'); } }
    });
    var active = !!(state.body || make || priceSel.value);
    count.textContent = active ? 'Showing ' + shown + ' of ' + cars.length + ' cars' : 'Showing all ' + cars.length + ' cars';
    none.hidden = shown > 0;
    shortList(active);
  }
  document.querySelectorAll('[data-f="body"]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.body = b.getAttribute('data-v');
      document.querySelectorAll('[data-f="body"]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      apply();
    });
  });
  priceSel.addEventListener('change', apply);
  makeSel.addEventListener('change', apply);
  if (phone.addEventListener) phone.addEventListener('change', function () { shortList(!!(state.body || makeSel.value || priceSel.value)); });
  apply();

  // "Apply for finance on this car": fill the car in and take the visitor to the form
  var form = document.getElementById('enquire');
  var carField = document.getElementById('fin-car');
  document.querySelectorAll('[data-finance]').forEach(function (b) {
    b.addEventListener('click', function () {
      carField.value = b.getAttribute('data-finance');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      setTimeout(function () {
        var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true });
        if (!reduce) { form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash'); }
      }, reduce ? 0 : 600);
    });
  });

  // the hero price tag follows the car on screen in the reel
  var tag = document.querySelector('.tag');
  var reel = document.querySelector('[data-k-reel]');
  if (!tag || !reel) return;
  var parts = { y: tag.querySelector('.tag-y'), n: tag.querySelector('.tag-n'), s: tag.querySelector('.tag-s'), p: tag.querySelector('.tag-p'), a: tag.querySelector('.tag-a') };
  var current = 'bmw';
  function show(id) {
    if (!id || id === current) return;
    var c = document.getElementById('car-' + id); if (!c) return;
    current = id;
    var fill = function () {
      parts.y.textContent = c.getAttribute('data-year');
      parts.n.textContent = c.getAttribute('data-name');
      parts.s.textContent = c.getAttribute('data-spec');
      parts.p.textContent = c.getAttribute('data-cost');
      parts.a.setAttribute('href', '#car-' + id);
      tag.classList.remove('is-swap');
    };
    if (reduce) return fill();
    tag.classList.add('is-swap'); setTimeout(fill, 230);
  }
  new MutationObserver(function () {
    var on = reel.querySelector('img.is-on');
    show(on ? on.getAttribute('data-car') : 'bmw');
  }).observe(reel, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
