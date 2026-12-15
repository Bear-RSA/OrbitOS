(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Ask about ..." on a machine, and any part on the parts counter, picks that topic in the
  // enquiry form, starts the message for the visitor and takes them there.
  var form = document.getElementById('enquire');
  if (!form) return;
  var topic = form.querySelector('select[name="topic"]');
  var need = form.querySelector('textarea[name="need"]');
  function go(t, start) {
    if (topic) topic.value = t;
    if (need && start && (!need.value || need.dataset.auto === need.value)) { need.value = start; need.dataset.auto = start; }
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () {
      if (!need) return;
      need.focus({ preventScroll: true });
      var end = need.value.length; need.setSelectionRange(end, end);
    }, reduce ? 0 : 520);
  }
  document.querySelectorAll('[data-ask]').forEach(function (b) {
    b.addEventListener('click', function () { go(b.dataset.ask, b.dataset.need || ''); });
  });
  document.querySelectorAll('[data-part]').forEach(function (b) {
    b.addEventListener('click', function () { go('A spare part', b.dataset.part + '. Machine make and model: '); });
  });
})();
