(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // "Book" on any cruise picks that cruise in the booking form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="cruise"]');
  document.querySelectorAll('[data-book]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.book;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="date"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
  // Cruises list: the boat photo beside the list follows the row being read (hover or keyboard focus).
  var figs = document.querySelectorAll('.preview figure');
  function show(name) { figs.forEach(function (f) { f.classList.toggle('on', f.dataset.for === name); }); }
  document.querySelectorAll('.fares li[data-show]').forEach(function (li) {
    li.addEventListener('pointerenter', function () { show(li.dataset.show); });
    li.addEventListener('focusin', function () { show(li.dataset.show); });
  });
  // Mark the current month on the season calendar.
  var now = document.querySelector('.cal-months [data-m="' + new Date().getMonth() + '"]');
  if (now) { now.classList.add('now'); now.setAttribute('aria-current', 'date'); now.title = 'This month'; }
  // Whale photos open into a full-size sheet that grows out of the photo you tapped (FLIP), and shrinks back on close.
  var sheet = document.querySelector('.sheet');
  if (sheet && sheet.showModal) {
    var frame = sheet.querySelector('.sheet-frame'), cap = sheet.querySelector('.sheet-cap'), from = null;
    var ease = 'cubic-bezier(0.32, 0.72, 0, 1)';
    var morph = function (img, back) {
      var a = from.getBoundingClientRect(), b = img.getBoundingClientRect();
      if (!b.width || !a.width || reduce) return sheet.animate([{ opacity: back ? 1 : 0 }, { opacity: back ? 0 : 1 }], { duration: 200, easing: 'linear' });
      var t = 'translate(' + (a.left - b.left) + 'px,' + (a.top - b.top) + 'px) scale(' + a.width / b.width + ',' + a.height / b.height + ')';
      var k = [{ transform: t, opacity: .4 }, { transform: 'none', opacity: 1 }];
      return sheet.animate(back ? k.reverse() : k, { duration: back ? 320 : 460, easing: ease });
    };
    document.querySelectorAll('[data-sheet]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        from = btn;
        var src = btn.querySelector('img');
        var img = new Image(); img.src = src.currentSrc || src.src; img.alt = src.alt; img.width = src.width; img.height = src.height;
        img.sizes = '100vw'; img.srcset = src.srcset;
        frame.replaceChildren(img); cap.textContent = btn.parentNode.querySelector('figcaption').textContent;
        sheet.showModal(); morph(sheet);
      });
    });
    var shut = function () { var an = morph(sheet, true); an.onfinish = function () { sheet.close(); }; };
    sheet.querySelector('.sheet-x').addEventListener('click', shut);
    sheet.addEventListener('cancel', function (e) { e.preventDefault(); shut(); });
    sheet.addEventListener('click', function (e) { if (e.target === sheet) shut(); });
    sheet.addEventListener('close', function () { if (from) from.focus(); });
  }
})();
