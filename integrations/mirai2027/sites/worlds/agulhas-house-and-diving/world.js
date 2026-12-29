(function () {
  'use strict';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // "Ask about ..." on any dive, course or room picks that option in the booking form and takes the visitor there.
  var form = document.getElementById('enquire');
  var select = form && form.querySelector('select[name="want"]');
  document.querySelectorAll('[data-book]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!select) return;
      select.value = b.dataset.book;
      form.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
      form.classList.remove('flash'); void form.offsetWidth; form.classList.add('flash');
      setTimeout(function () { (form.querySelector('input[name="date"]') || select).focus({ preventScroll: true }); }, reduce ? 0 : 520);
    });
  });

  // Depth profile: each line draws down to its site's depth once, when the profile comes into view.
  var profile = document.querySelector('.profile');
  if (profile) {
    if (reduce || !('IntersectionObserver' in window)) profile.classList.add('is-in');
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { profile.classList.add('is-in'); io.disconnect(); } });
      }, { rootMargin: '0px 0px -15% 0px' });
      io.observe(profile);
    }
  }

  // Marine calendar (from the Agulhas House Aliwal Shoal marine calendar): pick a month, see what is about and the water temperature.
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var R = 'Ragged-tooth sharks', T = 'Tiger sharks', B = 'Oceanic black tip sharks', D = 'Bottlenose dolphins', U = 'Turtles', M = 'Manta rays', H = 'Humpback whales', S = 'Sardine Run (our trip runs from Wavecrest)';
  var CAL = [
    [[T, B, D, U, M], '22 to 26'], [[T, B, D, U, M], '22 to 26'], [[T, B, D, U, M], '20 to 24'],
    [[T, B, D, U], '20 to 24'], [[T, B, D, U], '20 to 24'], [[R, B, D, U, H, S], '19 to 22'],
    [[R, B, D, U, H, S], '18 to 21'], [[R, B, D, U, H], '18 to 21'], [[R, B, D, U, H], '18 to 22'],
    [[R, B, D, U, H], '20 to 22'], [[R, B, D, U, M, H], '20 to 23'], [[B, D, U, M], '22 to 26']
  ];
  var btns = document.querySelectorAll('.months [data-m]');
  var mName = document.querySelector('[data-cal-month]'), mTemp = document.querySelector('[data-cal-temp]'), mList = document.querySelector('[data-cal-list]');
  function show(m) {
    if (!mList) return;
    btns.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.m === m)); });
    mName.textContent = MONTHS[m]; mTemp.textContent = CAL[m][1];
    mList.replaceChildren.apply(mList, CAL[m][0].map(function (t) { var li = document.createElement('li'); li.textContent = t; return li; }));
  }
  btns.forEach(function (b) { b.addEventListener('click', function () { show(+b.dataset.m); }); });
  show(new Date().getMonth());
})();
