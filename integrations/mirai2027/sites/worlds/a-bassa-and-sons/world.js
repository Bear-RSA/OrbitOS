(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask about this" on a range writes it into the enquiry and takes the buyer to the form.
  var form = document.getElementById('enquire');
  var need = form && form.querySelector('textarea[name="need"]');
  document.querySelectorAll('[data-ask]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!need) return;
      var line = 'I am looking for ' + b.dataset.ask.toLowerCase() + ': ';
      need.value = line + need.value.replace(/^I am looking for [^:]*: /, '');
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { need.focus({ preventScroll: true }); need.setSelectionRange(need.value.length, need.value.length); }, reduce ? 0 : 520);
    });
  });

  // Signature: the aisle bars fill to each range's real product count, once, when the list comes into view.
  var aisles = document.querySelector('.aisles');
  if (aisles) {
    if (reduce || !('IntersectionObserver' in window)) { aisles.classList.add('is-in'); }
    else {
      aisles.classList.add('will-fill');
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { aisles.classList.add('is-in'); io.disconnect(); } });
      }, { threshold: 0.2 });
      io.observe(aisles);
    }
  }
})();

// Signature interaction: a loupe over the shop's catalogue photos (desktop pointers only).
(function () {
  'use strict';
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var Z = 2.4;
  document.querySelectorAll('[data-lens] figure').forEach(function (fig) {
    var img = fig.querySelector('img'); if (!img) return;
    var lens = document.createElement('span'); lens.className = 'lens'; lens.setAttribute('aria-hidden', 'true');
    fig.appendChild(lens);
    var big = '', box = null;
    function largest() {
      var best = img.currentSrc || img.src, bw = 0;
      (img.getAttribute('srcset') || '').split(',').forEach(function (c) {
        var p = c.trim().split(/\s+/), w = parseInt(p[1], 10) || 0;
        if (w > bw) { bw = w; best = p[0]; }
      });
      return best;
    }
    function measure() {
      // the photo is object-fit: contain inside a padded box: find the drawn picture's rectangle
      var r = img.getBoundingClientRect(), f = fig.getBoundingClientRect(), cs = getComputedStyle(img);
      var pl = parseFloat(cs.paddingLeft), pt = parseFloat(cs.paddingTop);
      var cw = r.width - pl - parseFloat(cs.paddingRight), ch = r.height - pt - parseFloat(cs.paddingBottom);
      var s = Math.min(cw / img.naturalWidth, ch / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
      box = { x: r.left - f.left + pl + (cw - w) / 2, y: r.top - f.top + pt + (ch - h) / 2, w: w, h: h };
      lens.style.backgroundSize = (w * Z) + 'px ' + (h * Z) + 'px';
    }
    fig.addEventListener('pointerenter', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (!big) { big = largest(); lens.style.backgroundImage = 'url("' + big + '")'; }
      measure(); move(e); lens.classList.add('on');
      requestAnimationFrame(function () { lens.classList.add('track'); });
    });
    function move(e) {
      if (!box) return;
      var f = fig.getBoundingClientRect(), x = e.clientX - f.left, y = e.clientY - f.top;
      lens.style.setProperty('--x', x + 'px'); lens.style.setProperty('--y', y + 'px');
      var u = (x - box.x) * Z - 100, v = (y - box.y) * Z - 100;
      lens.style.backgroundPosition = (-u) + 'px ' + (-v) + 'px';
    }
    fig.addEventListener('pointermove', move);
    fig.addEventListener('pointerleave', function () { lens.classList.remove('on', 'track'); });
  });
})();
