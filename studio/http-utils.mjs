import fs from 'node:fs';
import path from 'node:path';

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

export class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload, null, 2));
}

export function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

export function sendSseEvent(res, eventName, payload) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // Client đã đóng kết nối
  }
}

export function checkSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return;
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'Origin không hợp lệ');
  }
  if (originHost !== req.headers.host) {
    throw new HttpError(403, 'Từ chối yêu cầu khác nguồn (cross-origin)');
  }
}

export function readBody(req) {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return Promise.reject(new HttpError(415, 'Content-Type phải là application/json'));
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let rejected = false;
    req.on('data', (chunk) => {
      if (rejected) return;
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        rejected = true;
        reject(new HttpError(413, 'Payload too large'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (rejected) return;
      try {
        const text = Buffer.concat(chunks).toString('utf-8');
        const parsed = text ? JSON.parse(text) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return reject(new HttpError(400, 'JSON body phải là object'));
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'));
      }
    });
    req.on('error', (err) => {
      if (!rejected) reject(err);
    });
  });
}

export function serveStatic(res, baseDir, relPath, { blockHidden = false, sandboxSvg = false } = {}) {
  const normalized = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const segments = normalized.split(/[\\/]/).filter(Boolean);
  if (blockHidden && segments.some((seg) => seg.startsWith('.'))) {
    return sendError(res, 403, 'Forbidden');
  }
  const fullPath = path.resolve(baseDir, normalized);
  const relFromBase = path.relative(baseDir, fullPath);
  if (relFromBase.startsWith('..') || path.isAbsolute(relFromBase)) {
    return sendError(res, 403, 'Forbidden');
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return sendError(res, 404, 'Not found');
  }
  const ext = path.extname(fullPath).toLowerCase();
  const headers = {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  };
  if (sandboxSvg && ext === '.svg') {
    headers['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'";
  }
  const stream = fs.createReadStream(fullPath);
  stream.on('error', (err) => {
    console.error('[studio] Lỗi đọc file tĩnh:', err.message);
    if (!res.headersSent) {
      sendError(res, 500, 'Không đọc được file');
    } else {
      res.destroy();
    }
  });
  res.writeHead(200, headers);
  stream.pipe(res);
}
