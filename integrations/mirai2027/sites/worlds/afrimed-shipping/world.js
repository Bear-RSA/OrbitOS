(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Any "Quote ..." button picks that shipment type in the docket, takes the visitor there and
  // puts the cursor in the route box, so a quote starts from the service they were reading.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="shipment"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="route"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
  // Tapping anywhere in a docket box focuses its field (the box is the label; selects need the nudge on some phones).
  document.querySelectorAll('.dk-cell').forEach(function (c) {
    c.addEventListener('pointerdown', function (e) {
      var f = c.querySelector('input, select');
      if (f && e.target === c) { e.preventDefault(); f.focus(); }
    });
  });
})();
