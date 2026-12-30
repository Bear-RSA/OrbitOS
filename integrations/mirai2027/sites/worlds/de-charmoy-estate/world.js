(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Quick date check in the hero: the date and guest count travel into the enquiry form,
  // which then takes focus at the name field. Without JS the link simply opens the form.
  var go = document.querySelector('[data-q-go]');
  if (go) go.addEventListener('click', function () {
    var d = document.getElementById('q-date'), g = document.getElementById('q-guests');
    var fd = document.getElementById('f-date'), fg = document.getElementById('f-guests'), fn = document.getElementById('f-name');
    if (d && fd && d.value) fd.value = d.value;
    if (g && fg && g.value) fg.value = g.value;
    if (fn && (fd && fd.value)) setTimeout(function () { fn.focus({ preventScroll: true }); }, reduce ? 0 : 650);
  });

  // Signature: the day line. A thin line draws down the timeline as you read it and a small sun
  // travels with it; each hour lights as the sun reaches it. Transform and opacity only, driven by
  // one passive scroll listener through requestAnimationFrame. Reduced motion: drawn and lit.
  var tl = document.querySelector('[data-tl]');
  if (!tl) return;
  var ink = tl.querySelector('.tl-ink'), sun = tl.querySelector('.tl-sun'), rail = tl.querySelector('.tl-rail');
  var stops = [].slice.call(tl.querySelectorAll('.st'));
  function lightAll() { tl.classList.add('is-done'); stops.forEach(function (s) { s.classList.add('is-lit'); }); }
  if (reduce || !ink || !sun) { lightAll(); return; }
  tl.classList.add('is-live');
  var ticking = false;
  function draw() {
    ticking = false;
    var r = rail.getBoundingClientRect(), vh = window.innerHeight;
    var p = (vh * 0.55 - r.top) / Math.max(1, r.height);
    p = Math.max(0, Math.min(1, p));
    ink.style.transform = 'scaleY(' + p.toFixed(4) + ')';
    sun.style.transform = 'translate3d(0,' + (p * r.height).toFixed(1) + 'px,0)';
    var y = r.top + p * r.height;
    stops.forEach(function (s) { if (s.getBoundingClientRect().top + 14 <= y) s.classList.add('is-lit'); });
  }
  function ask() { if (!ticking) { ticking = true; requestAnimationFrame(draw); } }
  window.addEventListener('scroll', ask, { passive: true });
  window.addEventListener('resize', ask, { passive: true });
  draw();
})();
