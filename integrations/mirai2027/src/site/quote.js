// MiraiStack premium quote, on the Website review tab (build.js premiumQuote).
// The client ticks extras, the totals and the line list update with a short count,
// and they accept, book a callback or ask a question. Everything posts to the desk
// (data-api, /s/<lead>/respond), which prices the ticks itself. When the desk can't
// be reached the same quote opens as an email to MiraiStack, so nothing is lost.
(function () {
  var q = document.getElementById('quote');
  if (!q) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var api = q.dataset.api, biz = q.dataset.biz, mail = q.dataset.mail;
  var baseOnce = +q.dataset.once || 0, baseMo = +q.dataset.mo || 0;
  var boxes = [].slice.call(q.querySelectorAll('.pq-x input'));
  var lines = q.querySelector('.pq-lines');
  var msg = q.querySelector('.pq-msg');
  var mailA = q.querySelector('[data-mailto]');
  var R = function (n) { return 'R' + Math.round(n).toLocaleString('en-ZA').replace(/[\s\u00a0]/g, ','); };
  var cur = { once: baseOnce, mo: baseMo, dep: Math.round(baseOnce / 2) };

  function tween(el, from, to) {
    if (reduce || from === to) { el.textContent = R(to); return; }
    var t0 = null, d = 520;
    el.classList.remove('pq-bump'); void el.offsetWidth; el.classList.add('pq-bump');
    (function step(ts) { t0 = t0 || ts; var k = Math.min(1, (ts - t0) / d), e = 1 - Math.pow(1 - k, 3);
      el.textContent = R(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); })(performance.now());
  }
  function picked() { return boxes.filter(function (b) { return b.checked; }); }
  function summary() {
    var p = picked(), once = baseOnce, mo = baseMo;
    p.forEach(function (b) { once += +b.dataset.once || 0; mo += +b.dataset.mo || 0; });
    return { p: p, once: once, mo: mo, dep: Math.round(once / 2) };
  }
  function mailto(s, extra) {
    var body = 'Hi MiraiStack,\n\nThis is the quote I built for the ' + biz.replace(/^the\s+/i, '') + ' website:\n\n' +
      [].map.call(lines.children, function (li) { return '- ' + li.firstChild.textContent + ': ' + li.lastChild.textContent; }).join('\n') +
      '\n\nOnce-off: ' + R(s.once) + '\nThen each month: ' + R(s.mo) + '\n\n' + (extra || 'Please get in touch.') + '\n';
    return 'mailto:' + mail + '?subject=' + encodeURIComponent(biz + ': my website quote') + '&body=' + encodeURIComponent(body);
  }
  function update() {
    var s = summary();
    ['once', 'mo', 'dep'].forEach(function (k) { [].forEach.call(q.querySelectorAll('[data-t="' + k + '"]'), function (el) { tween(el, cur[k], s[k]); }); });
    cur = { once: s.once, mo: s.mo, dep: s.dep };
    // the line list: base rows stay, extras come and go
    [].slice.call(lines.querySelectorAll('li[data-x]')).forEach(function (li) {
      if (!s.p.some(function (b) { return b.value === li.dataset.x; })) { li.classList.add('pq-out'); setTimeout(function () { li.remove(); }, reduce ? 0 : 260); }
    });
    s.p.forEach(function (b) {
      if (lines.querySelector('li[data-x="' + b.value + '"]:not(.pq-out)')) return;
      var li = document.createElement('li'); li.dataset.x = b.value; li.className = 'pq-in';
      var o = +b.dataset.once || 0, m = +b.dataset.mo || 0;
      li.innerHTML = '<span></span><b></b>';
      li.firstChild.textContent = b.dataset.n;
      li.lastChild.textContent = o ? R(o) + (m ? ' + ' + R(m) + '/mo' : '') : R(m) + '/mo';
      lines.appendChild(li);
    });
    if (mailA) mailA.href = mailto(s);
  }
  boxes.forEach(function (b) { b.addEventListener('change', update); });
  update();

  // phones: the running total shows while the extras are on screen and the card is not
  var bar = q.querySelector('.pq-bar'), build = q.querySelector('.pq-build'), card = q.querySelector('.pq-card');
  if (bar && 'IntersectionObserver' in window) {
    var vis = { b: false, c: false };
    var sync = function () { bar.classList.toggle('pq-on', vis.b && !vis.c); };
    new IntersectionObserver(function (es) { es.forEach(function (e) { vis[e.target === build ? 'b' : 'c'] = e.isIntersecting; }); sync(); }, { threshold: 0 }).observe(build);
    new IntersectionObserver(function (es) { vis.c = es[0].isIntersecting; sync(); }, { threshold: 0.25 }).observe(card);
    bar.querySelector('a').addEventListener('click', function (e) { e.preventDefault(); card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); });
  }

  // the quote comes in once, when it first reaches the screen
  if (reduce || !('IntersectionObserver' in window)) q.classList.add('pq-seen');
  else { var seen = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { q.classList.add('pq-seen'); seen.disconnect(); } }, { threshold: 0.08 }); seen.observe(q); }

  // --- the three answers -------------------------------------------------
  var acts = [].slice.call(q.querySelectorAll('[data-qa]'));
  var slotsLoaded = false;
  function say(text, bad) { msg.hidden = false; msg.textContent = text; msg.classList.toggle('pq-bad', !!bad); msg.focus({ preventScroll: true }); }
  function fallback(text) {
    say(text + ' You can email this quote to us instead, using the link below.', true);
    if (mailA) mailA.classList.add('pq-flash');
  }
  function loadSlots(form) {
    if (slotsLoaded) return; slotsLoaded = true;
    var sel = form.querySelector('select[name=slot]');
    fetch(api).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'no slots'); return j; }); })
      .then(function (j) {
        if (j.host) form.querySelector('.pq-who').textContent = j.host;
        sel.innerHTML = '<option value="">Choose a time</option>';
        (j.slots || []).forEach(function (d) {
          var g = document.createElement('optgroup');
          g.label = new Date(d.date + 'T12:00:00').toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'long' });
          d.times.forEach(function (t) { var o = document.createElement('option'); o.value = d.date + 'T' + t; o.textContent = t; g.appendChild(o); });
          sel.appendChild(g);
        });
        if (!(j.slots || []).length) sel.innerHTML = '<option value="">No free times this week: send a question instead</option>';
      })
      .catch(function () { slotsLoaded = false; sel.innerHTML = '<option value="">Could not load times</option>'; fallback('We could not load the free times just now.'); });
  }
  acts.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('aria-controls'), open = btn.getAttribute('aria-expanded') === 'true';
      acts.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); document.getElementById(b.getAttribute('aria-controls')).hidden = true; });
      if (open) return;
      btn.setAttribute('aria-expanded', 'true');
      var f = document.getElementById(id); f.hidden = false;
      if (f.dataset.k === 'callback') loadSlots(f);
      var first = f.querySelector('input:not([type=checkbox]), textarea'); if (first) first.focus();
    });
  });
  [].forEach.call(q.querySelectorAll('.pq-f'), function (f) {
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var k = f.dataset.k, fd = new FormData(f), body = { action: k };
      fd.forEach(function (v, n) { body[n] = v; });
      if (k === 'accept') { body.agree = !!fd.get('agree'); body.extras = picked().map(function (b) { return +b.value; }); }
      var btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.classList.add('pq-busy');
      // text/plain keeps this a simple request: the desk reads the JSON either way
      fetch(api, { method: 'POST', headers: { 'content-type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw Object.assign(new Error(j.error || ''), { soft: !!j.error }); return j; }); })
        .then(function (j) {
          f.hidden = true; acts.forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
          say(j.message || 'Thank you. MiraiStack has your message.');
          if (k === 'accept') { boxes.forEach(function (b) { b.disabled = true; }); q.classList.add('pq-done'); var a = q.querySelector('[data-qa=accept]'); if (a) a.remove(); }
          if (j.ics && k === 'callback') {
            var a2 = document.createElement('a'); a2.className = 'pq-ics'; a2.textContent = 'Add the call to your calendar';
            a2.href = URL.createObjectURL(new Blob([j.ics], { type: 'text/calendar' })); a2.download = 'miraistack-call.ics'; msg.after(a2);
          }
        })
        .catch(function (err) {
          if (err.soft) say(err.message, true);
          else fallback('We could not send that just now.');
          if (mailA) mailA.href = mailto(summary(), k === 'feedback' && body.message ? body.message : '');
        })
        .then(function () { btn.disabled = false; btn.classList.remove('pq-busy'); });
    });
  });
})();
