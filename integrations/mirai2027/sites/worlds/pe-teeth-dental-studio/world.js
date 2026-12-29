(function () {
  'use strict';
  // Signature: the hexagon wall from the treatment room is tiled, one tile at a time, as it scrolls in.
  // Only armed when it starts below the fold, motion is allowed and IntersectionObserver exists, so it never hides content otherwise.
  var wall = document.querySelector('.wall[data-reveal]');
  if (!wall || !('IntersectionObserver' in window)) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (wall.getBoundingClientRect().top < innerHeight * 0.9) return;
  wall.classList.add('is-armed');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      if (!e.isIntersecting) return;
      wall.classList.add('is-in');
      io.disconnect();
    });
  }, { threshold: 0.35 });
  io.observe(wall);
})();
