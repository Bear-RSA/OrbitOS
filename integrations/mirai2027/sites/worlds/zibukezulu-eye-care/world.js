(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var phone = window.matchMedia('(max-width: 640px)');

  // Service and clinic buttons fill in the form and take you to it.
  var form = document.getElementById('enquire');
  var visit = form && form.querySelector('select[name="visit"]');
  var branch = form && form.querySelector('select[name="branch"]');
  function toForm() {
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
  }
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () { if (!form) return; if (visit) visit.value = b.dataset.pick; toForm(); });
  });
  document.querySelectorAll('[data-pick-branch]').forEach(function (b) {
    b.addEventListener('click', function () { if (!form) return; if (branch) branch.value = b.dataset.pickBranch; if (visit) visit.value = 'Eye test'; toForm(); });
  });

  // Services: an open brochure on computers, an accordion on phones (first one open).
  var svcs = [].slice.call(document.querySelectorAll('.svc'));
  function setSvc() { svcs.forEach(function (d, i) { if (phone.matches) { if (i > 0) d.open = false; } else d.open = true; }); }
  setSvc();
  if (phone.addEventListener) phone.addEventListener('change', setSvc);
  svcs.forEach(function (d) {
    d.querySelector('summary').addEventListener('click', function (e) { if (!phone.matches) e.preventDefault(); });
  });

  // Team rail buttons (computers).
  var rail = document.querySelector('[data-rail-list]');
  document.querySelectorAll('[data-rail]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!rail) return;
      var card = rail.querySelector('.p');
      var step = card ? (card.getBoundingClientRect().width + 20) * 2 : 600;
      rail.scrollBy({ left: step * Number(b.dataset.rail), behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  // Signature: the route. One orange line runs from eMpangeni down to Pinetown and is drawn as you
  // scroll (transform: scaleY only); each branch marker fills as the line reaches it. The dashed spur
  // to the mobile clinic lights last. Reduced motion: the line is drawn and every stop is lit.
  var line = document.querySelector('[data-route]');
  if (line) {
    var track = line.querySelector('.line-track');
    var fill = line.querySelector('.line-fill');
    var stops = [].slice.call(line.querySelectorAll('.stop'));
    var solid = stops.filter(function (s) { return !s.classList.contains('stop-spur'); });
    var spur = line.querySelector('.stop-spur');
    var marks = [];
    function measure() {
      var top = line.getBoundingClientRect().top;
      marks = stops.map(function (s) { var m = s.querySelector('.stop-mark').getBoundingClientRect(); return m.top + m.height / 2 - top; });
      var first = marks[0], last = marks[solid.length - 1];
      track.style.setProperty('--tt', first + 'px');
      track.style.setProperty('--th', Math.max(0, last - first) + 'px');
    }
    function paint() {
      measure();
      var r = line.getBoundingClientRect();
      var reach = window.innerHeight * 0.62 - r.top;     // how far down the line the reading point is
      var first = marks[0], last = marks[solid.length - 1];
      var p = Math.min(1, Math.max(0, (reach - first) / Math.max(1, last - first)));
      fill.style.setProperty('--p', p.toFixed(4));
      stops.forEach(function (s, i) { s.classList.toggle('on', reach >= marks[i] - 4); });
    }
    measure();
    if (reduce) {
      fill.style.setProperty('--p', '1');
      stops.forEach(function (s) { s.classList.add('on'); });
    } else {
      var ticking = false;
      var onScroll = function () { if (ticking) return; ticking = true; requestAnimationFrame(function () { ticking = false; paint(); }); };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', function () { measure(); paint(); });
      window.addEventListener('load', function () { measure(); paint(); });
      paint();
    }
    if (spur) spur.dataset.spur = '1';
  }
})();
