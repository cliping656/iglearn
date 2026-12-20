import { SizedInsightImage } from "./instagram-image-sizing-v1.js";
import { setImageSize } from "./instagram-image-size-rules-v1.js";
import { j as e } from "./radix-C00f4FfC.js";
import { r as n, e as sa, i as aa } from "./react-vendor-D1vmx4fK.js";
import {
  c as na,
  P as ra,
  X as ia,
  a as Yt,
  b as hs,
  d as oa,
  e as la,
  l as ht,
  f as ca,
  h as da,
  i as ua,
  j as ma,
  k as Wt,
  u as m,
  n as v,
  E as xa,
  o as __AeUp,
  p as Pe,
  H as gs,
  M as fs,
  R as vs,
  I as bs,
  B as ys,
  q as pa,
  r as fe,
  C as Bt,
  G as ha,
} from "./index-BGngCqsG.js";
import { A as js } from "./arrow-left-BpVb9JJH.js";
import { I as ee } from "./info-Gp2u2f0t.js";
import {
  R as Jt,
  L as Xt,
  X as Kt,
  Y as Ht,
  a as Qe,
  b as Lt,
  C as ga,
} from "./recharts-CYj5RDfw.js";
/**
 * @license lucide-react v0.462.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */ const __trimImg = async (f) => {
    try {
      if (
        !f ||
        !f.type ||
        !f.type.startsWith("image/") ||
        f.type === "image/gif" ||
        f.type === "image/svg+xml"
      )
        return f;
      const b = await createImageBitmap(f),
        W = b.width,
        H = b.height;
      if (W < 20 || H < 20) return f;
      const cv = document.createElement("canvas");
      cv.width = W;
      cv.height = H;
      const x = cv.getContext("2d");
      x.drawImage(b, 0, 0);
      const d = x.getImageData(0, 0, W, H).data,
        T = 28,
        br = d[0],
        bg = d[1],
        bb = d[2],
        bgP = (i) =>
          Math.abs(d[i] - br) <= T &&
          Math.abs(d[i + 1] - bg) <= T &&
          Math.abs(d[i + 2] - bb) <= T,
        row = (y) => {
          let n = 0;
          for (let X = 0; X < W; X++)
            if (!bgP((y * W + X) * 4)) if (++n > 2) return !1;
          return !0;
        },
        col = (X) => {
          let n = 0;
          for (let y = 0; y < H; y++)
            if (!bgP((y * W + X) * 4)) if (++n > 2) return !1;
          return !0;
        };
      let t = 0,
        bo = H - 1,
        l = 0,
        r = W - 1;
      while (t < bo && row(t)) t++;
      while (bo > t && row(bo)) bo--;
      while (l < r && col(l)) l++;
      while (r > l && col(r)) r--;
      const P = Math.round(Math.max(W, H) * 0.004);
      t = Math.max(0, t - P);
      l = Math.max(0, l - P);
      bo = Math.min(H - 1, bo + P);
      r = Math.min(W - 1, r + P);
      const cw = r - l + 1,
        ch = bo - t + 1;
      if (cw < W * 0.1 || ch < H * 0.05 || (cw >= W * 0.98 && ch >= H * 0.98))
        return f;
      const o = document.createElement("canvas");
      o.width = cw;
      o.height = ch;
      o.getContext("2d").drawImage(cv, l, t, cw, ch, 0, 0, cw, ch);
      const bl = await new Promise((z) => o.toBlob(z, "image/png"));
      if (!bl) return f;
      return new File(
        [bl],
        (f.name || "upload").replace(/\.[^.]+$/, "") + ".png",
        { type: "image/png" },
      );
    } catch {
      return f;
    }
  },
  Ae = async (f, p) => __AeUp(await __trimImg(f), p);
