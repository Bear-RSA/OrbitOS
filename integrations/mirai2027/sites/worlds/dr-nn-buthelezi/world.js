(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');

  if (form) {
    var slots = form.querySelectorAll('input[name="time"]');
    var label = form.querySelector('.send-slot');
    var note = form.querySelector('[data-note]');
    var noteText = note ? note.textContent : '';
    var date = form.querySelector('input[name="date"]');

    // The chosen consulting time prints itself into the submit button.
    function show() {
      var c = form.querySelector('input[name="time"]:checked');
      if (c && label) label.textContent = c.value;
    }
    slots.forEach(function (s) { s.addEventListener('change', show); });

    // Picking a date picks that weekday's consulting time.
    if (date) date.addEventListener('change', function () {
      if (!date.value) return;
      var d = new Date(date.value + 'T12:00:00').getDay();
      var match = form.querySelector('input[name="time"][data-day="' + d + '"]');
      if (match) {
        match.checked = true; show();
        if (note) { note.textContent = noteText; note.classList.remove('warn'); }
      } else if (note) {
        note.textContent = 'The doctor consults from Monday to Friday. Please choose a weekday.';
        note.classList.add('warn');
      }
    });
    show();

    // Any "Request an appointment" link lands on the timetable and marks it once.
    document.querySelectorAll('a[href="#enquire"]').forEach(function (a) {
      a.addEventListener('click', function () {
        form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      });
    });
  }

  // Signature: the board's floor lamps climb G, 1, 2, 3 and stop on 4, once, after the hero has settled.
  var board = document.querySelector('.board');
  if (board && !reduce) {
    board.classList.add('armed');
    setTimeout(function () {
      board.classList.add('go');
      setTimeout(function () { board.classList.remove('armed', 'go'); }, 1600);
    }, 1100);
  }
})();

// Signature (morphing dialog): a practice photo opens into a larger sheet, growing out of its own frame
// and shrinking back into it on close. The photos are the practice's own, so patients can look closer.
(function () {
  'use strict';
  var figs = document.querySelectorAll('figure[data-zoom]');
  if (!figs.length || typeof HTMLDialogElement !== 'function') return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
  var dlg, big, cap, from = null, busy = false;
  function make() {
  dlg = document.createElement('dialog');
  dlg.className = 'sheet';
  dlg.innerHTML = '<figure class="sheet-fig"><img alt="" decoding="async"><figcaption></figcaption></figure>' +
    '<button class="sheet-x" type="button" aria-label="Close the photo"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13"/></svg></button>';
  document.getElementById('site').appendChild(dlg);
  big = dlg.querySelector('img'); cap = dlg.querySelector('figcaption');
  dlg.querySelector('.sheet-x').addEventListener('click', close);
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
  dlg.addEventListener('close', function () { var z = from && from.querySelector('.zoom'); if (z) z.focus(); });
  }

  function flip(thumb, dir) {
    var a = thumb.getBoundingClientRect(), b = big.getBoundingClientRect();
    if (reduce || !b.width || !big.animate) return null;
    var t = 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + (a.width / b.width) + ',' + (a.height / b.height) + ')';
    var k = [{ transform: t, borderRadius: '0px' }, { transform: 'none' }];
    if (dir < 0) k.reverse();
    return big.animate(k, { duration: dir > 0 ? 380 : 280, easing: EASE });
  }
  function open(fig) {
    var img = fig.querySelector('img'); if (!img || busy) return;
    if (!dlg) make();
    from = fig;
    big.src = img.currentSrc || img.src;
    if (img.srcset) { big.srcset = img.srcset; big.sizes = 'min(92vw, 1080px)'; }
    big.alt = img.alt;
    var fc = fig.querySelector('figcaption'); cap.textContent = fc ? fc.textContent : '';
    var r = img.naturalWidth && img.naturalHeight ? img.naturalHeight / img.naturalWidth : 0.75;
    var w = Math.min(window.innerWidth * 0.92, 1080), h = w * r, mh = window.innerHeight * 0.8;
    if (h > mh) { h = mh; w = h / r; }
    big.style.width = Math.round(w) + 'px'; big.style.height = Math.round(h) + 'px';
    dlg.showModal();
    flip(img, 1);
  }
  function close() {
    if (!dlg || !dlg.open || busy) return;
    var img = from && from.querySelector('img');
    var anim = img && flip(img, -1);
    if (!anim) { dlg.close(); return; }
    busy = true; dlg.classList.add('closing');
    anim.onfinish = function () { busy = false; dlg.classList.remove('closing'); dlg.close(); };
  }
  figs.forEach(function (fig) {
    var img = fig.querySelector('img'); if (!img) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'zoom';
    b.setAttribute('aria-label', 'Open a larger photo: ' + img.alt);
    b.setAttribute('aria-haspopup', 'dialog');
    b.addEventListener('click', function () { open(fig); });
    fig.appendChild(b);
  });
})();
