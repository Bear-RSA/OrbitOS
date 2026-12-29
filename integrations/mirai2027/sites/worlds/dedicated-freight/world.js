(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Quote for ..." on a route stop: note the service on the quote form and take the visitor there.
  var form = document.getElementById('enquire');
  var svc = form && form.querySelector('input[name="service"]');
  var note = form && form.querySelector('[data-picked]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      if (svc) svc.value = b.dataset.pick;
      if (note) { note.textContent = 'Quote for: ' + b.dataset.pick; note.hidden = false; }
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="origin"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // Signature: the route line draws with the scroll, a sky dot travels down it, and each stop lights
  // as the dot reaches it. Transform and opacity only. Reduced motion: the CSS shows the finished route.
  var wrap = document.querySelector('[data-route]');
  if (!wrap || reduce) return;
  var track = wrap.querySelector('.rl-track');
  var stops = [].slice.call(wrap.querySelectorAll('.stop'));
  wrap.classList.add('is-live');
  var ticking = false;
  function update() {
    ticking = false;
    var r = track.getBoundingClientRect();
    var vh = window.innerHeight || 800;
    var p = (vh * 0.62 - r.top) / Math.max(1, r.height);
    p = Math.min(1, Math.max(0, p));
    var y = p * r.height;
    wrap.style.setProperty('--p', p.toFixed(4));
    wrap.style.setProperty('--y', y.toFixed(1) + 'px');
    var top = r.top;
    stops.forEach(function (s) {
      var dot = s.querySelector('h3').getBoundingClientRect().top - top;
      if (y >= dot - 6 || p >= 0.999) s.classList.add('on');
    });
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();
})();
