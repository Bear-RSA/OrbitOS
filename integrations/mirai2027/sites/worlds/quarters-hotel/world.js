(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Signature: the veranda-lace frieze under each heading lays itself once, as the heading arrives.
  var laces = [].slice.call(document.querySelectorAll('.lace'));
  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px' });
    laces.forEach(function (l) { io.observe(l); });
  } else {
    laces.forEach(function (l) { l.classList.add('is-in'); });
  }

  // "Request a superior room" fills the room in the request form and takes the guest to it.
  var form = document.getElementById('enquire');
  var field = form && form.querySelector('input[name="room"]');
  var out = form && form.querySelector('[data-room-out]');
  document.querySelectorAll('[data-room]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      field.value = b.dataset.room;
      out.textContent = b.dataset.room.toLowerCase();
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });
})();
