(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Request" on any treatment picks it in the appointment form and takes the visitor there.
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
  // Treatments list: the salon photo beside the list follows the row being read (hover or keyboard focus).
  var figs = document.querySelectorAll('.preview figure');
  function show(name) { figs.forEach(function (f) { f.classList.toggle('on', f.dataset.for === name); }); }
  document.querySelectorAll('.menu li[data-show]').forEach(function (li) {
    li.addEventListener('pointerenter', function () { show(li.dataset.show); });
    li.addEventListener('focusin', function () { show(li.dataset.show); });
  });
// Salon photos open into a larger view: the photo grows out of its place in the grid (FLIP) and
  // shrinks back on close. A native <dialog> keeps focus, Escape and the backdrop accessible.
  var dlg = document.getElementById('look');
  if (dlg && dlg.showModal) {
    var fig = dlg.querySelector('figure'), cap = dlg.querySelector('figcaption'), from = null, busy = false;
    var big = function (img) {
      var c = (img.getAttribute('srcset') || '').split(',').map(function (x) { return x.trim().split(' '); });
      var src = img.parentNode.querySelector('source[type="image/avif"]');
      if (src) c = src.getAttribute('srcset').split(',').map(function (x) { return x.trim().split(' '); });
      return c.length && c[c.length - 1][0] ? c[c.length - 1][0] : (img.currentSrc || img.src);
    };
    var delta = function (a, b) {
      return 'translate(' + (a.left + a.width / 2 - b.left - b.width / 2) + 'px,' + (a.top + a.height / 2 - b.top - b.height / 2) + 'px) scale(' + (a.width / b.width) + ',' + (a.height / b.height) + ')';
    };
    var ease = 'cubic-bezier(0.32, 0.72, 0, 1)';
    document.querySelectorAll('.ph').forEach(function (b) {
      b.addEventListener('click', function () {
        if (busy) return;
        var t = b.querySelector('img'); from = b;
        var old = fig.querySelector('img'); if (old) old.remove();
        var img = document.createElement('img');
        img.alt = t.alt; img.width = t.naturalWidth || t.width; img.height = t.naturalHeight || t.height;
        img.src = t.currentSrc || t.src;
        fig.insertBefore(img, cap); cap.textContent = b.dataset.cap || t.alt;
        dlg.showModal();
        var hi = new Image(); hi.onload = function () { img.src = hi.src; }; hi.src = big(t);
        if (reduce || !img.animate) return;
        var r = img.getBoundingClientRect();
        busy = true;
        img.animate([{ transform: delta(t.getBoundingClientRect(), r), opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: ease }).onfinish = function () { busy = false; };
        cap.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 260, fill: 'backwards', easing: 'linear' });
      });
    });
    var close = function () {
      if (busy || !dlg.open) return;
      var img = fig.querySelector('img'), t = from && from.querySelector('img');
      if (reduce || !img || !t || !img.animate) { dlg.close(); return; }
      busy = true;
      var a = img.animate([{ transform: 'none' }, { transform: delta(t.getBoundingClientRect(), img.getBoundingClientRect()), opacity: 0.4 }], { duration: 380, easing: ease, fill: 'forwards' });
      dlg.classList.add('out');
      a.onfinish = function () { dlg.close(); dlg.classList.remove('out'); a.cancel(); busy = false; };
    };
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dlg.querySelector('[data-close]').addEventListener('click', close);
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    dlg.addEventListener('close', function () { if (from) from.focus({ preventScroll: true }); });
  }
})();
