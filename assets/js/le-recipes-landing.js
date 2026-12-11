/* JustEdit recipes landing (/recipes/): the hero film and its live looks, the six moods, scroll reveals and the
   before/after pairs. Deferred; the page reads and works without it (the first look shows, pairs sit at the middle).
   - The film is muted, inline and looping; it loads only with motion allowed and no Save-Data or 2G/3G, plays only while
     the hero is on screen and the tab is visible, and phones (700 px and under) get the 4:5 cut.
   - Over the film, the right of the line carries a look (a CSS grade per recipe, recipes-landing.css). Every few
     seconds the line sweeps out, the next recipe is set, and it sweeps back in; the panel shows that recipe's steps.
     Picking a look, or dragging across the film, stops the cycle.
   - prefers-reduced-motion: the poster stays, nothing cycles or sweeps; the look buttons still switch at once. */
(function () {
  'use strict';
  var mq = function (q) { return !!(window.matchMedia && matchMedia(q).matches); };
  var still = mq('(prefers-reduced-motion: reduce)');
  var conn = navigator.connection || {};
  var light = !!conn.saveData || /(^|-)2g$|3g/.test(conn.effectiveType || '');
  var hero = document.querySelector('.rl-hero');
  var IO = 'IntersectionObserver' in window;

  /* ---------- Film ---------- */
  var video = document.querySelector('.rl-video');
  var heroOn = true;
  function playable() { return heroOn && !document.hidden; }
  var load = function () {};
  if (video && !still && !light) {
    var base = video.getAttribute(mq('(max-width: 700px)') ? 'data-src-m' : 'data-src');
    var loaded = false;
    load = function () {
      if (loaded) return;
      loaded = true;
      [['webm', 'video/webm'], ['mp4', 'video/mp4']].forEach(function (s) {
        var el = document.createElement('source');
        el.src = base + '.' + s[0];
        el.type = s[1];
        video.appendChild(el);
      });
      video.addEventListener('playing', function () { video.classList.add('is-on'); }, { once: true });
      video.load();
    };
  }
  function sync() {
    if (!video || still || light) return;
    if (playable()) {
      load();
      var pr = video.play();
      if (pr && pr.catch) pr.catch(function () {});
    } else if (video.querySelector('source')) video.pause();
  }
  document.addEventListener('visibilitychange', sync);
  if (hero && IO) {
    new IntersectionObserver(function (es) { heroOn = es[0].isIntersecting; hero.classList.toggle('is-paused', !heroOn); sync(); }, { threshold: 0.05 }).observe(hero);
  } else sync();

  /* ---------- Looks over the film ---------- */
  var film = document.querySelector('[data-rl-film]');
  var grade = document.querySelector('[data-rl-grade]');
  var tag = document.querySelector('[data-rl-tag]');
  var list = document.querySelector('[data-rl-looks]');
  var items = list ? [].slice.call(list.querySelectorAll('.rl-look')) : [];
  var buttons = [].slice.call(document.querySelectorAll('.rl-pick-b'));
  var ids = items.map(function (li) { return li.getAttribute('data-look'); });
  var current = 0;
  var auto = !still && items.length > 1;
  var timer = 0;
  var REST = '44%';

  function setPanel(i) {
    items.forEach(function (li, j) { li.hidden = j !== i; });
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-look') === ids[i] ? 'true' : 'false'); });
    if (grade) grade.setAttribute('data-look', ids[i]);
    if (tag) tag.textContent = items[i].querySelector('.rl-look-name').textContent;
    current = i;
  }
  /* Swap the panel copy with a short blur, so the two recipes never sit on top of each other. */
  function swapPanel(i, done) {
    if (still) { setPanel(i); if (done) done(); return; }
    list.classList.add('is-swap');
    if (film) film.classList.add('is-swap');
    setTimeout(function () {
      setPanel(i);
      requestAnimationFrame(function () { list.classList.remove('is-swap'); if (film) film.classList.remove('is-swap'); if (done) done(); });
    }, 220);
  }
  function setLine(v, sweep) {
    if (!film) return;
    film.classList.toggle('is-sweep', !!sweep && !still);
    film.style.setProperty('--hp', v);
  }
  /* The cycle: the line leaves to the right, the next recipe is set while nothing of it shows, the line comes back. */
  function next() {
    if (!auto) return;
    if (!playable()) { timer = setTimeout(next, 1200); return; }
    var i = (current + 1) % items.length;
    setLine('100%', true);
    timer = setTimeout(function () {
      swapPanel(i);
      setTimeout(function () { setLine(REST, true); }, 120);
      timer = setTimeout(next, 5200);
    }, 1150);
  }
  function stopAuto() { auto = false; clearTimeout(timer); }
  function show(id) {
    var i = ids.indexOf(id);
    if (i < 0) return;
    stopAuto();
    setLine(REST, true);
    if (i !== current) swapPanel(i);
  }
  buttons.forEach(function (b) { b.addEventListener('click', function () { show(b.getAttribute('data-look')); }); });
  if (items.length) {
    setPanel(0);
    if (auto) timer = setTimeout(next, 4200);
  }
  /* A picture with a line to drag. A finger that goes up or down over it is scrolling the page, so under a finger the
     line follows a sideways drag only (and jumps to a tap); these pictures fill a phone's width, and a scroll that began
     on one used to pull its line along. A mouse moves the line at once. begin() runs when the line is first taken. */
  function sideDrag(el, at, begin, end) {
    var st = null;
    function take(e) {
      st.on = true;
      if (begin) begin(e);
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
      at(e);
    }
    function done() { if (st && st.on && end) end(); st = null; }
    el.addEventListener('pointerdown', function (e) {
      if (e.button || st) return;
      st = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
      if (e.pointerType !== 'touch') { e.preventDefault(); take(e); }
    });
    el.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      if (st.on) { at(e); return; }
      var dx = Math.abs(e.clientX - st.x), dy = Math.abs(e.clientY - st.y);
      if (dx > 8 && dx > dy) take(e);
      else if (dy > 8) st = null;
    });
    el.addEventListener('pointerup', function (e) {
      if (!st || e.pointerId !== st.id) return;
      if (!st.on) { if (begin) begin(e); at(e); st.on = true; }   /* a tap */
      done();
    });
    el.addEventListener('pointercancel', function (e) { if (st && e.pointerId === st.id) done(); });
    /* its own capture only: a finger that came down on the film's video is held by the video first, and that hold
       ending as the line takes over is not the end of the drag */
    el.addEventListener('lostpointercapture', function (e) { if (st && e.pointerId === st.id && e.target === el) done(); });
  }
  /* Drag across the film to move the line yourself. */
  if (film) {
    sideDrag(film, function (e) { var r = film.getBoundingClientRect(); if (r.width) setLine(Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)).toFixed(1) + '%', false); }, stopAuto);
  }

  /* ---------- One filled button in view: the header's action steps back while the page's own is on screen ---------- */
  var ctas = [].slice.call(document.querySelectorAll('[data-rl-cta]'));
  if (ctas.length && IO) {
    var seenCta = new Map();
    var ioCta = new IntersectionObserver(function (es) {
      es.forEach(function (e) { seenCta.set(e.target, e.isIntersecting); });
      var any = false;
      seenCta.forEach(function (v) { if (v) any = true; });
      document.documentElement.classList.toggle('rl-cta-on', any);
    }, { rootMargin: '-64px 0px 0px 0px' });
    ctas.forEach(function (c) { ioCta.observe(c); });
  }

  /* ---------- Scroll reveals ---------- */
  var rv = document.querySelectorAll('.rl-rv');
  if (!still && IO) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); ro.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    rv.forEach(function (el) { ro.observe(el); });
  } else rv.forEach(function (el) { el.classList.add('is-in'); });

  /* ---------- Before/after pairs ---------- */
  function setPair(box, v, sweep) {
    v = Math.max(0, Math.min(100, v));
    box.classList.toggle('is-sweep', !!sweep);
    box.style.setProperty('--p', v + '%');
    box.querySelector('.rl-ba-range').value = String(Math.round(v));
  }
  function wire(box) {
    var range = box.querySelector('.rl-ba-range');
    var drag = false;
    var at = function (e) { var r = box.getBoundingClientRect(); if (r.width) setPair(box, (e.clientX - r.left) / r.width * 100); };
    sideDrag(box, at, function () {
      drag = true;
      box._used = true;
      box.classList.add('is-drag');
      range.focus({ preventScroll: true });
    }, function () { drag = false; box.classList.remove('is-drag'); });
    box.addEventListener('pointermove', function (e) { if (!drag && e.pointerType === 'mouse' && box._hover) at(e); });
    range.addEventListener('input', function () { setPair(box, Number(range.value)); });
    /* With a mouse, the line follows the pointer once the pair has been used. */
    box.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && box._used) box._hover = true; });
    box.addEventListener('pointerleave', function () { box._hover = false; });
  }
  var pairs = document.querySelectorAll('[data-ba]');
  pairs.forEach(wire);
  /* The first time a pair comes into view, the result sweeps across from the right to the middle. */
  if (!still && IO) {
    pairs.forEach(function (b) { setPair(b, 100); });
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        so.unobserve(e.target);
        var box = e.target;
        if (box._used) return;
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          if (box._used) return;
          setPair(box, 50, true);
          setTimeout(function () { box.classList.remove('is-sweep'); }, 1700);
        }); });
      });
    }, { threshold: 0.45 });
    pairs.forEach(function (b) { so.observe(b); });
  }

  /* ---------- Recipe cards ---------- */
  /* The small "Original" button on a card: hold it, or click it (Enter on the keyboard), to see the original there; let go,
     or click again, for the look. It never picks the card. */
  function wirePeek(btn, show) {
    var on = false, was = false, at = 0;
    function set(v) { if (v === on) return; on = v; btn.setAttribute('aria-pressed', String(v)); show(v); }
    btn.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      was = on; at = Date.now();
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      set(true);
    });
    btn.addEventListener('pointercancel', function () { set(false); });
    btn.addEventListener('click', function (e) { e.stopPropagation(); set(e.detail ? !was && Date.now() - at < 350 : !on); });
    return set;
  }
  document.querySelectorAll('[data-rl-orig]').forEach(function (b) {
    wirePeek(b, function (on) {
      var box = b.parentNode, img = box.querySelector('img.is-before');
      if (on && !img) {
        img = document.createElement('img');
        img.className = 'is-before'; img.alt = ''; img.src = b.getAttribute('data-rl-orig');
        box.insertBefore(img, b);
      }
      box.classList.toggle('is-orig', on);
    });
  });

  /* ---------- One photo, six moods ---------- */
  var moodView = document.getElementById('rl-mood-view');
  var moodBtns = [].slice.call(document.querySelectorAll('.rl-mood-b'));
  var moodInfo = [].slice.call(document.querySelectorAll('.rl-mood-info'));
  function mood(id) {
    var b = moodBtns.filter(function (x) { return x.getAttribute('data-mood') === id; })[0];
    if (!b || !moodView) return;
    var img = moodView.querySelector('.rl-ba-after');
    var src = b.getAttribute('data-after');
    moodBtns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
    moodInfo.forEach(function (x) { x.hidden = x.getAttribute('data-mood') !== id; });
    if (img.getAttribute('src') !== src) {
      var pre = new Image();
      pre.src = src;
      moodView.classList.add('is-swap');
      var put = function () {
        img.src = src;
        img.alt = b.getAttribute('data-alt');
        moodView.classList.remove('is-swap');
      };
      if (pre.decode) pre.decode().then(put, put); else pre.onload = put;
    }
    var box = moodView.querySelector('[data-ba]');
    box._used = true;
    if (!box._moved) setPair(box, 50, !still);
  }
  moodBtns.forEach(function (b) { b.addEventListener('click', function () { mood(b.getAttribute('data-mood')); }); });
  if (moodView) moodView.querySelector('[data-ba]').addEventListener('pointerdown', function () { this._moved = true; });

  window.LERecipesLanding = {
    still: still, light: light, looks: ids, show: show, mood: mood,
    current: function () { return ids[current]; }
  };
})();
