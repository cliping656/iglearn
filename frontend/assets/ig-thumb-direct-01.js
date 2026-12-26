'use strict';
/* Thumbnail direct load: VPS se Meta CDN route band hai, isliye photo
   user ke phone se seedha load hogi (proxy bypass). */
(function () {
  function fixImg(img) {
    var src = img.getAttribute('src') || '';
    var m = src.match(/ig-image-proxy\?url=([^&]+)/);
    if (m) {
      try {
        var direct = decodeURIComponent(m[1]);
        if (direct.indexOf('http') === 0) img.src = direct;
      } catch (e) {}
    }
    var poster = img.getAttribute && img.getAttribute('poster');
    if (poster) {
      var pm = poster.match(/ig-image-proxy\?url=([^&]+)/);
      if (pm) { try { img.setAttribute('poster', decodeURIComponent(pm[1])); } catch (e) {} }
    }
  }
  function scan() {
    document.querySelectorAll('img,video').forEach(fixImg);
  }
  scan();
  setInterval(scan, 700);
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'poster'] });
})();
