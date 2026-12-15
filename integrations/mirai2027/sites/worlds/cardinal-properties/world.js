(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');
  var building = form && form.querySelector('select[name="building"]');
  var formSize = form && form.querySelector('input[name="size"]');
  var need = document.getElementById('need');

  function toForm(focusEl) {
    form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
    setTimeout(function () { (focusEl || form.querySelector('input')).focus({ preventScroll: true }); }, reduce ? 0 : 520);
  }
  // "Ask about <building>" picks that building in the enquiry form and takes the visitor there.
  document.querySelectorAll('[data-building]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!form) return;
      if (building) building.value = b.dataset.building;
      toForm(form.querySelector('input[name="name"]'));
    });
  });
  document.querySelectorAll('[data-size-focus]').forEach(function (b) {
    b.addEventListener('click', function () { if (form) toForm(formSize); });
  });

  // The size scale: the space you type moves a marker and lights the buildings that have it.
  var scale = document.querySelector('.scale');
  if (!scale) return;
  var runs = scale.querySelectorAll('.runs li');
  var fits = scale.querySelector('.fits');
  var chip = scale.querySelector('.marker span');
  var span = Math.log10(4000) - 1;
  function num(s) { return parseFloat(String(s).replace(/[\s,]/g, '').replace(/[^\d.]/g, '')); }
  function mark(v) {
    if (!v || v <= 0) {
      scale.classList.remove('marked');
      runs.forEach(function (r) { r.classList.remove('fit', 'nofit'); });
      fits.textContent = '';
      return;
    }
    scale.style.setProperty('--mf', Math.max(0, Math.min(1, (Math.log10(v) - 1) / span)));
    scale.classList.add('marked');
    var names = [];
    runs.forEach(function (r) {
      var ok = v >= +r.dataset.from && v <= +r.dataset.to;
      r.classList.toggle('fit', ok); r.classList.toggle('nofit', !ok);
      if (ok) names.push(r.querySelector('.run-name').firstChild.textContent.trim());
    });
    var n = v.toLocaleString('en-ZA');
    if (chip) chip.textContent = n + ' m²';
    fits.textContent = names.length
      ? n + ' m² is within the sizes at ' + names.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.'
      : n + ' m² is outside the sizes listed here. Call us to ask.';
  }
  // the two size fields (scale and form) stay in step
  function sync(from, to) {
    from.addEventListener('input', function () { if (to) to.value = from.value; mark(num(from.value)); });
  }
  if (need) sync(need, formSize);
  if (formSize) sync(formSize, need);

  // P8: the bars draw out once, when the scale first comes into view. Reduced motion shows them drawn.
  if (!reduce && 'IntersectionObserver' in window) {
    scale.classList.add('pre');
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        requestAnimationFrame(function () { scale.classList.add('drawn'); });
        io.disconnect();
      });
    }, { threshold: 0.35 });
    io.observe(scale.querySelector('.plot'));
  }
})();

// Signature: an interior print opens into a full view of the photo (motion-primitives morphing dialog, vanilla port).
(function () {
  'use strict';
  var dlg = document.getElementById('viewer');
  if (!dlg || typeof dlg.showModal !== 'function') return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var box = dlg.querySelector('.viewer-pic'), from = null, current = '';
  function largest(img) {
    var best = img.currentSrc || img.src, bw = 0;
    (img.getAttribute('srcset') || '').split(',').forEach(function (c) {
      var p = c.trim().split(/\s+/), w = parseInt(p[1], 10) || 0; if (w > bw) { bw = w; best = p[0]; }
    });
    return best;
  }
  function close() {
    if (reduce || !dlg.animate) { dlg.close(); return; }
    dlg.querySelector('.viewer-in').animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.98)' }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }).onfinish = function () { dlg.close(); };
  }
  document.querySelectorAll('[data-view]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var src = btn.querySelector('img'); if (!src) return;
      from = btn; current = btn.dataset.view;
      var img = new Image(); img.alt = src.alt; img.width = src.naturalWidth || 1200; img.height = src.naturalHeight || 800;
      img.src = largest(src); img.decoding = 'async';
      box.replaceChildren(img);
      dlg.querySelector('.viewer-h').textContent = current.split(',')[0];
      dlg.querySelector('.viewer-cap').textContent = src.alt;
      dlg.showModal();
      if (reduce || !img.animate) return;
      // the print grows out of its place on the page into the full view
      var a = btn.getBoundingClientRect(), z = box.getBoundingClientRect();
      var s = Math.max(a.width / z.width, a.height / z.height);
      img.animate([
        { transform: 'translate(' + (a.left + a.width / 2 - z.left - z.width / 2) + 'px,' + (a.top + a.height / 2 - z.top - z.height / 2) + 'px) scale(' + s + ')' },
        { transform: 'none' }
      ], { duration: 460, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
      dlg.querySelector('.viewer-bar').animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }], { duration: 460, easing: 'linear' });
    });
  });
  dlg.querySelector('[data-viewer-close]').addEventListener('click', close);
  dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
  dlg.addEventListener('close', function () { if (from) from.focus({ preventScroll: true }); });
  dlg.querySelector('[data-viewer-ask]').addEventListener('click', function () {
    dlg.close();
    var b = document.querySelector('.b-line[data-building="' + current + '"]'); if (b) b.click();
  });
})();
