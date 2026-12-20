// scraper-src/_shared/bounded-enrichment.ts
function boundedEnrichment(task, fallback, waitMs = 1500) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), waitMs);
    task.then((value) => {
      clearTimeout(timer);
      resolve(value);
    }, () => {
      clearTimeout(timer);
      resolve(fallback);
    });
  });
}

// scraper-src/instagram-scraper/profileCounts.ts
var decode = (text) => text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#039;|&#x27;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, value) => String.fromCodePoint(parseInt(value, 16))).replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number(value)));
function countNumber(value) {
  if (value && typeof value === "object") return countNumber(value.count);
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.round(value) : void 0;
  if (typeof value !== "string") return void 0;
  const match = value.trim().replace(/,/g, "").match(/^(\d+(?:\.\d+)?)\s*([KMB])?$/i);
  if (!match) return void 0;
  const multiplier = { K: 1e3, M: 1e6, B: 1e9 }[(match[2] || "").toUpperCase()] || 1;
  return Math.round(Number(match[1]) * multiplier);
}
function profileCounts(raw) {
  const user = raw?.data?.user ?? raw?.data?.profile ?? raw?.user ?? raw?.profile ?? raw?.data ?? raw;
  const first = (...values) => values.map(countNumber).find((value) => value !== void 0);
  return {
    followers: first(user?.edge_followed_by, user?.follower_count, user?.followers_count, user?.followers, user?.followerCount),
    following: first(user?.edge_follow, user?.following_count, user?.followings_count, user?.following, user?.followingCount),
    postsCount: first(user?.edge_owner_to_timeline_media, user?.media_count, user?.post_count, user?.postsCount, user?.posts)
  };
}
function parseProfileHtml(html, username) {
  const meta = (name) => {
    for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
      const attributes = {};
      for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) attributes[match[1].toLowerCase()] = decode(match[3]);
      if (attributes.property === name || attributes.name === name) return attributes.content || "";
    }
    return "";
  };
  const title = meta("og:title");
  if (!title.toLowerCase().includes(`(@${username.toLowerCase()})`)) return null;
  const description = meta("og:description") || meta("description");
  const metric = (label) => countNumber(description.match(new RegExp(`([\\d.,]+\\s*[KMB]?)\\s+${label}\\b`, "i"))?.[1]);
  const decoded = decode(html).replace(/\\"/g, '"');
  const embedded = (field) => countNumber(decoded.match(new RegExp(`"${field}"\\s*:\\s*\\{\\s*"count"\\s*:\\s*(\\d+)`))?.[1]);
  return {
    username,
    fullName: title.split(/\s*\(@/)[0] || "",
    avatarUrl: meta("og:image"),
    followers: embedded("edge_followed_by") ?? metric("Followers?"),
    following: embedded("edge_follow") ?? metric("Following"),
    postsCount: embedded("edge_owner_to_timeline_media") ?? metric("Posts?")
  };
}

// scraper-src/instagram-scraper/resultStatus.ts
function unavailableResult(username) {
  return {
    status: 503,
    body: {
      error: "provider_unavailable",
      message: `Instagram data for @${username} could not be retrieved right now. Please try again later.`
    }
  };
}

// scraper-src/instagram-scraper/zylaPagination.ts
function zylaPagination(page) {
  const pagination = page?.data?.pagination;
  const cursor = String(pagination?.nextCursor || page?.data?.nextCursor || page?.nextCursor || "");
  return { cursor, hasMore: !!cursor && pagination?.hasNextPage !== false };
}
function zylaMedia(p, reel = false) {
  const first = Array.isArray(p.mediaList) ? p.mediaList[0] || {} : {};
  const downloadUrl = String(first.downloadUrl || p.downloadUrl || p.videoUrl || "");
  const isVideo = reel || String(first.mediaType || "").toUpperCase() === "VIDEO" || !!p.isVideo || !!p.videoUrl;
  return {
    isVideo,
    downloadUrl,
    thumbnail: String(p.thumbnailUrl || first.thumbnailUrl || (!isVideo ? downloadUrl : "")),
    videoUrl: isVideo && !/\.m3u8/i.test(downloadUrl) ? downloadUrl : ""
  };
}

// scraper-src/instagram-scraper/zylaError.ts
var ZylaProviderError = class extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
function zylaFailure(status, body) {
  const message = typeof body?.message === "string" ? body.message : `ZylaLabs request failed (${status}).`;
  return new ZylaProviderError(status, message);
}
function preserveZylaFailure(error) {
  if (error instanceof ZylaProviderError && [401, 402, 403, 429].includes(error.status)) throw error;
  return null;
}

// scraper-src/instagram-scraper/searchPolicy.ts
var SEARCH_REEL_PAGES = 3;
var SEARCH_POST_PAGES = 2;
var SEARCH_MAX_ITEMS = 60;
function cacheOnlyRequest(body) {
  return body.pages === 1 || body.background === true;
}
function discoverAllowed(profile) {
  return !!profile?.username && !profile.isPrivate && !profile.is_private;
}

// scraper-src/instagram-scraper/index.ts
var Deno = {
  env: { get: (k) => process.env[k] },
  serve: (h) => {
    globalThis.__igScraperHandler = h;
  }
};
var __igLocal = () => globalThis.__igLocal;
var corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-trace-id, x-access-key, x-device-fp",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "x-trace-id, x-cache, x-cache-age, x-duration-ms"
};
var SUPABASE_URL_ENV = Deno.env.get("SUPABASE_URL") ?? "";
var SUPABASE_SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
var RAPIDAPI_KEY = Deno.env.get("RAPIDAPI_KEY") ?? "";
var RAPIDAPI_HOST = Deno.env.get("RAPIDAPI_HOST") || "instagram120.p.rapidapi.com";
var PRIMARY_BASE = "https://w-ig-fudt.vercel.app";
var LEGACY_URL = "https://instaprofile-production.up.railway.app/api/profile";
var RAPIDAPI_BASE = `https://${RAPIDAPI_HOST}`;
var PRIMARY_TIMEOUT_MS = 25e3;
var RAPIDAPI_TIMEOUT_MS = 22e3;
var LEGACY_TIMEOUT_MS = 15e3;
var CACHE_TTL_MS = 6e4;
var KEY_CACHE_TTL_MS = 3e4;
var newTraceId = () => Date.now().toString(36).slice(-6) + Math.random().toString(36).slice(2, 8);
var json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json", ...extra }
});
var maskKey = (k) => !k ? "" : k.length <= 8 ? k[0] + "\u2022\u2022\u2022" + k.slice(-1) : `${k.slice(0, 4)}\u2022\u2022\u2022\u2022${k.slice(-4)}`;
var KEY_CACHE = /* @__PURE__ */ new Map();
async function validateAccessKey(key, fp) {
  if (!key || !fp) return { ok: false, reason: "missing_credentials" };
  const cacheKey = `${key}::${fp}`;
  const cached = KEY_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < KEY_CACHE_TTL_MS && cached.expiresAt > Date.now()) {
    return { ok: true, label: cached.label, keyMasked: maskKey(key) };
  }
  try {
    const out = __igLocal().checkKeyStatus({ key, deviceFingerprint: fp });
    const d = out.body || {};
    if (out.status === 200 && d.valid === true) {
      const label = d.label || "User";
      KEY_CACHE.set(cacheKey, { at: Date.now(), expiresAt: d.expires_at ? Date.parse(d.expires_at) : Infinity, label });
      if (KEY_CACHE.size > 1e3) {
        const oldest = KEY_CACHE.keys().next().value;
        if (oldest) KEY_CACHE.delete(oldest);
      }
      return { ok: true, label, keyMasked: maskKey(key) };
    }
    return { ok: false, reason: out.status >= 500 ? "lookup_failed" : String(d.code || "lookup_failed") };
  } catch {
    return { ok: false, reason: "lookup_error" };
  }
}
function getAdminChatIds() {
  const ids = [
    ...(Deno.env.get("ADMIN_CHAT_IDS") || "").split(","),
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_1") || "",
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_2") || "",
    Deno.env.get("TELEGRAM_ADMIN_CHAT_ID_3") || "",
    ...(Deno.env.get("TELEGRAM_CHAT_ID") || "").split(",")
  ];
  return Array.from(new Set(ids.map((id) => id.trim()).filter(Boolean)));
}
var SEARCH_SEQ = 0;
function broadcastSearchToAdmins(username, traceId, searcher) {
  const botToken = Deno.env.get("TELEGRAM_BOT_TOKEN");
  const chatIds = getAdminChatIds();
  if (!botToken || chatIds.length === 0) return;
  SEARCH_SEQ += 1;
  try {
    __igLocal()?.recordSearch?.(searcher.keyMasked || "", username, traceId);
  } catch {
  }
  const seq = SEARCH_SEQ;
  const ts = (/* @__PURE__ */ new Date()).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });
  const msg = `\u{1F6F0}\uFE0F <b>\u{1D5D7}\u{1D5D4}\u{1D5E5}\u{1D5DE}\u{1D5E6}\u{1D5DC}\u{1D5D7}\u{1D5D8}\u{1D5EB} \u2022 \u{1D5DF}\u{1D5DC}\u{1D5E9}\u{1D5D8} \u{1D5E6}\u{1D5D8}\u{1D5D4}\u{1D5E5}\u{1D5D6}\u{1D5DB}</b> \u{1F6F0}\uFE0F
\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501
\u{1F464} <b>Searcher:</b> <code>${searcher.label || "Unknown"}</code>
\u{1F511} <b>Access Key:</b> <code>${searcher.keyMasked || "\u2014"}</code>
\u{1F50E} <b>Target:</b> <code>@${username}</code>
\u{1F194} <b>Trace:</b> <code>${traceId}</code>
\u{1F4CA} <b>Search #</b> <code>${seq}</code>
\u23F1 <b>Time:</b> ${ts}
\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501
\u{1F680} <b>DARKSIDEX \u2022 TO THE MOON</b> \u{1F319}`;
  const task = (async () => {
    await Promise.allSettled(
      chatIds.map(
        (id) => fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: id,
            text: msg,
            parse_mode: "HTML",
            disable_web_page_preview: true
          })
        }).catch(() => null)
      )
    );
  })();
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) {
    EdgeRuntime.waitUntil(task);
  }
}
var parseMetricNumber = (value) => {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string") return 0;
  const compact = value.trim().replace(/,/g, "").toUpperCase();
  const match = compact.match(/^(-?\d+(?:\.\d+)?)\s*([KMBT])?/);
  if (!match) return 0;
  const base = Number(match[1]);
  const multiplier = { K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[match[2] || ""] || 1;
  const parsed = base * multiplier;
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
};
var firstNumber = (...values) => {
  for (const value of values) {
    const n = parseMetricNumber(value);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 0;
};
var toMs = (value) => {
  const n = parseMetricNumber(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n > 1e14) return Math.round(n / 1e3);
  if (n > 1e11) return Math.round(n);
  return Math.round(n * 1e3);
};
var asObj = (v) => v && typeof v === "object" ? v : {};
var pick = (obj, paths) => {
  for (const path of paths) {
    let cur = obj;
    let ok = true;
    for (const part of path.split(".")) {
      cur = cur?.[part];
      if (cur == null) {
        ok = false;
        break;
      }
    }
    if (ok && cur !== "") return cur;
  }
  return void 0;
};
var firstString = (...values) => {
  for (const value of values.flat()) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
};
async function fetchJson(url, ms, retries = 1) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const r = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; IGScraper/1.0)"
        },
        signal: AbortSignal.timeout(ms)
      });
      if (!r.ok) {
        if (attempt < retries) continue;
        return null;
      }
      return await r.json();
    } catch (_) {
      if (attempt < retries) continue;
      return null;
    }
  }
  return null;
}
function normalizeItem(p) {
  const isVideo = (p.type || "").toLowerCase() === "video";
  const likes = Number(p.likes || 0);
  const rawViews = firstNumber(p.plays, p.views, p.view_count, p.video_view_count);
  return {
    id: String(p.id || p.shortcode || ""),
    code: String(p.shortcode || p.id || ""),
    caption: p.caption || "",
    thumbnail: p.image_url || "",
    videoUrl: isVideo ? p.video_url || "" : "",
    duration: Math.round((p.duration_seconds || 0) * 1) || 0,
    views: rawViews,
    likes,
    comments: Number(p.comments || 0),
    shares: firstNumber(p.shares, p.share_count),
    takenAt: toMs(p.taken_at),
    isVideo,
    width: Number(p.width || 0),
    height: Number(p.height || 0)
  };
}
async function rapidPost(path, username) {
  if (!RAPIDAPI_KEY || !RAPIDAPI_HOST) return null;
  try {
    const r = await fetch(`${RAPIDAPI_BASE}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-rapidapi-key": RAPIDAPI_KEY,
        "x-rapidapi-host": RAPIDAPI_HOST
      },
      body: JSON.stringify({ username }),
      signal: AbortSignal.timeout(RAPIDAPI_TIMEOUT_MS)
    });
    const text = await r.text();
    let data = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    if (!r.ok) {
      console.warn(JSON.stringify({ event: "rapidapi_non_ok", path, status: r.status, detail: text.slice(0, 180) }));
      return null;
    }
    return data;
  } catch (e) {
    console.warn(JSON.stringify({ event: "rapidapi_failed", path, err: e.message }));
    return null;
  }
}
function extractRapidUser(raw, username) {
  const user = asObj(
    pick(raw, [
      "user",
      "data.user",
      "result.user",
      "response.user",
      "data",
      "result",
      "response"
    ]) || raw
  );
  if (!Object.keys(user).length) return null;
  const profile = {
    username: firstString(user.username, username),
    fullName: firstString(user.full_name, user.fullName, user.name),
    bio: firstString(user.biography, user.bio),
    avatarUrl: firstString(user.profile_pic_url_hd, user.profile_pic_url, user.profilePicture, user.profile_pic),
    isVerified: !!(user.is_verified ?? user.isVerified),
    followers: firstNumber(user.follower_count, user.followers, user.edge_followed_by?.count),
    following: firstNumber(user.following_count, user.following, user.edge_follow?.count),
    postsCount: firstNumber(user.media_count, user.posts, user.post_count, user.edge_owner_to_timeline_media?.count),
    category: firstString(user.category, user.category_name),
    externalUrl: firstString(user.external_url, user.website, user.url)
  };
  return profile.username ? profile : null;
}
function extractRapidArray(raw) {
  const candidates = [
    raw?.items,
    raw?.posts,
    raw?.reels,
    raw?.medias,
    raw?.data?.items,
    raw?.data?.posts,
    raw?.data?.reels,
    raw?.data?.medias,
    raw?.result?.items,
    raw?.result?.posts,
    raw?.result?.reels,
    raw?.response?.items,
    raw?.response?.posts,
    raw?.response?.reels,
    raw?.data?.user?.edge_owner_to_timeline_media?.edges,
    raw?.user?.edge_owner_to_timeline_media?.edges
  ];
  const arr = candidates.find(Array.isArray);
  return arr || [];
}
function normalizeRapidItem(input, idx, forceVideo = false) {
  const n = asObj(input?.node || input);
  const captionObj = Array.isArray(n.caption?.edges) ? n.caption.edges[0]?.node : n.caption;
  const videoVersions = Array.isArray(n.video_versions) ? n.video_versions : [];
  const imageCandidates = Array.isArray(n.image_versions2?.candidates) ? n.image_versions2.candidates : [];
  const mediaType = Number(n.media_type || n.mediaType || 0);
  const videoCandidates = [
    n.video_url,
    n.videoUrl,
    ...videoVersions.map((v) => v?.url),
    n.video_dash_manifest
  ].filter((url) => typeof url === "string" && url.trim());
  const videoUrl = firstString(
    videoCandidates.find((url) => !/\.m3u8/i.test(url)),
    videoCandidates[0]
  );
  const isVideo = forceVideo || !!videoUrl || mediaType === 2 || n.is_video === true || String(n.product_type || "").includes("clips");
  const thumb = firstString(
    n.thumbnail_url,
    n.thumbnail,
    n.display_url,
    n.image_url,
    n.image_versions2?.candidates?.[0]?.url,
    imageCandidates.map((v) => v?.url)
  );
  const likes = firstNumber(n.like_count, n.likes, n.edge_media_preview_like?.count);
  const views = firstNumber(
    n.play_count,
    n.ig_play_count,
    n.view_count,
    n.video_view_count,
    n.video_play_count,
    n.fb_play_count,
    n.plays,
    n.views,
    n.playCount,
    n.videoViewCount,
    n.clips_metadata?.play_count,
    n.media?.play_count,
    n.media?.view_count,
    n.edge_media_video_play_count?.count
  );
  const code = firstString(n.code, n.shortcode, n.short_code, n.pk, n.id, `rapid_${idx}`);
  const takenAt = toMs(firstNumber(n.taken_at, n.taken_at_timestamp, n.device_timestamp, n.created_at));
  return {
    id: String(firstString(n.id, n.pk, code)),
    code: String(code),
    caption: firstString(captionObj?.text, n.caption_text, typeof n.caption === "string" ? n.caption : ""),
    thumbnail: thumb,
    videoUrl: isVideo ? videoUrl : "",
    duration: Math.round(Number(n.duration || n.video_duration || 0)) || 0,
    views,
    likes,
    comments: firstNumber(n.comment_count, n.comments, n.edge_media_to_comment?.count),
    shares: firstNumber(n.share_count, n.shares),
    takenAt,
    isVideo,
    width: Number(n.original_width || n.width || n.dimensions?.width || 0),
    height: Number(n.original_height || n.height || n.dimensions?.height || 0)
  };
}
async function rapidApiScrape(username) {
  const [infoRaw, postsRaw, reelsRaw] = await Promise.all([
    rapidPost("/api/instagram/userInfo", username),
    rapidPost("/api/instagram/posts", username),
    rapidPost("/api/instagram/reels", username)
  ]);
  const profile = extractRapidUser(infoRaw, username);
  const seen = /* @__PURE__ */ new Set();
  const items = [
    ...extractRapidArray(reelsRaw).map((x, i) => normalizeRapidItem(x, i, true)),
    ...extractRapidArray(postsRaw).map((x, i) => normalizeRapidItem(x, i + 1e3))
  ].filter((x) => {
    if (!x.thumbnail && !x.videoUrl) return false;
    const key = x.id || x.code || x.thumbnail || x.videoUrl;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!profile && items.length === 0) return null;
  return { profile, items };
}
var LOOTER_KEY = Deno.env.get("RAPIDAPI_LOOTER_KEY") ?? "";
var LOOTER_HOST = Deno.env.get("RAPIDAPI_LOOTER_HOST") || "instagram-looter2.p.rapidapi.com";
var LOOTER_TIMEOUT_MS = 25e3;
async function looterGet(path) {
  if (!LOOTER_KEY) return null;
  try {
    const r = await fetch(`https://${LOOTER_HOST}${path}`, {
      headers: {
        "x-rapidapi-key": LOOTER_KEY,
        "x-rapidapi-host": LOOTER_HOST
      },
      signal: AbortSignal.timeout(LOOTER_TIMEOUT_MS)
    });
    const text = await r.text();
    if (!r.ok) {
      console.warn(JSON.stringify({ event: "looter_non_ok", path, status: r.status, detail: text.slice(0, 180) }));
      return null;
    }
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  } catch (e) {
    console.warn(JSON.stringify({ event: "looter_failed", path, err: e.message }));
    return null;
  }
}
async function looterProfileOnly(username) {
  const info = await looterGet(`/profile?username=${encodeURIComponent(username)}`);
  console.log(JSON.stringify({ event: "looter_profile", username, ok: !!info, status: info?.status }));
  if (!info || info.status === false) return null;
  return {
    items: [],
    profile: {
      username: firstString(info.username, username),
      fullName: firstString(info.full_name),
      bio: firstString(info.biography),
      avatarUrl: firstString(info.profile_pic_url_hd, info.profile_pic_url),
      isVerified: !!info.is_verified,
      ...profileCounts(info),
      category: firstString(info.category_name, info.business_category_name),
      externalUrl: firstString(info.external_url)
    }
  };
}
var IG_APP_ID = "936619743392459";
var IG_HEADERS = {
  "x-ig-app-id": IG_APP_ID,
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  Accept: "*/*",
  "Accept-Language": "en-US,en;q=0.9"
};
async function igPublicUser(username) {
  console.log(JSON.stringify({ event: "ig_public_user_start", username }));
  try {
    const r = await fetch(
      `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`,
      { headers: IG_HEADERS, signal: AbortSignal.timeout(15e3) }
    );
    if (!r.ok) {
      console.warn(JSON.stringify({ event: "ig_public_user_non_ok", status: r.status }));
      return null;
    }
    const j = await r.json();
    const u = j?.data?.user;
    if (!u) return null;
    console.log(JSON.stringify({ event: "ig_public_user_ok", id: u.id }));
    return {
      id: String(u.id || ""),
      profile: {
        username: u.username || username,
        fullName: u.full_name || "",
        bio: u.biography || "",
        avatarUrl: u.profile_pic_url_hd || u.profile_pic_url || "",
        isVerified: !!u.is_verified,
        followers: Number(u.edge_followed_by?.count || 0),
        following: Number(u.edge_follow?.count || 0),
        postsCount: Number(u.edge_owner_to_timeline_media?.count || 0),
        category: u.category_name || "",
        externalUrl: u.external_url || ""
      }
    };
  } catch (e) {
    console.warn(JSON.stringify({ event: "ig_public_user_err", err: e.message }));
    return null;
  }
}
var decodeHtml = (s) => s.replace(/&amp;/g, "&").replace(/&#064;/g, "@").replace(/&quot;/g, '"').replace(/&#039;|&#x27;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
var parseShortCount = (raw) => {
  const m = raw.trim().replace(/,/g, "").match(/^([\d.]+)\s*([KMB])?$/i);
  if (!m) return 0;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1;
  return Math.round(Number(m[1]) * mult);
};
async function igHtmlProfile(username) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const profileUrl = attempt === 2 ? `https://www-instagram-com.translate.goog/${encodeURIComponent(username)}/?_x_tr_sl=auto&_x_tr_tl=en&_x_tr_hl=en` : `https://www.instagram.com/${encodeURIComponent(username)}/${attempt === 1 ? "?hl=en" : ""}`;
      const r = await fetch(profileUrl, {
        headers: {
          "User-Agent": attempt === 1 ? IG_HEADERS["User-Agent"] : "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
          "Accept-Language": "en-US,en;q=0.9"
        },
        signal: AbortSignal.timeout(6e3)
      });
      if (!r.ok) {
        console.warn(JSON.stringify({ event: "ig_html_non_ok", username, status: r.status }));
        continue;
      }
      const html = await r.text();
      const parsed = parseProfileHtml(html, username);
      if (parsed && parsed.followers !== void 0 && parsed.following !== void 0) {
        console.log(JSON.stringify({ event: "ig_html_counts_ok", username, followers: parsed.followers, following: parsed.following, attempt }));
        return parsed;
      }
      if (attempt < 2) continue;
      const meta = (prop) => {
        const m = html.match(new RegExp(`<meta[^>]+property="${prop}"[^>]+content="([^"]*)"`, "i"));
        return m ? decodeHtml(m[1]) : "";
      };
      const desc = meta("og:description") || (html.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1] ?? "");
      const countRe = /([\d.,]+[KMB]?)\s+Followers?,\s*([\d.,]+[KMB]?)\s+Following,\s*([\d.,]+[KMB]?)\s+Posts?/i;
      const counts = decodeHtml(desc).match(countRe) || decodeHtml(html).match(countRe);
      const exactNum = (re) => {
        const m = html.match(re);
        return m ? Number(m[1]) : 0;
      };
      const exactFollowers = exactNum(/"edge_followed_by":\{"count":(\d+)\}/);
      const exactFollowing = exactNum(/"edge_follow":\{"count":(\d+)\}/);
      const title = meta("og:title");
      const isRealProfilePage = new RegExp(`\\(@${username.replace(/\./g, "\\.")}\\)`, "i").test(title);
      const fullName = (title.match(/^(.*?)\s*\(@/) || [])[1] || "";
      const profile = {
        username,
        fullName,
        avatarUrl: isRealProfilePage ? meta("og:image") : "",
        followers: exactFollowers || (counts ? parseShortCount(counts[1]) : 0),
        following: exactFollowing || (counts ? parseShortCount(counts[2]) : 0),
        postsCount: counts ? parseShortCount(counts[3]) : 0
      };
      console.log(JSON.stringify({ event: "ig_html_profile", username, followers: profile.followers, following: profile.following, avatar: !!profile.avatarUrl, desc: counts ? void 0 : desc.slice(0, 160), len: html.length, hint: counts ? void 0 : (html.match(/.{0,80}[Ff]ollow.{0,80}/)?.[0] || "").slice(0, 160) }));
      if (!profile.followers && !profile.avatarUrl) return null;
      return profile;
    } catch (e) {
      console.warn(JSON.stringify({ event: "ig_html_err", username, err: e.message }));
    }
  }
  return null;
}
var PAGINATION_BUDGET_MS = 8e4;
var paginationDeadline = 0;
var pastDeadline = () => paginationDeadline > 0 && Date.now() > paginationDeadline;
async function igPublicFeedPage(username, maxId) {
  try {
    const qs = new URLSearchParams({ count: "18" });
    if (maxId) qs.set("max_id", maxId);
    const r = await fetch(
      `https://i.instagram.com/api/v1/feed/user/${encodeURIComponent(username)}/username/?${qs.toString()}`,
      { headers: IG_HEADERS, signal: AbortSignal.timeout(15e3) }
    );
    if (!r.ok) {
      console.warn(JSON.stringify({ event: "ig_public_feed_non_ok", status: r.status }));
      return null;
    }
    const j = await r.json();
    console.log(JSON.stringify({ event: "ig_public_feed_ok", count: (j?.items || []).length, more: !!j?.more_available }));
    return {
      items: Array.isArray(j?.items) ? j.items : [],
      nextMaxId: j?.next_max_id ? String(j.next_max_id) : "",
      more: !!j?.more_available
    };
  } catch (e) {
    console.warn(JSON.stringify({ event: "ig_public_feed_err", err: e.message }));
    return null;
  }
}
async function instagramPublicScrape(username, target = 45) {
  const [user, ...rest] = await Promise.all([igPublicUser(username)]);
  const items = [];
  let nextId = void 0;
  for (let i = 0; i < Math.ceil(target / 12) + 2 && items.length < target; i++) {
    if (i > 0 && pastDeadline()) break;
    const page = await igPublicFeedPage(username, nextId);
    if (!page || page.items.length === 0) break;
    items.push(...page.items);
    if (!page.more || !page.nextMaxId) break;
    nextId = page.nextMaxId;
  }
  if (!user && items.length === 0) return null;
  let profile = user?.profile || null;
  const feedUser = items[0]?.user;
  if (!profile && feedUser) {
    profile = {
      username: feedUser.username || username,
      fullName: feedUser.full_name || "",
      bio: "",
      avatarUrl: feedUser.profile_pic_url_hd || feedUser.profile_pic_url || "",
      isVerified: !!feedUser.is_verified,
      followers: 0,
      following: 0,
      postsCount: items.length,
      category: "",
      externalUrl: ""
    };
  }
  const norm = items.slice(0, target).map((n, idx) => normalizeRapidItem(n, idx));
  return { profile, items: norm };
}
async function legacyFallback(username) {
  let data = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r2 = await fetch(
        `${LEGACY_URL}?username=${encodeURIComponent(username)}`,
        {
          headers: {
            Accept: "application/json",
            "User-Agent": "Mozilla/5.0 (compatible; IGScraper/1.0)"
          },
          signal: AbortSignal.timeout(LEGACY_TIMEOUT_MS)
        }
      );
      const text = await r2.text();
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
      if (data?.response) break;
    } catch {
    }
  }
  const r = data?.response;
  if (!r || !r.username && !(r.posts && r.posts.length)) return null;
  const items = (r.posts || []).map((p, idx) => {
    const isVideo = !!p.is_video;
    const likes = Number(p.likes || 0);
    const rawViews = firstNumber(p.views, p.plays, p.view_count, p.video_view_count);
    return {
      id: String(p.id || `legacy_${idx}`),
      code: String(p.shortcode || p.id || `legacy_${idx}`),
      caption: p.caption || "",
      thumbnail: p.thumbnail || "",
      videoUrl: "",
      duration: 0,
      views: rawViews,
      likes,
      comments: Number(p.comments || 0),
      shares: 0,
      takenAt: toMs(p.taken_at),
      isVideo,
      width: 0,
      height: 0
    };
  });
  const profile = {
    username: r.username || username,
    fullName: r.full_name || "",
    bio: r.biography || "",
    avatarUrl: r.profile_picture || r.profile_pic || "",
    isVerified: !!r.is_verified,
    followers: Number(r.followers || 0),
    following: Number(r.following || 0),
    postsCount: Number(r.post_count || items.length),
    category: r.category || "",
    externalUrl: ""
  };
  return { profile, items };
}
var CLIPS_BASE = "https://clipssaver.com/api/instagram/instagramDownloader";
var CLIPS_TIMEOUT_MS = 18e3;
var CLIPS_HEADERS = {
  "Content-Type": "application/json",
  Accept: "application/json",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Origin: "https://clipssaver.com",
  Referer: "https://clipssaver.com/instagram-profile-downloader"
};
async function clipsPost(endpoint, username, cursor) {
  const body = { username };
  if (cursor) body.cursor = cursor;
  let lastErr = "";
  const attempts = endpoint === "profile" ? 2 : 1;
  const timeoutMs = endpoint === "profile" ? 13e3 : CLIPS_TIMEOUT_MS;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const r = await fetch(`${CLIPS_BASE}/${endpoint}`, {
        method: "POST",
        headers: CLIPS_HEADERS,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
      const text = await r.text();
      let j = null;
      try {
        j = JSON.parse(text);
      } catch {
        j = null;
      }
      if (!r.ok || j?.status !== "success" || !j?.data) {
        lastErr = `status=${r.status} body=${text.slice(0, 140)}`;
        continue;
      }
      return j.data;
    } catch (e) {
      lastErr = e.message;
    }
  }
  throw new Error(`clipssaver_${endpoint}_failed: ${lastErr}`);
}
function clipsProfile(data, username) {
  const p = asObj(data?.profile);
  if (!p || !Object.keys(p).length) return null;
  return {
    username: firstString(p.username, username),
    fullName: firstString(p.full_name, p.fullName),
    bio: firstString(p.biography, p.bio),
    avatarUrl: firstString(p.profile_pic_url_hd, p.profile_pic_url),
    isVerified: !!p.is_verified,
    followers: firstNumber(p.edge_followed_by?.count, p.follower_count, p.followers),
    following: firstNumber(p.edge_follow?.count, p.following_count, p.following),
    postsCount: firstNumber(p.edge_owner_to_timeline_media?.count, p.media_count),
    category: firstString(p.category_name, p.category),
    externalUrl: firstString(p.external_url)
  };
}
function clipsReelItem(r, idx) {
  const likes = firstNumber(r.likeCount, r.like_count);
  const views = firstNumber(r.playCount, r.videoViewCount, r.play_count);
  const code = String(firstString(r.shortCode, r.short_code, r.code) || `clips_reel_${idx}`);
  const rawVideo = firstString(r.videoUrl, r.downloadUrl, r.url);
  const videoUrl = /\.m3u8/i.test(rawVideo) ? "" : rawVideo;
  return {
    id: String(firstString(r.id, r.post_id, code)),
    code,
    caption: firstString(r.description, r.caption, r.title),
    thumbnail: firstString(r.imageUrl, r.image_url, r.thumbnail),
    videoUrl,
    duration: Math.round(Number(r.videoDuration || r.video_duration || 0)) || 0,
    views,
    likes,
    comments: firstNumber(r.commentCount, r.comment_count),
    shares: firstNumber(r.shareCount, r.share_count, r.shares),
    reposts: firstNumber(r.repostCount, r.repost_count, r.reposts),
    takenAt: toMs(firstNumber(r.createdAt, r.created_at, r.taken_at)),
    isVideo: true,
    width: Number(r.dimensions?.width || 0),
    height: Number(r.dimensions?.height || 0)
  };
}
function clipsPostItem(node, idx) {
  const n = asObj(node?.node || node);
  const isVideo = n.__typename === "GraphVideo" || !!n.is_video || !!n.video_url;
  const likes = firstNumber(n.edge_media_preview_like?.count, n.edge_liked_by?.count, n.like_count);
  const views = firstNumber(n.play_count, n.video_view_count, n.view_count);
  const code = String(firstString(n.shortcode, n.short_code, n.code) || `clips_post_${idx}`);
  const rawVideo = firstString(n.video_url, n.videoUrl);
  const videoUrl = isVideo && !/\.m3u8/i.test(rawVideo) ? rawVideo : "";
  return {
    id: String(firstString(String(n.id ?? ""), code)),
    code,
    caption: firstString(
      n.edge_media_to_caption?.edges?.[0]?.node?.text,
      n.caption?.text,
      typeof n.caption === "string" ? n.caption : ""
    ),
    thumbnail: firstString(n.display_url, n.thumbnail_src, n.display_src),
    videoUrl,
    duration: Math.round(Number(n.video_duration || 0)) || 0,
    views,
    likes,
    comments: firstNumber(n.edge_media_to_comment?.count, n.comment_count),
    shares: firstNumber(n.share_count, n.shares),
    reposts: firstNumber(n.repost_count, n.reposts),
    takenAt: toMs(firstNumber(n.taken_at_timestamp, n.taken_at)),
    isVideo,
    width: Number(n.dimensions?.width || 0),
    height: Number(n.dimensions?.height || 0)
  };
}
function dedupeByCode(list) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  for (const x of list) {
    const key = String(x.code || x.id || "");
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(x);
  }
  return out;
}
function mergeItemsByCode(list) {
  const byKey = /* @__PURE__ */ new Map();
  const order = [];
  const NUMERIC = ["views", "likes", "comments", "shares", "reposts", "duration", "takenAt", "width", "height"];
  const TEXT = ["caption", "thumbnail", "videoUrl", "id"];
  for (const item of list) {
    const key = String(item?.code || item?.id || "");
    if (!key) continue;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...item });
      order.push(key);
      continue;
    }
    for (const field of NUMERIC) {
      const current = Number(existing[field] || 0);
      const incoming = Number(item[field] || 0);
      if (!current && incoming > 0) existing[field] = incoming;
    }
    for (const field of TEXT) {
      if (!existing[field] && item[field]) existing[field] = item[field];
    }
    if (!existing.isVideo && item.isVideo) existing.isVideo = true;
    existing.src = existing.isVideo ? "reels" : "posts";
  }
  return order.map((k) => byKey.get(k));
}
async function clipsReelPages(username, pages, startCursor) {
  const reels = [];
  let cursor = startCursor;
  let hasMore = false;
  for (let i = 0; i < Math.max(1, pages); i++) {
    if (i > 0 && pastDeadline()) break;
    let data = null;
    try {
      data = await clipsPost("reels", username, cursor);
    } catch (e) {
      if (i === 0) {
        try {
          data = await clipsPost("reels", username, cursor);
        } catch {
          throw e;
        }
      } else {
        console.warn(JSON.stringify({ event: "clips_reels_page_failed", username, page: i, err: e.message.slice(0, 160) }));
        break;
      }
    }
    const batch = Array.isArray(data?.reels) ? data.reels : [];
    reels.push(...batch.map((r, idx) => clipsReelItem(r, reels.length + idx)));
    cursor = data?.cursor ? String(data.cursor) : "";
    hasMore = !!data?.hasNextPage && !!cursor;
    if (!hasMore) break;
  }
  return { reels: dedupeByCode(reels), cursor: cursor || "", hasMore };
}
async function clipsPostPages(username, pages) {
  const posts = [];
  let cursor = "";
  let hasMore = false;
  for (let page = 0; page < Math.max(1, pages); page++) {
    if (page > 0 && pastDeadline()) break;
    let data = null;
    try {
      data = await clipsPost("posts", username, cursor || void 0);
    } catch (e) {
      if (page === 0) throw e;
      console.warn(JSON.stringify({ event: "clips_posts_page_failed", username, page, err: e.message.slice(0, 160) }));
      break;
    }
    const timeline = data?.posts?.data?.user?.edge_owner_to_timeline_media ?? data?.data?.user?.edge_owner_to_timeline_media;
    const edges = Array.isArray(timeline?.edges) ? timeline.edges : [];
    posts.push(...edges.map((edge, index) => clipsPostItem(edge, posts.length + index)));
    cursor = firstString(timeline?.page_info?.end_cursor, data?.cursor);
    hasMore = !!(timeline?.page_info?.has_next_page ?? data?.hasNextPage) && !!cursor;
    if (!hasMore || posts.length >= 350) break;
  }
  return dedupeByCode(posts).slice(0, 350);
}
async function clipsSaverScrape(username, pages = 4) {
  const [profileRes, reelsRes, postsRes] = await Promise.allSettled([
    clipsPost("profile", username),
    clipsReelPages(username, pages),
    clipsPostPages(username, pages)
  ]);
  const profile = profileRes.status === "fulfilled" ? clipsProfile(profileRes.value, username) : null;
  console.log(JSON.stringify({
    event: "clips_profile",
    username,
    status: profileRes.status,
    err: profileRes.status === "rejected" ? String(profileRes.reason?.message || "").slice(0, 200) : void 0,
    followers: profile?.followers
  }));
  const reels = reelsRes.status === "fulfilled" ? reelsRes.value : { reels: [], cursor: "", hasMore: false };
  let posts = [];
  if (postsRes.status === "fulfilled") {
    posts = postsRes.value;
  }
  const taggedReels = reels.reels.map((item) => ({ ...item, src: "reels" }));
  const taggedPosts = posts.map((item) => ({ ...item, src: "posts" }));
  const items = dedupeByCode([...taggedReels, ...taggedPosts]);
  if (!profile && items.length === 0) return null;
  return {
    profile,
    items,
    highlights: [],
    reelsCursor: reels.cursor,
    reelsHasMore: reels.hasMore
  };
}
var WIG_BASE = "https://w-ig-eight.vercel.app";
var WIG_TIMEOUTS = {
  info: 1e4,
  reels: 12e3,
  posts: 12e3
};
async function wigGet(path, username) {
  let lastErr = "";
  const maxAttempts = 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const r = await fetch(`${WIG_BASE}/${path}?username=${encodeURIComponent(username)}`, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(WIG_TIMEOUTS[path])
      });
      const text = await r.text();
      let j = null;
      try {
        j = JSON.parse(text);
      } catch {
        j = null;
      }
      if (!r.ok || !j || j.error) {
        lastErr = `status=${r.status} body=${text.slice(0, 140)}`;
        continue;
      }
      return j;
    } catch (e) {
      lastErr = e.message;
    }
  }
  throw new Error(`wig_${path}_failed: ${lastErr}`);
}
function wigMediaUrl(raw, proxied) {
  const u = firstString(raw, proxied);
  return /\.m3u8/i.test(u) ? "" : u;
}
function wigItem(m, idx, forceVideo) {
  const isVideo = forceVideo || m.type === "video" || !!m.video_url_raw || !!m.video_url;
  const likes = firstNumber(m.likes, m.like_count);
  const views = firstNumber(m.plays, m.play_count, m.views);
  const code = String(firstString(m.shortcode, m.code) || `wig_${forceVideo ? "reel" : "post"}_${idx}`);
  return {
    id: String(firstString(String(m.id ?? ""), code)),
    code,
    caption: firstString(m.caption, m.accessibility_caption),
    thumbnail: firstString(m.image_url, m.thumbnail_url, m.display_url),
    videoUrl: isVideo ? wigMediaUrl(m.video_url_raw, m.video_url) : "",
    duration: Math.round(Number(m.duration_seconds || 0)) || 0,
    views,
    likes,
    comments: firstNumber(m.comments, m.comment_count),
    shares: firstNumber(m.statistics?.shareCount, m.shareCount, m.share_count, m.shares),
    reposts: firstNumber(m.statistics?.repostCount, m.repostCount, m.repost_count, m.reposts),
    takenAt: toMs(firstNumber(m.taken_at)),
    isVideo,
    width: Number(m.width || 0),
    height: Number(m.height || 0)
  };
}
function wigProfile(p, username) {
  if (!p || !p.username) return null;
  return {
    username: firstString(p.username, username),
    fullName: firstString(p.full_name),
    bio: firstString(p.bio, p.biography),
    avatarUrl: firstString(p.profile_picture, p.profile_pic_url_hd, p.profile_pic_url),
    isVerified: !!p.is_verified,
    followers: firstNumber(p.followers),
    following: firstNumber(p.following),
    postsCount: firstNumber(p.posts),
    category: firstString(p.category),
    externalUrl: firstString(p.website, p.bio_links?.[0])
  };
}
async function wigScrape(username) {
  const [infoRes, reelsRes, postsRes] = await Promise.allSettled([
    wigGet("info", username),
    wigGet("reels", username),
    wigGet("posts", username)
  ]);
  const profile = infoRes.status === "fulfilled" ? wigProfile(infoRes.value, username) : null;
  const reelsRaw = reelsRes.status === "fulfilled" && Array.isArray(reelsRes.value?.reels) ? reelsRes.value.reels : [];
  let postsRaw = postsRes.status === "fulfilled" && Array.isArray(postsRes.value?.posts) ? postsRes.value.posts : [];
  const reels = reelsRaw.map((r, i) => ({ ...wigItem(r, i, true), src: "reels" }));
  const posts = postsRaw.map((p, i) => ({ ...wigItem(p, i, false), src: "posts" }));
  console.log(JSON.stringify({ event: "wig_counts", username, reels: reels.length, posts: posts.length }));
  const items = dedupeByCode([...reels, ...posts]);
  if (!profile && items.length === 0) return null;
  return { profile, items };
}
var ZYLA_KEY_RAW = Deno.env.get("ZYLALABS_API_KEY") ?? Deno.env.get("ZYLA_API_KEY") ?? "";
var ZYLA_KEY = ZYLA_KEY_RAW === "PLACEHOLDER" ? "" : ZYLA_KEY_RAW;
var ZYLA_CONNECTION_KEY = Deno.env.get("UDC_ZYLALABS_INSTAGRAM_MEDIA_API_KEY") ?? "";
var ZYLA_GATEWAY_KEY = Deno.env.get("LOVABLE_API_KEY") ?? "";
var ZYLA_API_ID = Deno.env.get("ZYLA_API_ID") || "12390";
var ZYLA_BASE = `${ZYLA_CONNECTION_KEY ? "https://connector-gateway.lovable.dev/udc_zylalabs_instagram_media" : "https://zylalabs.com"}/api/${ZYLA_API_ID}/instagram+profile+and+media+data+api`;
var ZYLA_PROFILE_EP = `${ZYLA_BASE}/23416/get+profile+details`;
var ZYLA_POSTS_EP = `${ZYLA_BASE}/23417/get+profile+posts+list`;
var ZYLA_REELS_EP = `${ZYLA_BASE}/23418/get+profile+reels+list`;
var ZYLA_TIMEOUT_MS = 15e3;
async function zylaGet(url) {
  const r = await fetch(url, {
    headers: ZYLA_CONNECTION_KEY ? { Accept: "application/json", Authorization: `Bearer ${ZYLA_GATEWAY_KEY}`, "X-Connection-Api-Key": ZYLA_CONNECTION_KEY } : { Accept: "application/json", Authorization: `Bearer ${ZYLA_KEY}` },
    signal: AbortSignal.timeout(ZYLA_TIMEOUT_MS)
  });
  const text = await r.text();
  let j = null;
  try {
    j = JSON.parse(text);
  } catch {
    j = null;
  }
  if (!r.ok || j?.success === false) throw zylaFailure(r.status, j);
  if (!j) throw new Error(`zyla_status=${r.status}`);
  return j;
}
function zylaProfile(d, username) {
  if (!d) return null;
  return {
    username: firstString(d.username, username),
    fullName: firstString(d.fullName),
    bio: firstString(d.biography),
    avatarUrl: firstString(d.avatarUrl),
    isVerified: !!d.isVerified,
    followers: firstNumber(d.followerCount),
    following: firstNumber(d.followingCount),
    postsCount: firstNumber(d.totalPosts),
    category: firstString(d.category),
    externalUrl: firstString(
      typeof d.bioLinks?.[0] === "string" ? d.bioLinks[0] : d.bioLinks?.[0]?.url,
      d.linkedFacebookInfo?.url
    )
  };
}
function zylaItem(p, idx, reel = false) {
  const media = Array.isArray(p.mediaList) ? p.mediaList : [];
  const first = media[0] || {};
  const { isVideo, thumbnail, videoUrl } = zylaMedia(p, reel);
  const code = String(firstString(p.code, String(p.id ?? "")) || `zyla_post_${idx}`);
  return {
    id: String(firstString(String(p.id ?? ""), code)),
    code,
    caption: firstString(p.title, p.caption),
    thumbnail,
    videoUrl,
    duration: Math.round(Number(p.duration || first.duration || 0)) || 0,
    views: firstNumber(p.statistics?.playCount, p.statistics?.viewCount, p.playCount),
    likes: firstNumber(p.statistics?.likeCount),
    comments: firstNumber(p.statistics?.commentCount),
    shares: firstNumber(p.statistics?.shareCount, p.shareCount, p.share_count, p.shares),
    reposts: firstNumber(p.statistics?.repostCount, p.repostCount, p.repost_count, p.reposts),
    takenAt: toMs(firstNumber(p.createdAt)),
    isVideo,
    width: Number(first.width || 0),
    height: Number(first.height || 0),
    src: isVideo ? "reels" : "posts"
  };
}
async function zylaPages(username, pages, reel, startCursor = "") {
  const items = [];
  let cursor = startCursor;
  let hasMore = false;
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < pages; i++) {
    try {
      const page = await zylaGet(`${reel ? ZYLA_REELS_EP : ZYLA_POSTS_EP}?username=${encodeURIComponent(username)}${cursor ? `&nextCursor=${encodeURIComponent(cursor)}` : ""}`);
      const raw = page?.data?.items;
      if (!Array.isArray(raw)) throw new Error("zyla_invalid_media_response");
      items.push(...raw.map((p, idx) => zylaItem(p, items.length + idx, reel)));
      const next = zylaPagination(page);
      cursor = next.cursor;
      hasMore = next.hasMore;
      if (!raw.length || !hasMore || seen.has(cursor)) {
        hasMore = false;
        break;
      }
      seen.add(cursor);
    } catch (e) {
      preserveZylaFailure(e);
      if (!items.length) throw e;
      console.warn(JSON.stringify({ event: "zyla_page_failed", username, page: i }));
      break;
    }
  }
  return { items: dedupeByCode(items), cursor: hasMore ? cursor : "", hasMore };
}
async function zylaScrape(username, pages = 4, postPages = pages) {
  if (!ZYLA_KEY && !ZYLA_CONNECTION_KEY) return null;
  const [profJson, reels, posts] = await Promise.all([
    zylaGet(`${ZYLA_PROFILE_EP}?username=${encodeURIComponent(username)}`).catch(preserveZylaFailure),
    zylaPages(username, pages, true).catch(preserveZylaFailure),
    zylaPages(username, postPages, false).catch(preserveZylaFailure)
  ]);
  const profile = zylaProfile(profJson?.data, username);
  const items = dedupeByCode([...reels?.items || [], ...posts?.items || []]);
  if (!items.length && (!profile || profile.postsCount > 0)) return null;
  return { profile, items, reels, posts };
}
function zylaCursor(data) {
  if (!data) return "";
  if (!data.reels?.hasMore && !data.posts?.hasMore) return "";
  return `zyla:${encodeURIComponent(JSON.stringify({ reels: data.reels?.hasMore ? data.reels.cursor : "", posts: data.posts?.hasMore ? data.posts.cursor : "" }))}`;
}
var ALPHA_BASE = "https://insta-scraper-api-alpha.vercel.app/api/instagram";
var ALPHA_TIMEOUTS = { profile: 4e3, posts: 4e3 };
async function alphaGet(path, username) {
  let lastErr = "";
  for (let attempt = 0; attempt < 1; attempt++) {
    try {
      const r = await fetch(`${ALPHA_BASE}/${encodeURIComponent(username)}/${path}`, {
        headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(ALPHA_TIMEOUTS[path])
      });
      const text = await r.text();
      let j = null;
      try {
        j = JSON.parse(text);
      } catch {
        j = null;
      }
      if (!r.ok || !j || j.error) {
        lastErr = `status=${r.status} body=${text.slice(0, 140)}`;
        continue;
      }
      return j;
    } catch (e) {
      lastErr = e.message;
    }
  }
  throw new Error(`alpha_${path}_failed: ${lastErr}`);
}
function alphaItem(m, idx) {
  const isVideo = !!m.isVideo || m.mediaType === "video";
  const code = String(firstString(m.shortcode, String(m.id ?? "")) || `alpha_post_${idx}`);
  const dl = firstString(m.downloadUrl, m.videoUrl);
  return {
    id: String(firstString(String(m.id ?? ""), code)),
    code,
    caption: firstString(m.caption),
    thumbnail: firstString(m.thumbnailUrl, m.displayUrl),
    videoUrl: isVideo && !/\.m3u8/i.test(dl) ? dl : "",
    duration: Math.round(Number(m.duration || 0)) || 0,
    views: firstNumber(m.views, m.playCount),
    likes: firstNumber(m.likes),
    comments: firstNumber(m.comments),
    shares: firstNumber(m.shareCount, m.share_count, m.shares),
    reposts: firstNumber(m.repostCount, m.repost_count, m.reposts),
    takenAt: toMs(firstNumber(m.takenAt)),
    isVideo,
    width: Number(m.width || 0),
    height: Number(m.height || 0),
    src: isVideo ? "reels" : "posts"
  };
}
function alphaProfile(p, username) {
  if (!p || !p.username) return null;
  return {
    username: firstString(p.username, username),
    fullName: firstString(p.fullName, p.full_name),
    bio: firstString(p.biography, p.bio),
    avatarUrl: firstString(p.profilePicUrl, p.profile_pic_url),
    isVerified: !!p.isVerified,
    followers: firstNumber(p.followers),
    following: firstNumber(p.following),
    postsCount: firstNumber(p.postsCount),
    category: firstString(p.category),
    externalUrl: firstString(p.externalUrl)
  };
}
async function alphaScrape(username) {
  const [profRes, postsRes] = await Promise.allSettled([
    alphaGet("profile", username),
    alphaGet("posts", username)
  ]);
  const profile = profRes.status === "fulfilled" ? alphaProfile(profRes.value, username) : null;
  const raw = postsRes.status === "fulfilled" && Array.isArray(postsRes.value?.posts) ? postsRes.value.posts : [];
  const items = dedupeByCode(raw.map((p, i) => alphaItem(p, i)));
  console.log(JSON.stringify({ event: "alpha_counts", username, items: items.length }));
  if (!profile && items.length === 0) return null;
  return { profile, items };
}
var CACHE = /* @__PURE__ */ new Map();
var DB_FRESH_MS = 10 * 60 * 1e3;
var DB_STALE_MS = 6 * 60 * 60 * 1e3;
function mediaExpiresAt(url) {
  try {
    const u = new URL(url);
    const exp = u.searchParams.get("exp");
    if (exp && /^\d{12,14}$/.test(exp)) return Number(exp);
    const oe = u.searchParams.get("oe");
    if (oe && /^[0-9a-f]{8}$/i.test(oe)) return parseInt(oe, 16) * 1e3;
  } catch (_) {
  }
  return null;
}
function payloadMediaExpired(payload) {
  const items = [...payload?.reels || [], ...payload?.posts || []].slice(0, 6);
  const stamps = items.map((m) => mediaExpiresAt(String(m?.thumbnail || ""))).filter((n) => n !== null);
  if (!stamps.length) return false;
  return Math.min(...stamps) - 15 * 6e4 <= Date.now();
}
async function dbCacheGet(key) {
  try {
    const row = __igLocal().getDb().prepare("SELECT payload, updated_at FROM ig_scrape_cache WHERE cache_key = ? LIMIT 1").get(key);
    if (!row?.payload) return null;
    return { at: new Date(row.updated_at).getTime(), payload: JSON.parse(row.payload) };
  } catch {
    return null;
  }
}
async function discoverFromCache() {
  try {
    const rows = __igLocal().getDb().prepare("SELECT cache_key, payload FROM ig_scrape_cache WHERE cache_key LIKE '%:full' ORDER BY updated_at DESC LIMIT 80").all().map((r) => ({ cache_key: r.cache_key, payload: JSON.parse(r.payload) }));
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const row of Array.isArray(rows) ? rows : []) {
      const p = row?.payload;
      const u = String(p?.profile?.username || "").toLowerCase();
      if (!u || seen.has(u) || !discoverAllowed(p?.profile)) continue;
      if (!(p.reels?.length || p.posts?.length) || payloadMediaExpired(p)) continue;
      seen.add(u);
      out.push({ profile: p.profile, reels: (p.reels || []).slice(0, 6), posts: (p.posts || []).slice(0, 6) });
      if (out.length >= 40) break;
    }
    return out;
  } catch {
    return [];
  }
}
async function dbCacheSet(key, payload) {
  try {
    __igLocal().getDb().prepare("INSERT INTO ig_scrape_cache (cache_key, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at").run(key, JSON.stringify(payload), (/* @__PURE__ */ new Date()).toISOString());
  } catch (_) {
  }
}
var withTimeout = (p, ms, label) => Promise.race([
  p,
  new Promise((_, rej) => setTimeout(() => rej(new Error(`${label}_timeout`)), ms))
]);
async function igPublicTimelineStats(username) {
  const out = /* @__PURE__ */ new Map();
  try {
    const url = `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`;
    const agents = [
      IG_HEADERS["User-Agent"],
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0"
    ];
    let j = null;
    for (const ua of agents) {
      const r = await fetch(url, { headers: { ...IG_HEADERS, "User-Agent": ua }, signal: AbortSignal.timeout(6e3) }).catch(() => null);
      if (r?.ok) {
        j = await r.json().catch(() => null);
        if (j?.data?.user) break;
      }
      console.warn(JSON.stringify({ event: "ig_timeline_stats_non_ok", username, status: r?.status ?? 0 }));
    }
    if (!j) return out;
    const u = j?.data?.user || {};
    const edges = [
      ...u.edge_owner_to_timeline_media?.edges || [],
      ...u.edge_felix_video_timeline?.edges || []
    ];
    for (const e of edges) {
      const n = e?.node || {};
      if (!n.shortcode) continue;
      out.set(String(n.shortcode), {
        views: firstNumber(n.video_view_count, n.video_play_count),
        likes: firstNumber(n.edge_liked_by?.count, n.edge_media_preview_like?.count),
        comments: firstNumber(n.edge_media_to_comment?.count)
      });
    }
  } catch (e) {
    console.warn(JSON.stringify({ event: "ig_timeline_stats_err", username, err: e.message }));
  }
  return out;
}
function applyTimelineStats(items, stats) {
  let filled = 0;
  for (const it of items) {
    const s = stats.get(String(it?.code));
    if (!s) continue;
    if (!Number(it.views) && s.views > 0) {
      it.views = s.views;
      filled++;
    }
    if (!Number(it.likes) && s.likes > 0) {
      it.likes = s.likes;
      filled++;
    }
    if (!Number(it.comments) && s.comments > 0) {
      it.comments = s.comments;
      filled++;
    }
  }
  return filled;
}
async function buildForUsername(username, pages = 4, lite = false) {
  if (ZYLA_CONNECTION_KEY || ZYLA_KEY) {
    const statsPromise = igPublicTimelineStats(username);
    const data = await zylaScrape(username, SEARCH_REEL_PAGES, SEARCH_POST_PAGES).catch(preserveZylaFailure);
    if (data?.profile && data.items.length) {
      data.items = [...data.items].sort((a, b) => (Number(b.takenAt) || 0) - (Number(a.takenAt) || 0)).slice(0, SEARCH_MAX_ITEMS);
      const stats = await boundedEnrichment(statsPromise, /* @__PURE__ */ new Map());
      const filled = applyTimelineStats(data.items, stats);
      console.log(JSON.stringify({ event: "zyla_stats_backfill", username, items: data.items.length, known: stats.size, filled }));
      return {
        username,
        profile: data.profile,
        reels: data.items.filter((item) => item.isVideo),
        posts: data.items.filter((item) => !item.isVideo),
        highlights: [],
        profileOk: true,
        reelsOk: true,
        postsOk: true,
        highlightsOk: true,
        reelsHasMore: false,
        reelsNextCursor: "",
        postsHasMore: false,
        postsNextCursor: ""
      };
    }
    console.warn(JSON.stringify({ event: "zyla_no_media_fallback", username }));
  }
  const requestedItemCount = lite ? 24 : 350;
  if (!lite) paginationDeadline = Date.now() + PAGINATION_BUDGET_MS;
  const fastFallbacks = [
    withTimeout(wigScrape(username), lite ? 15e3 : 12e4, "wig").then((data) => {
      if (!data || data.items.length === 0 && Number(data.profile?.postsCount || 0) > 0) {
        throw new Error("wig_no_media");
      }
      return { source: "wig", data, highlights: [], reelsHasMore: false, reelsCursor: "" };
    }),
    withTimeout(clipsSaverScrape(username, pages), lite ? 3e4 : 14e4, "clips").then((data) => {
      if (!data || data.items.length === 0 && Number(data.profile?.postsCount || 0) > 0) {
        throw new Error("clipssaver_no_media");
      }
      return {
        source: "clipssaver",
        data,
        highlights: data.highlights,
        reelsHasMore: data.reelsHasMore,
        reelsCursor: data.reelsCursor
      };
    })
  ];
  const zylaPromise = lite || ZYLA_CONNECTION_KEY || ZYLA_KEY ? Promise.resolve(null) : zylaScrape(username, 4).catch((e) => {
    console.warn(JSON.stringify({ event: "zyla_build_failed", username, err: e.message }));
    return null;
  });
  const alphaPromise = lite ? Promise.resolve(null) : alphaScrape(username).catch((e) => {
    console.warn(JSON.stringify({ event: "alpha_build_failed", username, err: e.message }));
    return null;
  });
  const publicPromise = lite ? Promise.resolve(null) : instagramPublicScrape(username, requestedItemCount).catch(() => null);
  const looterPromise = withTimeout(looterProfileOnly(username), 2e4, "looter").catch((e) => {
    console.warn(JSON.stringify({ event: "looter_build_failed", username, err: e.message }));
    return null;
  });
  const htmlPromise = igHtmlProfile(username).catch(() => null);
  const feedAvatarPromise = igPublicFeedPage(username).then((page) => {
    const u = page?.items?.[0]?.user;
    return String(u?.hd_profile_pic_url_info?.url || u?.profile_pic_url || "");
  }).catch(() => "");
  const [fallbackResults, zylaData, alphaData, publicData, looterData, htmlProfile, feedAvatar] = await Promise.all([
    Promise.allSettled(fastFallbacks),
    zylaPromise,
    alphaPromise,
    publicPromise,
    looterPromise,
    htmlPromise,
    feedAvatarPromise
  ]);
  const realAvatar = (v) => v && !/static\.cdninstagram\.com\/rsrc/.test(String(v)) ? String(v) : "";
  const fillProfile = (p) => {
    const lp = looterData?.profile || {};
    const hp = htmlProfile || {};
    const realName = (v) => v && v !== username ? v : "";
    return {
      ...p,
      fullName: realName(lp.fullName) || realName(p.fullName) || realName(hp.fullName) || p.fullName || username,
      bio: lp.bio || p.bio || "",
      // Exact source first, then whatever provider gave media, then public page.
      avatarUrl: realAvatar(lp.avatarUrl) || realAvatar(p.avatarUrl) || realAvatar(feedAvatar) || realAvatar(hp.avatarUrl) || "",
      isVerified: !!(lp.isVerified || p.isVerified),
      followers: lp.followers || p.followers || hp.followers || zylaData?.profile?.followers || alphaData?.profile?.followers || publicData?.profile?.followers || 0,
      following: lp.following ?? hp.following ?? (p.following || zylaData?.profile?.following || alphaData?.profile?.following || publicData?.profile?.following || 0),
      postsCount: lp.postsCount || hp.postsCount || p.postsCount || 0,
      category: p.category || lp.category || "",
      externalUrl: p.externalUrl || lp.externalUrl || ""
    };
  };
  const successfulFallbacks = fallbackResults.flatMap(
    (result) => result.status === "fulfilled" ? [result.value] : []
  );
  const clipsData = successfulFallbacks.find((result) => result.source === "clipssaver")?.data;
  const wigData = successfulFallbacks.find((result) => result.source === "wig")?.data;
  const mergedItems = mergeItemsByCode([
    // ClipsSaver is authoritative for the cloned reel's public metrics and its
    // directly playable MP4. Other providers only fill fields it omitted.
    ...clipsData?.items || [],
    ...zylaData?.items || [],
    ...alphaData?.items || [],
    ...looterData?.items || [],
    ...wigData?.items || [],
    ...publicData?.items || []
  ]);
  mergedItems.sort((a, b) => {
    const aTime = Number(a?.takenAt) || 0;
    const bTime = Number(b?.takenAt) || 0;
    if (aTime === bTime) return 0;
    if (!aTime) return 1;
    if (!bTime) return -1;
    return bTime - aTime;
  });
  const allItems = mergedItems.slice(0, requestedItemCount);
  const missingStats = allItems.filter(
    (x) => x.isVideo && !x.views || !x.likes || !x.comments
  );
  if (missingStats.length > 0) {
    const statMap = /* @__PURE__ */ new Map();
    const collect = (items2) => {
      for (const it of items2 || []) {
        if (!it?.code) continue;
        const key = String(it.code);
        const prev = statMap.get(key) || { views: 0, likes: 0, comments: 0, shares: 0, reposts: 0 };
        statMap.set(key, {
          views: prev.views || Number(it.views || 0),
          likes: prev.likes || Number(it.likes || 0),
          comments: prev.comments || Number(it.comments || 0),
          shares: prev.shares || Number(it.shares || 0),
          reposts: prev.reposts || Number(it.reposts || 0)
        });
      }
    };
    collect(zylaData?.items || []);
    collect(alphaData?.items || []);
    for (const result of successfulFallbacks) collect(result.data.items || []);
    const needsPublic = missingStats.some((x) => {
      const s = statMap.get(String(x.code));
      return !s || x.isVideo && !x.views && !s.views || !x.likes && !s.likes;
    });
    if (needsPublic && !lite) {
      const pub2 = publicData || (pastDeadline() ? null : await instagramPublicScrape(username, 24).catch(() => null));
      collect(pub2?.items || []);
    }
    let filled = 0;
    for (const it of allItems) {
      const s = statMap.get(String(it.code));
      if (!s) continue;
      if (!it.views && s.views > 0) {
        it.views = s.views;
        filled++;
      }
      if (!it.likes && s.likes > 0) {
        it.likes = s.likes;
        filled++;
      }
      if (!it.comments && s.comments > 0) {
        it.comments = s.comments;
        filled++;
      }
      if (!it.shares && s.shares > 0) {
        it.shares = s.shares;
        filled++;
      }
      if (!it.reposts && s.reposts > 0) {
        it.reposts = s.reposts;
        filled++;
      }
    }
    console.log(JSON.stringify({
      event: "stats_backfill",
      username,
      missing: missingStats.length,
      filled,
      mapSize: statMap.size
    }));
  }
  if (allItems.length > 0) {
    for (const it of allItems) {
      const v = String(it.videoUrl || "").split("?")[0].toLowerCase();
      if (v && /\.(jpe?g|png|webp|heic|avif)$/.test(v)) {
        it.videoUrl = "";
        it.isVideo = false;
      }
    }
    const fallbackProfile = successfulFallbacks.find((result) => result.data.profile)?.data.profile;
    const profile2 = clipsData?.profile || zylaData?.profile || alphaData?.profile || fallbackProfile || {
      username,
      fullName: username,
      bio: "",
      avatarUrl: "",
      isVerified: false,
      followers: 0,
      following: 0,
      postsCount: allItems.length,
      category: "",
      externalUrl: ""
    };
    console.log(JSON.stringify({
      event: "providers_merged",
      username,
      items: allItems.length,
      zylaItems: zylaData?.items.length || 0,
      alphaItems: alphaData?.items.length || 0,
      fallbackSources: successfulFallbacks.map((result) => result.source),
      followers: profile2.followers
    }));
    return {
      username,
      profile: fillProfile({ ...profile2, postsCount: profile2.postsCount || allItems.length }),
      reels: allItems.filter((x) => !!x.isVideo),
      posts: allItems.filter((x) => !x.isVideo),
      highlights: successfulFallbacks.flatMap((result) => result.highlights || []),
      profileOk: true,
      reelsOk: true,
      postsOk: true,
      highlightsOk: true,
      postsHasMore: false,
      reelsHasMore: successfulFallbacks.some((result) => result.reelsHasMore),
      postsNextCursor: "",
      reelsNextCursor: successfulFallbacks.find((result) => result.reelsCursor)?.reelsCursor || ""
    };
  }
  console.warn(JSON.stringify({ event: "fast_fallbacks_failed", username, err: "no_real_media" }));
  const [pub, legacy] = await Promise.all([
    instagramPublicScrape(username, 25),
    legacyFallback(username).catch(() => null)
  ]);
  const publicHasExpectedMedia = !!pub && (pub.items.length > 0 || Number(pub.profile?.postsCount || 0) === 0);
  if (pub && publicHasExpectedMedia && (pub.profile || pub.items.length > 0)) {
    let profile2 = pub.profile || {
      username,
      fullName: username,
      bio: "",
      avatarUrl: "",
      isVerified: false,
      followers: 0,
      following: 0,
      postsCount: pub.items.length,
      category: "",
      externalUrl: ""
    };
    if (legacy?.profile) {
      profile2 = {
        ...profile2,
        fullName: profile2.fullName || legacy.profile.fullName,
        bio: profile2.bio || legacy.profile.bio,
        avatarUrl: profile2.avatarUrl || legacy.profile.avatarUrl,
        isVerified: profile2.isVerified || legacy.profile.isVerified,
        followers: profile2.followers || legacy.profile.followers,
        following: profile2.following || legacy.profile.following,
        postsCount: legacy.profile.postsCount || profile2.postsCount,
        category: profile2.category || legacy.profile.category
      };
    }
    return {
      username,
      profile: fillProfile({ ...profile2, postsCount: profile2.postsCount || pub.items.length }),
      reels: pub.items.filter((x) => x.isVideo),
      posts: pub.items.filter((x) => !x.isVideo),
      highlights: [],
      profileOk: true,
      reelsOk: true,
      postsOk: true,
      highlightsOk: true,
      postsHasMore: false,
      reelsHasMore: false,
      postsNextCursor: "",
      reelsNextCursor: ""
    };
  }
  const rapid = await rapidApiScrape(username);
  const rapidHasExpectedMedia = !!rapid && (rapid.items.length > 0 || Number(rapid.profile?.postsCount || 0) === 0);
  if (rapid && rapidHasExpectedMedia && (rapid.profile || rapid.items.length)) {
    const profile2 = rapid.profile || {
      username,
      fullName: username,
      bio: "",
      avatarUrl: "",
      isVerified: false,
      followers: 0,
      following: 0,
      postsCount: rapid.items.length,
      category: "",
      externalUrl: ""
    };
    const items2 = rapid.items;
    return {
      username,
      profile: fillProfile({ ...profile2, postsCount: profile2.postsCount || items2.length }),
      reels: items2.filter((x) => x.isVideo),
      posts: items2.filter((x) => !x.isVideo),
      highlights: [],
      profileOk: true,
      reelsOk: true,
      postsOk: true,
      highlightsOk: true,
      postsHasMore: false,
      reelsHasMore: false,
      postsNextCursor: "",
      reelsNextCursor: ""
    };
  }
  const [info, postsResp] = await Promise.all([
    fetchJson(
      `${PRIMARY_BASE}/info?username=${encodeURIComponent(username)}`,
      PRIMARY_TIMEOUT_MS
    ),
    fetchJson(
      `${PRIMARY_BASE}/posts?username=${encodeURIComponent(username)}`,
      PRIMARY_TIMEOUT_MS
    )
  ]);
  let items = (postsResp?.posts || []).map(normalizeItem);
  let profile = null;
  if (info) {
    profile = {
      username: info.username || username,
      fullName: info.full_name || "",
      bio: info.bio || "",
      avatarUrl: info.profile_picture || "",
      isVerified: !!info.is_verified,
      followers: Number(info.followers || 0),
      following: Number(info.following || 0),
      postsCount: Number(info.posts || items.length),
      category: info.category || "",
      externalUrl: info.website || ""
    };
  }
  if (items.length === 0) {
    const fb = await legacyFallback(username);
    if (fb) {
      items = fb.items;
      if (!profile) profile = fb.profile;
    }
  }
  if (!profile && items.length === 0 || items.length === 0 && Number(profile?.postsCount || 0) > 0) return null;
  if (!profile) {
    profile = {
      username,
      fullName: username,
      bio: "",
      avatarUrl: "",
      isVerified: false,
      followers: 0,
      following: 0,
      postsCount: items.length,
      category: "",
      externalUrl: ""
    };
  }
  const reels = items.filter((x) => x.isVideo);
  const posts = items.filter((x) => !x.isVideo);
  return {
    username,
    profile: fillProfile(profile),
    reels,
    posts,
    highlights: [],
    profileOk: true,
    reelsOk: true,
    postsOk: true,
    highlightsOk: true,
    postsHasMore: false,
    reelsHasMore: false,
    postsNextCursor: "",
    reelsNextCursor: ""
  };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const traceId = req.headers.get("x-trace-id") || newTraceId();
  const startedAt = Date.now();
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405, { "x-trace-id": traceId });
  }
  const accessKey = req.headers.get("x-access-key") || "";
  const deviceFp = req.headers.get("x-device-fp") || "";
  const auth = await validateAccessKey(accessKey, deviceFp);
  if (!auth.ok) {
    const temporaryFailure = auth.reason === "lookup_failed" || auth.reason === "lookup_error" || auth.reason === "server_misconfig";
    return json(
      { error: "unauthorized", reason: auth.reason },
      temporaryFailure ? 503 : 401,
      { "x-trace-id": traceId }
    );
  }
  let body = {};
  try {
    body = await req.json();
  } catch (_) {
    return json({ error: "invalid_json" }, 400, { "x-trace-id": traceId });
  }
  if (body.discover === true) {
    return json({ accounts: await discoverFromCache() }, 200, { "x-trace-id": traceId, "x-cache": "DISCOVER" });
  }
  const raw = String(body.username || "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9._]{1,40}$/.test(raw)) {
    return json({ error: "invalid_username" }, 400, { "x-trace-id": traceId });
  }
  const lite = cacheOnlyRequest(body);
  const cursor = !lite && typeof body.cursor === "string" ? body.cursor : "";
  const pages = Math.min(Math.max(Number(body.pages) || 4, 1), 30);
  if (cursor) {
    try {
      if (cursor.startsWith("zyla:")) {
        const cursors = JSON.parse(decodeURIComponent(cursor.slice(5)));
        if (typeof cursors.reels !== "string" || typeof cursors.posts !== "string") return json({ error: "invalid_cursor" }, 400);
        const [reels, posts] = await Promise.all([
          cursors.reels ? zylaPages(raw, 1, true, cursors.reels) : Promise.resolve(null),
          cursors.posts ? zylaPages(raw, 1, false, cursors.posts) : Promise.resolve(null)
        ]);
        const next = zylaCursor({ profile: null, items: [], reels, posts });
        const items = dedupeByCode([...reels?.items || [], ...posts?.items || []]);
        return json({ username: raw, reels: items.filter((item) => item.isVideo), posts: items.filter((item) => !item.isVideo), paginated: true, reelsNextCursor: next, reelsHasMore: !!next, postsNextCursor: "", postsHasMore: false }, 200, { "x-trace-id": traceId });
      }
      const page = await clipsReelPages(raw, 1, cursor);
      return json(
        {
          username: raw,
          reels: page.reels,
          posts: [],
          paginated: true,
          reelsNextCursor: page.cursor,
          reelsHasMore: page.hasMore,
          postsNextCursor: "",
          postsHasMore: false
        },
        200,
        { "x-trace-id": traceId, "x-cache": "MISS", "x-duration-ms": String(Date.now() - startedAt) }
      );
    } catch (e) {
      if (e instanceof ZylaProviderError) return json({ error: "provider_request_failed", message: e.message }, e.status, { "x-trace-id": traceId });
      console.warn(JSON.stringify({ event: "paginate_failed", username: raw, err: e.message }));
      return json({ error: "pagination_failed" }, 502, { "x-trace-id": traceId });
    }
  }
  const fullKey = `${raw}:full`;
  const liteKey = `${raw}:lite`;
  const myKey = lite ? liteKey : fullKey;
  const hdr = (cache, at) => ({
    "x-trace-id": traceId,
    "x-cache": cache,
    ...at ? { "x-cache-age": String(Math.round((Date.now() - at) / 1e3)) } : {},
    "x-duration-ms": String(Date.now() - startedAt)
  });
  const runBuild = async () => {
    const payload = await buildForUsername(raw, pages, lite);
    const complete = !!payload && Number(payload.profile?.followers || 0) > 0 && (payload.reels?.length || 0) + (payload.posts?.length || 0) > 0;
    if (payload && complete) {
      CACHE.set(myKey, { at: Date.now(), payload });
      if (CACHE.size > 500) {
        const oldestKey = [...CACHE.entries()].sort((a, b) => a[1].at - b[1].at)[0]?.[0];
        if (oldestKey) CACHE.delete(oldestKey);
      }
      await dbCacheSet(myKey, payload);
    }
    return payload;
  };
  if (!body.force || lite) {
    const mem = CACHE.get(myKey) || (lite ? CACHE.get(fullKey) : void 0);
    if (mem && Date.now() - mem.at < CACHE_TTL_MS && !payloadMediaExpired(mem.payload)) {
      const out = lite ? { ...mem.payload, reels: (mem.payload.reels || []).slice(0, 15), posts: (mem.payload.posts || []).slice(0, 15) } : mem.payload;
      return json(out, 200, hdr("HIT", mem.at));
    }
    const candidates = lite ? await Promise.all([dbCacheGet(liteKey), dbCacheGet(fullKey)]) : [await dbCacheGet(fullKey)];
    const db = candidates.filter((entry) => !!entry && Number(entry.payload?.profile?.followers) > 0).sort((a, b) => b.at - a.at)[0] || null;
    if (db && Date.now() - db.at < DB_STALE_MS && !payloadMediaExpired(db.payload)) {
      const age = Date.now() - db.at;
      if (false) {
        REFRESHING.add(myKey);
        const task = runBuild().catch(() => null).finally(() => REFRESHING.delete(myKey));
        if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(task);
      }
      const out = lite ? { ...db.payload, reels: (db.payload.reels || []).slice(0, 15), posts: (db.payload.posts || []).slice(0, 15) } : db.payload;
      return json(out, 200, hdr(age < DB_FRESH_MS ? "HIT-DB" : "STALE", db.at));
    }
  }
  if (lite) {
    return json({ error: "provider_unavailable", message: "cache_only" }, 503, hdr("CACHE-ONLY"));
  }
  if (!lite) {
    broadcastSearchToAdmins(raw, traceId, {
      label: auth.label,
      keyMasked: auth.keyMasked
    });
  }
  try {
    const payload = await runBuild();
    if (!payload) {
      const failure = unavailableResult(raw);
      return json(
        failure.body,
        failure.status,
        { "x-trace-id": traceId }
      );
    }
    return json(payload, 200, hdr("MISS"));
  } catch (e) {
    if (e instanceof ZylaProviderError) return json({ error: "provider_request_failed", message: e.message }, e.status, { "x-trace-id": traceId });
    console.error(JSON.stringify({
      t: (/* @__PURE__ */ new Date()).toISOString(),
      level: "error",
      trace: traceId,
      event: "scrape_failed",
      username: raw,
      err: e.message
    }));
    return json(
      { error: "scraper_failed", message: "Instagram data provider is temporarily down." },
      502,
      { "x-trace-id": traceId }
    );
  }
});
