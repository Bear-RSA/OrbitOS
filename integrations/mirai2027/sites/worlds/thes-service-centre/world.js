(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Book this": ticks the job on the card, picks it in the booking form and takes the owner there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="job"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.pick;
      document.querySelectorAll('.job.is-picked').forEach(function (j) { j.classList.remove('is-picked'); });
      var job = b.closest('.job'); if (job) job.classList.add('is-picked');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // Signature: the job rail draws down as you scroll and ticks each stage as the line reaches it.
  // Progress only ever grows (nothing re-hides). Reduced motion: drawn and ticked from the start.
  var rail = document.querySelector('.rail');
  if (rail) {
    var fill = rail.querySelector('.rail-fill'), line = rail.querySelector('.rail-line');
    var stages = [].slice.call(rail.querySelectorAll('.stage'));
    var done = function () { rail.style.setProperty('--p', 1); stages.forEach(function (s) { s.classList.add('is-done'); }); };
    if (reduce || !fill) { done(); }
    else {
      var max = 0, ticking = false;
      var update = function () {
        ticking = false;
        var r = line.getBoundingClientRect(), vh = window.innerHeight;
        var p = Math.min(1, Math.max(0, (vh * 0.62 - r.top) / r.height));
        if (p > max) {
          max = p; rail.style.setProperty('--p', max.toFixed(4));
          var reach = r.top + r.height * max;
          stages.forEach(function (s) {
            var m = s.querySelector('.mk').getBoundingClientRect();
            if (m.top + m.height / 2 <= reach + 2) s.classList.add('is-done');
          });
        }
        if (max >= 1) { window.removeEventListener('scroll', onScroll); done(); }
      };
      var onScroll = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
      addEventListener('beforeprint', done);
      update();
    }
  }

  // Today's hours, worked out from the published times.
  var day = new Date().getDay();
  document.querySelectorAll('[data-hours] [data-day]').forEach(function (row) {
    if (row.dataset.day.split(' ').indexOf(String(day)) > -1) row.classList.add('is-today');
  });
  document.querySelectorAll('[data-year]').forEach(function (y) { y.textContent = new Date().getFullYear(); });
})();
