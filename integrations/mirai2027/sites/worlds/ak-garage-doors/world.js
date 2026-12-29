(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');
  var need = form && form.querySelector('select[name="need"]');

  // Any "quote this" link with data-pick sets the form's "What do you need?" and takes the visitor there.
  function pick(value) {
    if (!need || !value) return;
    need.value = value;
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 600);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-pick]');
    if (a) pick(a.getAttribute('data-pick'));
  });

  // Door picker: each material swaps the big photo and re-labels the quote button for that door.
  var figs = document.querySelectorAll('.pick-stage figure');
  var go = document.querySelector('.pick-go');
  var btns = document.querySelectorAll('.pk');
  btns.forEach(function (b) {
    b.addEventListener('click', function () {
      btns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      figs.forEach(function (f) { f.classList.toggle('on', f.dataset.for === b.dataset.show); });
      if (go) { go.textContent = b.dataset.go; go.setAttribute('data-pick', b.dataset.need); }
    });
  });
})();
