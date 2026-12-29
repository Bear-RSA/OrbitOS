(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Conditions by area: an accessible tab set. Panels share one grid cell; the unpicked ones are
  // visibility:hidden, so their images still load.
  var tabs = [].slice.call(document.querySelectorAll('.cond [role="tab"]'));
  function pick(tab, focus) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var p = document.getElementById(t.getAttribute('aria-controls'));
      if (p) p.classList.toggle('is-on', on);
    });
    if (focus) tab.focus();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = null;
      if (k === 'ArrowRight' || k === 'ArrowDown') n = tabs[(i + 1) % tabs.length];
      else if (k === 'ArrowLeft' || k === 'ArrowUp') n = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (k === 'Home') n = tabs[0];
      else if (k === 'End') n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); pick(n, true); }
    });
  });

  // "Ask about this" fills in the appointment request and takes the patient to it.
  var form = document.getElementById('enquire');
  var reason = form && form.querySelector('select[name="reason"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!reason) return;
      reason.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var f = form.querySelector('input[name="name"]'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // Signature: the goniometer arm turns from 0 to 180 degrees as the first visit scrolls past,
  // lighting each step as it reaches it. Transform and opacity only.
  var sec = document.getElementById('first-visit');
  var arm = sec && sec.querySelector('.dial .arm');
  if (!sec || !arm) return;
  var marks = [].slice.call(sec.querySelectorAll('.dial .mk'));
  var steps = [].slice.call(sec.querySelectorAll('.steps li'));
  function light(p) {
    var a = Math.round(p * 180);
    arm.style.setProperty('--a', a + 'deg');
    for (var i = 0; i < 4; i++) {
      var on = a >= 22 + i * 45;
      if (marks[i]) marks[i].classList.toggle('on', on);
      if (steps[i]) steps[i].classList.toggle('on', on);
    }
  }
  if (reduce) { light(1); return; }
  var ticking = false;
  var list = sec.querySelector('.steps');
  function frame() {
    ticking = false;
    var r = list.getBoundingClientRect(), vh = window.innerHeight;
    // 0 when the steps' top reaches 80% of the screen, 1 when their bottom passes 55%
    var start = r.top - vh * 0.8, span = r.height + vh * 0.25;
    var p = Math.min(1, Math.max(0, -start / span));
    light(p);
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  light(0);
  frame();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
})();
