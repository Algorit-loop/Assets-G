import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, METHODS, SIZES, STYLES } from './public/presets.js';
import {
  VALID_PROVIDER_IDS,
  buildTurnPrompt,
  detectProviders,
  detectProvidersWithCatalog,
  spawnProviderTurn,
} from './providers.mjs';
import {
  buildHistorySummary,
  collectVersionFiles,
  computeNextVersion,
  decorateConversation,
  getActivePath,
  getActiveVersionFromConversation,
  listVersionImageFiles,
  readConversation,
  reconcileNewVersion,
  writeConversation,
} from './conversation.mjs';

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

// Tiến trình AI đang chạy theo assetId: assetId -> { turnId, provider, aborted, stop() }
const activeRuns = new Map();
// Kết nối SSE theo assetId: assetId -> Set<http.ServerResponse>
const sseClients = new Map();
// Watcher thư mục theo assetId khi có người đang mở workspace
const assetWatchers = new Map();

function getLatestVersion(asset) {
  const versions = Array.isArray(asset?.versions) ? asset.versions : [];
  return versions.length ? versions[versions.length - 1] : null;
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

function toRelativePosix(absPath, fromDir = ROOT_DIR) {
  return path.relative(fromDir, absPath).split(path.sep).join('/');
}

// Thư mục chạy CLI quyết định nơi CLI lưu session: Claude lưu theo assets/, provider khác theo thư mục gốc
function agentCwdFor(providerId) {
  return providerId === 'claude' ? ASSETS_DIR : ROOT_DIR;
}

// Thư mục ngoài cwd mà CLI vẫn cần đọc (quy tắc tạo ảnh và skills)
function agentExtraDirs(cwd) {
  if (cwd === ROOT_DIR) return [];
  return [path.join(ROOT_DIR, 'docs'), path.join(ROOT_DIR, '.agents')].filter((dir) => fs.existsSync(dir));
}

function normalizeVersionFile(rawFile, folderId) {
  let fileName = String(rawFile || '').trim().replace(/\\/g, '/');
  if (!fileName) return { fileName: '', url: '' };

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

  return {
    id,
    title: raw.title || id,
    category: raw.category || 'icon',
    method: raw.method || 'code-svg',
    size: raw.size || '256x256',
    style: raw.style || '',
    prompt: raw.prompt || '',
    versions,
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || raw.createdAt || null,
    folderPath: toRelativePosix(folderPath),
    specPath: toRelativePosix(specPath),
    running: activeRuns.has(id),
  };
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
  return { raw, specPath, dir, folderId: id };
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
    ...data, // giữ các trường riêng có sẵn trong asset.json
    id,
    title: data.title,
    category: data.category,
    method: data.method,
    size: data.size,
    style: data.style,
    prompt: data.prompt,
    versions: (data.versions || []).map(({ url, ...rest }) => rest),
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

function sendSseEvent(res, eventName, payload) {
  try {
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  } catch {
    // Client đã đóng kết nối
  }
}

function broadcastAssetEvent(assetId, eventName, payload) {
  const clients = sseClients.get(assetId);
  if (!clients || clients.size === 0) return;
  for (const res of clients) {
    sendSseEvent(res, eventName, payload);
  }
}

function ensureAssetWatcher(assetId) {
  if (assetWatchers.has(assetId)) return;
  const dir = getAssetDir(assetId);
  if (!dir || !fs.existsSync(dir)) return;

  let debounceTimer = null;
  let watcher;
  try {
    watcher = fs.watch(dir, (_eventType, filename) => {
      if (filename && filename.startsWith('.')) return;
      if (filename === 'conversation.json') return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        try {
          const found = readSingleAsset(assetId);
          if (!found) return;
          const asset = normalizeAsset(found.raw, found.folderId);
          broadcastAssetEvent(assetId, 'asset_updated', { asset });
        } catch {
          // Bỏ qua nếu file đang được ghi dở
        }
      }, 160);
    });
    watcher.on('error', () => {
      closeAssetWatcher(assetId);
    });
    assetWatchers.set(assetId, {
      watcher,
      clear: () => clearTimeout(debounceTimer),
    });
  } catch {
    // Không hỗ trợ watch trên môi trường này
  }
}

