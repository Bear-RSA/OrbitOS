(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var OUT = 'cubic-bezier(.23,1,.32,1)';

  // Signature: the staircase. Grade RR to Grade 12 rises one step at a time, once, when it reaches the screen.
  var stair = document.querySelector('.stair');
  if (stair && !reduce && 'IntersectionObserver' in window && 'animate' in Element.prototype) {
    var r = stair.getBoundingClientRect();
    if (r.top > window.innerHeight * 0.9) {
      stair.classList.add('is-wait');
      var steps = [].slice.call(stair.querySelectorAll('li'));
      var flag = document.querySelector('.stair-flag');
      var io = new IntersectionObserver(function (es) {
        if (!es.some(function (e) { return e.isIntersecting; })) return;
        io.disconnect();
        stair.classList.remove('is-wait');
        steps.forEach(function (li, i) {
          var d = i * 62;
          li.animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 760, delay: d, easing: OUT, fill: 'backwards' });
          var s = li.querySelector('span');
          if (s) s.animate([{ opacity: 0, transform: 'translate(-50%, 6px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 420, delay: d + 260, easing: OUT, fill: 'backwards' });
        });
        if (flag) flag.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: steps.length * 62 + 300, easing: OUT, fill: 'backwards' });
      }, { threshold: 0.45 });
      io.observe(stair);
    }
  }

  // "Ask an admissions question" pre-picks the reason in the tour form.
  var sel = document.getElementById('visit-sel');
  [].forEach.call(document.querySelectorAll('[data-pick]'), function (a) {
    a.addEventListener('click', function () {
      if (!sel) return;
      var v = a.getAttribute('data-pick');
      [].forEach.call(sel.options, function (o) { if (o.text === v) sel.value = o.value; });
    });
  });
})();
