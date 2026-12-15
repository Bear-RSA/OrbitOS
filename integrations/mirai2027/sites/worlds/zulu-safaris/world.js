(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "How many of you?" reprices every tour row from that tour's own price table.
  var pax = 2, MAX = 11;
  var out = document.getElementById('pax');
  var words = document.querySelector('[data-pax-words]');
  var steps = document.querySelectorAll('[data-step]');
  var prices = document.querySelectorAll('.price[data-prices]');
  function rand(n) { return 'R' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function people(n) { return n >= MAX ? '11 or more people' : n === 1 ? '1 person' : n + ' people'; }
  function render(animate) {
    if (out) out.textContent = pax >= MAX ? '11+' : String(pax);
    if (words) words.textContent = people(pax);
    steps.forEach(function (b) { b.disabled = (b.dataset.step === '-1' && pax <= 1) || (b.dataset.step === '1' && pax >= MAX); });
    prices.forEach(function (p) {
      var v = p.dataset.prices.split(',')[pax - 1];
      var b = p.querySelector('b'), s = p.querySelector('span');
      if (v === 'q') { b.textContent = 'Ask us'; s.textContent = 'for a quote for 11 or more'; }
      else { b.textContent = rand(+v); s.textContent = 'per person for ' + people(pax); }
      if (animate && !reduce) { p.classList.remove('bump'); void p.offsetWidth; p.classList.add('bump'); }
    });
  }
  steps.forEach(function (b) {
    b.addEventListener('click', function () {
      pax = Math.min(MAX, Math.max(1, pax + (+b.dataset.step)));
      render(true);
    });
  });
  render(false);

  // Any "Book" button picks that tour in the booking form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="tour"]');
  document.querySelectorAll('[data-book]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.book;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () {
        var next = select.value ? form.querySelector('input[name="date"]') : select;
        (next || select).focus({ preventScroll: true });
      }, reduce ? 0 : 560);
    });
  });
  // Tour plates: tapping a tour's photo opens it into a sheet with that tour's times, price and Book button,
  // growing out of the photo (FLIP); closing shrinks it back. Prices follow the travellers stepper.
  var rows = {};
  document.querySelectorAll('.rows .r').forEach(function (r) { var c = r.querySelector('.r-code'); if (c) rows[c.textContent.replace('Tour', '').trim()] = r; });
  var sheet = document.createElement('dialog');
  sheet.className = 'tsheet';
  sheet.innerHTML = '<div class="ts-pic"></div><div class="ts-body"><p class="ts-code"></p><h3 class="ts-name"></h3><div class="ts-text"></div><p class="ts-when"></p><p class="ts-price"></p><div class="ts-acts"><button type="button" class="b b-red k-press ts-book">Book this tour</button><button type="button" class="b b-line k-press ts-x">Close</button></div></div>';
  if (sheet.showModal) (document.getElementById('site') || document.body).appendChild(sheet);
  var from = null, row = null, ease = 'cubic-bezier(0.32, 0.72, 0, 1)';
  function morph(back) {
    var a = from.getBoundingClientRect(), b = sheet.getBoundingClientRect();
    if (reduce || !a.width || !b.width) return sheet.animate([{ opacity: back ? 1 : 0 }, { opacity: back ? 0 : 1 }], { duration: 200 });
    var t = 'translate(' + (a.left + a.width / 2 - b.left - b.width / 2) + 'px,' + (a.top + a.height / 2 - b.top - b.height / 2) + 'px) scale(' + a.width / b.width + ',' + a.height / b.height + ')';
    var k = [{ transform: t, opacity: .3, borderRadius: '3px' }, { transform: 'none', opacity: 1 }];
    return sheet.animate(back ? k.reverse() : k, { duration: back ? 300 : 460, easing: ease });
  }
  function shut(then) { var an = morph(true); an.onfinish = function () { sheet.close(); if (then) then(); }; }
  document.querySelectorAll('.views .v').forEach(function (fig) {
    var code = (fig.querySelector('figcaption b') || {}).textContent, r = rows[code];
    if (!r || !sheet.showModal) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'v-open';
    btn.setAttribute('aria-label', 'Tour ' + code + ': times and price');
    fig.appendChild(btn);
    btn.addEventListener('click', function () {
      from = fig; row = r;
      var img = fig.querySelector('img'), pic = new Image();
      pic.src = img.currentSrc || img.src; pic.alt = ''; pic.width = img.width; pic.height = img.height;
      sheet.querySelector('.ts-pic').replaceChildren(pic);
      sheet.querySelector('.ts-code').textContent = 'Tour ' + code;
      sheet.querySelector('.ts-name').textContent = r.querySelector('h4').textContent;
      var txt = sheet.querySelector('.ts-text'); txt.replaceChildren();
      r.querySelectorAll('.r-name p').forEach(function (p) { txt.appendChild(p.cloneNode(true)); });
      var bar = r.querySelector('.bar');
      sheet.querySelector('.ts-when').textContent = bar ? 'Leaves ' + bar.textContent.replace('Leaves', '').trim() : '';
      var pr = r.querySelector('.price');
      sheet.querySelector('.ts-price').innerHTML = pr ? '<b>' + pr.querySelector('b').textContent + '</b> ' + pr.querySelector('span').textContent : '';
      sheet.showModal(); morph(false);
    });
  });
  if (sheet.showModal) {
    sheet.querySelector('.ts-x').addEventListener('click', function () { shut(); });
    sheet.querySelector('.ts-book').addEventListener('click', function () { var b = row && row.querySelector('[data-book]'); shut(function () { if (b) b.click(); }); });
    sheet.addEventListener('cancel', function (e) { e.preventDefault(); shut(); });
    sheet.addEventListener('click', function (e) { if (e.target === sheet) shut(); });
    sheet.addEventListener('close', function () { var o = from && from.querySelector('.v-open'); if (o) o.focus({ preventScroll: true }); });
  }
})();
