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

  // Instagram = pink theme, TikTok = red theme (like the original).
  var IS_TIKTOK = location.hostname.indexOf('tiktok') !== -1;
  var P = IS_TIKTOK ? {
    glow1: 'rgba(254,44,85,.32)', glow2: 'rgba(201,24,74,.16)', base1: '#160409', base2: '#0a0306',
    cardTint: 'rgba(254,44,85,.09)', cardBorder: 'rgba(255,100,125,.24)', cardGlow: 'rgba(254,44,85,.12)',
    titleMid: '#ffb3c1', titleEnd: '#fe2c55',
    badge: 'linear-gradient(145deg,#ff5c7a,#fe2c55 55%,#c9184a)', badgeShadow: 'rgba(254,44,85,.45)',
    sub: 'rgba(255,224,230,.62)',
    inputBorder: 'rgba(255,100,125,.32)', inputBg: 'rgba(254,44,85,.05)', inputText: '#fff2f4',
    placeholder: 'rgba(255,190,200,.34)', focusBorder: 'rgba(254,44,85,.9)', focusRing: 'rgba(254,44,85,.18)',
    btn: 'linear-gradient(135deg,#ff6b81,#fe2c55 52%,#d90429)', btnShadow: 'rgba(254,44,85,.40)',
    ctaText: '#ffb3c1', ctaBorder: 'linear-gradient(120deg,#ff6b81,#fe2c55,#c9184a)',
    ctaBg: 'rgba(38,6,14,.92)', domain: 'rgba(255,179,193,.8)', device: 'rgba(255,224,230,.38)'
  } : {
    glow1: 'rgba(225,48,108,.34)', glow2: 'rgba(131,58,180,.22)', base1: '#170510', base2: '#0b0309',
    cardTint: 'rgba(225,48,108,.09)', cardBorder: 'rgba(255,130,185,.25)', cardGlow: 'rgba(225,48,108,.12)',
    titleMid: '#ffb3d1', titleEnd: '#ff5fa2',
    badge: 'linear-gradient(145deg,#fa7e1e,#d62976 55%,#962fbf)', badgeShadow: 'rgba(214,41,118,.48)',
    sub: 'rgba(255,226,240,.62)',
    inputBorder: 'rgba(255,130,185,.32)', inputBg: 'rgba(225,48,108,.05)', inputText: '#fff2f8',
    placeholder: 'rgba(255,190,220,.34)', focusBorder: 'rgba(225,48,108,.9)', focusRing: 'rgba(225,48,108,.18)',
    btn: 'linear-gradient(135deg,#ff8fb8,#e1306c 52%,#b5179e)', btnShadow: 'rgba(225,48,108,.42)',
    ctaText: '#ffc2da', ctaBorder: 'linear-gradient(120deg,#fa7e1e,#d62976,#962fbf)',
    ctaBg: 'rgba(38,7,24,.92)', domain: 'rgba(255,179,209,.8)', device: 'rgba(255,226,240,.38)'
  };

  var CSS = [
    'body.keyui-active{background:' + P.base2 + ' !important;}',
    'html{background:#ffffff;}body:not(.keyui-active){background:#ffffff !important;}',
    '@media (prefers-color-scheme:dark){html{background:#000000;}body:not(.keyui-active){background:#000000 !important;}}',
    'body.keyui-active::before{content:"";position:fixed;inset:0;z-index:-1;pointer-events:none;',
    'background:radial-gradient(ellipse 90% 55% at 50% -10%,' + P.glow1 + ',' + P.glow2 + ' 45%,transparent 72%),',
    'radial-gradient(ellipse 70% 45% at 50% 115%,' + P.glow2 + ',transparent 70%),',
    'linear-gradient(180deg,' + P.base1 + ' 0%,' + P.base2 + ' 60%);}',
    'body.keyui-active::after{content:"";position:fixed;width:340px;height:340px;border-radius:50%;z-index:-1;pointer-events:none;',
    'top:-120px;right:-100px;background:' + P.glow1 + ';filter:blur(90px);opacity:.55;animation:keyui-float 9s ease-in-out infinite;}',
    '@keyframes keyui-float{0%,100%{transform:translateY(0)}50%{transform:translateY(36px)}}',
    '.keyui-card{position:relative;z-index:1;background:linear-gradient(165deg,' + P.cardTint + ',rgba(255,255,255,.015) 45%,rgba(12,5,9,.55)) !important;',
    'border:1px solid ' + P.cardBorder + ' !important;border-radius:30px !important;',
    'padding:38px 30px 30px !important;box-shadow:0 30px 80px rgba(0,0,0,.65),0 0 60px ' + P.cardGlow + ',inset 0 1px 0 rgba(255,255,255,.12) !important;',
    'opacity:1 !important;transform:none !important;}',
    '@keyframes keyui-in{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:none}}',
    '.keyui-title{font-size:30px !important;font-weight:800 !important;letter-spacing:-.5px !important;text-align:center !important;',
    'background:linear-gradient(92deg,#ffffff 15%,' + P.titleMid + ' 55%,' + P.titleEnd + ' 100%);-webkit-background-clip:text;background-clip:text;',
    '-webkit-text-fill-color:transparent;color:transparent !important;margin:0 0 8px !important;}',
    '.keyui-title::before{content:"";display:block;width:66px;height:66px;margin:0 auto 18px;border-radius:21px;',
    'box-shadow:0 14px 36px ' + P.badgeShadow + ',inset 0 1px 0 rgba(255,255,255,.45),0 0 0 6px ' + P.cardTint + ';',
    'background-image:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23ffffff\' stroke-width=\'2.2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'8\' cy=\'15\' r=\'4.5\'/%3E%3Cpath d=\'M11.2 11.8 20 3\'/%3E%3Cpath d=\'M16.5 6.5l3 3\'/%3E%3C/svg%3E"),' + P.badge + ';',
    'background-repeat:no-repeat;background-position:center;background-size:33px 33px,cover;}',
    '.keyui-sub{text-align:center !important;color:' + P.sub + ' !important;font-size:14px !important;margin-bottom:6px !important;}',
    '.keyui-input{width:100% !important;padding:16px 18px !important;border-radius:16px !important;',
    'border:1.5px solid ' + P.inputBorder + ' !important;background:' + P.inputBg + ' !important;',
    'font-size:16px !important;letter-spacing:2.5px !important;text-align:center !important;text-transform:uppercase;',
    'color:' + P.inputText + ' !important;outline:none !important;transition:border-color .25s,box-shadow .25s,background .25s !important;',
    'box-shadow:inset 0 2px 10px rgba(0,0,0,.35) !important;}',
    '.keyui-input::placeholder{color:' + P.placeholder + ' !important;letter-spacing:2px;}',
    '.keyui-input:focus{border-color:' + P.focusBorder + ' !important;',
    'box-shadow:0 0 0 4px ' + P.focusRing + ',0 0 28px ' + P.cardGlow + ',inset 0 2px 10px rgba(0,0,0,.3) !important;}',
    '.keyui-btn{position:relative;overflow:hidden;width:100% !important;padding:16px !important;border-radius:999px !important;border:none !important;',
    'background:' + P.btn + ' !important;color:#ffffff !important;',
    'font-size:16px !important;font-weight:800 !important;letter-spacing:.4px !important;cursor:pointer !important;',
    'box-shadow:0 16px 38px ' + P.btnShadow + ',inset 0 1px 0 rgba(255,255,255,.45) !important;',
    'transition:transform .18s,box-shadow .18s,filter .18s !important;}',
    '.keyui-btn::after{content:"";position:absolute;top:0;left:-80%;width:55%;height:100%;transform:skewX(-22deg);',
    'background:linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent);animation:keyui-shine 3.2s ease-in-out infinite;}',
    '@keyframes keyui-shine{0%,55%{left:-80%}85%,100%{left:130%}}',
    '.keyui-btn:hover:not(:disabled){transform:translateY(-1px);filter:brightness(1.07);}',
    '.keyui-btn:active:not(:disabled){transform:scale(.985);}',
    '.keyui-btn:disabled{opacity:.5 !important;cursor:not-allowed !important;filter:saturate(.75);}',
    '.keyui-cta{display:flex !important;align-items:center !important;justify-content:center !important;gap:8px !important;',
    'width:100% !important;padding:15px 18px !important;border-radius:999px !important;text-decoration:none !important;',
    'color:' + P.ctaText + ' !important;font-size:14px !important;font-weight:700 !important;letter-spacing:.2px !important;text-align:center !important;',
    'border:1.5px solid transparent !important;',
    'background:linear-gradient(' + P.ctaBg + ',' + P.ctaBg + ') padding-box,' + P.ctaBorder + ' border-box !important;',
    'box-shadow:0 10px 30px ' + P.cardGlow + ' !important;transition:transform .18s,box-shadow .18s,filter .18s !important;',
    'animation:keyui-pulse 2.6s ease-in-out infinite;}',
    '.keyui-cta:hover{transform:translateY(-1px);filter:brightness(1.12);}',
    '@keyframes keyui-pulse{0%,100%{box-shadow:0 10px 30px ' + P.cardGlow + '}50%{box-shadow:0 10px 40px ' + P.btnShadow + '}}',
    '.keyui-domain{text-align:center !important;color:' + P.domain + ' !important;font-size:13px !important;font-weight:600 !important;letter-spacing:.4px !important;}',
    '.keyui-device{text-align:center !important;color:' + P.device + ' !important;font-size:12px !important;letter-spacing:.6px !important;}',
    '.keyui-feature{color:' + P.sub + ' !important;letter-spacing:1.2px !important;}',
    '.keyui-cta-stack{display:block !important;border-radius:24px !important;padding:20px !important;}',
    '.keyui-cta-stack>*{margin-left:auto !important;margin-right:auto !important;}',
    '.keyui-cta-inner,.keyui-cta-inner *{background:' + P.btn + ' !important;color:#ffffff !important;',
    'font-weight:800 !important;border-radius:999px !important;box-shadow:0 12px 30px ' + P.btnShadow + ' !important;}',
    '.keyui-hide{display:none !important;}',
    'html:has(body.keyui-active),body.keyui-active{overflow-y:auto !important;height:auto !important;}',
    '.keyui-scrollfix{height:auto !important;max-height:none !important;overflow:visible !important;}',
    '.keyui-card{justify-content:flex-start !important;min-height:0 !important;}',
    '.keyui-fixedscroll{overflow-y:auto !important;-webkit-overflow-scrolling:touch;}',
    'body.keyui-active #root,body.keyui-active #root>*{height:auto !important;max-height:none !important;overflow:visible !important;}',
    '@media (max-height:820px){',
    '.keyui-card{padding:24px 22px 20px !important;margin:14px auto !important;}',
    '.keyui-title{font-size:25px !important;}',
    '.keyui-title::before{width:50px;height:50px;border-radius:16px;margin-bottom:12px;background-size:25px 25px,cover;}',
    '.keyui-input{padding:13px 16px !important;}',
    '.keyui-btn{padding:13px !important;}',
    '.keyui-cta{padding:12px 16px !important;}',
    '#keyui-features{gap:12px 12px;margin-top:18px;}',
    '#keyui-features .kf-icon{width:32px;height:32px;border-radius:10px;}',
    '}',
    '.keyui-card :not(button):not(a) > svg{color:' + P.titleEnd + ' !important;}',
    '#keyui-features{display:grid;grid-template-columns:1fr 1fr;gap:16px 14px;margin-top:26px;text-align:left;}',
    '#keyui-features .kf{display:flex;align-items:center;gap:10px;}',
    '#keyui-features .kf-icon{flex:0 0 auto;width:38px;height:38px;border-radius:12px;display:flex;align-items:center;justify-content:center;',
    'background:' + P.cardTint + ';border:1px solid ' + P.cardBorder + ';}',
    '#keyui-features .kf-icon svg{width:19px;height:19px;color:' + P.titleEnd + ';}',
    '#keyui-features .kf-text{font-size:10.5px;font-weight:700;letter-spacing:1.1px;line-height:1.45;color:' + P.sub + ';}'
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
    ensureStyle();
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
    if (card) {
      card.classList.add('keyui-card');
      var anc = card.parentElement;
      while (anc && anc !== document.body) {
        // Fixed overlay containers keep their own scrolling — do not touch.
        if (getComputedStyle(anc).position === 'fixed') {
          anc.classList.add('keyui-fixedscroll');
          anc.scrollTop = 0;
        } else {
          anc.classList.add('keyui-scrollfix');
        }
        anc = anc.parentElement;
      }
    }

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
      if (page.cta.textContent.indexOf('Access key nahi hai') !== -1 ||
          page.cta.textContent.indexOf("Don't have an access key") !== -1) {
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
    var domainEl = null;
    textNodes(document.body).forEach(function (node) {
      var v = node.nodeValue;
      if (!v || !node.parentElement) return;
      var trimmed = v.trim();
      if (v.indexOf(OLD_DOMAIN) !== -1) {
        node.nodeValue = v.split(OLD_DOMAIN).join(NEW_DOMAIN);
        if (!page.cta || !page.cta.contains(node)) {
          node.parentElement.classList.add('keyui-domain');
          domainEl = node.parentElement;
        }
      }
      if (trimmed === NEW_DOMAIN && (!page.cta || !page.cta.contains(node))) {
        domainEl = node.parentElement;
      }
      // English text everywhere.
      if (v.indexOf('Access key nahi hai?') !== -1) {
        node.nodeValue = v.replace('Access key nahi hai?', "Don't have an access key?");
      }
      if (v.indexOf('Monthly & Lifetime plans dekhein aur website se kharidein') !== -1) {
        node.nodeValue = v.replace(
          'Monthly & Lifetime plans dekhein aur website se kharidein',
          'View Monthly & Lifetime plans and buy from our website'
        );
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

    // Instagram page: add the same 4-feature grid the TikTok page has.
    if (!IS_TIKTOK && card && !document.getElementById('keyui-features')) {
      var icon = function (paths) {
        return '<span class="kf-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg></span>';
      };
      var grid = document.createElement('div');
      grid.id = 'keyui-features';
      grid.innerHTML =
        '<div class="kf">' + icon('<path d="M12 3l7 2.8V11c0 4.6-3 7.7-7 9.2C8 18.7 5 15.6 5 11V5.8z"/><path d="m9 11.6 2.1 2.1L15.4 9.4"/>') + '<span class="kf-text">SECURE KEY-BASED AUTHENTICATION</span></div>' +
        '<div class="kf">' + icon('<rect x="7" y="2.8" width="10" height="18.4" rx="2.4"/><path d="M11 18.4h2"/>') + '<span class="kf-text">DEVICE-LOCKED ACCESS</span></div>' +
        '<div class="kf">' + icon('<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>') + '<span class="kf-text">TIME-LIMITED KEYS SUPPORTED</span></div>' +
        '<div class="kf">' + icon('<path d="M21.4 2.6 11 13"/><path d="M21.4 2.6 14.7 21.4l-3.7-8.4-8.4-3.7z"/>') + '<span class="kf-text">ADMIN NOTIFIED VIA TELEGRAM</span></div>';
      if (domainEl && card.contains(domainEl) && domainEl.parentElement) {
        domainEl.parentElement.insertBefore(grid, domainEl);
      } else {
        card.appendChild(grid);
      }
    }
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
