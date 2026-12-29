(function () {
  'use strict';
  // Signature: the shutters open on the view. Two slate panels slide apart over the arched window
  // once it is well on screen, and the photo settles from 1.12 to 1. Transform only, once, never
  // re-closed. Without JS or under reduced motion the window is simply open (see world.css).
  var win = document.querySelector('.win');
  if (!win) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function open() { win.classList.add('is-open'); }
  if (reduce || !('IntersectionObserver' in window)) { open(); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { setTimeout(open, 180); io.disconnect(); }
    });
  }, { threshold: 0.45 });
  io.observe(win);
})();
