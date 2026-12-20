'use strict';
/* Performance overlay for the Instagram editor app.
   - Images: lazy loading + async decoding.
   - Grid thumbnail videos (muted, looping, no controls, small): only play
     while on screen, pause when scrolled away — stops every grid video
     from streaming at once through the server. The main reel player
     (large / with controls) is left untouched. */
(function () {
  var io = null;

  function isThumbVideo(v) {
    return v.muted && !v.controls && v.offsetWidth > 0 && v.offsetWidth <= 420;
  }

  function ensureObserver() {
    if (io) return io;
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) {
          if (v.paused) v.play().catch(function () {});
        } else {
          if (!v.paused) v.pause();
        }
      });
    }, { rootMargin: '120px' });
    return io;
  }

  function apply() {
    document.querySelectorAll('img:not([data-perf])').forEach(function (img) {
      img.setAttribute('data-perf', '1');
      if (!img.getAttribute('loading')) img.setAttribute('loading', 'lazy');
      img.setAttribute('decoding', 'async');
    });
    document.querySelectorAll('video:not([data-perf])').forEach(function (v) {
      if (!isThumbVideo(v)) return;
      v.setAttribute('data-perf', '1');
      ensureObserver().observe(v);
    });
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      try { apply(); } catch (e) { /* never break the app */ }
    });
  }

  function start() {
    schedule();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
