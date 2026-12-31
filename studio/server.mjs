import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  VALID_PROVIDER_IDS,
  buildTurnContext,
  buildTurnPrompt,
  detectProviders,
  detectProvidersWithCatalog,
  getProviderMeta,
  resolveProviderBinary,
  spawnProviderTurn,
} from './providers.mjs';
import { getUsage, invalidateUsage } from './usage.mjs';
import { collectSessions, deleteProviderSession } from './sessions.mjs';
import {
  buildHistorySummary,
  collectVersionFiles,
  computeNextVersion,
  decorateConversation,
  getActiveVersionFromConversation,
  listVersionImageFiles,
  readConversation,
  reconcileNewVersion,
  writeConversation,
} from './conversation.mjs';
import {
  HttpError,
  checkSameOrigin,
  readBody,
  sendError,
  sendJson,
  sendSseEvent,
  serveStatic,
} from './http-utils.mjs';
import { createAssetsStore, pickOptionFields, slugify, toRelativePosix } from './assets-store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(__dirname, 'public');
// ASSETS_DIR chỉ cần đổi khi chạy test trên thư mục tạm
const ASSETS_DIR = path.resolve(process.env.ASSETS_DIR || path.join(ROOT_DIR, 'assets'));

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '0.0.0.0';

// Tiến trình AI đang chạy theo assetId: assetId -> { turnId, turn, provider, aborted, stop() }
const activeRuns = new Map();
// Kết nối SSE theo assetId: assetId -> Set<http.ServerResponse>
const sseClients = new Map();
// Watcher thư mục theo assetId khi có người đang mở workspace
const assetWatchers = new Map();

const store = createAssetsStore({
  rootDir: ROOT_DIR,
  assetsDir: ASSETS_DIR,
  isRunning: (id) => activeRuns.has(id),
});

// Mọi CLI chạy trong assets/ vì CLI lưu session theo thư mục chạy.
// Quy tắc tạo ảnh và skills nằm ngoài thư mục đó nên phải cấp quyền đọc riêng, bằng đường dẫn tương đối.
const AGENT_EXTRA_DIRS = ['docs', '.agents']
  .map((name) => path.join(ROOT_DIR, name))
  .filter((dir) => fs.existsSync(dir))
  .map((dir) => toRelativePosix(dir, ASSETS_DIR));

// Xóa khỏi máy các session CLI không còn lượt nào dùng (sau Undo hoặc xóa asset)
function discardSessions(list, delayMs = 0) {
  for (const { providerId, sessionId } of list) {
    if (!VALID_PROVIDER_IDS.has(providerId)) continue;
    const binPath = resolveProviderBinary(getProviderMeta(providerId));
    setTimeout(() => {
      deleteProviderSession({ providerId, sessionId, binPath, cwd: ASSETS_DIR });
    }, delayMs).unref();
  }
}

function broadcastAssetEvent(assetId, eventName, payload) {
  const clients = sseClients.get(assetId);
  if (!clients || clients.size === 0) return;
  for (const res of clients) {
    sendSseEvent(res, eventName, payload);
  }
}

function closeAssetStreams(assetId) {
  const clients = sseClients.get(assetId);
  if (!clients) return;
  for (const res of clients) {
    try {
      res.end();
    } catch {
      // ignore
    }
  }
  sseClients.delete(assetId);
}

function ensureAssetWatcher(assetId) {
  if (assetWatchers.has(assetId)) return;
  const dir = store.getAssetDir(assetId);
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
          const found = store.readSingleAsset(assetId);
          if (!found) return;
          const asset = store.normalizeAsset(found.raw, found.folderId);
          broadcastAssetEvent(assetId, 'asset_updated', { asset });
        } catch {
          // Bỏ qua nếu file đang được ghi dở
        }
      }, 160);
    });
    watcher.on('error', () => closeAssetWatcher(assetId));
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

function loadAssetConversationState(assetId) {
  const found = store.readSingleAsset(assetId);
  if (!found) return null;
  const asset = store.normalizeAsset(found.raw, found.folderId);
  const { defaultProvider } = detectProviders();
  const conv = readConversation(found.dir, defaultProvider);
  const liveRun = activeRuns.get(assetId);
  if (liveRun?.turn) {
    const idx = conv.turns.findIndex((t) => t.id === liveRun.turn.id);
    if (idx !== -1) conv.turns[idx] = { ...liveRun.turn };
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
    conversation: decorateConversation(conv, asset, Boolean(liveRun)),
    rawConversation: conv,
  };
}

