(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Live status from the real hours, in Durban time: every day from 05:30; Saturdays until 19:00, other days until 17:00.
  // (Public holidays also run to 19:00; the page cannot know them, so it shows the weekday hours.)
  var CLOSE = { 0: 17, 1: 17, 2: 17, 3: 17, 4: 17, 5: 17, 6: 19 };
  var day = -1, mins = null;
  try {
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; };
    day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    mins = (+get('hour')) * 60 + (+get('minute'));
  } catch (e) { /* keep the static line */ }

  var status = document.querySelector('.status');
  if (status && day >= 0 && mins !== null) {
    var open = 5 * 60 + 30, close = CLOSE[day] * 60, line = status.querySelector('.open-now');
    if (mins >= open && mins < close) { status.dataset.open = 'yes'; line.textContent = 'Open now, until ' + CLOSE[day] + ':00 today'; }
    else { status.dataset.open = 'no'; line.textContent = mins < open ? 'Opens today at 05:30' : 'Closed now, open tomorrow from 05:30'; }
    document.querySelectorAll('.hours tr[data-days]').forEach(function (tr) {
      if (tr.dataset.days.split(',').indexOf(String(day)) > -1) { tr.classList.add('is-today'); tr.setAttribute('aria-current', 'date'); }
    });
  }

  // "Ask about pop-up catering" and "Catering" bring the form into view, mark it once, and put the cursor in the first field.
  var form = document.getElementById('enquire');
  if (form) {
    document.querySelectorAll('a[href="#enquire"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
        setTimeout(function () { var f = form.querySelector('input'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 600);
        if (history.replaceState) history.replaceState(null, '', '#enquire');
      });
    });
  }
})();
