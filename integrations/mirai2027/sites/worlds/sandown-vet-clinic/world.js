(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  var OUT = 'cubic-bezier(.23,1,.32,1)';

  // ---- Signature: the logo mark assembles from its squares, then the photo squares swap pets ----
  var mosaic = document.querySelector('[data-mosaic]');
  var shown = function (el) { var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  if (mosaic && !reduce && 'animate' in Element.prototype) {
    var order = ['.t-a', '.t-b', '.t-g', '.t-c', '.t-h', '.t-d', '.t-f'];
    var i = 0;
    order.forEach(function (sel) {
      var el = mosaic.querySelector(sel); if (!el || !shown(el)) return;
      el.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }],
        { duration: 800, easing: OUT, delay: 80 + i * 90, fill: 'backwards' });
      i++;
    });
    var paw = mosaic.querySelector('.t-paw');
    if (paw) {
      paw.animate([{ opacity: 0, transform: 'scale(.55) rotate(-10deg)' }, { opacity: 1, transform: 'none' }],
        { duration: 760, easing: OUT, delay: 160 + i * 90, fill: 'backwards' });
      var svg = paw.querySelector('svg');
      if (svg) svg.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }],
        { duration: 600, easing: OUT, delay: 420 + i * 90, fill: 'backwards' });
    }
  }

  // Each photo square swaps to a second pet and back, one square at a time: two passes, then it rests.
  if (mosaic && !reduce && !saveData) {
    var tiles = [].slice.call(mosaic.querySelectorAll('[data-swap]')).filter(shown);
    var btn = mosaic.querySelector('.mz-toggle');
    var steps = tiles.length * 4, step = 0, timer = null, paused = false, visible = true;
    var ready = function (t) { var a = t.querySelector('img.alt'); return a && a.complete && a.naturalWidth > 0; };
    var tick = function () {
      if (paused || !visible) return;
      if (step >= steps) { stop(); return; }
      var t = tiles[step % tiles.length];
      if (ready(t) || t.classList.contains('is-alt')) t.classList.toggle('is-alt');
      step++;
    };
    var stop = function () {
      clearInterval(timer); timer = null;
      tiles.forEach(function (t) { t.classList.remove('is-alt'); });
      if (btn) btn.hidden = true;
    };
    if (tiles.length) {
      if (btn) {
        btn.hidden = false;
        btn.addEventListener('click', function () {
          paused = !paused;
          btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
          btn.setAttribute('aria-label', paused ? 'Play the photos' : 'Pause the photos');
        });
      }
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }, { threshold: 0.2 }).observe(mosaic);
      }
      setTimeout(function () { timer = setInterval(tick, 2300); }, 2600);
    }
  }

  // ---- Today's line in the hours table (Johannesburg time) ----
  try {
    var wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Johannesburg', weekday: 'short' }).format(new Date());
    var day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd);
    document.querySelectorAll('.hrs li[data-days]').forEach(function (li) {
      if (li.dataset.days.split(',').indexOf(String(day)) > -1) li.classList.add('is-today');
    });
  } catch (e) { /* no highlight is fine */ }

  // ---- "Book a groom" fills in the request form ----
  var form = document.getElementById('enquire');
  var reason = form && form.querySelector('select[name="reason"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!reason) return;
      reason.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });
})();
