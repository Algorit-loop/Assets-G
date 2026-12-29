import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, METHODS, SIZES, STYLES } from './public/presets.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
// ASSETS_DIR chỉ cần đổi khi chạy test trên thư mục tạm
const ASSETS_DIR = path.resolve(process.env.ASSETS_DIR || path.join(ROOT_DIR, 'assets'));

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';

const MIME_TYPES = {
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

const VALID_STATUSES = new Set(['idea', 'in_progress', 'review', 'revision', 'approved']);

function getLatestVersion(asset) {
  const versions = Array.isArray(asset?.versions) ? asset.versions : [];
  return versions.length ? versions[versions.length - 1] : null;
}

function getPendingFeedback(asset) {
  const fb = Array.isArray(asset?.feedback) ? asset.feedback : [];
  if (!fb.length || asset?.status !== 'revision') return null;
  const last = fb[fb.length - 1];
  const latestVer = getLatestVersion(asset);
  if (!latestVer?.createdAt || !last?.createdAt) return last;
  return last.createdAt >= latestVer.createdAt ? last : null;
}

function hasPendingPromptUpdate(asset) {
  if (typeof asset?.previousPrompt !== 'string') return false;
  const latestVer = getLatestVersion(asset);
  if (latestVer?.createdAt && asset.promptUpdatedAt && latestVer.createdAt > asset.promptUpdatedAt) {
    return false;
  }
  return true;
}

// Dùng chung danh sách với giao diện để hai bên không lệch nhau
const FIELD_OPTIONS = {
  category: new Set(CATEGORIES.map((o) => o.value)),
  method: new Set(METHODS.map((o) => o.value)),
  size: new Set(SIZES.map((o) => o.value)),
  style: new Set(['', ...STYLES.map((o) => o.value)]),
};

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

// Trả về các trường lựa chọn hợp lệ có trong body.
// current: asset đang có; giá trị cũ (chữ tự do) gửi lại y nguyên thì vẫn nhận.
function pickOptionFields(body, current = {}) {
  const picked = {};
  for (const [field, allowed] of Object.entries(FIELD_OPTIONS)) {
    if (body[field] === undefined) continue;
    const value = typeof body[field] === 'string' ? body[field].trim() : null;
    if (value === null || (!allowed.has(value) && value !== current[field])) {
      throw new HttpError(400, `Giá trị ${field} không hợp lệ`);
    }
    picked[field] = value;
  }
  return picked;
}

function ensureAssetsDir() {
  if (!fs.existsSync(ASSETS_DIR)) {
    fs.mkdirSync(ASSETS_DIR, { recursive: true });
  }
}

function slugify(input) {
  return (
    String(input || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `asset-${Date.now()}`
  );
}

function getAssetDir(id) {
  // id chính là tên thư mục: chỉ nhận một tên đơn, không nhận đường dẫn
  const name = String(id || '');
  if (!name || name.startsWith('.') || /[/\\\0]/.test(name)) return null;
  return path.join(ASSETS_DIR, name);
}

function toRelativePosix(absPath) {
  return path.relative(ROOT_DIR, absPath).split(path.sep).join('/');
}

function normalizeVersionFile(rawFile, folderId) {
  let fileName = String(rawFile || '').trim().replace(/\\/g, '/');
  if (!fileName) return { fileName: '', url: '' };

  // Cho phép AI lỡ ghi "/assets/<id>/v1.svg" hoặc "assets/<id>/v1.svg"
  const prefix = `assets/${folderId}/`;
  const stripped = fileName.replace(/^\/+/, '');
  if (stripped.startsWith(prefix)) {
    fileName = stripped.slice(prefix.length);
  } else if (fileName.startsWith('/assets/')) {
    return { fileName, url: fileName };
  } else {
    fileName = stripped;
  }

  const encodedRel = fileName
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .map(encodeURIComponent)
    .join('/');

  return {
    fileName,
    url: `/assets/${encodeURIComponent(folderId)}/${encodedRel}`,
  };
}

function normalizeAsset(raw, folderId) {
  const id = folderId; // tên thư mục là id chuẩn, kể cả khi asset.json ghi khác
  const folderPath = path.join(ASSETS_DIR, folderId);
  const specPath = path.join(folderPath, 'asset.json');
  const versions = Array.isArray(raw.versions)
    ? raw.versions.map((v) => {
        const { fileName, url } = normalizeVersionFile(v.file, folderId);
        return { ...v, file: fileName, url };
      })
    : [];

  const normalized = {
    id,
    title: raw.title || id,
    category: raw.category || 'icon',
    method: raw.method || 'code-svg',
    status: VALID_STATUSES.has(raw.status) ? raw.status : 'idea',
    size: raw.size || '256x256',
    style: raw.style || '',
    prompt: raw.prompt || '',
    previousPrompt: typeof raw.previousPrompt === 'string' ? raw.previousPrompt : null,
    promptUpdatedAt: raw.promptUpdatedAt || null,
    versions,
    feedback: Array.isArray(raw.feedback) ? raw.feedback : [],
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || raw.createdAt || null,
    folderPath: toRelativePosix(folderPath),
    specPath: toRelativePosix(specPath),
  };
  normalized.hasPendingPromptUpdate = hasPendingPromptUpdate(normalized);
  normalized.pendingFeedbackId = getPendingFeedback(normalized)?.id || null;
  return normalized;
}

function readAllAssets() {
  ensureAssetsDir();
  const entries = fs.readdirSync(ASSETS_DIR, { withFileTypes: true });
  const assets = [];
  const errors = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const specPath = path.join(ASSETS_DIR, entry.name, 'asset.json');
    if (!fs.existsSync(specPath)) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(specPath, 'utf-8'));
      assets.push(normalizeAsset(raw, entry.name));
    } catch (err) {
      console.warn(`[studio] Bỏ qua file lỗi ${specPath}:`, err.message);
      errors.push({ id: entry.name, specPath: toRelativePosix(specPath), message: err.message });
    }
  }

  assets.sort((a, b) => {
    const ta = new Date(a.updatedAt || 0).getTime();
    const tb = new Date(b.updatedAt || 0).getTime();
    return tb - ta;
  });

  return { assets, errors };
}

