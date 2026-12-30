(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Signature: "the day grows". The stem draws down the chosen class's morning and a leaf opens at each time. ----
  var box = document.querySelector('[data-stem]');
  var tabs = [].slice.call(document.querySelectorAll('[data-cls]'));
  var seen = false;
  function grow() {
    if (!box) return;
    box.classList.remove('grown');
    void box.offsetWidth; // restart the transition from the top
    box.classList.add('grown');
  }
  if (box) {
    if (reduce || !('IntersectionObserver' in window)) { box.classList.add('grown'); seen = true; }
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { seen = true; grow(); io.disconnect(); } });
      }, { rootMargin: '0px 0px -20% 0px', threshold: 0.2 });
      io.observe(box);
    }
  }

  // ---- Tabs: pick a class (arrow keys move between tabs) ----
  function pick(i, focus) {
    tabs.forEach(function (t, k) {
      var on = k === i;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      var p = document.getElementById(t.getAttribute('aria-controls'));
      if (p) p.classList.toggle('is-on', on);
    });
    if (focus) tabs[i].focus();
    if (seen && !reduce) grow();
  }
  tabs.forEach(function (t, k) {
    t.addEventListener('click', function () { pick(k, false); });
    t.addEventListener('keydown', function (e) {
      var n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (k + 1) % tabs.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (k - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') n = 0;
      if (e.key === 'End') n = tabs.length - 1;
      if (n !== null) { e.preventDefault(); pick(n, true); }
    });
  });

  // ---- "Ask about this class": fill the child's age and go to the form ----
  var age = document.getElementById('age');
  var about = document.getElementById('about');
  [].forEach.call(document.querySelectorAll('[data-pick]'), function (b) {
    b.addEventListener('click', function () {
      var i = +b.getAttribute('data-pick');
      if (age && age.options[i]) age.selectedIndex = i;
      if (about) about.selectedIndex = 1;
      var f = document.getElementById('enquire');
      if (!f) return;
      f.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      var first = f.querySelector('input');
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, reduce ? 0 : 650);
    });
  });
})();
