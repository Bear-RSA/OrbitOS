(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Treatment menu tabs. Without JS every panel shows in a list; with JS one tab at a time,
  // arrow keys move between tabs, and the room photo beside the menu follows the tab.
  var tabs = [].slice.call(document.querySelectorAll('.tabs [role="tab"]'));
  var figs = document.querySelectorAll('.menu-ph figure');
  function pick(t, focus) {
    tabs.forEach(function (b) {
      var on = b === t, p = document.getElementById(b.getAttribute('aria-controls'));
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
      if (p) { p.hidden = !on; p.classList.toggle('in', on); }
    });
    figs.forEach(function (f) { f.classList.toggle('on', f.dataset.for === t.dataset.ph); });
    if (focus) t.focus();
  }
  if (tabs.length) {
    tabs.forEach(function (b, i) {
      b.addEventListener('click', function () { pick(b, false); });
      b.addEventListener('keydown', function (e) {
        var n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
        if (n === null) return;
        e.preventDefault();
        pick(tabs[(n + tabs.length) % tabs.length], true);
      });
    });
    pick(tabs[0], false);
    document.querySelectorAll('.panel').forEach(function (p) { p.classList.remove('in'); });
  }

  // Any "Request ..." button picks that treatment in the booking form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="treatment"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
})();
