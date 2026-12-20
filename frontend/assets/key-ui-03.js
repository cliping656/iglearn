'use strict';
/* Premium key-entry page overlay for Instagram + TikTok editor sites.
   Restyles the existing React key page in place (no DOM nodes moved or
   removed), points the buy CTA to https://larpfy.store/ and replaces the
   old extipsinghtpro.store domain text. Safe on other pages: it only acts
   when the key-entry elements are present. */
(function () {
  var STORE_URL = 'https://larpfy.store/';
  var OLD_DOMAIN = 'extipsinghtpro.store';
  var NEW_DOMAIN = 'larpfy.store';

  var CSS = [
    'body.keyui-active{background:#0a0603 !important;}',
    'body.keyui-active::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;',
    'background:radial-gradient(ellipse 90% 55% at 50% -10%,rgba(255,140,40,.32),rgba(255,110,20,.12) 45%,transparent 70%),',
    'radial-gradient(ellipse 70% 45% at 50% 115%,rgba(255,90,10,.14),transparent 70%),',
    'linear-gradient(180deg,#140a04 0%,#0a0603 55%,#070403 100%);}',
    '.keyui-card{position:relative;z-index:1;background:linear-gradient(165deg,rgba(255,160,70,.09),rgba(255,130,40,.03) 45%,rgba(20,12,6,.55)) !important;',
    'border:1px solid rgba(255,165,80,.22) !important;border-radius:30px !important;',
    'padding:38px 30px 30px !important;box-shadow:0 30px 80px rgba(0,0,0,.65),0 0 60px rgba(255,120,25,.10),inset 0 1px 0 rgba(255,210,160,.14) !important;',
    'backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);animation:keyui-in .7s cubic-bezier(.2,.8,.25,1) both;}',
    '@keyframes keyui-in{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:none}}',
    '.keyui-title{font-size:30px !important;font-weight:800 !important;letter-spacing:-.5px !important;text-align:center !important;',
    'background:linear-gradient(92deg,#fff7ea 20%,#ffd9a8 55%,#ff9d45 100%);-webkit-background-clip:text;background-clip:text;',
    '-webkit-text-fill-color:transparent;color:transparent !important;margin:0 0 8px !important;}',
    '.keyui-title::before{content:"";display:block;width:64px;height:64px;margin:0 auto 18px;border-radius:20px;',
    'background:linear-gradient(145deg,#ffb347,#ff7a18 55%,#f2540a);',
    'box-shadow:0 14px 34px rgba(255,120,25,.45),inset 0 1px 0 rgba(255,255,255,.45);',
    'background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%232a1204\' stroke-width=\'2.2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'8\' cy=\'15\' r=\'4.5\'/%3E%3Cpath d=\'M11.2 11.8 20 3\'/%3E%3Cpath d=\'M16.5 6.5l3 3\'/%3E%3C/svg%3E"),linear-gradient(145deg,#ffb347,#ff7a18 55%,#f2540a);',
    'background-repeat:no-repeat;background-position:center;background-size:32px 32px,cover;}',
    '.keyui-sub{text-align:center !important;color:rgba(255,226,196,.62) !important;font-size:14px !important;margin-bottom:6px !important;}',
    '.keyui-input{width:100% !important;padding:16px 18px !important;border-radius:16px !important;',
    'border:1.5px solid rgba(255,160,80,.30) !important;background:rgba(255,170,90,.05) !important;',
    'font-size:16px !important;letter-spacing:2.5px !important;text-align:center !important;text-transform:uppercase;',
    'color:#fff3e2 !important;outline:none !important;transition:border-color .25s,box-shadow .25s,background .25s !important;',
    'box-shadow:inset 0 2px 10px rgba(0,0,0,.35) !important;}',
    '.keyui-input::placeholder{color:rgba(255,214,170,.32) !important;letter-spacing:2px;}',
    '.keyui-input:focus{border-color:rgba(255,155,60,.85) !important;background:rgba(255,150,60,.08) !important;',
    'box-shadow:0 0 0 4px rgba(255,140,40,.16),0 0 28px rgba(255,130,30,.22),inset 0 2px 10px rgba(0,0,0,.3) !important;}',
    '.keyui-btn{width:100% !important;padding:16px !important;border-radius:999px !important;border:none !important;',
    'background:linear-gradient(135deg,#ffc46b,#ff8a1e 52%,#f2540a) !important;color:#2a1204 !important;',
    'font-size:16px !important;font-weight:800 !important;letter-spacing:.4px !important;cursor:pointer !important;',
    'box-shadow:0 16px 38px rgba(255,120,25,.38),inset 0 1px 0 rgba(255,255,255,.5) !important;',
    'transition:transform .18s,box-shadow .18s,filter .18s !important;}',
    '.keyui-btn:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.06);box-shadow:0 20px 44px rgba(255,120,25,.48),inset 0 1px 0 rgba(255,255,255,.5) !important;}',
    '.keyui-btn:active:not(:disabled){transform:scale(.985);}',
    '.keyui-btn:disabled{opacity:.45 !important;cursor:not-allowed !important;filter:saturate(.7);}',
    '.keyui-cta{display:flex !important;align-items:center !important;justify-content:center !important;gap:8px !important;',
    'width:100% !important;padding:15px 18px !important;border-radius:999px !important;text-decoration:none !important;',
    'color:#ffd9a8 !important;font-size:14px !important;font-weight:700 !important;letter-spacing:.2px !important;text-align:center !important;',
    'border:1.5px solid transparent !important;',
    'background:linear-gradient(rgba(35,20,8,.92),rgba(35,20,8,.92)) padding-box,linear-gradient(120deg,#ffb347,#ff7a18,#f2540a) border-box !important;',
    'box-shadow:0 10px 30px rgba(255,120,25,.16) !important;transition:transform .18s,box-shadow .18s,filter .18s !important;',
    'animation:keyui-pulse 2.6s ease-in-out infinite;}',
    '.keyui-cta:hover{transform:translateY(-1px);filter:brightness(1.12);box-shadow:0 14px 36px rgba(255,120,25,.30) !important;}',
    '@keyframes keyui-pulse{0%,100%{box-shadow:0 10px 30px rgba(255,120,25,.14)}50%{box-shadow:0 10px 38px rgba(255,120,25,.34)}}',
    '.keyui-domain{text-align:center !important;color:rgba(255,201,138,.75) !important;font-size:13px !important;font-weight:600 !important;letter-spacing:.4px !important;}',
    '.keyui-device{text-align:center !important;color:rgba(255,226,196,.38) !important;font-size:12px !important;letter-spacing:.6px !important;}',
    '.keyui-feature{color:rgba(255,226,196,.55) !important;letter-spacing:1.2px !important;}',
    '.keyui-cta-stack{display:block !important;border-radius:24px !important;padding:20px !important;}',
    '.keyui-cta-stack>*{margin-left:auto !important;margin-right:auto !important;}',
    '.keyui-cta-inner,.keyui-cta-inner *{background:linear-gradient(135deg,#ffc46b,#ff8a1e 52%,#f2540a) !important;color:#2a1204 !important;',
    'font-weight:800 !important;border-radius:999px !important;box-shadow:0 12px 30px rgba(255,120,25,.35) !important;}',
    '.keyui-hide{display:none !important;}'
  ].join('');

  function ensureStyle() {
    if (document.getElementById('keyui-style')) return;
    var s = document.createElement('style');
    s.id = 'keyui-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function textNodes(root) {
    var out = [];
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = walker.nextNode())) out.push(n);
    return out;
  }

  function findKeyPage() {
    var input = document.querySelector('input[placeholder^="XXXX"], input[placeholder^="Enter access key"], input[placeholder^="Paste your access key"]');
    if (!input) return null;
    var headings = document.querySelectorAll('h1');
    var title = null;
    for (var i = 0; i < headings.length; i++) {
      var t = headings[i].textContent.trim();
      if (t === 'Enter Access Key' || t === 'Reels Lab') { title = headings[i]; break; }
    }
    if (!title) return null;
    var btn = null;
    var buttons = document.querySelectorAll('button');
    for (var j = 0; j < buttons.length; j++) {
      var bt = buttons[j].textContent.trim();
      if (bt.indexOf('Unlock') === 0 || bt.indexOf('Verify Key') === 0) { btn = buttons[j]; break; }
    }
    var cta = document.querySelector('a[href*="' + OLD_DOMAIN + '"], a[href*="larpfy.store"]');
    return { input: input, title: title, btn: btn, cta: cta };
  }

  function cardAncestor(page) {
    var el = page.title;
    var best = null;
    while (el && el !== document.body) {
      el = el.parentElement;
      if (!el || el === document.body) break;
      if (el.contains(page.input) && (!page.btn || el.contains(page.btn))) {
        var w = el.offsetWidth;
        if (w >= 280 && w <= 580) best = el;
        if (w > 580) break;
      }
    }
    return best;
  }

  function apply() {
    var page = findKeyPage();
    if (!page) {
      document.body.classList.remove('keyui-active');
      return;
    }
    ensureStyle();
    document.body.classList.add('keyui-active');

    page.title.classList.add('keyui-title');
    page.input.classList.add('keyui-input');
    if (page.input.getAttribute('placeholder') === 'Enter access key...') {
      page.input.setAttribute('placeholder', 'Paste your access key');
    }
    if (page.btn) page.btn.classList.add('keyui-btn');

    var card = cardAncestor(page);
    if (card) card.classList.add('keyui-card');

    // TikTok card has its own small fingerprint badge above the heading;
    // hide it so only the orange key badge shows.
    if (card && page.title.textContent.trim() === 'Reels Lab') {
      var titleTop = page.title.getBoundingClientRect().top;
      var svgs = card.querySelectorAll('svg');
      for (var s = 0; s < svgs.length; s++) {
        var holder = svgs[s].parentElement;
        if (!holder || holder === page.title || page.title.contains(holder)) continue;
        if (page.cta && page.cta.contains(holder)) continue;
        if (page.btn && page.btn.contains(holder)) continue;
        var r = holder.getBoundingClientRect();
        if (r.bottom <= titleTop + 4 && r.width <= 110 && r.height <= 110 && r.width > 0) {
          holder.classList.add('keyui-hide');
        }
      }
    }

    if (page.cta) {
      page.cta.classList.add('keyui-cta');
      if (page.cta.getAttribute('href') !== STORE_URL) page.cta.setAttribute('href', STORE_URL);
      // TikTok CTA is a stacked box (heading + text + button), not a pill row.
      if (page.cta.textContent.indexOf('Access key nahi hai') !== -1) {
        page.cta.classList.add('keyui-cta-stack');
        // Deepest element inside the CTA that holds the "View Plans" text
        // and looks like a button (wide enough) gets the orange gradient.
        var inner = page.cta.querySelectorAll('*');
        var target = null;
        for (var k = 0; k < inner.length; k++) {
          if (inner[k].textContent.indexOf('View Plans') !== -1 && inner[k].offsetWidth > 100) {
            target = inner[k]; // keep going: later = deeper in DOM order
          }
        }
        if (target) target.classList.add('keyui-cta-inner');
      }
      textNodes(page.cta).forEach(function (node) {
        if (node.nodeValue.indexOf("Don't have a key") !== -1) {
          node.nodeValue = "Don't have a key? Buy at larpfy.store — Monthly · Lifetime →";
        }
      });
    }

    // Replace old domain text anywhere on the key page; tag sub/domain/device lines.
    textNodes(document.body).forEach(function (node) {
      var v = node.nodeValue;
      if (!v || !node.parentElement) return;
      if (v.indexOf(OLD_DOMAIN) !== -1) {
        node.nodeValue = v.split(OLD_DOMAIN).join(NEW_DOMAIN);
        if (!page.cta || !page.cta.contains(node)) node.parentElement.classList.add('keyui-domain');
      }
      var trimmed = v.trim();
      if (trimmed === 'Use the key you received from admin.' ||
          trimmed === 'Enter your project access key to continue') {
        node.parentElement.classList.add('keyui-sub');
      }
      if (trimmed.indexOf('Device') === 0 && trimmed.indexOf('DX-') !== -1) {
        node.parentElement.classList.add('keyui-device');
      }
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
    var observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    // Safety re-checks for late renders.
    [300, 1000, 2500].forEach(function (ms) { setTimeout(schedule, ms); });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
