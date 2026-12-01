import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 10000;
const HOST = '0.0.0.0';
const MAX_BODY_BYTES = 1024 * 1024;

const handlers = new Map([
  ['/api/admin', () => import('./api/admin.js')],
  ['/api/auth-profile', () => import('./api/auth-profile.js')],
  ['/api/checkin', () => import('./api/checkin.js')],
  ['/api/cron', () => import('./api/cron.js')],
  ['/api/network', () => import('./api/network.js')],
  ['/api/spin', () => import('./api/spin.js')],
  ['/api/units', () => import('./api/units.js')],
  ['/api/wallet', () => import('./api/wallet.js')],
  ['/api/webhooks/mgm', () => import('./api/webhooks/mgm.js')]
]);

const mimeTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2']
]);

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

async function readRequestBody(req, res) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      json(res, 413, { success: false, error: 'Request body is too large.' });
      return null;
    }
    chunks.push(chunk);
  }
  if (size === 0) return {};

  const raw = Buffer.concat(chunks).toString('utf8');
  if ((req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
    try {
      return JSON.parse(raw);
    } catch {
      json(res, 400, { success: false, error: 'Invalid JSON request body.' });
      return null;
    }
  }
  if ((req.headers['content-type'] || '').toLowerCase().includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(raw).entries());
  }
  return raw;
}

function adaptResponse(res) {
  res.status = status => {
    res.statusCode = status;
    return res;
  };
  res.json = value => {
    if (!res.headersSent) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(value));
    return res;
  };
  res.send = value => {
    if (value !== null && typeof value === 'object' && !Buffer.isBuffer(value)) {
      return res.json(value);
    }
    if (!res.headersSent) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end(value == null ? '' : value);
    return res;
  };
  return res;
}

function publicFilePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;

  const normalized = path.posix.normalize('/' + decoded.replace(/^\/+/, ''));
  const relative = normalized.slice(1);
  const firstSegment = relative.split('/')[0];
  const allowed = firstSegment === 'assets' || firstSegment === 'admin'
    || (relative.endsWith('.html') && !relative.includes('/'))
    || (relative && !relative.includes('/') && !path.extname(relative));
  if (!allowed) return null;

  const resolved = path.resolve(ROOT, relative);
  if (resolved !== ROOT && !resolved.startsWith(ROOT + path.sep)) return null;
  return resolved;
}

async function serveStatic(req, res, pathname) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    json(res, 405, { success: false, error: 'Method not allowed.' });
    return;
  }

  const initialPath = pathname === '/' ? '/index.html' : pathname;
  let filePath = publicFilePath(initialPath);
  if (!filePath) {
    json(res, 404, { success: false, error: 'Not found.' });
    return;
  }

  const candidates = [filePath];
  if (!path.extname(filePath)) {
    candidates.push(filePath + '.html', path.join(filePath, 'index.html'));
  }

  let selected;
  for (const candidate of candidates) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) {
        selected = candidate;
        break;
      }
      if (info.isDirectory() && candidate === filePath) {
        const indexPath = path.join(candidate, 'index.html');
        if (publicFilePath(pathname + (pathname.endsWith('/') ? '' : '/') + 'index.html') === indexPath) {
          selected = indexPath;
          break;
        }
      }
    } catch {
      // Try the next candidate; missing paths are reported below.
    }
  }

  if (!selected || !publicFilePath(path.relative(ROOT, selected).split(path.sep).join('/'))) {
    json(res, 404, { success: false, error: 'Not found.' });
    return;
  }

  res.statusCode = 200;
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', mimeTypes.get(path.extname(selected).toLowerCase()) || 'application/octet-stream');
  res.setHeader('Cache-Control', selected.includes(`${path.sep}assets${path.sep}`)
    ? 'public, max-age=0, must-revalidate'
    : 'no-cache');
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(await readFile(selected));
}

const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const requestUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = requestUrl.pathname;

  if (pathname === '/healthz') {
    return json(res, 200, { status: 'ok' });
  }

  if (pathname.startsWith('/api/')) {
    const loadHandler = handlers.get(pathname);
    if (!loadHandler) return json(res, 404, { success: false, error: 'API route not found.' });
    if (!['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].includes(req.method)) {
      return json(res, 405, { success: false, error: 'Method not allowed.' });
    }

    try {
      req.query = Object.fromEntries(requestUrl.searchParams.entries());
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        req.body = await readRequestBody(req, res);
        if (req.body === null) return;
      } else {
        req.body = {};
      }
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      const module = await loadHandler();
      await module.default(req, adaptResponse(res));
      if (!res.writableEnded) res.end();
    } catch (error) {
      console.error(`API request failed (${req.method} ${pathname}):`, error);
      if (!res.headersSent) json(res, 500, { success: false, error: 'Internal server error.' });
      else if (!res.writableEnded) res.end();
    }
    return;
  }

  try {
    await serveStatic(req, res, pathname);
  } catch (error) {
    console.error(`Static request failed (${req.method} ${pathname}):`, error);
    if (!res.headersSent) json(res, 500, { success: false, error: 'Internal server error.' });
    else if (!res.writableEnded) res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Opex Logistics listening on ${HOST}:${PORT}`);
});

function shutdown(signal) {
  console.log(`${signal} received; closing HTTP server.`);
  server.close(error => {
    if (error) {
      console.error('HTTP server close failed:', error);
      process.exitCode = 1;
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
