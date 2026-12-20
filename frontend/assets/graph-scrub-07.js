/* graph-scrub-01.js — finger scrub for Recharts graphs (live overlay).
 *
 * Why this exists: the live "Views over time" / retention / engagement /
 * overview graphs are Recharts LineCharts with NO tooltip and with
 * pointer-events disabled on the chart wrapper (a full-cover button opens
 * the graph editor instead). So dragging a finger across a graph did
 * nothing. This overlay adds, on every Recharts graph:
 *   - a vertical animated line that follows the finger while dragging,
 *   - a dot on the line at the data point,
 *   - a dark tooltip box with the value + date/time at that point.
 * A plain tap (no drag) still opens the graph editor, as before.
 * Works off the rendered SVG only (line path + axis tick labels), so it
 * applies to all graphs without touching the app bundle.
 */
(function () {
  'use strict';
  var PINK = '#E040FB';
  var MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  var MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function parseNum(str) {
    if (str == null) return null;
    var s = String(str).trim().replace(/,/g, '');
    if (!s) return null;
    var pct = /%$/.test(s);
    s = s.replace(/%$/, '');
    var mult = 1;
    var m = s.match(/^([\d.]+)\s*([KMB])$/i);
    if (m) { s = m[1]; mult = { K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()] || 1; }
    var v = parseFloat(s);
    if (!isFinite(v)) return null;
    return { value: v * mult, pct: pct };
  }

  function fmtNum(v, isPct) {
    if (isPct) return Math.round(v) + '%';
    if (v >= 1e9) return trimNum(v / 1e9) + 'B';
    if (v >= 1e6) return trimNum(v / 1e6) + 'M';
    if (v >= 1e3) return trimNum(v / 1e3) + 'K';
    return String(Math.round(v));
  }
  function trimNum(n) {
    var s = (Math.round(n * 10) / 10).toString();
    return s;
  }

  function parseXLabel(str) {
    var s = String(str).trim();
    if (!s) return null;
    var dm = s.match(/^([A-Za-z]{3})\s+(\d{1,2})$/);
    if (dm && MONTHS[dm[1]] != null) return { kind: 'date', month: MONTHS[dm[1]], day: parseInt(dm[2], 10) };
    var dm2 = s.match(/^(\d{1,2})\s+([A-Za-z]{3})$/);
    if (dm2 && MONTHS[dm2[2]] != null) return { kind: 'date', month: MONTHS[dm2[2]], day: parseInt(dm2[1], 10) };
    var tm = s.match(/^(\d+):(\d{2})$/);
    if (tm) return { kind: 'time', sec: parseInt(tm[1], 10) * 60 + parseInt(tm[2], 10) };
    var nm = parseNum(s);
    if (nm) return { kind: 'num', value: nm.value };
    return null;
  }
  function fmtX(a, b, f) {
    if (!a || !b) return a ? fmtXLabel(a) : '';
    if (a.kind === 'date' && b.kind === 'date') {
      var days = dayDiff(a, b);
      var d = addDays(a, days * f);
      return MONTH_NAMES[d.month] + ' ' + d.day;
    }
    if (a.kind === 'time' && b.kind === 'time') {
      var sec = Math.round(a.sec + (b.sec - a.sec) * f);
      return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
    }
    if (a.kind === 'num' && b.kind === 'num') return fmtNum(a.value + (b.value - a.value) * f, false);
    return fmtXLabel(a);
  }
  function fmtXLabel(a) {
    if (a.kind === 'date') return MONTH_NAMES[a.month] + ' ' + a.day;
    if (a.kind === 'time') return Math.floor(a.sec / 60) + ':' + String(a.sec % 60).padStart(2, '0');
    return fmtNum(a.value, false);
  }
  function dayDiff(a, b) {
    var da = new Date(2026, a.month, a.day), db = new Date(2026, b.month, b.day);
    if (db < da) db = new Date(2027, b.month, b.day);
    return Math.round((db - da) / 86400000);
  }
  function addDays(a, n) {
    var d = new Date(2026, a.month, a.day);
    d.setDate(d.getDate() + Math.round(n));
    return { month: d.getMonth(), day: d.getDate() };
  }

  function getTicks(svg, axisClass) {
    var out = [];
    var nodes = svg.querySelectorAll('.' + axisClass + ' .recharts-cartesian-axis-tick');
    for (var i = 0; i < nodes.length; i++) {
      var g = nodes[i];
      var text = g.querySelector('text');
      if (!text) continue;
      var label = (text.textContent || '').trim();
      if (!label) continue;
      var tr = g.getAttribute('transform') || '';
      var m = tr.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)/);
      var x = m ? parseFloat(m[1]) : parseFloat(text.getAttribute('x') || '0');
      var y = m ? parseFloat(m[2]) : parseFloat(text.getAttribute('y') || '0');
      out.push({ x: x, y: y, label: label });
    }
    return out;
  }

  function samplePath(path, n) {
    var len = 0;
    try { len = path.getTotalLength(); } catch (e) { return []; }
    if (!len || !isFinite(len)) return [];
    var pts = [];
    for (var i = 0; i <= n; i++) {
      try {
        var p = path.getPointAtLength((len * i) / n);
        pts.push({ x: p.x, y: p.y });
      } catch (e) { break; }
    }
    return pts;
  }

  function nearestByX(pts, x) {
    var best = 0, bd = Infinity;
    for (var i = 0; i < pts.length; i++) {
      var d = Math.abs(pts[i].x - x);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function valueAtY(yTicks, y) {
    // yTicks: [{y, value, pct}] sorted by y asc. Interpolate.
    var ts = yTicks.slice().sort(function (a, b) { return a.y - b.y; });
    if (!ts.length) return null;
    var pct = ts[0].pct;
    if (y <= ts[0].y) return { v: ts[0].value, pct: pct };
    if (y >= ts[ts.length - 1].y) return { v: ts[ts.length - 1].value, pct: pct };
    for (var i = 0; i < ts.length - 1; i++) {
      if (y >= ts[i].y && y <= ts[i + 1].y) {
        var f = (y - ts[i].y) / Math.max(1e-9, ts[i + 1].y - ts[i].y);
        return { v: ts[i].value + (ts[i + 1].value - ts[i].value) * f, pct: pct };
      }
    }
    return { v: ts[ts.length - 1].value, pct: pct };
  }

  function labelAtX(xTicks, x) {
    var ts = xTicks.slice().sort(function (a, b) { return a.x - b.x; });
    if (!ts.length) return '';
    if (x <= ts[0].x) return fmtXLabel(ts[0].parsed);
    if (x >= ts[ts.length - 1].x) return fmtXLabel(ts[ts.length - 1].parsed);
    for (var i = 0; i < ts.length - 1; i++) {
      if (x >= ts[i].x && x <= ts[i + 1].x) {
        var f = (x - ts[i].x) / Math.max(1e-9, ts[i + 1].x - ts[i].x);
        return fmtX(ts[i].parsed, ts[i + 1].parsed, f);
      }
    }
    return fmtXLabel(ts[ts.length - 1].parsed);
  }

  function attach(wrapper) {
    if (!wrapper || wrapper.dataset.scrubAttached) return;
    var svg = wrapper.querySelector('svg');
    // Recharts ResponsiveContainer renders the wrapper div FIRST and the
    // <svg> only after measuring size. If we marked it attached now, the
    // overlay would never be added. So: only mark attached once the svg
    // exists; otherwise leave it for the next mutation/scan retry.
    if (!svg) return;
    wrapper.dataset.scrubAttached = '1';

    // overlay (above the editor button, z-20)
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:absolute;inset:0;z-index:20;touch-action:none;cursor:crosshair;pointer-events:auto;';
    var line = document.createElement('div');
    // original jaisa: patli (1px) grey dashed vertical line, pink nahi
    line.style.cssText = 'position:absolute;top:0;bottom:0;width:0;border-left:1px dashed #9CA3AF;opacity:0;transition:left .09s linear,opacity .15s;pointer-events:none;';
    var dot = document.createElement('div');
    // original jaisa: grey dot, pink nahi
    dot.style.cssText = 'position:absolute;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:#D1D5DB;border:2px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45);opacity:0;transition:left .09s linear,top .09s linear,opacity .15s;pointer-events:none;';
    var tip = document.createElement('div');
    tip.style.cssText = 'position:absolute;transform:translateX(-50%);background:rgba(28,28,30,.94);color:#fff;border-radius:8px;padding:4px 8px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.35);opacity:0;transition:left .09s linear,top .09s linear,opacity .15s;pointer-events:none;white-space:nowrap;';
    tip.innerHTML = '<div style="font-size:12px;font-weight:700;line-height:15px"></div><div style="font-size:10px;line-height:12px;opacity:.75"></div>';
    overlay.appendChild(line);
    overlay.appendChild(dot);
    overlay.appendChild(tip);
    wrapper.appendChild(overlay);

    var state = null;
    function readChart() {
      var s = wrapper.querySelector('svg');
      if (!s) return null;
      var curves = s.querySelectorAll('.recharts-line-curve');
      var path = null;
      for (var i = 0; i < curves.length; i++) {
        var st = (curves[i].getAttribute('stroke') || '').toLowerCase();
        if (st === '#e040fb') { path = curves[i]; break; }
      }
      if (!path && curves.length) path = curves[0];
      if (!path) return null;
      var pts = samplePath(path, 240);
      if (pts.length < 2) return null;
      var yRaw = getTicks(s, 'recharts-yAxis');
      var yTicks = [];
      for (var j = 0; j < yRaw.length; j++) {
        var pn = parseNum(yRaw[j].label);
        if (pn) yTicks.push({ y: yRaw[j].y, value: pn.value, pct: pn.pct });
      }
      var xRaw = getTicks(s, 'recharts-xAxis');
      var xTicks = [];
      for (var k = 0; k < xRaw.length; k++) {
        var px = parseXLabel(xRaw[k].label);
        if (px) xTicks.push({ x: xRaw[k].x, parsed: px });
      }
      var vb = null;
      if (s.viewBox && s.viewBox.baseVal && s.viewBox.baseVal.width) {
        vb = { x: s.viewBox.baseVal.x, y: s.viewBox.baseVal.y, width: s.viewBox.baseVal.width, height: s.viewBox.baseVal.height };
      } else {
        // Recharts ResponsiveContainer renders width/height, no viewBox:
        // SVG user units are then plain pixels.
        vb = { x: 0, y: 0, width: parseFloat(s.getAttribute('width')) || 0, height: parseFloat(s.getAttribute('height')) || 0 };
      }
      var rect = s.getBoundingClientRect();
      if (!vb.width) vb.width = rect.width;
      if (!vb.height) vb.height = rect.height;
      if (!vb.width || !rect.width) return null;
      return { svg: s, path: path, pts: pts, yTicks: yTicks, xTicks: xTicks, vb: vb, rect: rect };
    }
    function show(clientX, clientY) {
      if (!state || !state.chart) return;
      var c = state.chart;
      var wrapRect = wrapper.getBoundingClientRect();
      var svgX = (clientX - c.rect.left) * (c.vb.width / c.rect.width) + c.vb.x;
      var idx = nearestByX(c.pts, svgX);
      var p = c.pts[idx];
      var px = (p.x - c.vb.x) * (c.rect.width / c.vb.width) + (c.rect.left - wrapRect.left);
      var py = (p.y - c.vb.y) * (c.rect.height / c.vb.height) + (c.rect.top - wrapRect.top);
      var val = valueAtY(c.yTicks, p.y);
      var date = labelAtX(c.xTicks, p.x);
      line.style.left = px + 'px';
      line.style.opacity = '1';
      dot.style.left = px + 'px';
      dot.style.top = py + 'px';
      dot.style.opacity = '1';
      var valEl = tip.children[0], dateEl = tip.children[1];
      valEl.textContent = val ? fmtNum(val.v, val.pct) : '';
      dateEl.textContent = date || '';
      var tipLeft = Math.max(34, Math.min(wrapRect.width - 34, px));
      tip.style.left = tipLeft + 'px';
      // original jaisa: tooltip box hamesha dot ke UPAR (neeche nahi).
      // line aksar chart ke upar kinare par hoti hai, isliye box ko chart
      // se thoda upar overflow karne do, taaki dot dhaka na rahe.
      var tipTop = py - 45;
      if (tipTop < -38) tipTop = -38;
      tip.style.top = tipTop + 'px';
      tip.style.opacity = '1';
    }
    function hide() {
      line.style.opacity = '0';
      dot.style.opacity = '0';
      tip.style.opacity = '0';
    }
    function pos(e) {
      if (e.touches && e.touches[0]) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      return { x: e.clientX, y: e.clientY };
    }
    overlay.addEventListener('pointerdown', function (e) {
      var chart = readChart();
      var p = pos(e);
      if (!chart) {
        // chart not readable: don't swallow the tap, forward it on release
        state = { chart: null, startX: p.x, startY: p.y, moved: false, startT: Date.now() };
        return;
      }
      state = { chart: chart, startX: p.x, startY: p.y, moved: false, startT: Date.now() };
      try { overlay.setPointerCapture(e.pointerId); } catch (err) {}
      show(p.x, p.y);
    });
    overlay.addEventListener('pointermove', function (e) {
      if (!state) return;
      var p = pos(e);
      if (Math.abs(p.x - state.startX) + Math.abs(p.y - state.startY) > 6) state.moved = true;
      if (state.moved) show(p.x, p.y);
    });
    function end(e) {
      if (!state) return;
      var wasDrag = state.moved;
      var st = state;
      state = null;
      hide();
      if (!wasDrag) {
        // plain tap: let the editor button open the editor. The button is
        // NOT inside the chart wrapper — it sits two levels up, next to the
        // ResponsiveContainer — so climb ancestors to find it.
        var btn = null, host = wrapper;
        for (var depth = 0; depth < 6 && host && !btn; depth++) {
          btn = host.querySelector('button[aria-label*="graph" i], button[aria-label*="Graph" i]');
          host = host.parentElement;
        }
        if (!btn) { var p2 = wrapper.parentElement && wrapper.parentElement.parentElement; if (p2) btn = p2.querySelector('button'); }
        if (btn) { try { btn.click(); } catch (err) {} }
      }
    }
    overlay.addEventListener('pointerup', end);
    overlay.addEventListener('pointercancel', function () { state = null; hide(); });
    overlay.addEventListener('pointerleave', function () { if (state && !state.moved) { state = null; hide(); } });
  }

  function scan(root) {
    var nodes = (root || document).querySelectorAll
      ? (root || document).querySelectorAll('.recharts-wrapper')
      : [];
    for (var i = 0; i < nodes.length; i++) attach(nodes[i]);
  }
  function init() {
    scan(document);
    setTimeout(function () { scan(document); }, 800);
    setTimeout(function () { scan(document); }, 2500);
    var obs = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n && n.nodeType === 1) {
            // the added node may be the svg INSIDE a wrapper: walk up
            var w = n.closest ? n.closest('.recharts-wrapper') : null;
            if (w) attach(w);
            if (n.classList && n.classList.contains('recharts-wrapper')) attach(n);
            else scan(n);
          }
        }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
