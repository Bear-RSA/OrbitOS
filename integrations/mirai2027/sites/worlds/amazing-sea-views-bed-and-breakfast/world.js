(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');
  if (!form) return;
  var room = form.querySelector('input[name="room"]');
  var guests = form.querySelector('select[name="guests"]');
  var line = form.querySelector('.ask-room');
  // "Ask about" on a room or the conference room fills that in on the date form and takes the visitor there.
  document.querySelectorAll('[data-room]').forEach(function (b) {
    b.addEventListener('click', function () {
      room.value = b.dataset.room;
      if (b.dataset.guests && guests) guests.value = b.dataset.guests;
      if (line) { line.querySelector('b').textContent = b.dataset.room; line.hidden = false; }
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { form.querySelector('input[name="arrive"]').focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
  // Leaving can't be before arriving: the second date starts the day after the first.
  var arrive = form.querySelector('input[name="arrive"]'), leave = form.querySelector('input[name="leave"]');
  var iso = function (d) { return d.toISOString().slice(0, 10); };
  arrive.min = iso(new Date());
  arrive.addEventListener('change', function () {
    if (!arrive.value) return;
    var next = new Date(arrive.value + 'T12:00:00'); next.setDate(next.getDate() + 1);
    leave.min = iso(next);
    if (!leave.value || leave.value < leave.min) leave.value = leave.min;
  });
})();