function readSingleAsset(id) {
  const dir = getAssetDir(id);
  if (!dir) return null;
  const specPath = path.join(dir, 'asset.json');
  if (!fs.existsSync(specPath)) return null;
  const raw = JSON.parse(fs.readFileSync(specPath, 'utf-8'));
  return { raw, specPath, folderId: id };
}

// Ghi ra file tạm rồi đổi tên, để không ai đọc phải file mới ghi được một nửa
function writeFileAtomic(filePath, text) {
  const tmpPath = path.join(path.dirname(filePath), `.${path.basename(filePath)}.${process.pid}.tmp`);
  const mode = fs.existsSync(filePath) ? fs.statSync(filePath).mode & 0o777 : 0o666;
  try {
    fs.writeFileSync(tmpPath, text, { encoding: 'utf-8', mode });
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    fs.rmSync(tmpPath, { force: true });
    throw err;
  }
}

function writeSingleAsset(id, data) {
  const dir = getAssetDir(id);
  if (!dir) throw new Error('Invalid asset id');
  fs.mkdirSync(dir, { recursive: true });
  const specPath = path.join(dir, 'asset.json');
  const toSave = {
    ...data, // giữ các trường khác có sẵn trong asset.json
    id,
    title: data.title,
    category: data.category,
    method: data.method,
    status: data.status,
    size: data.size,
    style: data.style,
    prompt: data.prompt,
    versions: (data.versions || []).map(({ url, ...rest }) => rest),
    feedback: data.feedback || [],
    createdAt: data.createdAt,
    updatedAt: new Date().toISOString(),
  };
  writeFileAtomic(specPath, JSON.stringify(toSave, null, 2) + '\n');
  return normalizeAsset(toSave, path.basename(dir));
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload, null, 2));
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function checkSameOrigin(req) {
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

function readBody(req) {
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

function serveStatic(res, baseDir, relPath, { blockHidden = false, sandboxSvg = false } = {}) {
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

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      throw new HttpError(400, 'URL không hợp lệ');
    }

    if (pathname.startsWith('/api/') && req.method !== 'GET' && req.method !== 'HEAD') {
      checkSameOrigin(req);
    }

    if (pathname === '/api/assets' && req.method === 'GET') {
      return sendJson(res, 200, {
        assetsDir: toRelativePosix(ASSETS_DIR),
        ...readAllAssets(),
      });
    }

    if (pathname === '/api/assets' && req.method === 'POST') {
      const body = await readBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendError(res, 400, 'Thiếu tên asset');
      const options = pickOptionFields(body);

      const baseId = slugify(body.id || title);
      let id = baseId;
      let suffix = 0;
      while (fs.existsSync(path.join(ASSETS_DIR, id))) {
        const tag = suffix === 0 ? Date.now().toString().slice(-4) : `${Date.now().toString().slice(-4)}-${suffix}`;
        id = `${baseId}-${tag}`;
        suffix += 1;
      }

      const now = new Date().toISOString();
      const created = writeSingleAsset(id, {
        id,
        title,
        category: options.category ?? 'icon',
        method: options.method ?? 'code-svg',
        status: 'idea',
        size: options.size ?? '256x256',
        style: options.style ?? '',
        prompt: String(body.prompt || '').trim(),
        versions: [],
        feedback: [],
        createdAt: now,
        updatedAt: now,
      });

      return sendJson(res, 201, created);
    }

    const assetMatch = pathname.match(/^\/api\/assets\/([^/]+)$/);
    if (assetMatch && req.method === 'PATCH') {
      const id = assetMatch[1];
      const body = await readBody(req);
      // Đọc sau khi nhận xong body: từ đây tới lúc ghi không có await,
      // nên không ghi đè thay đổi AI vừa lưu trong lúc chờ
      const found = readSingleAsset(id);
      if (!found) return sendError(res, 404, 'Không tìm thấy asset');

      if (body.status !== undefined) {
        if (typeof body.status !== 'string' || !VALID_STATUSES.has(body.status)) {
          return sendError(res, 400, 'Trạng thái (status) không hợp lệ');
        }
      }
      const asset = found.raw;
      if (typeof body.title === 'string' && body.title.trim()) asset.title = body.title.trim();
      Object.assign(asset, pickOptionFields(body, asset));

      if (body.revertPrompt === true) {
        if (!hasPendingPromptUpdate(asset)) {
          return sendError(res, 400, 'Không có bản cập nhật mô tả để quay lại');
        }
        asset.prompt = asset.previousPrompt;
        delete asset.previousPrompt;
        delete asset.promptUpdatedAt;
      } else if (typeof body.prompt === 'string') {
        const nextPrompt = body.prompt.trim();
        if (body.savePreviousPrompt === true) {
          if (hasPendingPromptUpdate(asset)) {
            return sendError(res, 409, 'Mô tả đã được cập nhật, hãy quay lại trước khi sửa tiếp');
          }
          asset.previousPrompt = typeof asset.prompt === 'string' ? asset.prompt : '';
          asset.promptUpdatedAt = new Date().toISOString();
        }
        asset.prompt = nextPrompt;
      }

      if (typeof body.status === 'string') {
        asset.status = body.status;
      }

      const updated = writeSingleAsset(found.folderId, asset);
      return sendJson(res, 200, updated);
    }

    if (assetMatch && req.method === 'DELETE') {
      const id = assetMatch[1];
      const dir = getAssetDir(id);
      if (!dir || !fs.existsSync(path.join(dir, 'asset.json'))) {
        return sendError(res, 404, 'Không tìm thấy asset');
      }
      // Không xóa hẳn: chuyển vào assets/.trash để còn khôi phục được
      const trashDir = path.join(ASSETS_DIR, '.trash');
      fs.mkdirSync(trashDir, { recursive: true });
      const target = path.join(trashDir, `${id}-${Date.now()}`);
      fs.renameSync(dir, target);
      return sendJson(res, 200, { trashPath: toRelativePosix(target) });
    }

    const feedbackMatch = pathname.match(/^\/api\/assets\/([^/]+)\/feedback$/);
    if (feedbackMatch && req.method === 'POST') {
      const id = feedbackMatch[1];
      const body = await readBody(req);
      // Đọc sau khi nhận xong body: từ đây tới lúc ghi không có await,
      // nên không ghi đè thay đổi AI vừa lưu trong lúc chờ
      const found = readSingleAsset(id);
      if (!found) return sendError(res, 404, 'Không tìm thấy asset');

      const comment = String(body.comment || '').trim();
      if (!comment) return sendError(res, 400, 'Nội dung ghi chú không được trống');
      if (body.status !== undefined && body.status !== null) {
        if (typeof body.status !== 'string' || !VALID_STATUSES.has(body.status)) {
          return sendError(res, 400, 'Trạng thái (status) không hợp lệ');
        }
      }

      const asset = found.raw;
      if (getPendingFeedback(asset)) {
        return sendError(res, 409, 'Đã có yêu cầu sửa đang chờ AI xử lý. Hãy chỉnh sửa hoặc xóa yêu cầu đó trước.');
      }

      const version = body.version ? String(body.version) : null;
      const versions = Array.isArray(asset.versions) ? asset.versions : [];
      if (version && !versions.some((v) => v.version === version)) {
        return sendError(res, 400, `Không có bản ${version}`);
      }
      if (!Array.isArray(asset.feedback)) asset.feedback = [];
      const item = {
        id: `fb-${Date.now()}`,
        version,
        comment,
        createdAt: new Date().toISOString(),
      };
      if (typeof body.status === 'string' && body.status !== asset.status) {
        item.prevStatus = asset.status;
      }
      asset.feedback.push(item);

      if (typeof body.status === 'string') {
        asset.status = body.status;
      }

      const updated = writeSingleAsset(found.folderId, asset);
      return sendJson(res, 201, updated);
    }

    const feedbackItemMatch = pathname.match(/^\/api\/assets\/([^/]+)\/feedback\/([^/]+)$/);
    if (feedbackItemMatch && req.method === 'PATCH') {
      const [, id, fbId] = feedbackItemMatch;
      const body = await readBody(req);
      const found = readSingleAsset(id);
      if (!found) return sendError(res, 404, 'Không tìm thấy asset');

      const comment = String(body.comment || '').trim();
      if (!comment) return sendError(res, 400, 'Nội dung ghi chú không được trống');

      const asset = found.raw;
      const pending = getPendingFeedback(asset);
      if (!pending || pending.id !== fbId) {
        return sendError(res, 409, 'Chỉ có thể chỉnh sửa yêu cầu đang chờ AI xử lý');
      }

      pending.comment = comment;
      const updated = writeSingleAsset(found.folderId, asset);
      return sendJson(res, 200, updated);
    }

    if (feedbackItemMatch && req.method === 'DELETE') {
      const [, id, fbId] = feedbackItemMatch;
      const found = readSingleAsset(id);
      if (!found) return sendError(res, 404, 'Không tìm thấy asset');

      const asset = found.raw;
      const pending = getPendingFeedback(asset);
      if (!pending || pending.id !== fbId) {
        return sendError(res, 409, 'Chỉ có thể xóa yêu cầu đang chờ AI xử lý');
      }

      asset.feedback = asset.feedback.filter((item) => item.id !== fbId);
      const fallbackStatus = (Array.isArray(asset.versions) && asset.versions.length > 0) ? 'review' : 'idea';
      asset.status = pending.prevStatus && VALID_STATUSES.has(pending.prevStatus)
        ? pending.prevStatus
        : fallbackStatus;

      const updated = writeSingleAsset(found.folderId, asset);
      return sendJson(res, 200, updated);
    }

    if (pathname.startsWith('/assets/')) {
      return serveStatic(res, ASSETS_DIR, pathname.slice('/assets/'.length), {
        blockHidden: true,
        sandboxSvg: true,
      });
    }

    if (pathname === '/' || pathname === '/index.html' || /^\/asset\/[^/]+$/.test(pathname)) {
      return serveStatic(res, PUBLIC_DIR, 'index.html');
    }

    return serveStatic(res, PUBLIC_DIR, pathname.replace(/^\/+/, ''), { blockHidden: true });
  } catch (err) {
    const statusCode = err instanceof HttpError ? err.statusCode : 500;
    if (statusCode >= 500) console.error('[studio]', err);
    if (!res.headersSent) {
      return sendError(res, statusCode, err.message || 'Internal Server Error');
    }
    res.destroy();
  }
});

ensureAssetsDir();
server.listen(PORT, HOST, () => {
  const { port } = server.address();
  console.log(`2D Asset Studio đang chạy tại http://localhost:${port} (bind ${HOST}:${port})`);
});
