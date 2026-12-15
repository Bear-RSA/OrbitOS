(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Topic buttons (venues, Good Friday) pick that topic in the message form and take the visitor there.
  var form = document.getElementById('enquire');
  var topic = form && form.querySelector('select[name="topic"]');
  document.querySelectorAll('[data-topic]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!topic) return;
      topic.value = b.dataset.topic;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || topic).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
})();
