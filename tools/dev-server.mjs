import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi } from '../js/inquiry-core.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

function resolveStatic(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const candidates = [relative];
  if (!path.extname(relative)) {
    candidates.push(`${relative}.html`, path.join(relative, 'index.html'));
  }
  const root = path.resolve(ROOT);
  for (const candidate of candidates) {
    const filePath = path.resolve(root, candidate);
    const fromRoot = path.relative(root, filePath);
    if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) continue;
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return filePath;
  }
  return null;
}

export function startDevServer({ port = 0, env = {}, catalog, fetchImpl } = {}) {
  const activeCatalog = catalog || JSON.parse(fs.readFileSync(path.join(ROOT, 'data/products.json'), 'utf8'));
  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || `127.0.0.1:${server.address()?.port || port}`;
      const requestUrl = `http://${host}${req.url}`;
      if (req.url.startsWith('/api/')) {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const body = Buffer.concat(chunks);
        const headers = new Headers();
        const skip = new Set(['host', 'connection', 'content-length', 'transfer-encoding', 'keep-alive']);
        for (const [key, value] of Object.entries(req.headers)) {
          if (skip.has(key.toLowerCase()) || value == null) continue;
          headers.set(key, Array.isArray(value) ? value.join(', ') : value);
        }
        const request = new Request(requestUrl, {
          method: req.method,
          headers,
          body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body
        });
        const response = await handleApi(request, { env, catalog: activeCatalog, fetchImpl });
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      }
      const filePath = resolveStatic(req.url);
      if (!filePath) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
      res.end(fs.readFileSync(filePath));
    } catch (error) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ ok: false, error: error.message }));
    }
  });

  return new Promise(resolve => {
    server.listen(port, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        url: `http://127.0.0.1:${address.port}`,
        close: () => new Promise(done => server.close(done))
      });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const server = await startDevServer({ port, env: process.env });
  console.log(`Aether Jewels dev server at ${server.url}`);
}
