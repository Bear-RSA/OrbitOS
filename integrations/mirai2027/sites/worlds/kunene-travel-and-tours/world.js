(function () {
  'use strict';
  // "Ask the price" on any tour picks that tour in the price request and takes the traveller there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="tour"]');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-ask]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.ask;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="date"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 550);
    });
  });

  // Signature: a package card opens into a detail sheet. The photo morphs into the sheet with the
  // View Transitions API where supported; elsewhere the sheet simply opens. Esc, Close and the backdrop close it.
  var dlg = document.querySelector('.pk-dlg');
  if (dlg && dlg.showModal) {
    var dPic = dlg.querySelector('.pk-dlg-pic'), from = null;
    var vt = function (fn) { if (document.startViewTransition && !reduce) document.startViewTransition(fn); else fn(); };
    var name = function (el, on) { if (el) el.style.viewTransitionName = on ? 'pk-pic' : ''; };
    document.querySelectorAll('.pk li').forEach(function (li) {
      var more = li.querySelector('.pk-more'); if (!more) return;
      more.hidden = false;
      more.addEventListener('click', function () {
        var img = li.querySelector('.pk-img'), pic = img.closest('picture') || img;
        from = li;
        dlg.querySelector('.len').innerHTML = li.querySelector('.len').innerHTML;
        dlg.querySelector('h3').textContent = li.querySelector('h3').textContent;
        dlg.querySelector('.pk-dlg-p').textContent = li.querySelector('.pk-txt > p:not(.len)').textContent;
        dlg.querySelector('.pk-dlg-ask').dataset.for = li.querySelector('[data-ask]').dataset.ask;
        name(img, true);
        vt(function () {
          name(img, false);
          dPic.innerHTML = ''; var c = pic.cloneNode(true); dPic.appendChild(c);
          var ci = c.tagName === 'IMG' ? c : c.querySelector('img'); ci.loading = 'eager'; ci.className = ''; name(ci, true);
          dlg.showModal();
        });
      });
    });
    var close = function (then) {
      if (!dlg.open) return;
      var img = from && from.querySelector('.pk-img'), ci = dPic.querySelector('img');
      vt(function () { name(ci, false); dlg.close(); name(img, true); });
      setTimeout(function () { name(img, false); if (then) then(); }, reduce ? 0 : 560);
    };
    dlg.querySelector('.pk-dlg-x').addEventListener('click', function () { close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    dlg.querySelector('.pk-dlg-ask').addEventListener('click', function () {
      var t = from && from.querySelector('[data-ask]');
      close(function () { if (t) t.click(); });
    });
  }
})();