function closeAssetWatcher(assetId) {
  const entry = assetWatchers.get(assetId);
  if (!entry) return;
  entry.clear();
  try {
    entry.watcher.close();
  } catch {
    // ignore
  }
  assetWatchers.delete(assetId);
}

function conversationMeta(found, asset, providerId) {
  return {
    workspaceDir: agentCwdFor(providerId),
    storagePath: toRelativePosix(path.join(found.dir, 'conversation.json')),
    assetDir: asset.folderPath,
  };
}

function loadAssetConversationState(assetId) {
  const found = readSingleAsset(assetId);
  if (!found) return null;
  const asset = normalizeAsset(found.raw, found.folderId);
  const { defaultProvider } = detectProviders();
  const conv = readConversation(found.dir, defaultProvider);
  const liveRun = activeRuns.get(assetId);
  if (liveRun?.turn) {
    const idx = conv.turns.findIndex((t) => t.id === liveRun.turn.id);
    if (idx !== -1) {
      conv.turns[idx] = { ...liveRun.turn, tools: [...(liveRun.turn.tools || [])] };
    }
  } else {
    let mutated = false;
    for (const turn of conv.turns) {
      if (turn.status === 'running') {
        turn.status = 'aborted';
        turn.error = turn.error || 'Tiến trình đã dừng khi server khởi động lại';
        turn.completedAt = new Date().toISOString();
        mutated = true;
      }
    }
    if (mutated) writeConversation(found.dir, conv);
  }
  return {
    found,
    asset,
    conversation: decorateConversation(conv, asset, Boolean(liveRun), conversationMeta(found, asset, conv.provider)),
    rawConversation: conv,
  };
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

    if (pathname === '/api/providers' && req.method === 'GET') {
      return sendJson(res, 200, await detectProvidersWithCatalog(ROOT_DIR));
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
      const preferredProvider =
        typeof body.provider === 'string' && VALID_PROVIDER_IDS.has(body.provider)
          ? body.provider
          : detectProviders().defaultProvider;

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
        size: options.size ?? '256x256',
        style: options.style ?? '',
        prompt: String(body.prompt || '').trim(),
        versions: [],
        createdAt: now,
        updatedAt: now,
      });

      const dir = getAssetDir(id);
      const preferredModel = typeof body.model === 'string' ? body.model.trim() : '';
      const preferredEffort = typeof body.effort === 'string' ? body.effort.trim() : '';
      if (dir) {
        const conv = readConversation(dir, preferredProvider);
        conv.provider = preferredProvider;
        conv.model = preferredModel;
        conv.effort = preferredEffort;
        writeConversation(dir, conv);
      }

      return sendJson(res, 201, {
        ...created,
        provider: preferredProvider,
        model: preferredModel,
        effort: preferredEffort,
      });
    }

    const assetMatch = pathname.match(/^\/api\/assets\/([^/]+)$/);
    if (assetMatch && req.method === 'PATCH') {
      const id = assetMatch[1];
      const body = await readBody(req);
      const found = readSingleAsset(id);
      if (!found) return sendError(res, 404, 'Không tìm thấy asset');

      const asset = found.raw;
      if (typeof body.title === 'string' && body.title.trim()) asset.title = body.title.trim();
      Object.assign(asset, pickOptionFields(body, asset));
      if (typeof body.prompt === 'string') asset.prompt = body.prompt.trim();

      const updated = writeSingleAsset(found.folderId, asset);
      broadcastAssetEvent(id, 'asset_updated', { asset: updated });
      return sendJson(res, 200, updated);
    }

    if (assetMatch && req.method === 'DELETE') {
      const id = assetMatch[1];
      const dir = getAssetDir(id);
      if (!dir || !fs.existsSync(path.join(dir, 'asset.json'))) {
        return sendError(res, 404, 'Không tìm thấy asset');
      }
      const running = activeRuns.get(id);
      if (running) {
        running.aborted = true;
        running.stop();
        activeRuns.delete(id);
      }
      closeAssetWatcher(id);
      // Không xóa hẳn: chuyển vào assets/.trash để còn khôi phục được
      const trashDir = path.join(ASSETS_DIR, '.trash');
      fs.mkdirSync(trashDir, { recursive: true });
      const target = path.join(trashDir, `${id}-${Date.now()}`);
      fs.renameSync(dir, target);
      return sendJson(res, 200, { trashPath: toRelativePosix(target) });
    }

    // Hội thoại tương tác: lấy trạng thái hiện tại
    const convMatch = pathname.match(/^\/api\/assets\/([^/]+)\/conversation$/);
    if (convMatch && req.method === 'GET') {
      const id = convMatch[1];
      const loaded = loadAssetConversationState(id);
      if (!loaded) return sendError(res, 404, 'Không tìm thấy asset');
      return sendJson(res, 200, {
        asset: loaded.asset,
        conversation: loaded.conversation,
      });
    }

    // SSE stream theo thời gian thực cho một asset
    const streamMatch = pathname.match(/^\/api\/assets\/([^/]+)\/stream$/);
    if (streamMatch && req.method === 'GET') {
      const id = streamMatch[1];
      const loaded = loadAssetConversationState(id);
      if (!loaded) return sendError(res, 404, 'Không tìm thấy asset');

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      res.write('\n');

      let clients = sseClients.get(id);
      if (!clients) {
        clients = new Set();
        sseClients.set(id, clients);
      }
      clients.add(res);
      ensureAssetWatcher(id);

      sendSseEvent(res, 'connected', {
        asset: loaded.asset,
        conversation: loaded.conversation,
      });

      const heartbeat = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(heartbeat);
        }
      }, 25000);
      heartbeat.unref();

      req.on('close', () => {
        clearInterval(heartbeat);
        const set = sseClients.get(id);
        if (set) {
          set.delete(res);
          if (set.size === 0) {
            sseClients.delete(id);
            closeAssetWatcher(id);
          }
        }
      });
      return;
    }

    // Gửi một lượt prompt cho subscription CLI chạy tạo/chỉnh sửa asset
    const turnsMatch = pathname.match(/^\/api\/assets\/([^/]+)\/turns$/);
    if (turnsMatch && req.method === 'POST') {
      const id = turnsMatch[1];
      const body = await readBody(req);
      const loaded = loadAssetConversationState(id);
      if (!loaded) return sendError(res, 404, 'Không tìm thấy asset');

      if (activeRuns.has(id)) {
        return sendError(res, 409, 'AI đang xử lý lượt hiện tại, hãy chờ hoàn tất hoặc bấm Dừng');
      }

      const conv = loaded.rawConversation;
      const providerId =
        typeof body.provider === 'string' && body.provider.trim()
          ? body.provider.trim()
          : conv.provider || detectProviders().defaultProvider;

      if (!VALID_PROVIDER_IDS.has(providerId)) {
        return sendError(res, 400, `Provider không hợp lệ: ${providerId}`);
      }

      const requestedModel =
        typeof body.model === 'string'
          ? body.model.trim()
          : providerId === conv.provider
            ? conv.model || ''
            : '';

      const requestedEffort =
        typeof body.effort === 'string'
          ? body.effort.trim()
          : providerId === conv.provider
            ? conv.effort || ''
            : '';

      const isInitial = Boolean(body.isInitial);
      const userPrompt = String(body.prompt || '').trim() || (isInitial ? loaded.asset.prompt : '');
      if (!userPrompt) {
        return sendError(res, 400, 'Nội dung prompt không được trống');
      }

      const activePath = getActivePath(conv);
      const parentTurn = activePath.length ? activePath[activePath.length - 1] : null;
      const baseVersion = getActiveVersionFromConversation(conv, loaded.asset);

      const nextVersion = computeNextVersion(loaded.found.dir, loaded.asset);

      // Chỉ resume session nếu tiếp tục mạch thẳng trên cùng provider
      const canResumeSession = Boolean(
        conv.sessions?.[providerId] &&
          parentTurn &&
          parentTurn.provider === providerId &&
          parentTurn.sessionId === conv.sessions[providerId]
      );
      const resumeSessionId = canResumeSession ? conv.sessions[providerId] : null;

      const agentCwd = agentCwdFor(providerId);
      // Đường dẫn trong prompt tính từ thư mục CLI đang chạy
      const promptAsset = {
        ...loaded.asset,
        folderPath: toRelativePosix(loaded.found.dir, agentCwd),
        specPath: toRelativePosix(path.join(loaded.found.dir, 'asset.json'), agentCwd),
      };

      // Session mới chưa biết các lượt trước nên cần kèm tóm tắt hội thoại
      const buildPrompt = (sessionId) =>
        buildTurnPrompt({
          asset: promptAsset,
          userPrompt,
          nextVersion,
          baseVersion,
          isInitial,
          isBranchedFromUndo: false,
          historySummary: sessionId ? '' : buildHistorySummary(conv),
          assetsDirRel: toRelativePosix(ASSETS_DIR, agentCwd) || '.',
          rootDirRel: toRelativePosix(ROOT_DIR, agentCwd),
        });

      const beforeVersions = new Set((loaded.asset.versions || []).map((v) => v.version));
      const beforeFiles = listVersionImageFiles(loaded.found.dir);
      const startedAtMs = Date.now();

      const turn = {
        id: `turn-${startedAtMs}`,
        parentTurnId: parentTurn ? parentTurn.id : null,
        provider: providerId,
        model: requestedModel,
        effort: requestedEffort,
        resolvedModel: null,
        isInitial,
        prompt: userPrompt,
        baseVersion: baseVersion || null,
        targetVersion: nextVersion,
        producedVersion: null,
        status: 'running',
        assistantText: '',
        tools: [],
        usage: null,
        durationMs: null,
        sessionId: resumeSessionId,
        error: null,
        createdAt: new Date(startedAtMs).toISOString(),
        completedAt: null,
      };

      let runner;
      let streamError = null;
      let receivedDelta = false;
      let sessionMissing = false;
      const runHandle = { turnId: turn.id, turn, provider: providerId, aborted: false, stop: () => {} };

      const launch = (sessionId) =>
        spawnProviderTurn({
          providerId,
          prompt: buildPrompt(sessionId),
          sessionId,
          model: requestedModel,
          effort: requestedEffort,
          method: loaded.asset.method,
          cwd: agentCwd,
          extraDirs: agentExtraDirs(agentCwd),
          onEvent: (ev) => {
            if (ev.kind === 'session' && ev.sessionId) {
              turn.sessionId = ev.sessionId;
              conv.sessions[providerId] = ev.sessionId;
            } else if (ev.kind === 'session_missing') {
              sessionMissing = true;
            } else if (ev.kind === 'model' && ev.model) {
              turn.resolvedModel = ev.model;
            } else if (ev.kind === 'usage') {
              if (ev.usage) turn.usage = ev.usage;
              if (typeof ev.durationMs === 'number') turn.durationMs = ev.durationMs;
            } else if (ev.kind === 'delta' && ev.text) {
              receivedDelta = true;
              turn.assistantText += ev.text;
              broadcastAssetEvent(id, 'turn_delta', { turnId: turn.id, text: ev.text });
            } else if (ev.kind === 'assistant_block' && ev.text) {
              if (!receivedDelta) {
                turn.assistantText = turn.assistantText
                  ? `${turn.assistantText}\n\n${ev.text}`
                  : ev.text;
                broadcastAssetEvent(id, 'turn_text', { turnId: turn.id, text: turn.assistantText });
              }
            } else if (ev.kind === 'tool') {
              const entry = { name: ev.name, detail: ev.detail || '' };
              const last = turn.tools[turn.tools.length - 1];
              if (!last || last.name !== entry.name || last.detail !== entry.detail) {
                if (turn.tools.length < 40) turn.tools.push(entry);
                broadcastAssetEvent(id, 'turn_tool', { turnId: turn.id, tool: entry });
              }
            } else if (ev.kind === 'final' && ev.text) {
              if (!turn.assistantText.trim()) {
                turn.assistantText = ev.text;
                broadcastAssetEvent(id, 'turn_text', { turnId: turn.id, text: turn.assistantText });
              }
            } else if (ev.kind === 'error' && ev.message) {
              streamError = ev.message;
            }
          },
          onExit: ({ code, stderr, spawnErr }) => {
            // CLI không còn lưu session cũ: chạy lại chính lượt này một lần với session mới
            if (sessionMissing) {
              sessionMissing = false;
              turn.sessionId = null;
              conv.sessions[providerId] = null;
              if (sessionId && !runHandle.aborted) {
                try {
                  runner = launch(null);
                  return;
                } catch (err) {
                  streamError = err.message;
                }
              }
            }

            activeRuns.delete(id);
            turn.completedAt = new Date().toISOString();
            if (turn.durationMs === null) {
              turn.durationMs = Date.now() - startedAtMs;
            }

            const latestFound = readSingleAsset(id);
            let finalAsset = null;

            if (latestFound) {
              const rawAsset = latestFound.raw;
              const { producedVersion, needsSave } = reconcileNewVersion({
                assetDir: latestFound.dir,
                asset: rawAsset,
                beforeVersions,
                beforeFiles,
              });

              if (producedVersion) {
                turn.producedVersion = producedVersion;
              }

              if (runHandle.aborted) {
                turn.status = 'aborted';
                turn.error = 'Đã dừng theo yêu cầu người dùng';
              } else if (spawnErr || (code !== 0 && !producedVersion) || (streamError && !producedVersion)) {
                turn.status = 'error';
                turn.error =
                  streamError ||
                  spawnErr?.message ||
                  stderr ||
                  `CLI thoát với mã lỗi ${code}`;
              } else {
                turn.status = 'done';
                if (streamError) turn.error = streamError;
              }

              finalAsset = needsSave
                ? writeSingleAsset(latestFound.folderId, rawAsset)
                : normalizeAsset(rawAsset, latestFound.folderId);

              writeConversation(latestFound.dir, conv);
              const decorated = decorateConversation(conv, finalAsset, false, conversationMeta(latestFound, finalAsset, conv.provider));
              broadcastAssetEvent(id, 'turn_completed', {
                turn,
                asset: finalAsset,
                conversation: decorated,
              });
            }
          },
        });

      try {
        runner = launch(resumeSessionId);
      } catch (err) {
        return sendError(res, 400, err.message || 'Không khởi chạy được AI CLI');
      }

      runHandle.stop = () => runner.stop();
      activeRuns.set(id, runHandle);

      conv.provider = providerId;
      conv.model = requestedModel;
      conv.effort = requestedEffort;
      conv.turns.push(turn);
      conv.activeTurnId = turn.id;
      writeConversation(loaded.found.dir, conv);

      const runningAsset = normalizeAsset(loaded.found.raw, loaded.found.folderId);
      const decorated = decorateConversation(conv, runningAsset, true, conversationMeta(loaded.found, runningAsset, conv.provider));

      broadcastAssetEvent(id, 'turn_started', {
        turn,
        asset: runningAsset,
        conversation: decorated,
      });

      return sendJson(res, 202, {
        turn,
        asset: runningAsset,
        conversation: decorated,
      });
    }

    // Dừng tiến trình AI đang chạy
    const stopMatch = pathname.match(/^\/api\/assets\/([^/]+)\/turns\/stop$/);
    if (stopMatch && req.method === 'POST') {
      const id = stopMatch[1];
      const running = activeRuns.get(id);
      if (!running) {
        return sendError(res, 404, 'Không có tiến trình AI nào đang chạy cho asset này');
      }
      running.aborted = true;
      running.stop();
      return sendJson(res, 200, { stopping: true, turnId: running.turnId });
    }

    // Undo về một lượt trước đó: xóa hẳn (mode='delete') hoặc chuyển vào thùng rác (mode='trash') các bản sau đó
    const undoMatch = pathname.match(/^\/api\/assets\/([^/]+)\/undo$/);
    if (undoMatch && req.method === 'POST') {
      const id = undoMatch[1];
      const body = await readBody(req);
      const loaded = loadAssetConversationState(id);
      if (!loaded) return sendError(res, 404, 'Không tìm thấy asset');
      if (activeRuns.has(id)) {
        return sendError(res, 409, 'Hãy dừng tiến trình AI đang chạy trước khi Undo');
      }

      const mode = body.mode === 'delete' ? 'delete' : 'trash';
      const conv = loaded.rawConversation;
      const activePath = getActivePath(conv);
      if (!activePath.length) {
        return sendError(res, 400, 'Không còn lượt nào để Undo');
      }

      let keepCount;
      if (Object.prototype.hasOwnProperty.call(body, 'targetTurnId')) {
        if (body.targetTurnId === null) {
          keepCount = 0;
        } else if (typeof body.targetTurnId === 'string') {
          const idx = activePath.findIndex((t) => t.id === body.targetTurnId);
          if (idx === -1) {
            return sendError(res, 400, 'Không tìm thấy lượt hội thoại cần Undo tới');
          }
          keepCount = idx + 1;
        } else {
          return sendError(res, 400, 'targetTurnId không hợp lệ');
        }
      } else {
        keepCount = activePath.length - 1;
      }

      const keptTurns = activePath.slice(0, keepCount);
      const removedTurns = activePath.slice(keepCount);
      if (!removedTurns.length) {
        return sendError(res, 400, 'Đang ở đúng lượt này rồi, không có bước nào sau đó để Undo');
      }

      const removedVersions = removedTurns
        .map((t) => t.producedVersion)
        .filter((v) => typeof v === 'string' && v.trim());
      const removedVersionSet = new Set(removedVersions.map((v) => v.toLowerCase()));

      let trashPath = null;
      if (removedVersionSet.size > 0) {
        const filesToHandle = collectVersionFiles(loaded.found.dir, loaded.found.raw, removedVersionSet);
        if (mode === 'delete') {
          for (const fileName of filesToHandle) {
            fs.rmSync(path.join(loaded.found.dir, fileName), { force: true });
          }
        } else {
          const trashDir = path.join(ASSETS_DIR, '.trash', `${id}-undo-${Date.now()}`);
          fs.mkdirSync(trashDir, { recursive: true });
          for (const fileName of filesToHandle) {
            const src = path.join(loaded.found.dir, fileName);
            if (fs.existsSync(src)) {
              fs.renameSync(src, path.join(trashDir, fileName));
            }
          }
          fs.writeFileSync(
            path.join(trashDir, 'undo-meta.json'),
            JSON.stringify(
              {
                assetId: id,
                undoneAt: new Date().toISOString(),
                removedVersions,
                removedTurns,
              },
              null,
              2
            ) + '\n',
            'utf-8'
          );
          trashPath = toRelativePosix(trashDir);
        }
      }

      const rawAsset = loaded.found.raw;
      if (removedVersionSet.size > 0 && Array.isArray(rawAsset.versions)) {
        rawAsset.versions = rawAsset.versions.filter(
          (v) => !removedVersionSet.has(String(v?.version || '').toLowerCase())
        );
      }
      const updatedAsset = writeSingleAsset(loaded.found.folderId, rawAsset);

      conv.turns = keptTurns;
      conv.activeTurnId = keptTurns.length ? keptTurns[keptTurns.length - 1].id : null;
      conv.sessions = { claude: null, codex: null, antigravity: null };
      writeConversation(loaded.found.dir, conv);

      const decorated = decorateConversation(conv, updatedAsset, false, conversationMeta(loaded.found, updatedAsset, conv.provider));
      broadcastAssetEvent(id, 'conversation_updated', {
        asset: updatedAsset,
        conversation: decorated,
      });

      return sendJson(res, 200, {
        asset: updatedAsset,
        conversation: decorated,
        removedVersions,
        mode,
        trashPath,
      });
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

function cleanupOnExit() {
  for (const run of activeRuns.values()) {
    run.aborted = true;
    run.stop();
  }
  activeRuns.clear();
  for (const assetId of Array.from(assetWatchers.keys())) {
    closeAssetWatcher(assetId);
  }
}

process.on('SIGTERM', () => {
  cleanupOnExit();
  server.close(() => process.exit(0));
});
process.on('SIGINT', () => {
  cleanupOnExit();
  server.close(() => process.exit(0));
});

ensureAssetsDir();
server.listen(PORT, HOST, () => {
  const { port } = server.address();
  console.log(`2D Asset Studio đang chạy tại http://localhost:${port} (bind ${HOST}:${port})`);
  // Lấy sẵn danh mục model để lần mở trang đầu tiên không phải chờ CLI
  detectProvidersWithCatalog(ROOT_DIR).catch(() => {});
});