// =========================================================================
// API Route Handlers
// =========================================================================

async function handleGetUsage(url, res) {
  const providerId = url.searchParams.get('provider') || '';
  if (!VALID_PROVIDER_IDS.has(providerId)) throw new HttpError(400, 'Provider không hợp lệ');
  const force = url.searchParams.get('force') === '1';
  const binPath = resolveProviderBinary(getProviderMeta(providerId));
  const data = await getUsage(providerId, binPath, ROOT_DIR, { force });
  return sendJson(res, 200, { provider: providerId, available: Boolean(binPath), ...data });
}

async function handleCreateAsset(req, res) {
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
  const created = store.writeSingleAsset(id, {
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

  const dir = store.getAssetDir(id);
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

async function handlePatchAsset(id, req, res) {
  const body = await readBody(req);
  const found = store.readSingleAsset(id);
  if (!found) return sendError(res, 404, 'Không tìm thấy asset');

  const asset = found.raw;
  if (typeof body.title === 'string' && body.title.trim()) asset.title = body.title.trim();
  Object.assign(asset, pickOptionFields(body, asset));
  if (typeof body.prompt === 'string') asset.prompt = body.prompt.trim();

  const updated = store.writeSingleAsset(found.folderId, asset);
  broadcastAssetEvent(id, 'asset_updated', { asset: updated });
  return sendJson(res, 200, updated);
}

function handleDeleteAsset(id, res) {
  const dir = store.getAssetDir(id);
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
  closeAssetStreams(id);
  // Đợi CLI vừa bị dừng thoát hẳn rồi mới xóa session của nó
  const turns = readConversation(dir).turns;
  // Session của lượt đang chạy chưa được ghi vào file
  if (running) turns.push(running.turn);
  discardSessions(collectSessions(turns), running ? 2000 : 0);
  // Không xóa hẳn: chuyển vào assets/.trash để còn khôi phục được
  const trashDir = path.join(ASSETS_DIR, '.trash');
  fs.mkdirSync(trashDir, { recursive: true });
  const target = path.join(trashDir, `${id}-${Date.now()}`);
  fs.renameSync(dir, target);
  return sendJson(res, 200, { trashPath: toRelativePosix(target, ROOT_DIR) });
}

function handleStream(id, req, res) {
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
}

async function handleStartTurn(id, req, res) {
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

  const lastTurn = conv.turns[conv.turns.length - 1];
  const baseVersion = getActiveVersionFromConversation(conv, loaded.asset);
  const nextVersion = computeNextVersion(loaded.found.dir, loaded.asset);

  // Đi tiếp session của lượt ngay trước nếu cùng provider và session đó chưa bị Undo làm lệch
  const resumeSessionId =
    lastTurn?.provider === providerId && !lastTurn.sessionClosed ? lastTurn.sessionId || null : null;

  const promptAsset = {
    ...loaded.asset,
    folderPath: toRelativePosix(loaded.found.dir, ASSETS_DIR),
    specPath: toRelativePosix(path.join(loaded.found.dir, 'asset.json'), ASSETS_DIR),
  };

  // Session mới chưa biết các lượt trước nên cần kèm tóm tắt hội thoại
  const turnOptions = (sessionId) => ({
    asset: promptAsset,
    userPrompt,
    nextVersion,
    baseVersion,
    isInitial,
    historySummary: sessionId ? '' : buildHistorySummary(conv),
    rootDirRel: toRelativePosix(ROOT_DIR, ASSETS_DIR),
  });
  // Template chỉ gửi ở lượt tạo; các lượt sau tin nhắn đúng bằng chữ người dùng gõ, còn quy tắc
  // và phiên bản cần lưu đi qua system prompt (Claude) hoặc developer instructions (Codex).
  // Antigravity CLI không có tuỳ chọn tương đương nên vẫn nhận template mỗi lượt.
  const rulesInSystemPrompt = (providerId === 'claude' || providerId === 'codex') && !isInitial;
  const buildPrompt = (sessionId) => (rulesInSystemPrompt ? userPrompt : buildTurnPrompt(turnOptions(sessionId)));
  const buildSystemPrompt = (sessionId) => (rulesInSystemPrompt ? buildTurnContext(turnOptions(sessionId)) : '');

  const beforeVersions = new Set((loaded.asset.versions || []).map((v) => v.version));
  const beforeFiles = listVersionImageFiles(loaded.found.dir);
  const startedAtMs = Date.now();

  const turn = {
    id: `turn-${startedAtMs}`,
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
      systemPrompt: buildSystemPrompt(sessionId),
      sessionId,
      model: requestedModel,
      effort: requestedEffort,
      method: loaded.asset.method,
      cwd: ASSETS_DIR,
      extraDirs: AGENT_EXTRA_DIRS,
      onEvent: (ev) => {
        if (ev.kind === 'session' && ev.sessionId) {
          turn.sessionId = ev.sessionId;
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
            turn.assistantText = turn.assistantText ? `${turn.assistantText}\n\n${ev.text}` : ev.text;
            broadcastAssetEvent(id, 'turn_text', { turnId: turn.id, text: turn.assistantText });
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
        invalidateUsage(providerId);
        // CLI không còn lưu session cũ: xóa trạng thái lượt thử hỏng rồi chạy lại một lần với session mới
        if (sessionMissing) {
          sessionMissing = false;
          turn.sessionId = null;
          if (sessionId && !runHandle.aborted) {
            streamError = null;
            receivedDelta = false;
            if (turn.assistantText) {
              turn.assistantText = '';
              broadcastAssetEvent(id, 'turn_text', { turnId: turn.id, text: '' });
            }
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

        const latestFound = store.readSingleAsset(id);
        if (!latestFound) return;

        const rawAsset = latestFound.raw;
        const { producedVersion, needsSave } = reconcileNewVersion({
          assetDir: latestFound.dir,
          asset: rawAsset,
          beforeVersions,
          beforeFiles,
        });

        if (producedVersion) turn.producedVersion = producedVersion;

        if (runHandle.aborted) {
          turn.status = 'aborted';
          turn.error = 'Đã dừng theo yêu cầu người dùng';
        } else if (spawnErr || (code !== 0 && !producedVersion) || (streamError && !producedVersion)) {
          turn.status = 'error';
          turn.error = streamError || spawnErr?.message || stderr || `CLI thoát với mã lỗi ${code}`;
        } else {
          turn.status = 'done';
          if (streamError) turn.error = streamError;
        }

        const finalAsset = needsSave
          ? store.writeSingleAsset(latestFound.folderId, rawAsset)
          : store.normalizeAsset(rawAsset, latestFound.folderId);

        writeConversation(latestFound.dir, conv);
        const decorated = decorateConversation(conv, finalAsset, false);
        broadcastAssetEvent(id, 'turn_completed', {
          turn,
          asset: finalAsset,
          conversation: decorated,
        });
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
  writeConversation(loaded.found.dir, conv);

  const runningAsset = store.normalizeAsset(loaded.found.raw, loaded.found.folderId);
  const decorated = decorateConversation(conv, runningAsset, true);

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

function handleStopTurn(id, res) {
  const running = activeRuns.get(id);
  if (!running) {
    return sendError(res, 404, 'Không có tiến trình AI nào đang chạy cho asset này');
  }
  running.aborted = true;
  running.stop();
  return sendJson(res, 200, { stopping: true, turnId: running.turnId });
}

async function handleUndo(id, req, res) {
  const body = await readBody(req);
  const loaded = loadAssetConversationState(id);
  if (!loaded) return sendError(res, 404, 'Không tìm thấy asset');
  if (activeRuns.has(id)) {
    return sendError(res, 409, 'Hãy dừng tiến trình AI đang chạy trước khi Undo');
  }

  const mode = body.mode === 'delete' ? 'delete' : 'trash';
  const conv = loaded.rawConversation;
  if (!conv.turns.length) {
    return sendError(res, 400, 'Không còn lượt nào để Undo');
  }

  let keepCount;
  if (Object.prototype.hasOwnProperty.call(body, 'targetTurnId')) {
    if (body.targetTurnId === null) {
      keepCount = 0;
    } else if (typeof body.targetTurnId === 'string') {
      const idx = conv.turns.findIndex((t) => t.id === body.targetTurnId);
      if (idx === -1) {
        return sendError(res, 400, 'Không tìm thấy lượt hội thoại cần Undo tới');
      }
      keepCount = idx + 1;
    } else {
      return sendError(res, 400, 'targetTurnId không hợp lệ');
    }
  } else {
    keepCount = conv.turns.length - 1;
  }

  const keptTurns = conv.turns.slice(0, keepCount);
  const removedTurns = conv.turns.slice(keepCount);
  if (!removedTurns.length) {
    return sendError(res, 400, 'Đang ở đúng lượt này rồi, không có bước nào sau đó để Undo');
  }
  const minKeep = conv.turns[0]?.isInitial ? 1 : 0;
  if (keepCount < minKeep) {
    return sendError(res, 400, 'Không thể Undo tin nhắn đầu tiên khi tạo asset');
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
      trashPath = toRelativePosix(trashDir, ROOT_DIR);
    }
  }

  const rawAsset = loaded.found.raw;
  if (removedVersionSet.size > 0 && Array.isArray(rawAsset.versions)) {
    rawAsset.versions = rawAsset.versions.filter(
      (v) => !removedVersionSet.has(String(v?.version || '').toLowerCase())
    );
  }
  const updatedAsset = store.writeSingleAsset(loaded.found.folderId, rawAsset);

  // Chỉ xóa session không còn lượt nào giữ lại dùng. Session dùng chung thì giữ làm lịch sử,
  // nhưng không resume nữa vì trong đó còn các bước vừa Undo.
  const keptIds = new Set(keptTurns.map((t) => t.sessionId));
  discardSessions(collectSessions(removedTurns).filter((s) => !keptIds.has(s.sessionId)));
  const lastKept = keptTurns[keptTurns.length - 1];
  if (lastKept?.sessionId && removedTurns.some((t) => t.sessionId === lastKept.sessionId)) {
    lastKept.sessionClosed = true;
  }
  conv.turns = keptTurns;
  writeConversation(loaded.found.dir, conv);

  const decorated = decorateConversation(conv, updatedAsset, false);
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

// =========================================================================
// HTTP Dispatcher
// =========================================================================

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
    if (pathname === '/api/usage' && req.method === 'GET') {
      return await handleGetUsage(url, res);
    }
    if (pathname === '/api/assets' && req.method === 'GET') {
      return sendJson(res, 200, store.readAllAssets());
    }
    if (pathname === '/api/assets' && req.method === 'POST') {
      return await handleCreateAsset(req, res);
    }

    let match;
    if ((match = pathname.match(/^\/api\/assets\/([^/]+)$/))) {
      if (req.method === 'PATCH') return await handlePatchAsset(match[1], req, res);
      if (req.method === 'DELETE') return handleDeleteAsset(match[1], res);
    }
    if ((match = pathname.match(/^\/api\/assets\/([^/]+)\/conversation$/)) && req.method === 'GET') {
      const loaded = loadAssetConversationState(match[1]);
      if (!loaded) return sendError(res, 404, 'Không tìm thấy asset');
      return sendJson(res, 200, { asset: loaded.asset, conversation: loaded.conversation });
    }
    if ((match = pathname.match(/^\/api\/assets\/([^/]+)\/stream$/)) && req.method === 'GET') {
      return handleStream(match[1], req, res);
    }
    if ((match = pathname.match(/^\/api\/assets\/([^/]+)\/turns$/)) && req.method === 'POST') {
      return await handleStartTurn(match[1], req, res);
    }
    if ((match = pathname.match(/^\/api\/assets\/([^/]+)\/turns\/stop$/)) && req.method === 'POST') {
      return handleStopTurn(match[1], res);
    }
    if ((match = pathname.match(/^\/api\/assets\/([^/]+)\/undo$/)) && req.method === 'POST') {
      return await handleUndo(match[1], req, res);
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

store.ensureAssetsDir();
server.listen(PORT, HOST, () => {
  const { port } = server.address();
  console.log(`2D Asset Studio đang chạy tại http://localhost:${port} (bind ${HOST}:${port})`);
  // Lấy sẵn danh mục model để lần mở trang đầu tiên không phải chờ CLI
  detectProvidersWithCatalog(ROOT_DIR).catch(() => {});
});