const _t = na("TrendingUp", [
    ["polyline", { points: "22 7 13.5 15.5 8.5 10.5 2 17", key: "126l90" }],
    ["polyline", { points: "16 7 22 7 22 13", key: "kwv8wd" }],
  ]),
  Ft = 320,
  bt = 200,
  et = 42,
  Ss = 12,
  zt = 14,
  fa = 30,
  qt = Ft - et - Ss,
  gt = bt - zt - fa,
  va = ({
    open: I,
    onClose: T,
    onSave: W,
    initialData: $,
    initialTypical: te,
    inline: A = !1,
    threeLineScale: se = !1,
    yCenter: G = 50,
    yTop: ve = 100,
  }) => {
    const R = (r) =>
        r
          .map((l, o) => ({ x: o / Math.max(1, r.length - 1), y: l.pct }))
          .filter((l) => typeof l.y == "number" && Number.isFinite(l.y)),
      [C, P] = n.useState(() => R($)),
      [w, x] = n.useState(!0),
      [ae, b] = n.useState(!1),
      [be, S] = n.useState($[0]?.t || "0:00"),
      [ye, c] = n.useState($[$.length - 1]?.t || "0:19"),
      Ue = n.useRef(null),
      F = n.useRef(null),
      Oe = n.useRef(0),
      Y = n.useRef(!1),
      je = n.useRef([]),
      ne = n.useRef(0),
      yt = (r) => !("touches" in r) && Date.now() - ne.current < 600,
      D = Math.max(1, ve),
      B = Math.min(Math.max(0, G), D),
      re = (r) => {
        if (!se) return Math.max(0, Math.min(D, r)) / D;
        const l = Math.max(0, Math.min(D, r)),
          o = l <= B ? (B === 0 ? 0 : l / B) : 1 + (l - B) / (D - B || 1);
        return Math.max(0, Math.min(1, o / 2));
      },
      tt = (r) => {
        const l = Math.max(0, Math.min(1, r));
        if (!se) return l * D;
        const o = l * 2;
        return o <= 1 ? o * B : B + (o - 1) * (D - B || 1);
      },
      _ = D,
      J = (r) => zt + gt - re(r) * gt,
      X = (r) => tt((zt + gt - r) / gt),
      q = (r) => et + r * qt,
      K = (r) => Math.max(0, Math.min(1, (r - et) / qt)),
      we = n.useCallback((r) => {
        const l = Ue.current;
        if (!l) return null;
        const o = l.getBoundingClientRect(),
          f = "touches" in r ? r.touches[0].clientX : r.clientX,
          y = "touches" in r ? r.touches[0].clientY : r.clientY;
        return {
          x: (f - o.left) * (Ft / o.width),
          y: (y - o.top) * (bt / o.height),
        };
      }, []),
      ce = (r, l) => {
        let o = -1,
          f = 22;
        return (
          C.forEach((y, U) => {
            const L = q(y.x) - r,
              N = J(y.y) - l,
              O = Math.sqrt(L * L + N * N);
            O < f && ((f = O), (o = U));
          }),
          o >= 0 ? o : null
        );
      },
      st = (r, l) => {
        if (r.length <= l) return r;
        const o = [];
        for (let f = 0; f < l; f++) {
          const y = Math.round((f / (l - 1)) * (r.length - 1));
          o.push(r[y]);
        }
        return o;
      },
      Ve = n.useCallback(
        (r) => {
          if (!w) return;
          if ("touches" in r) ne.current = Date.now();
          else if (yt(r)) return;
          r.preventDefault();
          const l = we(r);
          if (!l) return;
          const o = Date.now(),
            f = o - Oe.current < 350;
          Oe.current = o;
          const y = ce(l.x, l.y);
          if (f && y !== null && C.length > 2) {
            P((U) => U.filter((L, N) => N !== y));
            return;
          }
          if (y !== null) {
            F.current = y;
            return;
          }
          ((Y.current = !0), (je.current = [{ x: K(l.x), y: X(l.y) }]));
        },
        [w, we, C],
      ),
      Ne = n.useCallback(
        (r) => {
          if (!w) return;
          if ("touches" in r) ne.current = Date.now();
          else if (yt(r)) return;
          r.preventDefault();
          const l = we(r);
          if (l) {
            if (F.current !== null) {
              P((o) => {
                const f = F.current;
                if (f === null || !o[f]) return o;
                const y = [...o];
                return (
                  (y[f] = { x: K(l.x), y: Math.max(0, Math.min(_, X(l.y))) }),
                  y
                );
              });
              return;
            }
            if (Y.current) {
              const o = K(l.x),
                f = X(l.y);
              je.current.push({ x: o, y: Math.max(0, Math.min(_, f)) });
              const y = st(
                [...je.current].sort((U, L) => U.x - L.x),
                15,
              );
              P(y);
            }
          }
        },
        [w, we],
      ),
      Se = n.useCallback((r) => {
        if (!(r && !("touches" in r) && yt(r))) {
          if (Y.current && je.current.length > 2) {
            const l = [...je.current].sort((f, y) => f.x - y.x),
              o = st(l, 12);
            P(o);
          }
          ((F.current = null), (Y.current = !1), (je.current = []));
        }
      }, []),
      $e = async () => {
        const r = [...C].sort((L, N) => L.x - N.x);
        if (r.length < 2 || ae) return;
        const l = 25,
          o = 1 / (l - 1),
          f = r[0].x,
          y = r[r.length - 1].x,
          U = [];
        for (let L = 0; L < l; L++) {
          const N = L / (l - 1);
          let O = 0;
          if (N < f - o / 2 || N > y + o / 2) O = null;
          else if (N <= f) O = r[0].y;
          else if (N >= y) O = r[r.length - 1].y;
          else {
            let z = 0;
            for (let V = 0; V < r.length - 1; V++)
              if (r[V].x <= N && r[V + 1].x >= N) {
                z = V;
                break;
              }
            const Ce = (N - r[z].x) / (r[z + 1].x - r[z].x);
            O = r[z].y + Ce * (r[z + 1].y - r[z].y);
          }
          U.push({
            t: L === 0 ? be : L === l - 1 ? ye : "",
            pct: O === null ? null : Math.round(O),
          });
        }
        b(!0);
        try {
          (await W(U, te)) !== !1 && T();
        } finally {
          b(!1);
        }
      },
      Ge = [...C].sort((r, l) => r.x - l.x),
      ke = Ge.map(
        (r, l) =>
          `${l === 0 ? "M" : "L"} ${q(r.x).toFixed(1)} ${J(r.y).toFixed(1)}`,
      ).join(" ");
    if (!I) return null;
    const at = e.jsxs(e.Fragment, {
      children: [
        e.jsxs("div", {
          className: `flex items-center justify-between ${A ? "pt-3 pb-2" : "px-4 pt-4 pb-2"}`,
          children: [
            e.jsxs("div", {
              className: "flex items-center gap-2",
              children: [
                e.jsx(ra, { size: 14, className: "text-muted-foreground" }),
                e.jsx("span", {
                  className: "text-[13px] font-semibold text-foreground",
                  children: "Edit Graph",
                }),
                w &&
                  e.jsx("span", {
                    className:
                      "text-[9px] font-medium px-1.5 py-0.5 rounded-full border border-border text-muted-foreground",
                    children: "Draw",
                  }),
              ],
            }),
            e.jsxs("div", {
              className: "flex items-center gap-2",
              children: [
                e.jsxs("div", {
                  className: "flex items-center gap-1.5",
                  children: [
                    e.jsx("span", {
                      className: "text-[11px] text-muted-foreground",
                      children: "Draw",
                    }),
                    e.jsx("button", {
                      onClick: () => x(!w),
                      className: `w-8 h-[18px] rounded-full transition-colors relative ${w ? "bg-foreground" : "bg-secondary"}`,
                      children: e.jsx("div", {
                        className: `absolute top-[2px] w-[14px] h-[14px] rounded-full transition-transform ${w ? "bg-background translate-x-[16px]" : "bg-muted-foreground translate-x-[2px]"}`,
                      }),
                    }),
                  ],
                }),
                e.jsx("button", {
                  onClick: T,
                  className: "text-muted-foreground",
                  children: e.jsx(ia, { size: 16 }),
                }),
              ],
            }),
          ],
        }),
        e.jsx("p", {
          className: "text-[10px] text-muted-foreground mb-2",
          children: w
            ? "Draw a curve freely • Tap points to adjust • Double-tap to remove"
            : "Auto-generated from retention • Turn on Draw to edit manually",
        }),
        e.jsxs("div", {
          className: "flex gap-1.5 mb-2",
          children: [
            e.jsx("input", {
              value: be,
              onChange: (r) => S(r.target.value),
              className:
                "flex-1 bg-secondary rounded-lg px-2 py-1 text-[11px] text-foreground outline-none text-center",
              placeholder: "0:00",
            }),
            e.jsx("input", {
              value: ye,
              onChange: (r) => c(r.target.value),
              className:
                "flex-1 bg-secondary rounded-lg px-2 py-1 text-[11px] text-foreground outline-none text-center",
              placeholder: "0:19",
            }),
          ],
        }),
        e.jsx("div", {
          className:
            "rounded-xl overflow-hidden border border-border bg-secondary/20 mb-2",
          children: e.jsxs("svg", {
            ref: Ue,
            viewBox: `0 0 ${Ft} ${bt}`,
            className: "w-full touch-none select-none",
            style: { minHeight: A ? 150 : 180 },
            onMouseDown: Ve,
            onMouseMove: Ne,
            onMouseUp: Se,
            onMouseLeave: Se,
            onTouchStart: Ve,
            onTouchMove: Ne,
            onTouchEnd: Se,
            children: [
              [0, 0.5, 1]
                .map((r) => tt(r))
                .map((r, l) =>
                  e.jsxs(
                    "g",
                    {
                      children: [
                        e.jsx("line", {
                          x1: et,
                          y1: J(r),
                          x2: Ft - Ss,
                          y2: J(r),
                          stroke: "hsl(var(--border))",
                          strokeOpacity: 0.3,
                          strokeWidth: 0.5,
                        }),
                        e.jsx("text", {
                          x: et - 5,
                          y: J(r) + 3,
                          textAnchor: "end",
                          fontSize: 9,
                          fill: "hsl(var(--muted-foreground))",
                          opacity: 0.7,
                          children: r === 0 ? "0" : `${Math.round(r)}%`,
                        }),
                      ],
                    },
                    l,
                  ),
                ),
              e.jsx("rect", {
                x: et,
                y: zt,
                width: qt,
                height: gt,
                fill: "none",
                stroke: "hsl(var(--border))",
                strokeOpacity: 0.2,
                strokeWidth: 0.5,
              }),
              e.jsx("text", {
                x: q(0),
                y: bt - 6,
                textAnchor: "middle",
                fontSize: 9,
                fill: "hsl(var(--muted-foreground))",
                opacity: 0.7,
                children: be,
              }),
              e.jsx("text", {
                x: q(1),
                y: bt - 6,
                textAnchor: "middle",
                fontSize: 9,
                fill: "hsl(var(--muted-foreground))",
                opacity: 0.7,
                children: ye,
              }),
              w &&
                e.jsx("path", {
                  d: ke,
                  fill: "none",
                  stroke: "#E040FB",
                  strokeWidth: 8,
                  opacity: 0.12,
                  strokeLinecap: "round",
                  strokeLinejoin: "round",
                }),
              e.jsx("path", {
                d: ke,
                fill: "none",
                stroke: "#E040FB",
                strokeWidth: 2.5,
                strokeLinecap: "round",
                strokeLinejoin: "round",
              }),
              Ge.map((r, l) =>
                e.jsxs(
                  "g",
                  {
                    children: [
                      w &&
                        e.jsx("circle", {
                          cx: q(r.x),
                          cy: J(r.y),
                          r: 7,
                          fill: "none",
                          stroke: "#E040FB",
                          strokeWidth: 1.5,
                          opacity: 0.4,
                        }),
                      e.jsx("circle", {
                        cx: q(r.x),
                        cy: J(r.y),
                        r: w ? 4 : 3,
                        fill: "#E040FB",
                        stroke: "hsl(var(--background))",
                        strokeWidth: 1.5,
                      }),
                      w &&
                        e.jsx("circle", {
                          cx: q(r.x),
                          cy: J(r.y),
                          r: 16,
                          fill: "transparent",
                          className: "cursor-grab active:cursor-grabbing",
                        }),
                    ],
                  },
                  l,
                ),
              ),
            ],
          }),
        }),
        e.jsxs("div", {
          className: "flex gap-2",
          children: [
            e.jsx("button", {
              onClick: T,
              className:
                "flex-1 py-2 rounded-lg border border-border text-foreground text-[13px] font-semibold",
              children: "Cancel",
            }),
            e.jsx("button", {
              onClick: $e,
              disabled: ae || C.length < 2,
              className:
                "flex-1 py-2 rounded-lg bg-[hsl(var(--ig-blue))] text-white text-[13px] font-semibold disabled:opacity-60",
              children: ae ? "Saving…" : "Save Changes",
            }),
          ],
        }),
      ],
    });
    return A
      ? e.jsx("div", {
          className: "mt-3 pt-3 border-t border-border/30",
          children: at,
        })
      : e.jsx("div", {
          className:
            "fixed inset-0 z-[100] bg-black/70 flex items-end justify-center",
          onClick: T,
          children: e.jsx("div", {
            className:
              "w-full max-w-[420px] bg-background rounded-t-2xl pb-8 px-4 animate-in slide-in-from-bottom",
            onClick: (r) => r.stopPropagation(),
            children: at,
          }),
        });
  },
  ba = (I) => {
    let T = I;
    return () => ((T = (T * 16807 + 0) % 2147483647), (T - 1) / 2147483646);
  },
  ya = (I, T, W, $) => {
    const te = {
        Jan: 0,
        Feb: 1,
        Mar: 2,
        Apr: 3,
        May: 4,
        Jun: 5,
        Jul: 6,
        Aug: 7,
        Sep: 8,
        Oct: 9,
        Nov: 10,
        Dec: 11,
      },
      A = W.trim().split(" "),
      se = parseInt(A[0]) || 1,
      G = A[1] || "Jan",
      ve = te[G] ?? 0,
      R = new Date(2025, ve, se),
      C = ba(T + I + 7),
      P = 5,
      w = [],
      x = I,
      ae = $ ?? Math.round(x * 0.55),
      b = [0, 0.55, 1, 0.65, 0.15],
      be = [0, 0.45, 0.75, 0.9, 0.95];
    for (let S = 0; S < P; S++) {
      const ye = S === 0 ? 0 : Math.round((S * 22) / (P - 1)),
        c = new Date(R);
      c.setDate(c.getDate() + ye);
      const Ue = [
          "Jan",
          "Feb",
          "Mar",
          "Apr",
          "May",
          "Jun",
          "Jul",
          "Aug",
          "Sep",
          "Oct",
          "Nov",
          "Dec",
        ],
        F =
          S === 0 || S === 2 || S === 4
            ? `${c.getDate()} ${Ue[c.getMonth()]}`
            : "",
        Oe = S === 0 ? 0 : b[S] * (0.9 + C() * 0.2),
        Y = S === 0 ? 0 : be[S] * (0.85 + C() * 0.3);
      w.push({
        day: F,
        thisReel: Math.round(x * Oe),
        typical: Math.round(ae * Y),
      });
    }
    return w;
  },
  ft = (I) => {
    const T = {
        Jan: 0,
        Feb: 1,
        Mar: 2,
        Apr: 3,
        May: 4,
        Jun: 5,
        Jul: 6,
        Aug: 7,
        Sep: 8,
        Oct: 9,
        Nov: 10,
        Dec: 11,
        January: 0,
        February: 1,
        March: 2,
        April: 3,
        June: 5,
        July: 6,
        August: 7,
        September: 8,
        October: 9,
        November: 10,
        December: 11,
      },
      W = I.trim().split(" "),
      $ = parseInt(W[0]) || 1,
      te = W[1] || "Jan",
      A = T[te] ?? T[te.slice(0, 3)] ?? 0,
      se = new Date(2025, A, $),
      G = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
      ];
    return [0, 11, 22].map((R) => {
      const C = new Date(se);
      return (C.setDate(C.getDate() + R), `${C.getDate()} ${G[C.getMonth()]}`);
    });
  },
  ws = [
    { name: "India", pct: 54.1 },
    { name: "Iran", pct: 19.9 },
    { name: "Uzbekistan", pct: 5.7 },
    { name: "Türkiye", pct: 2.6 },
    { name: "Kazakhstan", pct: 1.6 },
  ],
  Ns = [
    { range: "13-17", pct: 32.3 },
    { range: "18-24", pct: 35.9 },
    { range: "25-34", pct: 20.2 },
    { range: "35-44", pct: 7.1 },
    { range: "45-54", pct: 2.3 },
    { range: "55-64", pct: 0.8 },
    { range: "65+", pct: 1.4 },
  ],
  vt = (I) => Array.isArray(I) && I.length > 0,
  Oa = () => {
    const I = sa(),
      { id: T } = aa(),
      [W, $] = n.useState(0);
    n.useEffect(() => {
      $(0);
      const t = setTimeout(() => $(1), 450),
        s = setTimeout(() => $(2), 1400);
      return () => {
        (clearTimeout(t), clearTimeout(s));
      };
    }, [T]);
    const te = new URLSearchParams(window.location.search),
      A = te.get("account") || "just4abhii",
      se = te.get("media") || "",
      G = Yt[A] || Yt.just4abhii || Object.values(Yt)[0],
      ve = Math.max(0, parseInt(T || "0") || 0),
      R =
        A === "just4abhii" ||
        G?.profile === hs ||
        A.toLowerCase() === (hs.username || "").toLowerCase(),
      C = oa(A, R),
      P = la(G?.profile?.username || A),
      w = R ? ht() : null,
      x = (() => {
        if (!se || !w) return ve;
        const t = w.findIndex((s) => s.sourceId === se);
        return t >= 0 ? t : ve;
      })(),
      ae = w?.[x]?.sourceId,
      [b, be] = n.useState(() => ca(C, x, ae)),
      S = G?.posts?.[x] || G?.posts?.[0],
      ye =
        R && w?.[x]
          ? w[x]
          : {
              thumbnail: S?.thumbnail,
              videoUrl: S?.videoUrl,
              caption: S?.caption,
              insights: {
                views: S?.views,
                likes: S?.likes,
                comments: S?.comments,
              },
            },
      c = da(ye, b);
    console.log(
      "[Insights] isMain:",
      R,
      "postIndex:",
      x,
      "graphStartDate:",
      c?.graphStartDate,
      "views:",
      c?.insights?.views,
      "caption:",
      c?.caption?.slice(0, 20),
    );
    const Ue = () => {
        if (c?.thumbnail) return c.thumbnail;
        if (c?.videoUrl?.includes("streamable.com")) {
          const t = c.videoUrl.match(
            /streamable\.com\/(?:e\/|o\/)?([a-zA-Z0-9]+)/,
          );
          return `https://cdn-cf-east.streamable.com/image/${t ? t[1] : c.videoUrl.split("/").pop()}.jpg`;
        }
        return S?.thumbnail;
      },
      [F, Oe] = n.useState(Ue()),
      [Y, je] = n.useState(c?.videoUrl || ""),
      [ne, yt] = n.useState(c?.caption || "❤️🤍..."),
      [D, B] = n.useState(c?.retentionImage || ""),
      [re, tt] = n.useState(c?.viewsGraphImage || ""),
      [_, J] = n.useState(c?.sourcesImage || ""),
      [X, q] = n.useState(c?.actionsImage || ""),
      [K, we] = n.useState(c?.interactionsImage || ""),
      [ce, st] = n.useState(c?.impactsImage || ""),
      [imageSizes, updateImageSizes] = n.useState(b?.imageSizes || c?.imageSizes || {}),
      [Ve, Ne] = n.useState(!1),
      [Se, $e] = n.useState(!1),
      [Ge, ke] = n.useState(!1),
      at = n.useRef(null),
      r = n.useRef(null),
      l = n.useRef(null),
      o = c?.insights || null,
      [f, y] = n.useState("All"),
      [U, L] = n.useState("Age"),
      [N, O] = n.useState(Math.max(0, Number(o?.views) || 0)),
      [z, Ce] = n.useState(Math.max(0, Number(o?.likes) || 0)),
      [V, nt] = n.useState(o?.comments ?? 11),
      [Me, rt] = n.useState(o?.shares ?? 2),
      [Ee, it] = n.useState(o?.saves ?? 8),
      [Ie, ot] = n.useState(o?.reposts ?? 0),
      [lt, Zt] = n.useState(
        Number.isFinite(b?.followerViewsPct)
          ? Number(b.followerViewsPct)
          : Number.isFinite(o?.followerViewsPct) &&
              (o.followerViewsPct > 0 || b != null)
            ? Number(o.followerViewsPct)
            : 36,
      ),
      [de, ks] = n.useState(
        Number.isFinite(b?.genderMale)
          ? Number(b.genderMale)
          : o?.genderMale && o.genderMale > 0
            ? o.genderMale
            : 56,
      ),
      [jt, ja] = n.useState(o?.viewRatePast3Sec ?? 42),
      [ue, Cs] = n.useState(
        c?.graphStartDate || o?.viewsOverTime?.[0]?.day || "23 Jan",
      ),
      [wt, wa] = n.useState(
        c?.displayDate || c?.graphStartDate || "5 February",
      ),
      [Nt, Na] = n.useState(c?.duration || "0:10"),
      [d, H] = n.useState(!1),
      [Ms, St] = n.useState(!1),
      [kt, Qt] = n.useState(!1),
      [Z, Es] = n.useState(() => {
        const t = o?.viewsOverTime;
        return Array.isArray(t) &&
          t.length >= 5 &&
          t.some((s) => typeof s?.thisReel == "number")
          ? t.map((s) => ({
              day: s.day ?? "",
              thisReel: typeof s.thisReel == "number" ? s.thisReel : null,
              typical: typeof s.typical == "number" ? s.typical : null,
            }))
          : null;
      }),
      [Ye, Sa] = n.useState(
        c?.editTypicalTop ?? Math.round((o?.views ?? 1e3) * 0.55),
      );
    n.useState(null);
    const [Ct, ka] = n.useState(o?.watchTime || "1h 3m 53s"),
      [We, Is] = n.useState(o?.avgWatchTime || "6 sec"),
      [Te, Ts] = n.useState(o?.skipRate ?? 28.2),
      [ct, Ca] = n.useState(o?.typicalSkipRate ?? 54.7),
      // FIX 2026-12-08: rates are independent fields, NOT count/views.
      // Editing a % must save exactly what was typed and must never
      // rewrite likes/comments/shares/saves/reposts (top numbers).
      // First open of an old reel falls back to the derived value.
      [shareRateV, setShareRateV] = n.useState(() => Number.isFinite(b?.shareRate) ? Number(b.shareRate) : Number.isFinite(o?.shareRate) ? Number(o.shareRate) : N > 0 ? Number(((Me / N) * 100).toFixed(2)) : 0),
      [likeRateV, setLikeRateV] = n.useState(() => Number.isFinite(b?.likeRate) ? Number(b.likeRate) : Number.isFinite(o?.likeRate) ? Number(o.likeRate) : N > 0 ? Number(((z / N) * 100).toFixed(2)) : 0),
      [saveRateV, setSaveRateV] = n.useState(() => Number.isFinite(b?.saveRate) ? Number(b.saveRate) : Number.isFinite(o?.saveRate) ? Number(o.saveRate) : N > 0 ? Number(((Ee / N) * 100).toFixed(2)) : 0),
      [repostRateV, setRepostRateV] = n.useState(() => Number.isFinite(b?.repostRate) ? Number(b.repostRate) : Number.isFinite(o?.repostRate) ? Number(o.repostRate) : N > 0 ? Number(((Ie / N) * 100).toFixed(2)) : 0),
      [commentRateV, setCommentRateV] = n.useState(() => Number.isFinite(b?.commentRate) ? Number(b.commentRate) : Number.isFinite(o?.commentRate) ? Number(o.commentRate) : N > 0 ? Number(((V / N) * 100).toFixed(2)) : 0),
      [Be, Rs] = n.useState(
        o?.retentionCurve || [
          { t: "0:00", pct: 100 },
          { t: "", pct: 68 },
          { t: "0:12", pct: 42 },
          { t: "", pct: 2 },
          { t: "0:19", pct: 2 },
        ],
      ),
      [Je, Ds] = n.useState(
        o?.engagementCurve ||
          c?.engagementCurve ||
          o?.retentionCurve || [
            { t: "0:00", pct: 68 },
            { t: "", pct: 0 },
            { t: "", pct: 18 },
            { t: "", pct: 0 },
            { t: "0:30", pct: 0 },
          ],
      ),
      [dt, Ls] = n.useState(
        o?.typicalRetentionCurve || [
          { t: "0:00", pct: 100 },
          { t: "", pct: 55 },
          { t: "", pct: 32 },
          { t: "", pct: 15 },
          { t: "0:19", pct: 8 },
        ],
      ),
      [Mt, At] = n.useState(!1),
      [Xe, es] = n.useState("retention"),
      [me, Fs] = n.useState(c?.yCenter ?? 500),
      [xe, zs] = n.useState(c?.yTop ?? 1e3),
      [pe, As] = n.useState(c?.yCenterLabel || ""),
      [he, Ps] = n.useState(c?.yTopLabel || ""),
      [Re, Us] = n.useState(c?.engagementYCenter ?? 35),
      [De, Os] = n.useState(c?.engagementYTop ?? 70),
      [Le, Vs] = n.useState(c?.retentionYCenter ?? 50),
      [ge, $s] = n.useState(c?.retentionYTop ?? 100),
      [ie, Pt] = n.useState(() => {
        if (b?.xDate1 !== void 0 && b.xDate1 !== null) return String(b.xDate1);
        const t = o?.viewsOverTime;
        return t && t.length >= 5 && t[0].day
          ? t[0].day
          : ft(c?.graphStartDate || t?.[0]?.day || "23 Jan")[0];
      }),
      [oe, Ut] = n.useState(() => {
        if (b?.xDate2 !== void 0 && b.xDate2 !== null) return String(b.xDate2);
        const t = o?.viewsOverTime;
        if (t && t.length >= 3) {
          const a = Math.floor((t.length - 1) / 2);
          if (t[a]?.day) return t[a].day;
          if (t[2]?.day) return t[2].day;
        }
        return ft(c?.graphStartDate || t?.[0]?.day || "23 Jan")[1];
      }),
      [le, Ot] = n.useState(() => {
        if (b?.xDate3 !== void 0 && b.xDate3 !== null) return String(b.xDate3);
        const t = o?.viewsOverTime;
        if (t && t.length >= 3) {
          const a = t.length - 1;
          if (t[a]?.day) return t[a].day;
          if (t[4]?.day) return t[4].day;
        }
        return ft(c?.graphStartDate || t?.[0]?.day || "23 Jan")[2];
      }),
      [Q, Ma] = n.useState(c?.timeRangeMode || "custom"),
      [Gs, Ea] = n.useState(() => ua(C, x)),
      [Ke, ts] = n.useState(vt(o?.countries) ? o.countries : ws),
      [Fe, Ys] = n.useState(vt(o?.ageGroups) ? o.ageGroups : Ns),
      [ze, ss] = n.useState(
        vt(o?.sources)
          ? o.sources
          : [
              { name: "Feed", pct: 63.4 },
              { name: "Reels tab", pct: 11.1 },
              { name: "Stories", pct: 10.6 },
              { name: "Explore", pct: 7.4 },
            ],
      ),
      [ut, Ws] = n.useState(o?.accountsReached ?? 567),
      [mt, as] = n.useState(o?.follows ?? 0),
      [Et, ns] = n.useState(c?.interactions ?? null),
      [rs, Ia] = n.useState(c?.monetisationStatus || "Not monetising"),
      [is, Ta] = n.useState(c?.typicalViewRate ?? 41.1),
      [He, Bs] = n.useState(c?.profileVisits ?? 0),
      [It, Ra] = n.useState(
        c?.audienceText ??
          "Audience demographics, such as top locations, age ranges and gender, are not available because fewer than 100 accounts interacted with your content during the selected time period.",
      ),
      [xt, Js] = n.useState("Overview"),
      Tt = n.useRef(null),
      k = n.useCallback(
        async (t) => {
          const s = {
            sourceUsername: G.profile.username,
            views: N,
            likes: z,
            comments: V,
            shares: Me,
            saves: Ee,
            reposts: Ie,
            followerViewsPct: lt,
            genderMale: de,
            viewRatePast3Sec: jt,
            typicalViewRate: is,
            monetisationStatus: rs,
            graphStartDate: ue,
            displayDate: wt,
            duration: Nt,
            watchTime: Ct,
            avgWatchTime: We,
            skipRate: Te,
            typicalSkipRate: ct,
            shareRate: shareRateV,
            likeRate: likeRateV,
            saveRate: saveRateV,
            repostRate: repostRateV,
            commentRate: commentRateV,
            retentionCurve: Be,
            engagementCurve: Je,
            typicalRetentionCurve: dt,
            customGraphData: Z,
            yCenter: me,
            yTop: xe,
            yCenterLabel: pe,
            yTopLabel: he,
            engagementYCenter: Re,
            engagementYTop: De,
            retentionYCenter: Le,
            retentionYTop: ge,
            editTypicalTop: Ye,
            xDate1: ie,
            xDate2: oe,
            xDate3: le,
            timeRangeMode: Q,
            sources: ze,
            countries: Ke,
            ageGroups: Fe,
            accountsReached: ut,
            follows: mt,
            interactions: Et,
            profileVisits: He,
            audienceText: It,
            thumbnail: F,
            videoUrl: Y,
            caption: ne,
            retentionImage: D,
            viewsGraphImage: re,
            sourcesImage: _,
            actionsImage: X,
            interactionsImage: K,
            impactsImage: ce,
            imageSizes,
            ...t,
          };
          try {
            if (!(await ma(C, x, s, ae)))
              throw new Error("Unable to save reel override");
            be((i) => ({ ...(i ?? {}), ...s }));
            try {
              window.dispatchEvent(
                new CustomEvent("reel-insights-updated", {
                  detail: {
                    index: x,
                    data: s,
                    source: "self-insights",
                    scope: P,
                  },
                }),
              );
            } catch {}
          } catch (a) {
            return (console.warn("[ReelInsights] Save failed:", a), !1);
          }
          return !0;
        },
        [
          N,
          z,
          V,
          Me,
          Ee,
          Ie,
          lt,
          de,
          jt,
          is,
          rs,
          ue,
          wt,
          Nt,
          Ct,
          We,
          Te,
          ct,
          shareRateV,
          likeRateV,
          saveRateV,
          repostRateV,
          commentRateV,
          Be,
          Je,
          dt,
          Z,
          me,
          xe,
          pe,
          he,
          Re,
          De,
          Le,
          ge,
          Ye,
          ie,
          oe,
          le,
          Q,
          ze,
          Ke,
          Fe,
          ut,
          mt,
          Et,
          He,
          It,
          F,
          Y,
          ne,
          D,
          re,
          _,
          X,
          K,
          ce,
          imageSizes,
          G.profile.username,
          C,
          P,
          x,
          ae,
        ],
      );
    n.useEffect(() => {
      const t = (s) => {
        const i = s.detail || {};
        if (
          (i.scope && i.scope !== P) ||
          (i.index != null && i.index !== x) ||
          i.source === "self-insights" ||
          d
        )
          return;
        const u = i.updates || i.data;
        if (u)
          (u.views != null && O(u.views),
            u.likes != null && Ce(u.likes),
            u.comments != null && nt(u.comments),
            u.shares != null && rt(u.shares),
            u.saves != null && it(u.saves),
            u.reposts != null && ot(u.reposts),
            u.interactions != null && ns(u.interactions));
        else
          try {
            const p = ht()?.[x],
              M = p?.insights;
            M &&
              (typeof M.views == "number" && M.views > 0 && O(M.views),
              typeof M.likes == "number" && M.likes > 0 && Ce(M.likes),
              typeof M.comments == "number" && nt(M.comments),
              typeof M.shares == "number" && rt(M.shares),
              typeof M.saves == "number" && it(M.saves),
              typeof M.reposts == "number" && ot(M.reposts),
              typeof p.interactions == "number" && ns(p.interactions));
          } catch {}
      };
      return (
        window.addEventListener("reel-insights-updated", t),
        () => window.removeEventListener("reel-insights-updated", t)
      );
    }, [x, d, P]);
    const Xs = (() => {
        const t = o?.viewsOverTime;
        if (!t || t.length < 5) return !1;
        const s = ft(c?.graphStartDate || t[0]?.day || "23 Jan");
        return (
          (t[0].day && t[0].day !== s[0]) ||
          (t[2].day && t[2].day !== s[1]) ||
          (t[4].day && t[4].day !== s[2])
        );
      })(),
      Vt = n.useRef(
        !!Xs ||
          b?.xDate1 !== void 0 ||
          b?.xDate2 !== void 0 ||
          b?.xDate3 !== void 0,
      );
    n.useEffect(() => {
      if (Q === "custom" && !Vt.current) {
        const t = ft(ue);
        (Pt(t[0]), Ut(t[1]), Ot(t[2]));
      }
    }, [ue]);
    const [E, h] = n.useState(null);
    (n.useRef(null), n.useRef(!1));
    const g = N,
      os = z,
      ls = V,
      cs = Me,
      ds = Ee,
      us = Ie,
      _e = lt,
      pt = 100 - _e,
      Ks = We,
      $t = vt(Ke) ? Ke : ws,
      Hs = vt(Fe) ? Fe : Ns,
      _s = ze.slice(0, 4),
      ms = ut,
      Rt = mt,
      Gt = n.useMemo(
        () =>
          Q === "12h"
            ? ["0h", "6h", "12h"]
            : Q === "24h"
              ? ["0h", "12h", "24h"]
              : [ie, oe, le],
        [Q, ie, oe, le],
      ),
      qe = n.useMemo(() => {
        if (Z) {
          const s = Z.length - 1,
            a = Math.floor(s / 2);
          return Z.map((u, j) => {
            const p = j === 0 ? 0 : j === a ? 1 : j === s ? 2 : -1;
            return { ...u, day: p >= 0 ? Gt[p] : "" };
          });
        }
        return ya(N, x, ue, Ye).map((s, a) => {
          const i = a === 0 ? 0 : a === 2 ? 1 : a === 4 ? 2 : -1;
          return { ...s, day: i >= 0 ? Gt[i] : "" };
        });
      }, [Z, N, x, ue, Ye, Gt]),
      qs = n.useMemo(() => {
        const t = _e / 100;
        return qe.map((s) => ({
          ...s,
          thisReel: s.thisReel == null ? null : Math.round(s.thisReel * t),
          typical: s.typical == null ? null : Math.round(s.typical * t),
        }));
      }, [qe, _e]),
      Zs = n.useMemo(() => {
        const t = pt / 100;
        return qe.map((s) => ({
          ...s,
          thisReel: s.thisReel == null ? null : Math.round(s.thisReel * t),
          typical: s.typical == null ? null : Math.round(s.typical * t),
        }));
      }, [qe, pt]),
      Qs = f === "Followers" ? qs : f === "Non-followers" ? Zs : qe,
      Ze = (t) => {
        if (!Number.isFinite(t)) return String(t);
        const s = Math.abs(t);
        return s >= 1e12
          ? (t / 1e12).toFixed(s >= 1e13 ? 0 : 1).replace(/\.0$/, "") + "T"
          : s >= 1e9
            ? (t / 1e9).toFixed(s >= 1e10 ? 0 : 1).replace(/\.0$/, "") + "B"
            : t >= 1e3
              ? t.toLocaleString()
              : String(t);
      },
      Dt = n.useCallback(() => {
        if (!R) return;
        const t = ht(),
          s = t[x];
        if (s) {
          if (
            ((s.insights = {
              ...s.insights,
              views: N,
              likes: z,
              comments: V,
              shares: Me,
              saves: Ee,
              reposts: Ie,
              followerViewsPct: lt,
              genderMale: de,
              genderFemale: 100 - de,
              viewRatePast3Sec: jt,
              skipRate: Te,
              typicalSkipRate: ct,
              shareRate: shareRateV,
              likeRate: likeRateV,
              saveRate: saveRateV,
              repostRate: repostRateV,
              commentRate: commentRateV,
              retentionCurve: Be,
              engagementCurve: Je,
              watchTime: Ct,
              avgWatchTime: We,
              sources: ze,
              countries: Ke,
              ageGroups: Fe,
              accountsReached: ut,
              follows: mt,
              typicalRetentionCurve: dt,
            }),
            (s.graphStartDate = ue),
            (s.displayDate = wt),
            (s.duration = Nt),
            (s.editTypicalTop = Ye),
            (s.timeRangeMode = Q),
            (s.interactions = Et),
            (s.profileVisits = He),
            (s.audienceText = It),
            (s.retentionImage = D),
            (s.viewsGraphImage = re),
            (s.sourcesImage = _),
            (s.actionsImage = X),
            (s.interactionsImage = K),
            (s.impactsImage = ce),
            (s.imageSizes = imageSizes),
            s.insights.viewsOverTime && s.insights.viewsOverTime.length >= 3)
          ) {
            const a = s.insights.viewsOverTime,
              i = a.length - 1,
              u = Math.floor(i / 2);
            ((a[0].day = ie), (a[u].day = oe), (a[i].day = le));
          }
          if (Z) {
            const a = Z.length - 1,
              i = Math.floor(a / 2);
            s.insights.viewsOverTime = Z.map((u, j) => {
              const p = j === 0 ? 0 : j === i ? 1 : j === a ? 2 : -1;
              return {
                ...u,
                day: p === 0 ? ie : p === 1 ? oe : p === 2 ? le : "",
              };
            });
          }
          ((s.yCenter = me),
            (s.yTop = xe),
            (s.yCenterLabel = pe),
            (s.yTopLabel = he),
            (s.engagementYCenter = Re),
            (s.engagementYTop = De),
            (s.retentionYCenter = Le),
            (s.retentionYTop = ge),
            F !== void 0 && (s.thumbnail = F),
            ne !== void 0 && (s.caption = ne),
            Y !== void 0 && (s.videoUrl = Y),
            (t[x] = s),
            Wt(t));
          try {
            window.dispatchEvent(
              new CustomEvent("reel-insights-updated", {
                detail: { index: x, source: "self-insights", scope: P },
              }),
            );
          } catch {}
          console.log("[InsightsPersist] Saved edits for reel", x);
        }
      }, [
        R,
        x,
        P,
        N,
        z,
        V,
        Me,
        Ee,
        Ie,
        lt,
        de,
        jt,
        ue,
        wt,
        Nt,
        ie,
        oe,
        le,
        Z,
        me,
        xe,
        pe,
        he,
        Re,
        De,
        Le,
        ge,
        Ye,
        Q,
        Te,
        ct,
        shareRateV,
        likeRateV,
        saveRateV,
        repostRateV,
        commentRateV,
        Be,
        Je,
        dt,
        Ct,
        We,
        ze,
        Ke,
        Fe,
        ut,
        mt,
        Et,
        He,
        It,
        D,
        re,
        _,
        X,
        K,
        ce,
        imageSizes,
        F,
        ne,
        Y,
      ]),
      ea = n.useCallback(
        (t, s) => {
          if (!R) return;
          const a = ht(),
            i = a[x];
          if (!i) return;
          const u = t.length - 1,
            j = Math.floor(u / 2);
          ((i.insights = {
            ...i.insights,
            viewsOverTime: t.map((p, M) => ({
              ...p,
              day: M === 0 ? s[0] : M === j ? s[1] : M === u ? s[2] : "",
            })),
          }),
            (i.graphStartDate = s[0]),
            (i.timeRangeMode = Q),
            (a[x] = i),
            Wt(a));
        },
        [R, x, Q],
      ),
      xs = n.useCallback(
        (t) => {
          if (!R) return;
          const s = ht(),
            a = s[x];
          a && ((a.insights = { ...a.insights, ...t }), (s[x] = a), Wt(s));
        },
        [R, x],
      ),
      ps = n.useRef(!1);
    n.useEffect(() => {
      if (!ps.current) {
        ps.current = !0;
        return;
      }
      const t = setTimeout(() => {
        (Dt(), k());
      }, 350);
      return () => clearTimeout(t);
    }, [Dt, k]);
    const [ta, Da] = n.useState(!1);
    return (
      n.useEffect(() => {
        const t = () => {
            Tt.current && (clearTimeout(Tt.current), (Tt.current = null));
          },
          s = (i) => {
            if (kt || Mt || E) return;
            const u = i.target;
            u?.closest &&
              (u.closest("button") ||
                u.closest("input") ||
                u.closest("[data-no-longpress]") ||
                (t(),
                (Tt.current = setTimeout(() => {
                  H((j) => (m.info(j ? "View mode" : "Edit mode active"), !j));
                }, 900))));
          },
          a = document.getElementById("insights-main");
        if (a)
          return (
            a.addEventListener("mousedown", s),
            a.addEventListener("mouseup", t),
            a.addEventListener("mouseleave", t),
            a.addEventListener("touchstart", s, { passive: !0 }),
            a.addEventListener("touchmove", t, { passive: !0 }),
            a.addEventListener("touchend", t),
            a.addEventListener("touchcancel", t),
            window.addEventListener("scroll", t, { passive: !0 }),
            () => {
              (a.removeEventListener("mousedown", s),
                a.removeEventListener("mouseup", t),
                a.removeEventListener("mouseleave", t),
                a.removeEventListener("touchstart", s),
                a.removeEventListener("touchmove", t),
                a.removeEventListener("touchend", t),
                a.removeEventListener("touchcancel", t),
                window.removeEventListener("scroll", t),
                t());
            }
          );
      }, [kt, Mt, E]),
      ta
        ? e.jsxs("div", {
            className: "pb-20 min-h-screen bg-background flex flex-col",
            children: [
              e.jsxs("header", {
                className:
                  "sticky top-0 z-40 flex items-center justify-between px-4 py-3.5 bg-background",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center gap-5",
                    children: [
                      e.jsx("button", {
                        onClick: () => {
                          window.history.length > 1 ? I(-1) : I("/profile");
                        },
                        className: "text-foreground",
                        children: e.jsx(js, { size: 22, strokeWidth: 1.8 }),
                      }),
                      e.jsx("h1", {
                        className: "text-[17px] font-semibold text-foreground",
                        children: "Reel insights",
                      }),
                    ],
                  }),
                  e.jsx("div", { className: "w-[29px] h-[29px] shrink-0" }),
                ],
              }),
              e.jsx("div", {
                className: "flex-1 flex items-center justify-center",
                children: e.jsx("div", {
                  className:
                    "h-7 w-7 rounded-full border-[1.5px] border-muted-foreground/25 border-t-muted-foreground/60 animate-spin",
                }),
              }),
            ],
          })
        : e.jsxs("div", {
            id: "insights-main",
            className: "pb-4 bg-background",
            children: [
              e.jsxs("header", {
                className:
                  "sticky top-0 z-40 flex items-center justify-between px-4 py-3.5 bg-background",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center gap-5",
                    children: [
                      e.jsx("button", {
                        onClick: () => {
                          (Dt(),
                            k(),
                            window.history.length > 1 ? I(-1) : I("/profile"));
                        },
                        className: "text-foreground",
                        children: e.jsx(js, { size: 22, strokeWidth: 1.8 }),
                      }),
                      e.jsx("h1", {
                        className: "text-[17px] font-semibold text-foreground",
                        onClick: () => {
                          d || (H(!0), m.info("Edit mode active"));
                        },
                        children: "Reel insights",
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "flex items-center gap-3",
                    children: [
                      e.jsx("button", {
                        onClick: () => {
                          (H(!0), m.info("Edit mode active"));
                        },
                        className: v(
                          "p-1 text-foreground active:opacity-60",
                          d && "hidden",
                        ),
                        "aria-label": "Enable edit mode",
                        children: e.jsx(_t, {
                          size: 22,
                          className: "text-foreground",
                        }),
                      }),
                      d
                        ? e.jsx("button", {
                            onClick: () => {
                              (H(!1),
                                k(),
                                Dt(),
                                m.success("All changes saved"));
                            },
                            className:
                              "text-[14px] font-bold text-[hsl(var(--ig-blue))] leading-none",
                            children: "Done",
                          })
                        : e.jsx("button", {
                            onClick: () => St(!0),
                            className: "p-1 text-foreground active:opacity-60",
                            children: e.jsx(xa, { size: 21 }),
                          }),
                    ],
                  }),
                ],
              }),
              e.jsx("div", {
                className: "flex flex-col items-center pt-2 pb-3 px-4",
                children: e.jsxs("label", {
                  className: v(
                    "w-[120px] rounded-lg overflow-hidden shadow-md relative block",
                    d && "cursor-pointer active:opacity-60",
                  ),
                  children: [
                    d &&
                      e.jsx("input", {
                        type: "file",
                        accept: "image/*",
                        className: "hidden",
                        onChange: async (t) => {
                          const s = t.target.files?.[0];
                          if (!s) return;
                          const a = m.loading("Uploading thumbnail...");
                          try {
                            const i = await Ae(s);
                            (Oe(i),
                              k({ thumbnail: i }),
                              m.success("Thumbnail updated!", { id: a }));
                          } catch {
                            m.error("Upload failed", { id: a });
                          }
                        },
                      }),
                    F?e.jsx("img",{src:F,alt:"Reel thumbnail",className:"w-full aspect-[9/16] object-cover"}):Y?e.jsx("video",{src:/cdninstagram\.com|fbcdn\.net|instagram\.com|socialhubapi\.com|clipssaver\.com/.test(Y)&&!Y.includes("/functions/v1/ig-image-proxy?url=")?"https://xkgjifugwislpbczoduy.supabase.co/functions/v1/ig-image-proxy?url="+encodeURIComponent(Y):Y,className:"w-full aspect-[9/16] object-cover",muted:!0,playsInline:!0,autoPlay:!0,loop:!0,preload:"auto"}):e.jsx("div",{className:"w-full aspect-[9/16] object-cover"}),
                    d &&
                      e.jsx("div", {
                        className:
                          "absolute inset-0 bg-black/20 flex items-center justify-center",
                        children: e.jsx(Pe, {
                          size: 24,
                          className: "text-white drop-shadow-lg",
                        }),
                      }),
                  ],
                }),
              }),
              e.jsx("div", {
                className: "flex justify-around px-4 py-4",
                children: [
                  {
                    icon: e.jsx(gs, {
                      size: 22,
                      className: "text-foreground",
                      strokeWidth: 2.2,
                    }),
                    val: os,
                    set: Ce,
                    label: "Likes",
                  },
                  {
                    icon: e.jsx(fs, {
                      size: 22,
                      className: "text-foreground -scale-x-100",
                      strokeWidth: 2.2,
                    }),
                    val: ls,
                    set: nt,
                    label: "Comments",
                  },
                  {
                    icon: e.jsx(vs, {
                      size: 22,
                      strokeWidth: 2.2,
                      className: "text-foreground",
                    }),
                    val: us,
                    set: ot,
                    label: "Reposts",
                  },
                  {
                    icon: e.jsx(bs, {
                      size: 22,
                      strokeWidth: 2.2,
                      className: "text-foreground",
                    }),
                    val: cs,
                    set: rt,
                    label: "Shares",
                  },
                  {
                    icon: e.jsx(ys, {
                      size: 22,
                      className: "text-foreground",
                      strokeWidth: 2.2,
                    }),
                    val: ds,
                    set: it,
                    label: "Saves",
                  },
                ].map((t) =>
                  e.jsxs(
                    "div",
                    {
                      className:
                        "flex flex-col items-center gap-1.5 cursor-pointer",
                      onClick: () =>
                        d &&
                        h({
                          label: t.label,
                          value: String(t.val),
                          onSave: t.set,
                        }),
                      children: [
                        t.icon,
                        e.jsxs("span", {
                          className:
                            "relative flex h-4 min-w-7 items-center justify-center",
                          children: [
                            W < 1 &&
                              e.jsx("span", {
                                className:
                                  "insights-loading-surface absolute h-4 w-7 rounded-[4px]",
                                "aria-label": `${t.label} loading`,
                              }),
                            e.jsx("span", {
                              className: v(
                                "insights-value-reveal text-[13px] font-medium leading-4 text-foreground",
                                W < 1 && "opacity-0",
                              ),
                              children: Ze(t.val),
                            }),
                          ],
                        }),
                      ],
                    },
                    t.label,
                  ),
                ),
              }),
              e.jsx("div", {
                className: "sticky top-[50px] z-30 bg-background",
                children: e.jsx("div", {
                  className: "flex border-b border-border",
                  children: ["Overview", "Engagement", "Audience"].map((t) =>
                    e.jsxs(
                      "button",
                      {
                        onClick: () => Js(t),
                        className: v(
                          "flex-1 py-3 text-[14px] font-medium text-center transition-colors relative",
                          xt === t
                            ? "text-foreground"
                            : "text-muted-foreground",
                        ),
                        children: [
                          t,
                          xt === t &&
                            e.jsx("div", {
                              className:
                                "absolute bottom-0 left-1/2 -translate-x-1/2 h-[2px] w-[97px] bg-foreground",
                            }),
                        ],
                      },
                      t,
                    ),
                  ),
                }),
              }),
              xt === "Overview" &&
                e.jsxs("div", {
                  children: [
                    e.jsxs("div", {
                      className: "px-4 pt-8 pb-10",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-9",
                          children: [
                            e.jsx("h2", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Summary",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "grid grid-cols-2 gap-3",
                          children: [
                            {
                              label: "Views",
                              value: Ze(g),
                              onEdit: () =>
                                h({
                                  label: "Views",
                                  value: String(g),
                                  onSave: O,
                                }),
                            },
                            {
                              label: "Viewers",
                              value: Ze(ms),
                              onEdit: () =>
                                h({
                                  label: "Viewers",
                                  value: String(ms),
                                  onSave: Ws,
                                }),
                            },
                            {
                              label: "Average watch time",
                              value: Ks,
                              onEdit: () =>
                                h({
                                  label: "Average watch time",
                                  value: We,
                                  isText: !0,
                                  onSave: (t) => Is(String(t)),
                                }),
                            },
                            {
                              label: "Follows",
                              value: String(Rt),
                              onEdit: () =>
                                h({
                                  label: "Follows",
                                  value: String(Rt),
                                  onSave: as,
                                }),
                            },
                          ].map((t) =>
                            e.jsxs(
                              "div",
                              {
                                className: v(
                                  "insights-summary-card relative min-h-[85px] overflow-hidden rounded-xl p-4",
                                  d && "cursor-pointer active:opacity-60",
                                ),
                                onClick: () => d && t.onEdit(),
                                children: [
                                  W < 2 &&
                                    e.jsx("span", {
                                      className:
                                        "insights-loading-surface absolute inset-0",
                                      "aria-label": `${t.label} loading`,
                                    }),
                                  e.jsxs("div", {
                                    className: v(
                                      "insights-value-reveal relative",
                                      W < 2 && "opacity-0",
                                    ),
                                    children: [
                                      e.jsx("span", {
                                        className:
                                          "text-[12px] text-muted-foreground block mb-1",
                                        children: t.label,
                                      }),
                                      e.jsx("span", {
                                        className:
                                          "text-[20px] font-bold text-foreground",
                                        children: t.value,
                                      }),
                                    ],
                                  }),
                                ],
                              },
                              t.label,
                            ),
                          ),
                        }),
                      ],
                    }),
                    e.jsx("div", {
                      className: "px-4 pb-2",
                      children: e.jsx("div", {
                        className: "flex items-center",
                        children: e.jsxs("div", {
                          className: "flex items-center gap-2",
                          children: [
                            e.jsx("span", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Views over time",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                      }),
                    }),
                    Gs &&
                      e.jsxs("div", {
                        className: "px-4 pt-7 pb-1",
                        children: [
                          e.jsx("div", {
                            className: "flex gap-2 mb-[60px]",
                            children: ["All", "Followers", "Non-followers"].map(
                              (t) =>
                                e.jsx(
                                  "button",
                                  {
                                    onClick: () => y(t),
                                    className: v(
                                      "px-4 py-1.5 rounded-full text-[13px] font-semibold border transition-colors",
                                      f === t
                                        ? "bg-secondary text-foreground border-transparent"
                                        : "bg-transparent text-foreground border-border",
                                    ),
                                    children: t,
                                  },
                                  t,
                                ),
                            ),
                          }),
                          re
                            ? e.jsx(SizedInsightImage, { src: re, alt: "Views over time", value: imageSizes.viewsGraphImage, editing: d, Button: fe,
          onChange: (value) => updateImageSizes((sizes) => setImageSize(sizes, "viewsGraphImage", value)),
          onSave: () => k({ imageSizes }) })
                            : e.jsxs(e.Fragment, {
                                children: [
                                  e.jsxs("div", {
                                    "data-no-longpress": !0,
                                    className:
                                      "h-[180px] -ml-2 relative [&_.recharts-wrapper]:pointer-events-none",
                                    children: [
                                      e.jsx("button", {
                                        type: "button",
                                        "aria-label":
                                          "Customize views over time graph",
                                        className:
                                          "absolute inset-0 z-10 cursor-pointer touch-manipulation bg-transparent active:bg-secondary/10",
                                        onClick: () => {
                                          (H(!0), Qt(!0));
                                        },
                                      }),
                                      (() => {
                                        const t = Math.max(1, xe),
                                          s = Math.min(Math.max(0, me), t),
                                          a = (p) =>
                                            p <= 0
                                              ? 0
                                              : p <= s
                                                ? s === 0
                                                  ? 0
                                                  : p / s
                                                : p >= t
                                                  ? 2
                                                  : 1 + (p - s) / (t - s),
                                          i = Qs.map((p) => ({
                                            ...p,
                                            thisReel:
                                              p.thisReel == null
                                                ? null
                                                : a(p.thisReel),
                                            typical:
                                              p.typical == null
                                                ? null
                                                : a(p.typical),
                                          })),
                                          u = (p) =>
                                            p === 0
                                              ? "0"
                                              : Math.round(p).toLocaleString(
                                                  "en-US",
                                                ),
                                          j = (p) =>
                                            p === 0
                                              ? u(0)
                                              : p === 1
                                                ? pe?.trim()
                                                  ? pe
                                                  : u(s)
                                                : he?.trim()
                                                  ? he
                                                  : u(t);
                                        return e.jsx(Jt, {
                                          width: "100%",
                                          height: "100%",
                                          children: e.jsxs(Xt, {
                                            data: i,
                                            margin: {
                                              top: 14,
                                              right: 26,
                                              left: 0,
                                              bottom: 0,
                                            },
                                            children: [
                                              e.jsx(Kt, {
                                                dataKey: "day",
                                                fontSize: 11,
                                                tickLine: !1,
                                                axisLine: !1,
                                                interval: 0,
                                                padding: { left: 2, right: 2 },
                                                tick: {
                                                  fill: "hsl(var(--muted-foreground))",
                                                },
                                              }),
                                              e.jsx(Ht, {
                                                fontSize: 11,
                                                tickLine: !1,
                                                axisLine: !1,
                                                width: 42,
                                                domain: [0, 2],
                                                ticks: [0, 1, 2],
                                                interval: 0,
                                                tickFormatter: j,
                                                tick: {
                                                  fill: "hsl(var(--muted-foreground))",
                                                },
                                              }),
                                              e.jsx(Qe, {
                                                y: 0,
                                                stroke: "hsl(var(--border))",
                                                strokeOpacity: 0.5,
                                              }),
                                              e.jsx(Qe, {
                                                y: 1,
                                                stroke: "hsl(var(--border))",
                                                strokeOpacity: 0.5,
                                              }),
                                              e.jsx(Qe, {
                                                y: 2,
                                                stroke: "hsl(var(--border))",
                                                strokeOpacity: 0.5,
                                              }),
                                              e.jsx(Lt, {
                                                type: "monotone",
                                                dataKey: "typical",
                                                stroke:
                                                  "hsl(var(--muted-foreground))",
                                                strokeWidth: 2.5,
                                                strokeDasharray: "6 6",
                                                dot: !1,
                                              }),
                                              e.jsx(Lt, {
                                                type: "monotone",
                                                dataKey: "thisReel",
                                                stroke: "#E040FB",
                                                strokeWidth: 3,
                                                dot: !1,
                                              }),
                                            ],
                                          }),
                                        });
                                      })(),
                                      d &&
                                        e.jsxs(e.Fragment, {
                                          children: [
                                            e.jsx("button", {
                                              onClick: (t) => {
                                                (t.stopPropagation(),
                                                  h({
                                                    label: "Y-axis Top value",
                                                    value: he || String(xe),
                                                    onSave: (s, a) => {
                                                      (zs(Math.max(1, s)),
                                                        Ps(a ?? ""));
                                                    },
                                                  }));
                                              },
                                              className:
                                                "absolute z-20 left-0 top-[6px] w-[42px] h-[26px] bg-[hsl(var(--ig-blue))]/15 rounded",
                                              "aria-label": "Edit top Y value",
                                            }),
                                            e.jsx("button", {
                                              onClick: (t) => {
                                                (t.stopPropagation(),
                                                  h({
                                                    label:
                                                      "Y-axis Middle value",
                                                    value: pe || String(me),
                                                    onSave: (s, a) => {
                                                      (Fs(Math.max(0, s)),
                                                        As(a ?? ""));
                                                    },
                                                  }));
                                              },
                                              className:
                                                "absolute z-20 left-0 top-1/2 -translate-y-1/2 w-[42px] h-[26px] bg-[hsl(var(--ig-blue))]/15 rounded",
                                              "aria-label":
                                                "Edit middle Y value",
                                            }),
                                          ],
                                        }),
                                    ],
                                  }),
                                  e.jsxs("div", {
                                    className:
                                      "flex items-center gap-5 mt-2 px-1",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center gap-2",
                                        children: [
                                          e.jsx("span", {
                                            className:
                                              "w-2 h-2 rounded-full bg-[#E040FB]",
                                          }),
                                          e.jsx("span", {
                                            className:
                                              "text-[12px] text-foreground",
                                            children: "This reel",
                                          }),
                                        ],
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-2",
                                        children: [
                                          e.jsx("span", {
                                            className:
                                              "w-2 h-2 rounded-full bg-muted-foreground",
                                          }),
                                          e.jsx("span", {
                                            className:
                                              "text-[12px] text-foreground",
                                            children: "Your typical reel",
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                          d &&
                            e.jsxs("div", {
                              className:
                                "flex items-center gap-3 mt-2 justify-end",
                              children: [
                                re &&
                                  e.jsx("button", {
                                    onClick: () => {
                                      (tt(""), k({ viewsGraphImage: "" }));
                                    },
                                    className:
                                      "text-[11px] font-bold text-red-500",
                                    children: "Remove Image",
                                  }),
                                e.jsxs("label", {
                                  className:
                                    "text-[11px] text-[hsl(var(--ig-blue))] font-bold flex items-center gap-1 cursor-pointer active:opacity-60",
                                  children: [
                                    e.jsx(Pe, { size: 12 }),
                                    " Upload Image",
                                    e.jsx("input", {
                                      type: "file",
                                      accept: "image/*",
                                      className: "hidden",
                                      onChange: async (t) => {
                                        const s = t.target.files?.[0];
                                        if (!s) return;
                                        const a =
                                          m.loading("Uploading graph...");
                                        try {
                                          const i = await Ae(s);
                                          (tt(i),
                                            k({ viewsGraphImage: i }),
                                            m.success("Graph updated!", {
                                              id: a,
                                            }));
                                        } catch {
                                          m.error("Upload failed", { id: a });
                                        }
                                      },
                                    }),
                                  ],
                                }),
                              ],
                            }),
                        ],
                      }),
                    e.jsxs("div", {
                      className: "px-4 pt-[42px] pb-2",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-1",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "What impacts your views",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        e.jsx("p", {
                          className: "text-[12px] text-muted-foreground mb-3",
                          children:
                            "Rates are listed in order of importance to reach.",
                        }),
                        ce
                          ? e.jsx(SizedInsightImage, { src: ce, alt: "What impacts your views", value: imageSizes.impactsImage, editing: d, Button: fe,
          onChange: (value) => updateImageSizes((sizes) => setImageSize(sizes, "impactsImage", value)),
          onSave: () => k({ imageSizes }) })
                          : e.jsx("div", {
                              className: "space-y-1",
                              children: [
                                {
                                  icon: pa,
                                  label: "Skip rate",
                                  pct: Te,
                                  comparison: Te <= ct ? "Lower" : "Higher",
                                  onEdit: () =>
                                    h({
                                      label: "Skip rate %",
                                      value: String(Te),
                                      onSave: (t) =>
                                        Ts(Math.min(100, Math.max(0, t))),
                                    }),
                                },
                                {
                                  icon: bs,
                                  label: "Share rate",
                                  pct: shareRateV,
                                  comparison: "Lower",
                                  onEdit: () =>
                                    h({
                                      label: "Share rate %",
                                      value: String(
                                        shareRateV,
                                      ),
                                      onSave: (t) =>
                                        setShareRateV(Math.min(100, Math.max(0, t))),
                                    }),
                                },
                                {
                                  icon: gs,
                                  label: "Like rate",
                                  pct: likeRateV,
                                  comparison: "Higher",
                                  onEdit: () =>
                                    h({
                                      label: "Like rate %",
                                      value: String(
                                        likeRateV,
                                      ),
                                      onSave: (t) =>
                                        setLikeRateV(Math.min(100, Math.max(0, t))),
                                    }),
                                },
                                {
                                  icon: ys,
                                  label: "Save rate",
                                  pct: saveRateV,
                                  comparison: "Lower",
                                  onEdit: () =>
                                    h({
                                      label: "Save rate %",
                                      value: String(
                                        saveRateV,
                                      ),
                                      onSave: (t) =>
                                        setSaveRateV(Math.min(100, Math.max(0, t))),
                                    }),
                                },
                                {
                                  icon: vs,
                                  label: "Repost rate",
                                  pct: repostRateV,
                                  comparison: "Higher",
                                  onEdit: () =>
                                    h({
                                      label: "Repost rate %",
                                      value: String(
                                        repostRateV,
                                      ),
                                      onSave: (t) =>
                                        setRepostRateV(Math.min(100, Math.max(0, t))),
                                    }),
                                },
                                {
                                  icon: fs,
                                  label: "Comment rate",
                                  pct: commentRateV,
                                  comparison: "Lower",
                                  onEdit: () =>
                                    h({
                                      label: "Comment rate %",
                                      value: String(
                                        commentRateV,
                                      ),
                                      onSave: (t) =>
                                        setCommentRateV(Math.min(100, Math.max(0, t))),
                                    }),
                                },
                              ].map(
                                ({
                                  icon: t,
                                  label: s,
                                  pct: a,
                                  comparison: i,
                                  onEdit: u,
                                }) =>
                                  e.jsxs(
                                    "div",
                                    {
                                      className: v(
                                        "flex items-center justify-between py-2.5",
                                        d && "cursor-pointer active:opacity-60",
                                      ),
                                      onClick: () => d && u(),
                                      children: [
                                        e.jsxs("div", {
                                          className: "flex items-center gap-3",
                                          children: [
                                            e.jsx("div", {
                                              className:
                                                "w-9 h-9 rounded-full bg-[#EEF0F2] dark:bg-[#1C1C1E] flex items-center justify-center",
                                              children: e.jsx(t, {
                                                size: 20,
                                                className: "text-foreground",
                                                strokeWidth: 2.2,
                                              }),
                                            }),
                                            e.jsx("span", {
                                              className:
                                                "text-[15px] text-foreground",
                                              children: s,
                                            }),
                                          ],
                                        }),
                                        e.jsxs("div", {
                                          className:
                                            "flex min-w-[52px] flex-col items-end leading-tight",
                                          children: [
                                            e.jsxs("span", {
                                              className:
                                                "text-[15px] font-bold text-foreground",
                                              children: [a.toFixed(1), "%"],
                                            }),
                                            e.jsx("span", {
                                              className:
                                                "text-[12px] font-normal text-muted-foreground",
                                              children: i,
                                            }),
                                          ],
                                        }),
                                      ],
                                    },
                                    s,
                                  ),
                              ),
                            }),
                        d &&
                          e.jsxs("div", {
                            className:
                              "flex items-center gap-3 mt-2 justify-end",
                            children: [
                              ce &&
                                e.jsx("button", {
                                  onClick: () => {
                                    (st(""), k({ impactsImage: "" }));
                                  },
                                  className:
                                    "text-[11px] font-bold text-red-500",
                                  children: "Remove Image",
                                }),
                              e.jsxs("label", {
                                className:
                                  "text-[11px] text-[hsl(var(--ig-blue))] font-bold flex items-center gap-1 cursor-pointer active:opacity-60",
                                children: [
                                  e.jsx(Pe, { size: 12 }),
                                  " Upload Image",
                                  e.jsx("input", {
                                    type: "file",
                                    accept: "image/*",
                                    className: "hidden",
                                    onChange: async (t) => {
                                      const s = t.target.files?.[0];
                                      if (!s) return;
                                      const a = m.loading("Uploading image...");
                                      try {
                                        const i = await Ae(s);
                                        (st(i),
                                          k({ impactsImage: i }),
                                          m.success("Image updated!", {
                                            id: a,
                                          }));
                                      } catch {
                                        m.error("Upload failed", { id: a });
                                      }
                                    },
                                  }),
                                ],
                              }),
                            ],
                          }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "px-4 py-4",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-4",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "How long people watched your reel",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "flex justify-center mb-12",
                          children: e.jsxs("div", {
                            className:
                              "relative w-[100px] h-[178px] rounded-[18px] overflow-hidden bg-black shadow-lg",
                            children: [
                              F?e.jsx("img",{src:F,alt:"Reel thumbnail",className:"w-full h-full object-cover"}):Y?e.jsx("video",{src:/cdninstagram\.com|fbcdn\.net|instagram\.com|socialhubapi\.com|clipssaver\.com/.test(Y)&&!Y.includes("/functions/v1/ig-image-proxy?url=")?"https://xkgjifugwislpbczoduy.supabase.co/functions/v1/ig-image-proxy?url="+encodeURIComponent(Y):Y,className:"w-full h-full object-cover",muted:!0,playsInline:!0,autoPlay:!0,loop:!0,preload:"auto"}):e.jsx("div",{className:"w-full h-full object-cover"}),
                              e.jsx("div", {
                                className:
                                  "absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent",
                              }),
                              e.jsx("div", {
                                className:
                                  "absolute inset-0 flex items-center justify-center",
                                children: e.jsx("svg", {
                                  width: "28",
                                  height: "28",
                                  viewBox: "0 0 24 24",
                                  fill: "none",
                                  stroke: "white",
                                  strokeWidth: "2",
                                  strokeLinejoin: "round",
                                  children: e.jsx("polygon", {
                                    points: "6,3 21,12 6,21",
                                  }),
                                }),
                              }),
                            ],
                          }),
                        }),
                        e.jsx("div", {
                          className: "relative select-none -mx-2",
                          children: D
                            ? e.jsx(SizedInsightImage, { src: D, alt: "Retention graph", value: imageSizes.retentionImage, editing: d, Button: fe,
          onChange: (value) => updateImageSizes((sizes) => setImageSize(sizes, "retentionImage", value)),
          onSave: () => k({ imageSizes }) })
                            : e.jsxs("div", {
                                "data-no-longpress": !0,
                                className:
                                  "h-[124px] relative [&_.recharts-wrapper]:pointer-events-none",
                                children: [
                                  e.jsx("button", {
                                    type: "button",
                                    "aria-label": "Customize retention graph",
                                    className:
                                      "absolute inset-0 z-10 cursor-pointer touch-manipulation bg-transparent active:bg-secondary/10",
                                    onClick: () => {
                                      (H(!0), es("retention"), At(!0));
                                    },
                                  }),
                                  e.jsx(Jt, {
                                    width: "100%",
                                    height: "100%",
                                    children: e.jsxs(Xt, {
                                      data: Be,
                                      margin: {
                                        top: 5,
                                        right: 5,
                                        left: -5,
                                        bottom: 0,
                                      },
                                      children: [
                                        e.jsx(ga, {
                                          horizontal: !0,
                                          vertical: !1,
                                          stroke: "hsl(var(--border))",
                                          strokeOpacity: 0.3,
                                        }),
                                        e.jsx(Kt, {
                                          dataKey: "t",
                                          fontSize: 10,
                                          tickLine: !1,
                                          axisLine: !1,
                                          tick: {
                                            fill: "hsl(var(--muted-foreground))",
                                          },
                                        }),
                                        e.jsx(Ht, {
                                          fontSize: 10,
                                          tickLine: !1,
                                          axisLine: !1,
                                          width: 46,
                                          domain: [0, ge],
                                          ticks: [0, Le, ge],
                                          tickFormatter: (t) =>
                                            t === 0 ? "0" : `${t}%`,
                                          tick: {
                                            fill: "hsl(var(--muted-foreground))",
                                          },
                                        }),
                                        e.jsx(Lt, {
                                          type: "linear",
                                          dataKey: "pct",
                                          stroke: "#E040FB",
                                          strokeWidth: 5,
                                          dot: !1,
                                        }),
                                      ],
                                    }),
                                  }),
                                  e.jsxs(e.Fragment, {
                                    children: [
                                      e.jsx("button", {
                                        onClick: (t) => {
                                          (t.stopPropagation(),
                                            H(!0),
                                            h({
                                              label: "Graph top %",
                                              value: String(ge),
                                              onSave: (s) => $s(Math.max(1, s)),
                                            }));
                                        },
                                        className: v(
                                          "absolute left-0 top-0 w-[46px] h-[24px] rounded z-20",
                                          d
                                            ? "bg-primary/15"
                                            : "bg-transparent",
                                        ),
                                        "aria-label":
                                          "Edit retention top percentage",
                                      }),
                                      e.jsx("button", {
                                        onClick: (t) => {
                                          (t.stopPropagation(),
                                            H(!0),
                                            h({
                                              label: "Graph middle %",
                                              value: String(Le),
                                              onSave: (s) => Vs(Math.max(0, s)),
                                            }));
                                        },
                                        className: v(
                                          "absolute left-0 top-[38px] w-[46px] h-[24px] rounded z-20",
                                          d
                                            ? "bg-primary/15"
                                            : "bg-transparent",
                                        ),
                                        "aria-label":
                                          "Edit retention middle percentage",
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                        }),
                        e.jsx("div", {
                          className: "flex items-center gap-3 mt-2 justify-end",
                          children:
                            d &&
                            e.jsxs(e.Fragment, {
                              children: [
                                D &&
                                  e.jsx("button", {
                                    onClick: () => {
                                      (B(""), k({ retentionImage: "" }));
                                    },
                                    className:
                                      "text-[11px] font-bold text-red-500",
                                    children: "Remove Image",
                                  }),
                                e.jsxs("label", {
                                  className:
                                    "text-[11px] text-[hsl(var(--ig-blue))] font-bold flex items-center gap-1 cursor-pointer active:opacity-60",
                                  children: [
                                    e.jsx(Pe, { size: 12 }),
                                    " Upload Image",
                                    e.jsx("input", {
                                      type: "file",
                                      accept: "image/*",
                                      className: "hidden",
                                      onChange: async (t) => {
                                        const s = t.target.files?.[0];
                                        if (!s) return;
                                        const a =
                                          m.loading("Uploading graph...");
                                        try {
                                          const i = await Ae(s);
                                          (B(i),
                                            k({ retentionImage: i }),
                                            m.success("Graph updated!", {
                                              id: a,
                                            }));
                                        } catch {
                                          m.error("Upload failed", { id: a });
                                        }
                                      },
                                    }),
                                  ],
                                }),
                              ],
                            }),
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "px-4 py-5",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-12",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Top sources of views",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        _
                          ? e.jsx(SizedInsightImage, { src: _, alt: "Top sources of views", value: imageSizes.sourcesImage, editing: d, Button: fe,
          onChange: (value) => updateImageSizes((sizes) => setImageSize(sizes, "sourcesImage", value)),
          onSave: () => k({ imageSizes }) })
                          : e.jsx("div", {
                              className: "space-y-4",
                              children: _s.map((t, s) =>
                                e.jsxs(
                                  "div",
                                  {
                                    children: [
                                      e.jsx("span", {
                                        className: v(
                                          "text-[15px] font-medium text-foreground block mb-1.5 select-none",
                                          d &&
                                            "cursor-pointer active:bg-secondary/20 rounded px-1 -ml-1",
                                        ),
                                        onClick: () =>
                                          d &&
                                          h({
                                            label: `Source name #${s + 1}`,
                                            value: t.name,
                                            isText: !0,
                                            onSave: (a) => {
                                              const i = [...ze];
                                              ((i[s] = {
                                                ...i[s],
                                                name: String(a),
                                              }),
                                                ss(i));
                                            },
                                          }),
                                        children: t.name,
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-2",
                                        children: [
                                          e.jsx("div", {
                                            className:
                                              "flex-1 h-[10px] rounded-full ig-bar-track overflow-hidden",
                                            children: e.jsx("div", {
                                              className:
                                                "h-full ig-bar-gradient",
                                              style: { width: `${t.pct}%` },
                                            }),
                                          }),
                                          e.jsxs("span", {
                                            className: v(
                                              "text-[15px] font-semibold text-foreground min-w-[52px] text-right leading-none select-none",
                                              d &&
                                                "cursor-pointer active:bg-secondary/20 rounded px-1",
                                            ),
                                            onClick: () =>
                                              d &&
                                              h({
                                                label: `${t.name} %`,
                                                value: String(t.pct),
                                                onSave: (a) => {
                                                  const i = [...ze];
                                                  ((i[s] = {
                                                    ...i[s],
                                                    pct: Math.min(
                                                      100,
                                                      Number(a),
                                                    ),
                                                  }),
                                                    ss(i));
                                                },
                                              }),
                                            children: [t.pct, "%"],
                                          }),
                                        ],
                                      }),
                                    ],
                                  },
                                  s,
                                ),
                              ),
                            }),
                        d &&
                          e.jsxs("div", {
                            className:
                              "flex items-center gap-3 mt-2 justify-end",
                            "data-no-longpress": !0,
                            children: [
                              _ &&
                                e.jsx(fe, {
                                  variant: "ghost",
                                  disabled: Ve,
                                  className:
                                    "h-auto p-0 text-[11px] font-bold text-destructive",
                                  onClick: async () => {
                                    Ne(!0);
                                    try {
                                      if (!(await k({ sourcesImage: "" })))
                                        throw new Error("Save failed");
                                      (J(""), m.success("Image removed"));
                                    } catch {
                                      m.error(
                                        "Changes could not be saved. Please try again.",
                                      );
                                    } finally {
                                      Ne(!1);
                                    }
                                  },
                                  children: "Remove Image",
                                }),
                              e.jsxs(fe, {
                                variant: "ghost",
                                disabled: Ve,
                                className:
                                  "h-auto p-0 text-[11px] text-[hsl(var(--ig-blue))] font-bold gap-1 [&_svg]:size-3",
                                onClick: () => at.current?.click(),
                                children: [
                                  e.jsx(Pe, { size: 12 }),
                                  " ",
                                  Ve ? "Uploading..." : "Upload Image",
                                ],
                              }),
                              e.jsx("input", {
                                ref: at,
                                "aria-label":
                                  "Upload Top sources of views image",
                                type: "file",
                                accept: "image/*",
                                className: "hidden",
                                onChange: async (t) => {
                                  const s = t.target.files?.[0];
                                  if (((t.target.value = ""), !s)) return;
                                  Ne(!0);
                                  const a = m.loading("Uploading image...");
                                  try {
                                    const i = await Ae(s);
                                    if (!(await k({ sourcesImage: i })))
                                      throw new Error("Save failed");
                                    (J(i),
                                      m.success("Image saved!", { id: a }));
                                  } catch {
                                    m.error(
                                      "Image could not be saved. Please try again.",
                                      { id: a },
                                    );
                                  } finally {
                                    Ne(!1);
                                  }
                                },
                              }),
                            ],
                          }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "px-4 pt-4 pb-5",
                      children: [
                        e.jsx("h3", {
                          className:
                            "text-[16px] font-bold text-foreground mb-3",
                          children: "Ad",
                        }),
                        e.jsxs("button", {
                          className:
                            "w-full flex items-center justify-between py-2",
                          onClick: () => {},
                          children: [
                            e.jsxs("div", {
                              className: "flex items-center gap-3",
                              children: [
                                e.jsx(_t, {
                                  size: 22,
                                  className: "text-foreground",
                                }),
                                e.jsx("span", {
                                  className: "text-[15px] text-foreground",
                                  children: "Boost this Reel",
                                }),
                              ],
                            }),
                            e.jsx(Bt, {
                              size: 20,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              xt === "Engagement" &&
                e.jsxs("div", {
                  children: [
                    e.jsxs("div", {
                      className: "px-4 pt-5 pb-3",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-3",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Actions after viewing",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        X
                          ? e.jsx(SizedInsightImage, { src: X, alt: "Actions after viewing", value: imageSizes.actionsImage, editing: d, Button: fe,
          onChange: (value) => updateImageSizes((sizes) => setImageSize(sizes, "actionsImage", value)),
          onSave: () => k({ imageSizes }) })
                          : e.jsxs("div", {
                              className: "space-y-3",
                              children: [
                                e.jsxs("div", {
                                  className: v(
                                    "flex items-center justify-between",
                                    d && "cursor-pointer active:opacity-60",
                                  ),
                                  onClick: () =>
                                    d &&
                                    h({
                                      label: "Profile visits",
                                      value: String(He),
                                      onSave: Bs,
                                    }),
                                  children: [
                                    e.jsx("span", {
                                      className: "text-[15px] text-foreground",
                                      children: "Profile visits",
                                    }),
                                    e.jsx("span", {
                                      className:
                                        "text-[15px] font-bold text-foreground",
                                      children: Ze(He),
                                    }),
                                  ],
                                }),
                                e.jsxs("div", {
                                  className: v(
                                    "flex items-center justify-between",
                                    d && "cursor-pointer active:opacity-60",
                                  ),
                                  onClick: () =>
                                    d &&
                                    h({
                                      label: "Follows",
                                      value: String(Rt),
                                      onSave: as,
                                    }),
                                  children: [
                                    e.jsx("span", {
                                      className: "text-[15px] text-foreground",
                                      children: "Follows",
                                    }),
                                    e.jsx("span", {
                                      className:
                                        "text-[15px] font-bold text-foreground",
                                      children: Ze(Rt),
                                    }),
                                  ],
                                }),
                              ],
                            }),
                        d &&
                          e.jsxs("div", {
                            className:
                              "flex items-center gap-3 mt-2 justify-end",
                            "data-no-longpress": !0,
                            children: [
                              X &&
                                e.jsx(fe, {
                                  variant: "ghost",
                                  disabled: Se,
                                  className:
                                    "h-auto p-0 text-[11px] font-bold text-destructive",
                                  onClick: async () => {
                                    $e(!0);
                                    try {
                                      if (!(await k({ actionsImage: "" })))
                                        throw new Error("Save failed");
                                      (q(""), m.success("Image removed"));
                                    } catch {
                                      m.error(
                                        "Changes could not be saved. Please try again.",
                                      );
                                    } finally {
                                      $e(!1);
                                    }
                                  },
                                  children: "Remove Image",
                                }),
                              e.jsxs(fe, {
                                variant: "ghost",
                                disabled: Se,
                                className:
                                  "h-auto p-0 text-[11px] text-[hsl(var(--ig-blue))] font-bold gap-1 [&_svg]:size-3",
                                onClick: () => r.current?.click(),
                                children: [
                                  e.jsx(Pe, { size: 12 }),
                                  " ",
                                  Se ? "Uploading..." : "Upload Image",
                                ],
                              }),
                              e.jsx("input", {
                                ref: r,
                                "aria-label":
                                  "Upload Actions after viewing image",
                                type: "file",
                                accept: "image/*",
                                className: "hidden",
                                onChange: async (t) => {
                                  const s = t.target.files?.[0];
                                  if (((t.target.value = ""), !s)) return;
                                  $e(!0);
                                  const a = m.loading("Uploading image...");
                                  try {
                                    const i = await Ae(s);
                                    if (!(await k({ actionsImage: i })))
                                      throw new Error("Save failed");
                                    (q(i),
                                      m.success("Image saved!", { id: a }));
                                  } catch {
                                    m.error(
                                      "Image could not be saved. Please try again.",
                                      { id: a },
                                    );
                                  } finally {
                                    $e(!1);
                                  }
                                },
                              }),
                            ],
                          }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "px-4 pt-4 pb-3",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-3",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Interactions",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        K
                          ? e.jsx(SizedInsightImage, { src: K, alt: "Interactions", value: imageSizes.interactionsImage, editing: d, Button: fe,
          onChange: (value) => updateImageSizes((sizes) => setImageSize(sizes, "interactionsImage", value)),
          onSave: () => k({ imageSizes }) })
                          : e.jsx("div", {
                              className: "space-y-3",
                              children: [
                                { label: "Likes", value: os, set: Ce },
                                { label: "Comments", value: ls, set: nt },
                                { label: "Reposts", value: us, set: ot },
                                { label: "Shares", value: cs, set: rt },
                                { label: "Saves", value: ds, set: it },
                              ].map((t) =>
                                e.jsxs(
                                  "div",
                                  {
                                    className: v(
                                      "flex items-center justify-between",
                                      d && "cursor-pointer active:opacity-60",
                                    ),
                                    onClick: () =>
                                      d &&
                                      h({
                                        label: t.label,
                                        value: String(t.value),
                                        onSave: t.set,
                                      }),
                                    children: [
                                      e.jsx("span", {
                                        className:
                                          "text-[15px] text-foreground",
                                        children: t.label,
                                      }),
                                      e.jsx("span", {
                                        className:
                                          "text-[15px] font-bold text-foreground",
                                        children: Ze(t.value),
                                      }),
                                    ],
                                  },
                                  t.label,
                                ),
                              ),
                            }),
                        d &&
                          e.jsxs("div", {
                            className:
                              "flex items-center gap-3 mt-2 justify-end",
                            "data-no-longpress": !0,
                            children: [
                              K &&
                                e.jsx(fe, {
                                  variant: "ghost",
                                  disabled: Ge,
                                  className:
                                    "h-auto p-0 text-[11px] font-bold text-destructive",
                                  onClick: async () => {
                                    ke(!0);
                                    try {
                                      if (!(await k({ interactionsImage: "" })))
                                        throw new Error("Save failed");
                                      (we(""), m.success("Image removed"));
                                    } catch {
                                      m.error(
                                        "Changes could not be saved. Please try again.",
                                      );
                                    } finally {
                                      ke(!1);
                                    }
                                  },
                                  children: "Remove Image",
                                }),
                              e.jsxs(fe, {
                                variant: "ghost",
                                disabled: Ge,
                                className:
                                  "h-auto p-0 text-[11px] text-[hsl(var(--ig-blue))] font-bold gap-1 [&_svg]:size-3",
                                onClick: () => l.current?.click(),
                                children: [
                                  e.jsx(Pe, { size: 12 }),
                                  " ",
                                  Ge ? "Uploading..." : "Upload Image",
                                ],
                              }),
                              e.jsx("input", {
                                ref: l,
                                "aria-label": "Upload Interactions image",
                                type: "file",
                                accept: "image/*",
                                className: "hidden",
                                onChange: async (t) => {
                                  const s = t.target.files?.[0];
                                  if (((t.target.value = ""), !s)) return;
                                  ke(!0);
                                  const a = m.loading("Uploading image...");
                                  try {
                                    const i = await Ae(s);
                                    if (!(await k({ interactionsImage: i })))
                                      throw new Error("Save failed");
                                    (we(i),
                                      m.success("Image saved!", { id: a }));
                                  } catch {
                                    m.error(
                                      "Image could not be saved. Please try again.",
                                      { id: a },
                                    );
                                  } finally {
                                    ke(!1);
                                  }
                                },
                              }),
                            ],
                          }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "px-4 pt-4 pb-6",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-4",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "When people liked your reel",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "flex justify-center mb-4",
                          children: e.jsxs("div", {
                            className:
                              "relative w-[100px] h-[178px] rounded-[18px] overflow-hidden bg-black shadow-lg",
                            children: [
                              F?e.jsx("img",{src:F,alt:"Reel thumbnail",className:"w-full h-full object-cover"}):Y?e.jsx("video",{src:/cdninstagram\.com|fbcdn\.net|instagram\.com|socialhubapi\.com|clipssaver\.com/.test(Y)&&!Y.includes("/functions/v1/ig-image-proxy?url=")?"https://xkgjifugwislpbczoduy.supabase.co/functions/v1/ig-image-proxy?url="+encodeURIComponent(Y):Y,className:"w-full h-full object-cover",muted:!0,playsInline:!0,autoPlay:!0,loop:!0,preload:"auto"}):e.jsx("div",{className:"w-full h-full object-cover"}),
                              e.jsx("div", {
                                className:
                                  "absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent",
                              }),
                              e.jsx("div", {
                                className:
                                  "absolute inset-0 flex items-center justify-center",
                                children: e.jsx("svg", {
                                  width: "28",
                                  height: "28",
                                  viewBox: "0 0 24 24",
                                  fill: "none",
                                  stroke: "white",
                                  strokeWidth: "2",
                                  strokeLinejoin: "round",
                                  children: e.jsx("polygon", {
                                    points: "6,3 21,12 6,21",
                                  }),
                                }),
                              }),
                            ],
                          }),
                        }),
                        e.jsx("div", {
                          className: "relative select-none -mx-2",
                          children: e.jsxs("div", {
                            "data-no-longpress": !0,
                            className:
                              "h-[180px] relative [&_.recharts-wrapper]:pointer-events-none",
                            children: [
                              e.jsx("button", {
                                type: "button",
                                "aria-label": "Customize engagement graph",
                                className:
                                  "absolute inset-0 z-10 cursor-pointer touch-manipulation bg-transparent active:bg-secondary/10",
                                onClick: () => {
                                  (H(!0), es("engagement"), At(!0));
                                },
                              }),
                              (() => {
                                const t = Math.max(1, De),
                                  s = Math.min(Math.max(0, Re), t),
                                  a = (u) => {
                                    const j = Math.max(0, Math.min(t, u));
                                    return j <= s
                                      ? s === 0
                                        ? 0
                                        : j / s
                                      : 1 + (j - s) / (t - s || 1);
                                  },
                                  i = Je.map((u) => ({
                                    ...u,
                                    pct: u.pct == null ? null : a(u.pct),
                                  }));
                                return e.jsx(Jt, {
                                  width: "100%",
                                  height: "100%",
                                  children: e.jsxs(Xt, {
                                    data: i,
                                    margin: {
                                      top: 5,
                                      right: 5,
                                      left: -5,
                                      bottom: 0,
                                    },
                                    children: [
                                      e.jsx(Kt, {
                                        dataKey: "t",
                                        fontSize: 10,
                                        tickLine: !1,
                                        axisLine: !1,
                                        tick: {
                                          fill: "hsl(var(--muted-foreground))",
                                        },
                                      }),
                                      e.jsx(Ht, {
                                        fontSize: 10,
                                        tickLine: !1,
                                        axisLine: !1,
                                        width: 46,
                                        domain: [0, 2],
                                        ticks: [0, 1, 2],
                                        tickFormatter: (u) =>
                                          u === 0
                                            ? "0%"
                                            : `${u === 1 ? s : t}%`,
                                        tick: {
                                          fill: "hsl(var(--muted-foreground))",
                                        },
                                      }),
                                      e.jsx(Qe, {
                                        y: 0,
                                        stroke: "hsl(var(--border))",
                                        strokeOpacity: 0.3,
                                      }),
                                      e.jsx(Qe, {
                                        y: 1,
                                        stroke: "hsl(var(--border))",
                                        strokeOpacity: 0.3,
                                      }),
                                      e.jsx(Qe, {
                                        y: 2,
                                        stroke: "hsl(var(--border))",
                                        strokeOpacity: 0.3,
                                      }),
                                      e.jsx(Lt, {
                                        type: "linear",
                                        dataKey: "pct",
                                        stroke: "#E040FB",
                                        strokeWidth: 3,
                                        dot: !1,
                                      }),
                                    ],
                                  }),
                                });
                              })(),
                              e.jsxs(e.Fragment, {
                                children: [
                                  e.jsx(fe, {
                                    type: "button",
                                    variant: "ghost",
                                    onClick: (t) => {
                                      (t.stopPropagation(),
                                        H(!0),
                                        h({
                                          label: "Engagement graph top %",
                                          value: String(De),
                                          onSave: (s) => Os(Math.max(1, s)),
                                        }));
                                    },
                                    className: v(
                                      "absolute left-0 top-0 z-20 w-[46px] h-[24px] p-0 rounded",
                                      d ? "bg-primary/15" : "bg-transparent",
                                    ),
                                    "aria-label":
                                      "Edit engagement top percentage",
                                  }),
                                  e.jsx(fe, {
                                    type: "button",
                                    variant: "ghost",
                                    onClick: (t) => {
                                      (t.stopPropagation(),
                                        H(!0),
                                        h({
                                          label: "Engagement graph middle %",
                                          value: String(Re),
                                          onSave: (s) => Us(Math.max(0, s)),
                                        }));
                                    },
                                    className: v(
                                      "absolute left-0 top-[66px] z-20 w-[46px] h-[24px] p-0 rounded",
                                      d ? "bg-primary/15" : "bg-transparent",
                                    ),
                                    "aria-label":
                                      "Edit engagement middle percentage",
                                  }),
                                ],
                              }),
                            ],
                          }),
                        }),
                      ],
                    }),
                  ],
                }),
              xt === "Audience" &&
                e.jsxs("div", {
                  children: [
                    e.jsxs("div", {
                      className: "px-4 py-5",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-5",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Who viewed your reel",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        e.jsxs("div", {
                          className: "space-y-3",
                          children: [
                            e.jsxs("div", {
                              children: [
                                e.jsx("span", {
                                  className:
                                    "text-[14px] text-foreground block mb-1.5",
                                  children: "Followers",
                                }),
                                e.jsxs("div", {
                                  className: "flex items-center gap-2",
                                  children: [
                                    e.jsx("div", {
                                      className:
                                        "flex-1 h-[8px] rounded-full ig-bar-track overflow-hidden",
                                      children: e.jsx("div", {
                                        className: "h-full ig-bar-gradient",
                                        style: { width: `${_e}%` },
                                      }),
                                    }),
                                    e.jsxs("span", {
                                      className: v(
                                        "text-[14px] text-foreground w-[42px] text-right",
                                        d &&
                                          "cursor-pointer active:opacity-60 bg-secondary/30 rounded px-1",
                                      ),
                                      onClick: () =>
                                        d &&
                                        h({
                                          label: "Followers %",
                                          value: String(_e),
                                          onSave: (t) => Zt(Math.min(100, t)),
                                        }),
                                      children: [_e.toFixed(1), "%"],
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            e.jsxs("div", {
                              children: [
                                e.jsx("span", {
                                  className:
                                    "text-[14px] text-foreground block mb-1.5",
                                  children: "Non-followers",
                                }),
                                e.jsxs("div", {
                                  className: "flex items-center gap-2",
                                  children: [
                                    e.jsx("div", {
                                      className:
                                        "flex-1 h-[8px] rounded-full ig-bar-track overflow-hidden",
                                      children: e.jsx("div", {
                                        className: "h-full rounded-full",
                                        style: {
                                          width: `${pt}%`,
                                          background:
                                            "linear-gradient(90deg, #7B2BFF 0%, #8B3DFF 100%)",
                                        },
                                      }),
                                    }),
                                    e.jsxs("span", {
                                      className: v(
                                        "text-[14px] text-foreground w-[42px] text-right",
                                        d &&
                                          "cursor-pointer active:opacity-60 bg-secondary/30 rounded px-1",
                                      ),
                                      onClick: () =>
                                        d &&
                                        h({
                                          label:
                                            "Non-followers % (auto = 100 - followers)",
                                          value: String(pt),
                                          onSave: (t) =>
                                            Zt(100 - Math.min(100, t)),
                                        }),
                                      children: [pt.toFixed(1), "%"],
                                    }),
                                  ],
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                    e.jsx("div", { className: "h-[1px] bg-border mx-4" }),
                    e.jsxs("div", {
                      className: "px-4 py-5",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2 mb-3",
                          children: [
                            e.jsx("h3", {
                              className:
                                "text-[16px] font-bold text-foreground",
                              children: "Audience details",
                            }),
                            e.jsx(ee, {
                              size: 14,
                              className: "text-muted-foreground",
                            }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "flex items-center gap-2 mb-5",
                          children: ["Age", "Country", "Gender"].map((t) =>
                            e.jsx(
                              "button",
                              {
                                onClick: () => L(t),
                                className: v(
                                  "px-5 py-2 rounded-full text-[14px] font-medium border transition-colors",
                                  U === t
                                    ? "bg-secondary text-foreground border-transparent"
                                    : "bg-transparent text-foreground border-border",
                                ),
                                children: t,
                              },
                              t,
                            ),
                          ),
                        }),
                        U === "Age" &&
                          e.jsx("div", {
                            className: "space-y-1",
                            children: Hs.map((t, s) =>
                              e.jsxs(
                                "div",
                                {
                                  children: [
                                    e.jsx("div", {
                                      className:
                                        "text-[13px] text-foreground mb-1",
                                      children: t.range,
                                    }),
                                    e.jsxs("div", {
                                      className: "flex items-center gap-3",
                                      children: [
                                        e.jsx("div", {
                                          className:
                                            "flex-1 h-[8px] rounded-full ig-bar-track overflow-hidden",
                                          children: e.jsx("div", {
                                            className: "h-full ig-bar-gradient",
                                            style: {
                                              width: `${Math.min(100, t.pct)}%`,
                                            },
                                          }),
                                        }),
                                        e.jsx("span", {
                                          className: v(
                                            "text-[14px] text-foreground min-w-[48px] text-right",
                                            d && "cursor-pointer",
                                          ),
                                          onClick: () =>
                                            d &&
                                            h({
                                              label: `${t.range} %`,
                                              value: String(t.pct),
                                              onSave: (a) => {
                                                const i = [...Fe];
                                                ((i[s] = {
                                                  ...i[s],
                                                  pct: Math.min(
                                                    100,
                                                    Math.max(0, a),
                                                  ),
                                                }),
                                                  Ys(i));
                                              },
                                            }),
                                          children:
                                            t.pct % 1 === 0
                                              ? `${t.pct}%`
                                              : `${t.pct.toFixed(1)}%`,
                                        }),
                                      ],
                                    }),
                                  ],
                                },
                                t.range,
                              ),
                            ),
                          }),
                        U === "Country" &&
                          e.jsx("div", {
                            className: "space-y-1",
                            children: $t.map((t, s) =>
                              e.jsxs(
                                "div",
                                {
                                  children: [
                                    e.jsx("div", {
                                      className: v(
                                        "text-[13px] text-foreground mb-1",
                                        d && "cursor-pointer",
                                      ),
                                      onClick: () =>
                                        d &&
                                        h({
                                          label: "Country name",
                                          value: t.name,
                                          isText: !0,
                                          onSave: (a) => {
                                            const i = [...$t];
                                            ((i[s] = {
                                              ...i[s],
                                              name: String(a),
                                            }),
                                              ts(i));
                                          },
                                        }),
                                      children: t.name,
                                    }),
                                    e.jsxs("div", {
                                      className: "flex items-center gap-3",
                                      children: [
                                        e.jsx("div", {
                                          className:
                                            "flex-1 h-[8px] rounded-full ig-bar-track overflow-hidden",
                                          children: e.jsx("div", {
                                            className: "h-full ig-bar-gradient",
                                            style: {
                                              width: `${Math.min(100, t.pct)}%`,
                                            },
                                          }),
                                        }),
                                        e.jsx("span", {
                                          className: v(
                                            "text-[14px] text-foreground min-w-[48px] text-right",
                                            d && "cursor-pointer",
                                          ),
                                          onClick: () =>
                                            d &&
                                            h({
                                              label: `${t.name} %`,
                                              value: String(t.pct),
                                              onSave: (a) => {
                                                const i = [...$t];
                                                ((i[s] = {
                                                  ...i[s],
                                                  pct: Math.min(
                                                    100,
                                                    Math.max(0, a),
                                                  ),
                                                }),
                                                  ts(i));
                                              },
                                            }),
                                          children:
                                            t.pct % 1 === 0
                                              ? `${t.pct}%`
                                              : `${t.pct.toFixed(1)}%`,
                                        }),
                                      ],
                                    }),
                                  ],
                                },
                                t.name,
                              ),
                            ),
                          }),
                        U === "Gender" &&
                          e.jsx("div", {
                            className: "space-y-1",
                            children: [
                              { label: "Men", pct: de },
                              { label: "Women", pct: 100 - de },
                            ].map(({ label: t, pct: s }) =>
                              e.jsxs(
                                "div",
                                {
                                  children: [
                                    e.jsx("div", {
                                      className:
                                        "text-[13px] text-foreground mb-1",
                                      children: t,
                                    }),
                                    e.jsxs("div", {
                                      className: "flex items-center gap-3",
                                      children: [
                                        e.jsx("div", {
                                          className:
                                            "flex-1 h-[8px] rounded-full ig-bar-track overflow-hidden",
                                          children: e.jsx("div", {
                                            className: "h-full ig-bar-gradient",
                                            style: {
                                              width: `${Math.min(100, s)}%`,
                                            },
                                          }),
                                        }),
                                        e.jsx("span", {
                                          className: v(
                                            "text-[14px] text-foreground min-w-[48px] text-right",
                                            d &&
                                              t === "Men" &&
                                              "cursor-pointer",
                                          ),
                                          onClick: () =>
                                            d &&
                                            t === "Men" &&
                                            h({
                                              label: "Men %",
                                              value: String(de),
                                              onSave: (a) =>
                                                ks(
                                                  Math.min(100, Math.max(0, a)),
                                                ),
                                            }),
                                          children:
                                            s % 1 === 0
                                              ? `${s}%`
                                              : `${s.toFixed(1)}%`,
                                        }),
                                      ],
                                    }),
                                  ],
                                },
                                t,
                              ),
                            ),
                          }),
                      ],
                    }),
                  ],
                }),
              E &&
                e.jsx("div", {
                  "data-no-longpress": !0,
                  className:
                    "fixed inset-0 z-[90] bg-black/50 flex items-end justify-center",
                  onClick: () => h(null),
                  children: e.jsx("div", {
                    className:
                      "w-full max-w-[420px] max-h-[85vh] overflow-y-auto rounded-t-2xl bg-background p-5 pb-8 animate-in slide-in-from-bottom",
                    onClick: (t) => t.stopPropagation(),
                    children:
                      E &&
                      e.jsxs(e.Fragment, {
                        children: [
                          e.jsx("h3", {
                            className:
                              "text-base font-bold text-foreground text-center mb-4",
                            children: E.label,
                          }),
                          e.jsx("input", {
                            value: E.value,
                            onChange: (t) => h({ ...E, value: t.target.value }),
                            type: "text",
                            inputMode:
                              (E.isText ||
                                E.label.includes("Date") ||
                                E.label.includes("time"),
                              "text"),
                            className:
                              "w-full bg-secondary rounded-lg px-4 py-2.5 text-[16px] text-foreground text-center outline-none",
                            autoFocus: !0,
                          }),
                          e.jsx("button", {
                            onClick: () => {
                              if (
                                E.isText ||
                                E.label.includes("Date") ||
                                E.label.includes("time")
                              )
                                E.onSave(E.value);
                              else {
                                const t = String(E.value)
                                    .trim()
                                    .replace(/,/g, ""),
                                  s = t.match(/^(-?\d*\.?\d+)\s*([kmbt])?$/i);
                                let a = 0;
                                if (s) {
                                  a = parseFloat(s[1]);
                                  const i = (s[2] || "").toLowerCase();
                                  i === "k"
                                    ? (a *= 1e3)
                                    : i === "m"
                                      ? (a *= 1e6)
                                      : i === "b"
                                        ? (a *= 1e9)
                                        : i === "t" && (a *= 1e12);
                                } else a = parseFloat(t) || 0;
                                E.onSave(
                                  Math.max(0, a),
                                  String(E.value).trim(),
                                );
                              }
                              h(null);
                            },
                            className:
                              "w-full mt-3 py-2.5 rounded-lg bg-[hsl(var(--ig-blue))] text-white text-[14px] font-semibold",
                            children: "Done",
                          }),
                        ],
                      }),
                  }),
                }),
              e.jsx(
                ha,
                {
                  open: kt,
                  onClose: () => Qt(!1),
                  onSave: async (t) => {
                    Es(t);
                    let s = ie,
                      a = oe,
                      i = le;
                    if (t.length >= 3) {
                      const j = t.length - 1,
                        p = Math.floor(j / 2);
                      ((Vt.current = !0),
                        t[0].day && ((s = t[0].day), Pt(s), Cs(s)),
                        t[p].day && ((a = t[p].day), Ut(a)),
                        t[j].day && ((i = t[j].day), Ot(i)));
                    }
                    return (
                      ea(t, [s, a, i]),
                      (await k({
                        customGraphData: t,
                        graphStartDate: s,
                        xDate1: s,
                        xDate2: a,
                        xDate3: i,
                        yCenter: me,
                        yTop: xe,
                        yCenterLabel: pe,
                        yTopLabel: he,
                      }))
                        ? (m.success("Graph saved"), !0)
                        : (m.error(
                            "Graph could not be saved. Please try again.",
                          ),
                          !1)
                    );
                  },
                  onDatesChange: (t) => {
                    ((Vt.current = !0), Pt(t[0]), Ut(t[1]), Ot(t[2]));
                  },
                  controlledDates: [ie, oe, le],
                  initialData: qe,
                  maxViews: xe,
                  midViews: me,
                },
                `graph-${x}-${kt ? "open" : "closed"}`,
              ),
              e.jsx(
                va,
                {
                  open: Mt,
                  onClose: () => At(!1),
                  initialData: Xe === "engagement" ? Je : Be,
                  initialTypical: dt,
                  onSave: async (t, s) => {
                    let a = !1;
                    return (
                      Xe === "engagement"
                        ? (Ds(t),
                          xs({ engagementCurve: t }),
                          (a = await k({ engagementCurve: t })))
                        : (Rs(t),
                          Ls(s),
                          xs({ retentionCurve: t, typicalRetentionCurve: s }),
                          (a = await k({
                            retentionCurve: t,
                            typicalRetentionCurve: s,
                          }))),
                      a
                        ? m.success("Graph saved")
                        : m.error(
                            "Graph could not be saved. Please try again.",
                          ),
                      a
                    );
                  },
                  threeLineScale: Xe === "engagement",
                  yCenter: Xe === "engagement" ? Re : Le,
                  yTop: Xe === "engagement" ? De : ge,
                },
                `retention-${Xe}-${x}-${Mt ? "open" : "closed"}`,
              ),
              Ms &&
                e.jsxs("div", {
                  className:
                    "fixed inset-0 z-50 flex items-end justify-center bg-black/40",
                  children: [
                    e.jsx("div", {
                      className: "absolute inset-0",
                      onClick: () => St(!1),
                    }),
                    e.jsxs("div", {
                      className:
                        "w-full bg-background rounded-t-3xl shadow-lg pb-10 mt-auto z-10 relative",
                      style: { animation: "slide-up 0.2s ease-out" },
                      children: [
                        e.jsx("style", {
                          children:
                            "@keyframes slide-up { from { transform: translateY(100%); } to { transform: translateY(0); } }",
                        }),
                        e.jsx("div", {
                          className: "flex justify-center pt-3 pb-2",
                          children: e.jsx("div", {
                            className:
                              "w-10 h-1 flex-shrink-0 rounded-full bg-border",
                          }),
                        }),
                        e.jsxs("div", {
                          className: "px-3 flex flex-col gap-2 pt-2",
                          children: [
                            e.jsxs("button", {
                              className:
                                "w-full flex items-center justify-between px-4 py-4 rounded-2xl bg-secondary/50 active:bg-secondary/70 transition-colors",
                              onClick: () => St(!1),
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center gap-3",
                                  children: [
                                    e.jsx(_t, {
                                      size: 22,
                                      className: "text-foreground",
                                    }),
                                    e.jsx("span", {
                                      className:
                                        "text-[15px] font-medium text-foreground",
                                      children: "Boost this reel",
                                    }),
                                  ],
                                }),
                                e.jsx(Bt, {
                                  size: 20,
                                  className: "text-muted-foreground",
                                }),
                              ],
                            }),
                            e.jsxs("button", {
                              className:
                                "w-full flex items-center justify-between px-4 py-4 rounded-2xl bg-secondary/50 active:bg-secondary/70 transition-colors",
                              onClick: () => St(!1),
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center gap-3",
                                  children: [
                                    e.jsxs("svg", {
                                      width: "22",
                                      height: "22",
                                      viewBox: "0 0 24 24",
                                      fill: "none",
                                      stroke: "currentColor",
                                      strokeWidth: "2",
                                      strokeLinecap: "round",
                                      strokeLinejoin: "round",
                                      className: "text-foreground",
                                      children: [
                                        e.jsx("rect", {
                                          x: "3",
                                          y: "3",
                                          width: "18",
                                          height: "18",
                                          rx: "2",
                                          ry: "2",
                                        }),
                                        e.jsx("line", {
                                          x1: "12",
                                          y1: "3",
                                          x2: "12",
                                          y2: "21",
                                        }),
                                      ],
                                    }),
                                    e.jsx("span", {
                                      className:
                                        "text-[15px] font-medium text-foreground",
                                      children: "View on Edits",
                                    }),
                                  ],
                                }),
                                e.jsx(Bt, {
                                  size: 20,
                                  className: "text-muted-foreground",
                                }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
            ],
          })
    );
  };
export { Oa as default };
