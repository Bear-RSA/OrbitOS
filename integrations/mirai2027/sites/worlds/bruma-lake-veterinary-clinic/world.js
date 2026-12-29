(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Open now: worked out from the published hours, in Johannesburg time ----
  // Mon to Fri 09:00-12:00 and 15:00-18:00, Sat 09:00-12:00, Sun 10:00-12:00 (public holidays 11:00-12:00 are not known to the page)
  var HOURS = { 0: [[600, 720]], 1: [[540, 720], [900, 1080]], 2: [[540, 720], [900, 1080]], 3: [[540, 720], [900, 1080]], 4: [[540, 720], [900, 1080]], 5: [[540, 720], [900, 1080]], 6: [[540, 720]] };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function hhmm(m) { var h = Math.floor(m / 60), n = m % 60; return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n; }
  function sast() {
    try {
      var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
      return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), min: (+o.hour) * 60 + (+o.minute) };
    } catch (e) { var d = new Date(); return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() }; }
  }
  var now = sast(), label = '', open = false;
  if (now.day >= 0) {
    var today = HOURS[now.day];
    for (var i = 0; i < today.length; i++) {
      if (now.min >= today[i][0] && now.min < today[i][1]) { open = true; label = 'Open now, until ' + hhmm(today[i][1]); break; }
      if (now.min < today[i][0]) { label = 'Closed now, opens at ' + hhmm(today[i][0]); break; }
    }
    if (!label) { var nd = (now.day + 1) % 7; label = 'Closed now, opens ' + (nd === 0 ? 'Sunday' : 'tomorrow') + ' at ' + hhmm(HOURS[nd][0][0]); }
    [].forEach.call(document.querySelectorAll('[data-open]'), function (el) { el.textContent = label; el.classList.toggle('is-open', open); });
    [].forEach.call(document.querySelectorAll('.hours tr[data-days]'), function (tr) {
      if (tr.getAttribute('data-days').split(' ').indexOf(String(now.day)) > -1) { tr.classList.add('is-today'); tr.querySelector('th').setAttribute('aria-label', tr.querySelector('th').textContent + ', today (' + DAYS[now.day] + ')'); }
    });
  }

  // ---- "Ask about this": fill the reason and go to the form ----
  var reason = document.getElementById('reason');
  [].forEach.call(document.querySelectorAll('[data-pick]'), function (b) {
    b.addEventListener('click', function () {
      if (reason) reason.value = b.getAttribute('data-pick');
      var f = document.getElementById('enquire');
      if (!f) return;
      f.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      var first = f.querySelector('input');
      if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // ---- Signature: the Round Window opens once as it comes into view ----
  var win = document.querySelector('[data-win]');
  if (win) {
    if (reduce || !('IntersectionObserver' in window)) { win.classList.add('is-open'); }
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { win.classList.add('is-open'); io.disconnect(); } });
      }, { rootMargin: '0px 0px -18% 0px', threshold: 0.2 });
      io.observe(win);
    }
  }

  var y = document.querySelector('[data-year]');
  if (y) y.textContent = String(new Date().getFullYear());
})();
