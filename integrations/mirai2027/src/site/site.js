// MiraiStack concept rebuild: tabs, one entrance sequence, review interactions.
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- one orchestrated entrance -------------------------------------
  requestAnimationFrame(function () { requestAnimationFrame(function () { root.classList.add('ready'); }); });

  // --- tabs: New website / Website review (hash routed, shareable) -----
  var site = document.getElementById('site');
  var review = document.getElementById('review');
  var tabBtns = document.querySelectorAll('[data-tab]');
  function show(tab, focus) {
    var isReview = tab === 'review';
    site.hidden = isReview; review.hidden = !isReview;
    tabBtns.forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    if (focus) (isReview ? review : site).focus({ preventScroll: true });
  }
  tabBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      history.replaceState(null, '', b.dataset.tab === 'review' ? '#review' : location.pathname);
      show(b.dataset.tab, true); window.scrollTo(0, 0);
    });
  });
  show(location.hash === '#review' ? 'review' : 'site', false);
  window.addEventListener('hashchange', function () { if (location.hash === '#review') show('review', false); });

  // --- mobile action dock appears once the hero has scrolled away -------
  var dock = document.querySelector('.dock');
  var hero = document.querySelector('[data-hero], .hero');
  if (dock && hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { dock.classList.toggle('show', !e[0].isIntersecting); }, { threshold: 0 }).observe(hero);
  } else if (dock) dock.classList.add('show');

  // --- preview forms: never send anything --------------------------------
  document.querySelectorAll('form[data-preview]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = f.querySelector('.form-msg');
      if (msg) { msg.hidden = false; msg.focus && msg.focus(); }
    });
  });

  // --- map loads only when asked (keeps the page light) ----------------
  document.querySelectorAll('[data-map]').forEach(function (b) {
    b.addEventListener('click', function () {
      var f = document.createElement('iframe');
      f.src = 'https://www.google.com/maps?q=' + encodeURIComponent(b.dataset.map) + '&output=embed';
      f.title = 'Map'; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
      b.parentNode.replaceChild(f, b);
    });
  });

  // --- review: pain point accordion --------------------------------------
  var issues = document.querySelectorAll('.ms-issue');
  issues.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') === 'true';
      issues.forEach(function (o) {
        o.setAttribute('aria-expanded', 'false');
        document.getElementById(o.getAttribute('aria-controls')).classList.remove('ms-open');
      });
      if (!open) {
        btn.setAttribute('aria-expanded', 'true');
        document.getElementById(btn.getAttribute('aria-controls')).classList.add('ms-open');
      }
    });
  });

  // --- review: "show me the fix" jumps to the change on the new site ----
  document.querySelectorAll('[data-goto]').forEach(function (b) {
    b.addEventListener('click', function () {
      history.replaceState(null, '', location.pathname);
      show('site', false);
      var t = document.querySelector('[data-fix~="' + b.dataset.goto + '"]');
      if (!t) return;
      var y = t.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
      t.classList.remove('fix-flash'); void t.offsetWidth; t.classList.add('fix-flash');
    });
  });

  // --- review: before / after slider (pointer + keyboard) ---------------
  document.querySelectorAll('.ms-compare').forEach(function (c) {
    var handle = c.querySelector('.ms-handle button');
    function set(p) { p = Math.max(0, Math.min(100, p)); c.style.setProperty('--split', p + '%'); handle.setAttribute('aria-valuenow', Math.round(p)); }
    function fromEvent(e) { var r = c.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); }
    var drag = false;
    c.addEventListener('pointerdown', function (e) { drag = true; c.setPointerCapture(e.pointerId); fromEvent(e); });
    c.addEventListener('pointermove', function (e) { if (drag) fromEvent(e); });
    c.addEventListener('pointerup', function () { drag = false; });
    handle.addEventListener('keydown', function (e) {
      var v = parseFloat(getComputedStyle(c).getPropertyValue('--split')) || 50;
      if (e.key === 'ArrowLeft') { set(v - 5); e.preventDefault(); }
      if (e.key === 'ArrowRight') { set(v + 5); e.preventDefault(); }
    });
    // A single demonstration sweep the first time the slider scrolls into view.
    if (!reduce && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return; io.disconnect();
        var t0 = null;
        function step(ts) { t0 = t0 || ts; var k = Math.min(1, (ts - t0) / 1400); set(50 + Math.sin(k * Math.PI * 2) * 28 * (1 - k)); if (k < 1) requestAnimationFrame(step); }
        requestAnimationFrame(step);
      }, { threshold: .6 });
      io.observe(c);
    }
  });
})();
