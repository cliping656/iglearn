'use strict';
// ig-image-proxy + upload-media, mirroring the Supabase functions.
// Uploaded files are stored on local disk (was Supabase Storage bucket
// "reel-media") and served back under /api/media/<path>.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const https = require('node:https');
const http = require('node:http');
const { checkDevice } = require('./keys');

// Undici fetch times out on this VPS for Meta CDN hosts (dual-stack DNS,
// broken IPv6 path) while https.get with family:4 connects fine. Use it
// for the image proxy upstream.
function fetchUpstream(targetUrl, headers, redirects = 0) {
  return new Promise((resolve, reject) => {
    const lib = targetUrl.protocol === 'http:' ? http : https;
    const req = lib.get(targetUrl, { headers, family: 4, timeout: 20000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
        res.resume();
        resolve(fetchUpstream(new URL(res.headers.location, targetUrl), headers, redirects + 1));
        return;
      }
      resolve(res);
    });
    req.on('timeout', () => req.destroy(new Error('upstream_timeout')));
    req.on('error', reject);
  });
}

const PROXY_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, range',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Expose-Headers': 'content-type, content-length, content-range, accept-ranges',
  'Cross-Origin-Resource-Policy': 'cross-origin',
  'Timing-Allow-Origin': '*',
};

const ALLOWED_HOSTS = ['cdninstagram.com', 'fbcdn.net', 'instagram.com', 'socialhubapi.com', 'clipssaver.com'];

const UPLOAD_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-access-key, x-device-fp, x-file-name',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const UPLOAD_DIR = process.env.UPLOAD_DIR || '/var/lib/instagram-editor/uploads';
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://instagram.ebhedhhe.online').replace(/\/$/, '');

function json(res, status, obj, cors) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { ...cors, 'Content-Type': 'application/json' });
  res.end(body);
}

// GET /api/ig-image-proxy?url=...
async function igImageProxy(req, res, url) {
  if (req.method === 'OPTIONS') { res.writeHead(200, PROXY_CORS); return res.end('ok'); }
  try {
    const target = url.searchParams.get('url');
    if (!target) return json(res, 400, { error: 'Missing url' }, PROXY_CORS);
    let parsed;
    try { parsed = new URL(target); } catch { return json(res, 400, { error: 'Invalid url' }, PROXY_CORS); }
    // Source used hostname.endsWith(h); tightened to exact-or-subdomain so
    // lookalike hosts (evilcdninstagram.com) are rejected. All legit CDN
    // hosts (scontent-*.cdninstagram.com, *.fbcdn.net, ...) still pass.
    const ok = ALLOWED_HOSTS.some((h) => parsed.hostname === h || parsed.hostname.endsWith('.' + h));
    if (!ok) return json(res, 403, { error: 'Host not allowed' }, PROXY_CORS);

    const fwdHeaders = {
      Referer: 'https://www.instagram.com/',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    };
    if (req.headers.range) fwdHeaders.Range = req.headers.range;

    const upstream = await fetchUpstream(parsed, fwdHeaders);
    if (upstream.statusCode >= 400) {
      upstream.resume();
      return json(res, 502, { error: 'Upstream fail', status: upstream.statusCode }, PROXY_CORS);
    }

    const upstreamCT = (upstream.headers['content-type'] || '').toLowerCase();
    const p = parsed.pathname.toLowerCase();
    let contentType = upstreamCT;
    const isBadCT = !contentType || contentType.includes('octet-stream') || contentType.includes('binary');
    if (isBadCT) {
      if (p.endsWith('.mp4') || p.includes('.mp4')) contentType = 'video/mp4';
      else if (p.endsWith('.webm')) contentType = 'video/webm';
      else if (p.endsWith('.mov')) contentType = 'video/quicktime';
      else if (p.endsWith('.m3u8')) contentType = 'application/vnd.apple.mpegurl';
      else if (p.endsWith('.jpg') || p.endsWith('.jpeg')) contentType = 'image/jpeg';
      else if (p.endsWith('.png')) contentType = 'image/png';
      else if (p.endsWith('.webp')) contentType = 'image/webp';
      else contentType = 'application/octet-stream';
    }

    const headers = {
      ...PROXY_CORS,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': 'inline',
      'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400',
      'CDN-Cache-Control': 'public, max-age=86400, stale-while-revalidate=86400',
    };
    const cl = upstream.headers['content-length'];
    const cr = upstream.headers['content-range'];
    if (cl) headers['Content-Length'] = cl;
    if (cr) headers['Content-Range'] = cr;
    res.writeHead(upstream.statusCode, headers);
    upstream.pipe(res);
  } catch (e) {
    if (!res.headersSent) return json(res, 500, { error: String(e) }, PROXY_CORS);
    res.end();
  }
}

