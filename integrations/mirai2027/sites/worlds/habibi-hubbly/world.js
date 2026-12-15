(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Ask about ..." on a shelf starts the enquiry for that line and takes the buyer to the form.
  var form = document.getElementById('enquire');
  var need = form && form.querySelector('textarea[name="need"]');
  document.querySelectorAll('[data-ask]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!need) return;
      var line = 'I would like to ask about ' + b.dataset.ask + ': ';
      if (need.value.indexOf(line) === -1) need.value = need.value ? need.value + '\n' + line : line;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || need).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
  // Brands: pick a name and the panel beside it shows what the store stocks from that brand.
  // Tabs follow the ARIA pattern (arrow keys, Home, End); the panel swap is a short slide and fade.
  var tabs = [].slice.call(document.querySelectorAll('.names [role=tab]'));
  function pick(t, focus) {
    var cur = document.querySelector('.bp.on'), next = document.getElementById(t.getAttribute('aria-controls'));
    tabs.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    if (focus) t.focus();
    if (!next || cur === next) return;
    if (cur) { cur.classList.remove('on'); cur.hidden = true; }
    next.hidden = false; next.classList.add('on');
    if (!reduce && next.animate) next.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, j = k === 'ArrowDown' || k === 'ArrowRight' ? i + 1 : k === 'ArrowUp' || k === 'ArrowLeft' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : null;
      if (j === null) return;
      e.preventDefault(); pick(tabs[(j + tabs.length) % tabs.length], true);
    });
  });
})();
