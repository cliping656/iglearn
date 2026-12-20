'use strict';
/* Performance overlay for the Instagram editor app.
   - Images: lazy only below the fold; visible images load eagerly.
   - Grid thumbnail videos: show a static first frame (metadata only)
     instead of streaming every reel at once through the server.
     That is what made the grid stay grey for a long time.
   The main reel player (large / with controls) is left untouched. */
(function () {
  var io = null;

  function isThumbVideo(v) {
    return v.muted && !v.controls && v.offsetWidth > 0 && v.offsetWidth <= 420;
  }

  function paintFrame(v) {
    var seek = function () {
      try {
        if (v.readyState >= 1 && v.currentTime === 0) v.currentTime = 0.1;
      } catch (e) {}
    };
    if (v.readyState >= 1) seek();
    else v.addEventListener('loadedmetadata', seek, { once: true });
  }

  function ensureObserver() {
    if (io) return io;
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) {
          if (!v.getAttribute('src') && v.dataset.perfSrc) {
            v.setAttribute('src', v.dataset.perfSrc);
            v.load();
          }
          paintFrame(v);
        } else {
          if (!v.paused) v.pause();
        }
      });
    }, { rootMargin: '200px' });
    return io;
  }

  function apply() {
    document.querySelectorAll('img:not([data-perf])').forEach(function (img) {
      img.setAttribute('data-perf', '1');
      var r = img.getBoundingClientRect();
      var belowFold = r.top > window.innerHeight * 1.5;
      if (!img.getAttribute('loading')) {
        img.setAttribute('loading', belowFold ? 'lazy' : 'eager');
      }
      img.setAttribute('decoding', 'async');
    });
    document.querySelectorAll('video:not([data-perf])').forEach(function (v) {
      if (!isThumbVideo(v)) return;
      v.setAttribute('data-perf', '1');
      v.removeAttribute('autoplay');
      v.setAttribute('preload', 'metadata');
      if (!v.paused) v.pause();
      // Hold back far-offscreen videos so visible ones get bandwidth first.
      var r = v.getBoundingClientRect();
      var far = r.top > window.innerHeight * 2 || r.bottom < -window.innerHeight;
      var src = v.getAttribute('src');
      if (far && src && v.readyState === 0) {
        v.dataset.perfSrc = src;
        v.removeAttribute('src');
        v.load();
      }
      ensureObserver().observe(v);
      paintFrame(v);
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
