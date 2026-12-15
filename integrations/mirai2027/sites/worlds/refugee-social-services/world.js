(function () {
  'use strict';
  // "I want to volunteer" and "I want to donate or partner" choose that reason in the message form and take the visitor there.
  var form = document.getElementById('enquire');
  var who = form && form.querySelector('select[name="who"]');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-who]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!who) return;
      who.value = b.dataset.who;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // How we help: three tabs (transition-panel idea). All panels share one grid cell, so the section never jumps;
  // the new panel settles in from a short blur and offset, the ink slides under the chosen tab.
  document.querySelectorAll('[data-tabs]').forEach(function (box) {
    var tabs = [].slice.call(box.querySelectorAll('[role=tab]'));
    var ink = box.querySelector('.tab-ink');
    var show = function (i, focus) {
      tabs.forEach(function (t, j) {
        var on = i === j, p = document.getElementById(t.getAttribute('aria-controls'));
        t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
        var was = p.classList.contains('is-on');
        p.classList.toggle('is-on', on); p.inert = !on;
        if (on && !was && p.animate) p.animate(reduce ? [{ opacity: 0 }, { opacity: 1 }] :
          [{ opacity: 0, transform: 'translateY(14px)', filter: 'blur(4px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
          { duration: reduce ? 160 : 420, easing: 'cubic-bezier(0.23,1,0.32,1)' });
      });
      if (ink) ink.style.setProperty('--ink-x', (i * 100) + '%');
      if (focus) tabs[i].focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { show(i); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = tabs.length, j = k === 'ArrowRight' ? (i + 1) % n : k === 'ArrowLeft' ? (i + n - 1) % n : k === 'Home' ? 0 : k === 'End' ? n - 1 : -1;
        if (j > -1) { e.preventDefault(); show(j, true); }
      });
    });
    show(0);
  });
})();
