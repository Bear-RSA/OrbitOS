(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask for a quote on this" picks that service in the quote form and takes the visitor to it.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="service"]');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.pick;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="name"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });

  // Signature: the 24-hour dial. When it comes into view the hand sweeps one full day,
  // the hour ticks light one by one, and the hand settles on the time in Pinetown now.
  var dial = document.querySelector('[data-dial]');
  if (!dial) return;
  var hand = dial.querySelector('.hand');
  var now = document.querySelector('[data-now]');
  function saTime() {
    try {
      var parts = new Intl.DateTimeFormat('en-ZA', { timeZone: 'Africa/Johannesburg', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      var h = +parts.find(function (p) { return p.type === 'hour'; }).value, m = +parts.find(function (p) { return p.type === 'minute'; }).value;
      return { h: h, m: m, label: String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') };
    } catch (e) { return null; }
  }
  function settle(animate) {
    var t = saTime();
    var deg = t ? (t.h + t.m / 60) * 15 : 0;
    dial.classList.add('on');
    if (animate && hand.animate) {
      hand.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(' + (360 + deg) + 'deg)' }],
        { duration: 2400, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'forwards' });
    } else {
      hand.style.transform = 'rotate(' + deg + 'deg)';
    }
    if (t && now) {
      setTimeout(function () { now.textContent = 'It is ' + t.label + ' in Pinetown, and our line is answered. Day, night, weekends and public holidays.'; }, animate ? 1400 : 0);
    }
  }
  if (reduce || !('IntersectionObserver' in window)) { settle(false); return; }
  dial.classList.add('is-armed');
  var io = new IntersectionObserver(function (en) {
    en.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); settle(true); } });
  }, { threshold: 0.45 });
  io.observe(dial);
})();
