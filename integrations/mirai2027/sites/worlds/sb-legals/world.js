(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Signature: the lodgement line. A gold rule draws down the seven transfer steps as you read;
  // each step's numeral turns gold as the line reaches it. transform only; reduced motion shows it drawn.
  var steps = document.querySelector('.steps');
  if (steps) {
    var rule = steps.querySelector('.rule');
    var items = [].slice.call(steps.querySelectorAll('.step'));
    if (reduce || !rule) {
      items.forEach(function (s) { s.classList.add('is-on'); });
    } else {
      steps.classList.add('is-live');
      var ticking = false;
      var update = function () {
        ticking = false;
        var anchor = window.innerHeight * 0.62;
        var r = rule.getBoundingClientRect();
        var fill = r.height > 0 ? (anchor - r.top) / r.height : 0;
        fill = Math.max(0, Math.min(1, fill));
        rule.style.setProperty('--fill', fill.toFixed(4));
        items.forEach(function (s) {
          var n = s.querySelector('.num').getBoundingClientRect();
          s.classList.toggle('is-on', n.top + n.height / 2 <= anchor);
        });
      };
      var req = function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
      window.addEventListener('scroll', req, { passive: true });
      window.addEventListener('resize', req);
      update();
    }
  }

  // "Ask about ..." buttons choose the matter in the form and take the visitor there.
  var form = document.getElementById('enquire');
  var sel = document.getElementById('f-matter');
  document.querySelectorAll('[data-matter]').forEach(function (b) {
    b.addEventListener('click', function (e) {
      if (!form || !sel) return;
      e.preventDefault();
      var want = b.getAttribute('data-matter');
      [].forEach.call(sel.options, function (o) { if (o.text === want) sel.value = o.value || o.text; });
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { var n = form.querySelector('input[name="name"]'); if (n) n.focus({ preventScroll: true }); }, reduce ? 0 : 650);
    });
  });
})();
