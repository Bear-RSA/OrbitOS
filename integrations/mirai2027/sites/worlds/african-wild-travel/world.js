(function () {
  'use strict';
  // "Ask for a quote" on any package picks it in the quote form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="package"]');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-quote]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.quote;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="date"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 560);
    });
  });

  // Signature: the Joburg / Cape Town switch (transition panel). Both panels stay in the page; the
  // inactive one is hidden and inert. Arrow keys move between tabs; #joburg / #cape links pick one.
  var tabs = [].slice.call(document.querySelectorAll('.tabs [role="tab"]'));
  var pick = function (t, focus) {
    tabs.forEach(function (x) {
      var on = x === t, p = document.getElementById(x.getAttribute('aria-controls'));
      x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
      p.classList.toggle('is-on', on); p.inert = !on;
    });
    if (focus) t.focus();
  };
  if (tabs.length) {
    pick(tabs[0]);
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { pick(t); });
      t.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); }
      });
    });
    var byHash = function (h) {
      var t = tabs.filter(function (x) { return '#' + x.getAttribute('aria-controls') === h; })[0];
      if (t) pick(t);
    };
    document.querySelectorAll('a[href="#joburg"], a[href="#cape"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault(); byHash(a.getAttribute('href'));
        document.querySelector('.cities').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      });
    });
    byHash(location.hash);
  }
})();
