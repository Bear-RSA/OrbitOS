// Local test server: serves public/ and the api/ handlers. node --env-file=.env.local scripts/dev-server.js
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve('public'); const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let p = u.pathname;
  const m = p.match(/^\/s\/([\w-]+)$/); if (m) { p = '/api/site'; u.searchParams.set('id', m[1]); }
  if (p.startsWith('/api/')) {
    let body = ''; for await (const c of req) body += c;
    req.query = Object.fromEntries(u.searchParams); req.body = body ? JSON.parse(body) : {};
    res.status = c => { res.statusCode = c; return res; }; res.json = o => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); }; res.send = s => res.end(s);
    const name = p.slice(5); if (!/^[a-z]+$/.test(name) || !fs.existsSync(path.join(root, '..', 'api', name + '.js'))) { res.statusCode = 404; res.setHeader('content-type', 'application/json'); return res.end('{"error":"Not found"}'); }
    try { const mod = await import('../api/' + name + '.js'); return await mod.default(req, res); } catch (e) { console.error(e); if (!res.headersSent) { res.statusCode = 500; res.end('{"error":"Server error"}'); } return; }
  }
  const f = path.join(root, p === '/' ? 'index.html' : p); if (!f.startsWith(root) || !fs.existsSync(f)) { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', types[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(res);
}).listen(5178, () => console.log('http://localhost:5178'));