function safeFileName(name, contentType) {
  let decoded = 'upload';
  try { decoded = decodeURIComponent(name || 'upload'); } catch { decoded = String(name || 'upload'); }
  decoded = decoded.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  if (decoded.includes('.')) return decoded;
  const ext = contentType.includes('video') ? 'mp4' : contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
  return `${decoded || 'upload'}.${ext}`;
}

// POST /api/upload-media (raw image/video body; x-access-key + x-device-fp)
async function uploadMedia(req, res) {
  if (req.method === 'OPTIONS') { res.writeHead(200, UPLOAD_CORS); return res.end('ok'); }
  if (req.method !== 'POST') { res.writeHead(405, UPLOAD_CORS); return res.end('Method not allowed'); }
  try {
    const key = String(req.headers['x-access-key'] || '').trim().toUpperCase();
    const deviceFp = String(req.headers['x-device-fp'] || '').trim();
    const contentType = req.headers['content-type'] || 'application/octet-stream';
    const contentLength = Number(req.headers['content-length'] || '0');
    if (!key || !deviceFp) return json(res, 401, { error: 'Login required' }, UPLOAD_CORS);
    if (!contentType.startsWith('image/') && !contentType.startsWith('video/')) {
      return json(res, 400, { error: 'Only image and video uploads are allowed' }, UPLOAD_CORS);
    }
    if (contentLength > MAX_UPLOAD_BYTES) return json(res, 413, { error: 'File is too large' }, UPLOAD_CORS);

    const license = checkDevice(key, deviceFp);
    if (!license.ok) return json(res, license.status, { error: license.error, code: license.code }, UPLOAD_CORS);

    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > MAX_UPLOAD_BYTES) return json(res, 413, { error: 'File is too large' }, UPLOAD_CORS);
      chunks.push(chunk);
    }
    const bytes = Buffer.concat(chunks);
    const fileName = safeFileName(req.headers['x-file-name'] || 'upload', contentType);
    const relPath = `uploads/${key}/${Date.now()}-${crypto.randomUUID()}-${fileName}`;
    const absPath = path.join(UPLOAD_DIR, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, bytes);
    const publicUrl = `${PUBLIC_BASE_URL}/api/media/${relPath}`;
    return json(res, 200, { ok: true, url: publicUrl, path: relPath }, UPLOAD_CORS);
  } catch (e) {
    console.error('upload-media error', e);
    return json(res, 500, { error: 'Upload failed' }, UPLOAD_CORS);
  }
}

const MIME = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.webp': 'image/webp', '.gif': 'image/gif',
};

// GET /api/media/uploads/<key>/<file> — serves locally uploaded media with
// Range support (video playback/seeking).
function serveMedia(req, res, url) {
  const rel = decodeURIComponent(url.pathname.replace(/^\/api\/media\//, ''));
  const abs = path.normalize(path.join(UPLOAD_DIR, rel));
  if (!abs.startsWith(path.normalize(UPLOAD_DIR) + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    return json(res, 404, { error: 'Not found' }, PROXY_CORS);
  }
  const stat = fs.statSync(abs);
  const type = MIME[path.extname(abs).toLowerCase()] || 'application/octet-stream';
  const range = req.headers.range;
  const headers = {
    ...PROXY_CORS,
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
    'Cache-Control': 'public, max-age=31536000, immutable',
  };
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range);
  if (m) {
    let start = m[1] === '' ? stat.size - Number(m[2] || 0) : Number(m[1]);
    let end = m[2] === '' || m[1] === '' ? stat.size - 1 : Math.min(Number(m[2]), stat.size - 1);
    if (start < 0) start = 0;
    if (start > end || start >= stat.size) {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${stat.size}` });
      return res.end();
    }
    res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(abs, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...headers, 'Content-Length': stat.size });
  return fs.createReadStream(abs).pipe(res);
}

module.exports = { igImageProxy, uploadMedia, serveMedia, PROXY_CORS, UPLOAD_CORS };
