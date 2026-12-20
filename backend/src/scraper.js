'use strict';
// Adapter: runs the ported instagram-scraper handler (src/scraper-bundle.js,
// built from scraper-src/ — see patch-scraper.py) behind Node http.
// The bundle expects Fetch Request/Response (Node 22 globals) and reads
// local services from global.__igLocal.
const { getDb } = require('./db');
const keys = require('./keys');

global.__igLocal = {
  getDb,
  checkKeyStatus: keys.checkKeyStatus,
  recordSearch(maskedKey, username, traceId) {
    try {
      getDb().prepare(
        'INSERT INTO search_events (access_key, username, trace_id) VALUES (?, ?, ?)'
      ).run(maskedKey || null, username || null, traceId || null);
    } catch (e) {
      console.error('recordSearch failed', e);
    }
  },
};

require('./scraper-bundle.js');
const handler = global.__igScraperHandler;
if (typeof handler !== 'function') {
  throw new Error('scraper bundle did not register a handler');
}

async function handleScraper(req, res, readBody) {
  const raw = req.method === 'GET' || req.method === 'HEAD' ? undefined : await readBody(req);
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    if (v !== undefined) headers[k] = Array.isArray(v) ? v.join(', ') : v;
  }
  const request = new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers,
    body: raw && raw.length ? raw : undefined,
  });
  const response = await handler(request);
  const outHeaders = {};
  response.headers.forEach((v, k) => { outHeaders[k] = v; });
  res.writeHead(response.status, outHeaders);
  if (response.body) {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!res.write(Buffer.from(value))) {
        await new Promise((r) => res.once('drain', r));
      }
    }
  }
  res.end();
}

module.exports = { handleScraper };
