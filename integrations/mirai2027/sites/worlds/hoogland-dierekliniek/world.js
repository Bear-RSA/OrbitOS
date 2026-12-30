(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Spreekure: open or closed now, from the published hours, in Centurion (SAST) time ----
  // Mon to Fri 08:00-17:00, Sat 08:00-12:00, Sun closed. Closed on public holidays (not detectable here).
  var HRS = { 0: null, 1: [480, 1020], 2: [480, 1020], 3: [480, 1020], 4: [480, 1020], 5: [480, 1020], 6: [480, 720] };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function hhmm(m) { var h = Math.floor(m / 60), n = m % 60; return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n; }
  function sast() {
    try {
      var p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      var o = {}; p.forEach(function (x) { o[x.type] = x.value; });
      return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday), min: (+o.hour) * 60 + (+o.minute) };
    } catch (e) { var d = new Date(); return { day: d.getDay(), min: d.getHours() * 60 + d.getMinutes() }; }
  }
  function next(day, min) {
    for (var k = 0; k < 8; k++) {
      var d = (day + k) % 7, w = HRS[d];
      if (w && (k > 0 || w[0] > min)) return { k: k, d: d, at: w[0] };
    }
    return null;
  }
  var now = sast();
  if (now.day >= 0) {
    var w = HRS[now.day], open = !!(w && now.min >= w[0] && now.min < w[1]);
    var long, short;
    if (open) {
      long = 'Open now, until ' + hhmm(w[1]) + ' (closed on public holidays)';
      short = 'Open now, until ' + hhmm(w[1]);
    } else {
      var n = next(now.day, now.min);
      var when = !n ? '' : n.k === 0 ? 'today at ' + hhmm(n.at) : n.k === 1 ? 'tomorrow at ' + hhmm(n.at) : DAYS[n.d] + ' at ' + hhmm(n.at);
      long = 'Closed now. Opens ' + when + '. Emergencies: Valley Farm, below.';
      short = 'Closed now. Opens ' + when;
    }
    [].forEach.call(document.querySelectorAll('[data-now]'), function (el) { el.textContent = long; el.classList.toggle('is-open', open); });
    [].forEach.call(document.querySelectorAll('[data-now-short]'), function (el) { el.textContent = short; el.classList.toggle('is-open', open); });
    [].forEach.call(document.querySelectorAll('.hrs-list li[data-days]'), function (li) {
      if (li.getAttribute('data-days').split(' ').indexOf(String(now.day)) >= 0) li.classList.add('is-today');
    });
  }

  // ---- Signature: the signboard pair. The red rule draws under the Afrikaans word, then the English
  //      line slides out from beneath it. Only headings below the fold are held back; once only. ----
  var signs = [].slice.call(document.querySelectorAll('.sign[data-reveal]'));
  if (!reduce && 'IntersectionObserver' in window && signs.length) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 });
    var vh = window.innerHeight || 800;
    signs.forEach(function (s) {
      if (s.getBoundingClientRect().top < vh * 0.9) return;
      s.classList.add('is-armed');
      io.observe(s);
    });
    // never leave a sign held back (e.g. a jump to #visit or the end of the page)
    window.addEventListener('load', function () {
      setTimeout(function () { signs.forEach(function (s) { if (s.getBoundingClientRect().bottom < (window.innerHeight || 800)) s.classList.add('is-in'); }); }, 1200);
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
})();
