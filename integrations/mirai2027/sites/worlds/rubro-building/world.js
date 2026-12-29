(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var board = document.querySelector('[data-board]');
  if (!board) return;
  var rows = [].slice.call(board.querySelectorAll('.row'));
  var phs = [].slice.call(board.querySelectorAll('.ph'));
  var cap = board.querySelector('.ph-cap');

  // The programme board: each project's bar draws to its months on site (out of 16) as the board arrives.
  rows.forEach(function (r, i) { r.style.setProperty('--i', i); });
  if (!reduce && 'IntersectionObserver' in window) {
    var r0 = board.getBoundingClientRect();
    if (r0.top > window.innerHeight * 0.85) {
      board.classList.add('is-armed');
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (!e.isIntersecting) return;
          io.disconnect();
          void board.offsetWidth;
          board.classList.add('is-drawn');
          board.classList.remove('is-armed');
        });
      }, { threshold: 0.18 });
      io.observe(board.querySelector('.sched') || board);
    }
  }

  // Picking a project shows its photo and its numbers.
  function pick(row) {
    var key = row.dataset.p;
    rows.forEach(function (r) { r.setAttribute('aria-pressed', r === row ? 'true' : 'false'); });
    phs.forEach(function (p) { p.classList.toggle('is-on', p.dataset.ph === key); });
    if (cap) {
      cap.querySelector('b').textContent = row.querySelector('.r-name').textContent;
      cap.querySelector('span').textContent = row.dataset.cap;
    }
    // on narrow screens the photo sits above the list: bring it into view if it is off screen
    // (the concept bar is sticky at the top, so keep the photo clear of it)
    var ph = board.querySelector('.ph-stack');
    if (window.innerWidth <= 1100 && ph) {
      var bar = document.querySelector('.ms-concept');
      var off = (bar ? bar.getBoundingClientRect().height : 0) + 16;
      var rr = ph.getBoundingClientRect();
      if (rr.top < off || rr.bottom > window.innerHeight) window.scrollBy({ top: rr.top - off, behavior: reduce ? 'auto' : 'smooth' });
    }
  }
  rows.forEach(function (r) { r.addEventListener('click', function () { pick(r); }); });

  // Warm the next photos once the board is near, so a pick never shows an empty frame.
  if ('IntersectionObserver' in window) {
    var warm = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) return;
      warm.disconnect();
      board.querySelectorAll('.ph img[loading="lazy"]').forEach(function (img) { img.loading = 'eager'; });
    }, { rootMargin: '600px 0px' });
    warm.observe(board);
  }
})();
