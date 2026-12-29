(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');

  // Room types: an accessible tablist. The panels share one grid cell and the unpicked ones are
  // hidden with visibility, so their lazy photos still load.
  var tabs = [].slice.call(document.querySelectorAll('.room-tabs [role="tab"]'));
  function pick(t, focus) {
    tabs.forEach(function (x) {
      var on = x === t;
      x.setAttribute('aria-selected', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
      var p = document.getElementById(x.getAttribute('aria-controls'));
      if (p) p.classList.toggle('on', on);
    });
    if (focus) t.focus();
    if (t.scrollIntoView && t.parentNode.scrollWidth > t.parentNode.clientWidth) t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = null;
      if (k === 'ArrowDown' || k === 'ArrowRight') n = tabs[(i + 1) % tabs.length];
      else if (k === 'ArrowUp' || k === 'ArrowLeft') n = tabs[(i - 1 + tabs.length) % tabs.length];
      else if (k === 'Home') n = tabs[0];
      else if (k === 'End') n = tabs[tabs.length - 1];
      if (n) { e.preventDefault(); pick(n, true); }
    });
  });

  if (!form) return;
  var radios = form.querySelectorAll('input[name="kind"]');
  var room = form.querySelector('.pane-room'), event = form.querySelector('.pane-event');
  var picked = form.querySelector('.picked'), roomField = form.querySelector('input[name="room"]');

  // Room or conference: only the shown pane's fields are enabled, so the hidden one never blocks sending.
  function mode(m) {
    radios.forEach(function (r) { r.checked = (r.value === 'Room') === (m === 'room'); });
    sync();
  }
  function sync() {
    var isRoom = form.querySelector('input[name="kind"]:checked').value === 'Room';
    room.querySelectorAll('input:not([type="hidden"]), select').forEach(function (f) { f.disabled = !isRoom; });
    event.querySelectorAll('input, select').forEach(function (f) { f.disabled = isRoom; });
  }
  radios.forEach(function (r) { r.addEventListener('change', sync); });
  sync();

  function go(first) {
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var f = form.querySelector(first); if (f) f.focus({ preventScroll: true }); }, reduce ? 0 : 560);
  }

  // "Ask about a conference" anywhere on the page opens the form on the conference side.
  document.querySelectorAll('a[data-mode="event"]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); mode('event'); go('input[name="event_date"]'); });
  });
  // "Book this room" fills in the room and opens the form on the room side.
  document.querySelectorAll('[data-room]').forEach(function (b) {
    b.addEventListener('click', function () {
      mode('room');
      roomField.value = b.dataset.room;
      picked.querySelector('strong').textContent = b.dataset.room;
      picked.hidden = false;
      go('input[name="arrive"]');
    });
  });
  // Plain "Book a room" links switch back to the room side.
  document.querySelectorAll('a[href="#enquire"]:not([data-mode])').forEach(function (a) {
    a.addEventListener('click', function () { mode('room'); });
  });
})();
