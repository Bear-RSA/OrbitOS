/* Davenport Dental: the awning unrolls (signature), and the treatments list is a brochure on
   computers and an accordion on phones. */
(function () {
  var site = document.getElementById('site');
  if (!site) return;

  // 1. Awnings: unroll once from the top edge. The hero's on load, the house photo's when it scrolls in.
  var aw = [].slice.call(site.querySelectorAll('.awning[data-reveal]'));
  var show = function (el) { el.classList.add('is-in'); };
  if (!('IntersectionObserver' in window)) { aw.forEach(show); }
  else {
    // observe the awning's parent: the awning itself starts at scaleY(0), so it never intersects
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting || !e.target.__aw) return;
        var el = e.target.__aw;
        setTimeout(function () { show(el); }, el.classList.contains('awning-hero') ? 350 : 120);
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    aw.forEach(function (el) { el.parentElement.__aw = el; io.observe(el.parentElement); });
    // page end: never leave one rolled up
    addEventListener('scroll', function end() {
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) { aw.forEach(show); removeEventListener('scroll', end); }
    }, { passive: true });
  }

  // 2. Treatments: all open on computers (summary inert), accordion on phones (first open).
  var mq = matchMedia('(max-width: 640px)');
  var items = [].slice.call(site.querySelectorAll('.tr'));
  function setMode() {
    items.forEach(function (d, i) {
      var s = d.querySelector('summary');
      if (mq.matches) { d.open = i === 0; s.removeAttribute('tabindex'); }
      else { d.open = true; s.setAttribute('tabindex', '-1'); }
    });
  }
  items.forEach(function (d) {
    d.querySelector('summary').addEventListener('click', function (e) { if (!mq.matches) e.preventDefault(); });
  });
  setMode();
  if (mq.addEventListener) mq.addEventListener('change', setMode);
})();
