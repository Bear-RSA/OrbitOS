(function () {
  'use strict';
  // Signature: four fiddle strings. Each set of four brass strings above a heading is plucked once as
  // it comes into view: the strings bow, then settle in a damped vibration and rest straight
  // (transform and opacity only, staggered G, D, A, E). Never repeated. Without JS or under reduced
  // motion the strings simply rest straight (see world.css).
  var sets = document.querySelectorAll('.strings');
  if (!sets.length) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce || !('IntersectionObserver' in window)) return;
  var NS = 'http://www.w3.org/2000/svg';
  Array.prototype.forEach.call(sets, function (set) {
    Array.prototype.forEach.call(set.children, function (s, i) {
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 1000 20');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('focusable', 'false');
      var p = document.createElementNS(NS, 'path');
      // pluck point a little off centre, like a finger on a real string
      p.setAttribute('d', 'M0 10 Q' + (430 + i * 30) + ' -14 1000 10');
      svg.appendChild(p);
      s.appendChild(svg);
      s.style.setProperty('--sd', (i * 80) + 'ms');
    });
  });
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var set = e.target;
      io.unobserve(set);
      setTimeout(function () { set.classList.add('is-plucked'); }, 180);
    });
  }, { threshold: 1, rootMargin: '0px 0px -12% 0px' });
  Array.prototype.forEach.call(sets, function (set) { io.observe(set); });
})();
