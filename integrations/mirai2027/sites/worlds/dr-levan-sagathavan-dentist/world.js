(function () {
  'use strict';
  var form = document.getElementById('enquire');
  if (!form) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var call = form.querySelector('.call-pick');
  var num = call && call.querySelector('.call-num');
  var nm = call && call.querySelector('.call-name');
  var radios = form.querySelectorAll('input[name="practice"]');

  // The call button follows the chosen practice, so the number is right before anyone taps it.
  function follow(r) {
    if (!call || !r) return;
    call.href = 'tel:' + r.dataset.tel;
    num.textContent = r.dataset.num;
    nm.textContent = r.dataset.name;
  }
  radios.forEach(function (r) { r.addEventListener('change', function () { follow(r); }); });

  // "Book at ..." on a practice picks that practice in the form and takes the patient there.
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      var r = form.querySelector('input[name="practice"][value="' + b.dataset.pick + '"]');
      if (!r) return;
      r.checked = true; follow(r);
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { form.querySelector('input[name="name"]').focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });
})();

// Treatments as a transition panel: three groups, one shown at a time. Without script all three stay visible.
(function () {
  'use strict';
  var list = document.querySelector('.treat-tabs');
  if (!list) return;
  var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
  var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
  panels.forEach(function (p, i) {
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', tabs[i].id); p.tabIndex = 0;
    p.classList.toggle('is-on', i === 0);
  });
  list.hidden = false;
  function select(i, focus) {
    tabs.forEach(function (t, j) {
      var on = j === i;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      panels[j].classList.toggle('is-on', on);
      if (on) panels[j].removeAttribute('inert'); else panels[j].setAttribute('inert', '');
    });
    if (focus) tabs[i].focus();
  }
  select(0, false);
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { select(i, false); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = tabs.length, to = -1;
      if (k === 'ArrowDown' || k === 'ArrowRight') to = (i + 1) % n;
      else if (k === 'ArrowUp' || k === 'ArrowLeft') to = (i + n - 1) % n;
      else if (k === 'Home') to = 0; else if (k === 'End') to = n - 1;
      if (to < 0) return;
      e.preventDefault(); select(to, true);
    });
  });
})();
