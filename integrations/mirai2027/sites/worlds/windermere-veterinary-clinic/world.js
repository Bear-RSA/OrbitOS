(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- The clinic's day: consulting windows from the published hours, in Durban (SAST) time ----
  // Mon to Fri 07:30-11:00 and 15:00-17:30, Sat 08:30-12:00, Sun closed. Public holidays are not published.
  var WIN = { 0: [], 1: [[450, 660], [900, 1050]], 2: [[450, 660], [900, 1050]], 3: [[450, 660], [900, 1050]], 4: [[450, 660], [900, 1050]], 5: [[450, 660], [900, 1050]], 6: [[510, 720]] };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var START = 420, SPAN = 660; // the ribbon runs 07:00 to 18:00
  function hhmm(m) { var h = Math.floor(m / 60), n = m % 60; return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n; }
  function sast() {
    try {
      var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
      return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), min: (+o.hour) * 60 + (+o.minute) };
    } catch (e) { var d = new Date(); return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() }; }
  }
  function nextWindow(day, min) {
    for (var k = 0; k < 8; k++) {
      var d = (day + k) % 7, w = WIN[d];
      for (var i = 0; i < w.length; i++) { if (k > 0 || w[i][0] > min) return { k: k, d: d, at: w[i][0] }; }
    }
    return null;
  }
  var now = sast();
  if (now.day >= 0) {
    var on = null, today = WIN[now.day];
    for (var i = 0; i < today.length; i++) { if (now.min >= today[i][0] && now.min < today[i][1]) on = today[i]; }
    var long = '', short = '';
    if (on) {
      long = 'Consulting now, until ' + hhmm(on[1]) + '. Phone to be seen.';
      short = 'Consulting now, until ' + hhmm(on[1]);
    } else {
      var n = nextWindow(now.day, now.min);
      var when = !n ? '' : n.k === 0 ? 'today at ' + hhmm(n.at) : n.k === 1 ? 'tomorrow at ' + hhmm(n.at) : DAYS[n.d] + ' at ' + hhmm(n.at);
      var later = n && n.k === 0;
      long = later ? 'Not consulting right now. Next window ' + when + '.' : 'Consulting has finished for today. Next window ' + when + '. For an after-hours emergency, phone Westville Veterinary Hospital (another practice).';
      short = 'Next consulting window ' + when;
    }
    [].forEach.call(document.querySelectorAll('[data-now]'), function (el) { el.textContent = long; el.classList.toggle('is-on', !!on); });
    [].forEach.call(document.querySelectorAll('[data-now-short]'), function (el) { el.textContent = short; el.classList.toggle('is-on', !!on); });
    [].forEach.call(document.querySelectorAll('.rb-row[data-days]'), function (row) {
      if (row.getAttribute('data-days').split(' ').indexOf(String(now.day)) < 0) return;
      row.classList.add('is-today');
      var day = row.querySelector('.rb-day');
      if (day) day.setAttribute('aria-label', day.textContent + ', today (' + DAYS[now.day] + ')');
      var mark = row.querySelector('.rb-now');
      if (mark && now.min >= START && now.min <= START + SPAN) {
        mark.style.setProperty('--x', ((now.min - START) / SPAN * 100).toFixed(2) + '%');
        mark.classList.add('is-in');
      }
    });
  }

  // ---- Signature: the windows sweep open and the marker slides to now, once, as the ribbon arrives ----
  var rb = document.querySelector('[data-ribbon]');
  if (rb) {
    if (reduce || !('IntersectionObserver' in window)) { rb.classList.add('is-drawn'); }
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { rb.classList.add('is-drawn'); io.disconnect(); } });
      }, { rootMargin: '0px 0px -15% 0px', threshold: 0.25 });
      io.observe(rb);
    }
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
})();
