(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var form = document.getElementById('enquire');
  var area = form && form.querySelector('textarea[name="list"]');
  var select = form && form.querySelector('select[name="for"]');
  var depts = [].slice.call(document.querySelectorAll('.dept'));
  var count = document.querySelector('[data-count]');
  var dockN = document.querySelector('[data-dock-n]');
  var waBase = (document.querySelector('[data-wa]') || {}).href || '';
  waBase = waBase.split('?')[0];

  // the department board: hovering or focusing a row shows its photo (desktop)
  function show(li) { depts.forEach(function (d) { d.classList.toggle('is-shown', d === li); }); }
  depts.forEach(function (li) {
    li.addEventListener('mouseenter', function () { show(li); });
    li.addEventListener('focusin', function () { show(li); });
  });

  // every WhatsApp link that carries the list sends what is in the textarea
  function waText() {
    var t = area ? area.value.trim() : '';
    return t ? 'Hi Electra Hardware, here is my list:\n' + t : 'Hi Electra Hardware, I would like a quote for a list of materials.';
  }
  function syncWa() {
    document.querySelectorAll('[data-wa-list]').forEach(function (a) { a.href = waBase + '?text=' + encodeURIComponent(waText()); });
  }
  document.querySelectorAll('[data-wa-text]').forEach(function (a) { a.href = waBase + '?text=' + encodeURIComponent(a.dataset.waText); });

  function lines() { return area ? area.value.split('\n') : []; }
  function hasLine(name) { return lines().some(function (l) { return l.replace(/:.*$/, '').trim() === name; }); }
  function refresh() {
    var n = 0;
    depts.forEach(function (li) {
      var b = li.querySelector('[data-add]'); var on = hasLine(b.dataset.add);
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); li.classList.toggle('is-added', on); if (on) n++;
    });
    if (count) count.textContent = n === 0 ? 'Nothing on your list yet.' : n === 1 ? '1 department on your list.' : n + ' departments on your list.';
    if (dockN) {
      var was = dockN.textContent; dockN.hidden = n === 0; dockN.textContent = String(n);
      if (String(n) !== was && n > 0 && !reduce) { dockN.classList.remove('bump'); void dockN.offsetWidth; dockN.classList.add('bump'); }
    }
    syncWa();
  }

  // "Add to my list" writes a line for that department into the list (and takes it out again)
  depts.forEach(function (li) {
    var b = li.querySelector('[data-add]');
    b.addEventListener('click', function () {
      if (!area) return;
      var name = b.dataset.add;
      if (hasLine(name)) {
        area.value = lines().filter(function (l) { return l.replace(/:.*$/, '').trim() !== name; }).join('\n').replace(/^\n+|\n+$/g, '');
      } else {
        var v = area.value.replace(/\s+$/, '');
        area.value = (v ? v + '\n' : '') + name + ': ';
      }
      show(li); refresh();
    });
  });
  if (area) area.addEventListener('input', refresh);

  // "Ask about a trade account" sets the form up for it
  document.querySelectorAll('[data-pick]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!select || !form) return;
      e.preventDefault();
      select.value = a.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });
  refresh();
})();
