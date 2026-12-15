(function () {
  'use strict';
  // Picking a partner answers in place: it lists the work done together under the names,
  // and marks the same rows in Our work (the others dim). Picking it again clears the pick.
  var record = document.querySelector('.record');
  var out = document.querySelector('.together');
  var buttons = document.querySelectorAll('[data-partner]');
  sheets();
  if (!record || !out || !buttons.length) return;
  var rows = record.querySelectorAll('li');
  var empty = out.innerHTML;

  function clear() {
    record.classList.remove('isolate');
    rows.forEach(function (r) { r.classList.remove('match'); });
    out.innerHTML = empty;
  }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var was = b.getAttribute('aria-pressed') === 'true';
      buttons.forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
      if (was) { clear(); return; }
      b.setAttribute('aria-pressed', 'true');
      record.classList.add('isolate');
      var items = [];
      rows.forEach(function (r) {
        var hit = (' ' + r.dataset.p + ' ').indexOf(' ' + b.dataset.partner + ' ') > -1;
        r.classList.toggle('match', hit);
        if (hit) items.push('<li>' + esc(r.querySelector('h3').textContent) + '<span>: ' + esc(r.querySelector('.r-line').textContent) + '</span></li>');
      });
      out.innerHTML = '<p>Work with <b>' + esc(b.textContent) + '</b>, also marked in Our work above:</p><ul>' + items.join('') + '</ul>';
    });
  });

  // Their own session photos are wide panoramas, cropped on the page. "See the whole photo" opens the
  // full picture in a sheet that grows out of the cropped one (FLIP on the image, 460 ms drawer curve).
  function sheets() {
    var figs = document.querySelectorAll('[data-sheet]');
    if (!figs.length || !window.HTMLDialogElement) return;
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4"/></svg>';
    var d = document.createElement('dialog'); d.className = 'sheet'; d.setAttribute('aria-label', 'Photo');
    d.innerHTML = '<div class="sheet-in"><button type="button" class="sheet-x">Close</button><div class="sheet-pic"></div><p></p></div>';
    (document.getElementById('site') || document.body).appendChild(d);
    var box = d.querySelector('.sheet-pic'), cap = d.querySelector('p'), from = null;
    var fly = function (a, b, back) {
      if (reduce || !a.width) return;
      var k = [{ transform: 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + a.width / b.width + ',' + a.height / b.height + ')' }, { transform: 'none' }];
      return box.querySelector('img').animate(back ? k.reverse() : k, { duration: 460, easing: 'cubic-bezier(0.32,0.72,0,1)', fill: back ? 'forwards' : 'none' });
    };
    var close = function () {
      var img = box.querySelector('img'), a = from && from.querySelector('img').getBoundingClientRect();
      var an = a && img && fly(a, img.getBoundingClientRect(), true);
      var done = function () { d.close(); };
      if (an) an.onfinish = done; else done();
    };
    d.querySelector('.sheet-x').addEventListener('click', close);
    d.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    d.addEventListener('click', function (e) { if (e.target === d || e.target.classList.contains('sheet-in')) close(); });
    d.addEventListener('close', function () { box.innerHTML = ''; if (from) from.querySelector('.see').focus(); });
    figs.forEach(function (f) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'see k-press';
      b.innerHTML = ICON + 'See the whole photo'; f.appendChild(b);
      b.addEventListener('click', function () {
        from = f;
        var pic = f.querySelector('picture').cloneNode(true), img = pic.querySelector('img');
        img.loading = 'eager'; img.removeAttribute('style'); img.className = '';
        pic.querySelectorAll('source').forEach(function (s) { s.setAttribute('sizes', '(max-width: 700px) 320vw, 100vw'); });
        img.setAttribute('sizes', '(max-width: 700px) 320vw, 100vw');
        box.innerHTML = ''; box.appendChild(pic);
        var c = f.querySelector('figcaption'); cap.textContent = c ? c.textContent : '';
        d.setAttribute('aria-label', img.alt);
        d.showModal();
        var a = f.querySelector('img').getBoundingClientRect();
        var go = function () { box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; fly(a, img.getBoundingClientRect()); };
        if (img.complete) go(); else img.addEventListener('load', go, { once: true });
      });
    });
  }
})();
