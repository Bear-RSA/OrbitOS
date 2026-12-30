(function () {
  'use strict';
  // Signature: the picture rail. Each room hangs from a wire on the rail, slightly askew; once the
  // rail is well on screen every frame settles level on its hook (rotation only, uneven delays set
  // per frame in site.html, no overshoot), once, never re-tilted. Without JS or under reduced
  // motion the frames simply hang level (see world.css).
  var rail = document.querySelector('.rail');
  if (!rail) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function hang() { rail.classList.add('is-hung'); }
  if (reduce || !('IntersectionObserver' in window)) { hang(); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { setTimeout(hang, 160); io.disconnect(); }
    });
  }, { threshold: 0.35 });
  io.observe(rail);
})();
