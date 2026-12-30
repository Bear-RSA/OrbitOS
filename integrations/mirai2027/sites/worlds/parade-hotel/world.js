(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Signature: "A day at the Parade". The sun (their logo yellow) climbs the arc from sunrise to
  // sundown as the guest scrolls through the day's stops. Transform only; under reduced motion it
  // steps from stop to stop instead of gliding.
  var day = document.querySelector('.day');
  var arc = day && day.querySelector('.arc');
  var sun = day && day.querySelector('.sun');
  var stopsBox = day && day.querySelector('.stops');
  var now = day && day.querySelector('[data-now]');
  if (arc && sun && stopsBox) {
    var stops = [].slice.call(stopsBox.querySelectorAll('.stop'));
    sun.classList.add('js-sun');
    var ticking = false, lastLabel = '';
    var place = function () {
      ticking = false;
      var vh = window.innerHeight, r = stopsBox.getBoundingClientRect();
      var t = (vh * 0.62 - r.top) / Math.max(1, r.height - vh * 0.35);
      t = Math.min(1, Math.max(0, t));
      // the stop nearest the reading line names the hour
      var idx = 0;
      stops.forEach(function (s, i) { if (s.getBoundingClientRect().top < vh * 0.62) idx = i; });
      if (reduce) t = stops.length > 1 ? idx / (stops.length - 1) : 0;
      var w = arc.clientWidth, h = arc.clientHeight, a = Math.PI * t;
      var x = w * (200 - 186 * Math.cos(a)) / 400, y = h * (206 - 186 * Math.sin(a)) / 214;
      sun.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
      arc.style.setProperty('--t', t.toFixed(3));
      var label = stops[idx] && stops[idx].getAttribute('data-label');
      if (now && label && label !== lastLabel) { now.textContent = label; lastLabel = label; }
    };
    var ask = function () { if (!ticking) { ticking = true; requestAnimationFrame(place); } };
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask, { passive: true });
    place();
  }

  // The room photo row: Back and Next buttons on computers; a thumb swipe on phones.
  var row = document.querySelector('.swipe');
  document.querySelectorAll('[data-sw]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!row) return;
      var card = row.querySelector('li');
      var step = card ? card.getBoundingClientRect().width + 16 : 400;
      row.scrollBy({ left: step * Number(b.getAttribute('data-sw')), behavior: reduce ? 'auto' : 'smooth' });
    });
  });
})();
