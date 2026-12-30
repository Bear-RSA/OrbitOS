(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Each condition button fills in the appointment request and takes the patient to it.
  var form = document.getElementById('enquire');
  var reason = form && form.querySelector('select[name="reason"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!reason) return;
      reason.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var f = form.querySelector('input[name="name"]'); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 600);
    });
  });

  // Today at both branches, from the hours published on drkeith.co.za, in South African time.
  // Minutes after midnight; day 0 is Sunday (no hours published for either branch).
  var H = {
    u: { 1: [420, 720], 2: [840, 990], 3: [420, 990], 4: [840, 990], 5: [420, 720], 6: [420, 690] },
    b: { 2: [480, 690], 4: [480, 690] }
  };
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function t(m) { var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? 'pm' : 'am', h12 = h % 12 || 12; return h12 + (mm ? ':' + (mm < 10 ? '0' : '') + mm : '') + ap; }
  var day, mins;
  try {
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Johannesburg', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
    var get = function (k) { var p = parts.filter(function (x) { return x.type === k; })[0]; return p ? p.value : ''; };
    day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    mins = (+get('hour')) * 60 + (+get('minute'));
  } catch (e) { var d = new Date(); day = d.getDay(); mins = d.getHours() * 60 + d.getMinutes(); }
  if (day >= 0) {
    var row = document.querySelector('.board tr[data-day="' + day + '"]');
    if (row) row.classList.add('is-today');
    var u = H.u[day], b = H.b[day];
    var openU = u && mins >= u[0] && mins < u[1], openB = b && mins >= b[0] && mins < b[1];
    var line;
    if (openU && openB) line = 'Both branches are open now: Umhlanga until ' + t(u[1]) + ', Ballito until ' + t(b[1]) + '.';
    else if (openU) line = 'Umhlanga is open now, until ' + t(u[1]) + '.' + (b ? ' Ballito ' + (mins < b[0] ? 'opens at ' + t(b[0]) : 'has closed for today') + '.' : ' Ballito is closed today.');
    else if (openB) line = 'Ballito is open now, until ' + t(b[1]) + '.' + (u ? ' Umhlanga ' + (mins < u[0] ? 'opens at ' + t(u[0]) : 'has closed for today') + '.' : '');
    else {
      var bits = [];
      if (u && mins < u[0]) bits.push('Umhlanga opens at ' + t(u[0]));
      if (b && mins < b[0]) bits.push('Ballito opens at ' + t(b[0]));
      line = bits.length ? 'Closed right now. ' + bits.join(', ') + ' today.' : 'Both branches are closed for the rest of ' + DAYS[day] + '. WhatsApp to ask for a time.';
    }
    var now = document.querySelector('[data-now]');
    if (now) now.textContent = DAYS[day] + ': ' + line;
    var today = document.querySelector('[data-today] .today-t');
    if (today) {
      today.textContent = 'Today, ' + DAYS[day] + ': ' + (u ? 'Umhlanga ' + t(u[0]) + ' to ' + t(u[1]) : 'Umhlanga closed') + '. ' + (b ? 'Ballito ' + t(b[0]) + ' to ' + t(b[1]) : 'Ballito closed') + '.';
      if (openU || openB) today.parentNode.classList.add('is-open');
    }
  }

  // Signature: the vertebra blocks from the logo mark settle into a straight stack, one per step,
  // as the first visit scrolls past. Transform and colour only; reduced motion shows the end state.
  var sec = document.getElementById('first-visit');
  if (!sec) return;
  var blocks = [].slice.call(sec.querySelectorAll('.vb'));
  var steps = [].slice.call(sec.querySelectorAll('.steps li'));
  var list = sec.querySelector('.steps');
  function light(p) {
    for (var i = 0; i < steps.length; i++) {
      var on = p >= (i + 0.35) / steps.length;
      steps[i].classList.toggle('on', on);
      if (blocks[i]) blocks[i].classList.toggle('on', on);
    }
  }
  if (reduce) { light(1); return; }
  var ticking = false;
  function frame() {
    ticking = false;
    var r = list.getBoundingClientRect(), vh = window.innerHeight;
    var start = r.top - vh * 0.78, span = r.height + vh * 0.2;
    light(Math.min(1, Math.max(0, -start / span)));
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  frame();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
})();
