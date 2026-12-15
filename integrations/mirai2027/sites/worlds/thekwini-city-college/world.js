(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Enquire" on any course path or group picks it in the enquiry form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="course"]');
  document.querySelectorAll('[data-course]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.course;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 550);
    });
  });

  // Every course: three groups as a tab set. Without JS all three show; with it, one at a time and the
  // bar slides to the chosen tab. Arrow keys move between tabs (WAI-ARIA tabs pattern).
  var list = document.querySelector('.tabs');
  if (list) {
    var tabs = [].slice.call(list.querySelectorAll('[role=tab]')), bar = list.querySelector('.tab-bar');
    tabs.forEach(function (t) { var p = document.getElementById(t.getAttribute('aria-controls')); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', t.id); p.tabIndex = 0; });
    var place = function (t) { bar.style.setProperty('--x', t.offsetLeft + 'px'); bar.style.setProperty('--w', t.offsetWidth + 'px'); };
    var pick = function (t, focus) {
      tabs.forEach(function (o) {
        var on = o === t, p = document.getElementById(o.getAttribute('aria-controls'));
        o.setAttribute('aria-selected', String(on)); o.tabIndex = on ? 0 : -1; p.hidden = !on;
        p.classList.remove('is-in'); if (on) { void p.offsetWidth; p.classList.add('is-in'); }
      });
      place(t); if (focus) t.focus();
    };
    list.hidden = false;
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (k) { e.preventDefault(); pick(tabs[(i + k + tabs.length) % tabs.length], true); }
      });
    });
    pick(tabs[0]); tabs[0].closest('.index').querySelectorAll('.group').forEach(function (g) { g.classList.remove('is-in'); });
    addEventListener('resize', function () { place(list.querySelector('[aria-selected=true]')); });
  }
})();
