import fs from 'node:fs';
import path from 'node:path';

const IMAGE_EXTS = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif']);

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

export function defaultConversation(provider = 'claude', model = '', effort = '') {
  return {
    provider,
    model,
    effort,
    activeTurnId: null,
    sessions: {
      claude: null,
      codex: null,
      antigravity: null,
    },
    turns: [],
  };
}

export function readConversation(assetDir, fallbackProvider = 'claude') {
  const filePath = path.join(assetDir, 'conversation.json');
  if (!fs.existsSync(filePath)) {
    return defaultConversation(fallbackProvider);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const base = defaultConversation(
      raw.provider || fallbackProvider,
      typeof raw.model === 'string' ? raw.model : '',
      typeof raw.effort === 'string' ? raw.effort : ''
    );
    const turns = Array.isArray(raw.turns) ? raw.turns : [];
    const sessions = { ...base.sessions, ...(raw.sessions && typeof raw.sessions === 'object' ? raw.sessions : {}) };
    const activeTurnId =
      typeof raw.activeTurnId === 'string' && turns.some((t) => t.id === raw.activeTurnId)
        ? raw.activeTurnId
        : null;
    return {
      provider: typeof raw.provider === 'string' ? raw.provider : fallbackProvider,
      model: typeof raw.model === 'string' ? raw.model : '',
      effort: typeof raw.effort === 'string' ? raw.effort : '',
      activeTurnId,
      sessions,
      turns,
    };
  } catch {
    return defaultConversation(fallbackProvider);
  }
}

export function writeConversation(assetDir, conversation) {
  fs.mkdirSync(assetDir, { recursive: true });
  const filePath = path.join(assetDir, 'conversation.json');
  writeFileAtomic(filePath, JSON.stringify(conversation, null, 2) + '\n');
  return conversation;
}

// Trả về danh sách các lượt theo đúng thứ tự từ gốc tới activeTurnId
export function getActivePath(conversation) {
  const turns = Array.isArray(conversation?.turns) ? conversation.turns : [];
  if (!conversation?.activeTurnId) return [];
  const byId = new Map(turns.map((t) => [t.id, t]));
  const chain = [];
  const seen = new Set();
  let cur = byId.get(conversation.activeTurnId);
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.push(cur);
    cur = cur.parentTurnId ? byId.get(cur.parentTurnId) : null;
  }
  chain.reverse();
  return chain;
}

export function getActiveVersionFromConversation(conversation, asset) {
  const chain = getActivePath(conversation);
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if (chain[i].producedVersion) return chain[i].producedVersion;
  }
  // Nếu chưa có lượt nào (asset cũ chưa từng chat) thì lấy version mới nhất của asset;
  // nếu đã từng có lượt nhưng user undo hết về trước lượt đầu tiên thì trả null.
  if (conversation.turns.length === 0 && Array.isArray(asset?.versions) && asset.versions.length > 0) {
    return asset.versions[asset.versions.length - 1].version;
  }
  return null;
}

export function buildHistorySummary(conversation) {
  const chain = getActivePath(conversation).filter((t) => t.status === 'done');
  if (!chain.length) return '';
  return chain
    .slice(-6)
    .map((t, idx) => {
      const ver = t.producedVersion ? ` → tạo ${t.producedVersion}` : '';
      const label = t.isInitial ? `Tạo ban đầu: ${t.prompt}` : t.prompt;
      return `${idx + 1}. Người dùng: ${label}${ver}`;
    })
    .join('\n');
}

// Lấy số phiên bản tiếp theo an toàn (không bao giờ trùng file v<n>.* hiện có hay versions[])
export function computeNextVersion(assetDir, asset) {
  let maxNum = 0;
  for (const v of Array.isArray(asset?.versions) ? asset.versions : []) {
    const m = String(v?.version || '').match(/^v(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  if (fs.existsSync(assetDir)) {
    for (const name of fs.readdirSync(assetDir)) {
      const m = name.match(/^v(\d+)\./i);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  return `v${maxNum + 1}`;
}

export function listVersionImageFiles(assetDir) {
  if (!fs.existsSync(assetDir)) return new Map();
  const found = new Map();
  for (const name of fs.readdirSync(assetDir)) {
    const ext = path.extname(name).toLowerCase();
    if (!IMAGE_EXTS.has(ext)) continue;
    const m = name.match(/^(v\d+)\./i);
    if (!m) continue;
    found.set(m[1].toLowerCase(), name);
  }
  return found;
}

// Sau khi AI chạy xong: nếu AI đã ghi file v<n>.(svg|png...) mới mà quên cập nhật asset.json,
// tự đồng bộ vào versions để người dùng luôn thấy kết quả ngay lập tức.
export function reconcileNewVersion({ assetDir, asset, beforeVersions, beforeFiles }) {
  const afterVersions = Array.isArray(asset.versions) ? asset.versions : [];
  const addedInJson = afterVersions.filter((v) => !beforeVersions.has(v.version));
  if (addedInJson.length > 0) {
    return {
      producedVersion: addedInJson[addedInJson.length - 1].version,
      needsSave: false,
    };
  }

  const afterFiles = listVersionImageFiles(assetDir);
  const newFiles = [];
  for (const [ver, fileName] of afterFiles.entries()) {
    if (!beforeFiles.has(ver) && !afterVersions.some((v) => v.version === ver)) {
      newFiles.push({ ver, fileName, num: Number(ver.slice(1)) });
    }
  }
  if (!newFiles.length) {
    return { producedVersion: null, needsSave: false };
  }

  newFiles.sort((a, b) => a.num - b.num);
  const latest = newFiles[newFiles.length - 1];
  asset.versions = [
    ...afterVersions,
    {
      version: latest.ver,
      file: latest.fileName,
      method: asset.method || 'code-svg',
      createdAt: new Date().toISOString(),
    },
  ];
  return { producedVersion: latest.ver, needsSave: true };
}

export function collectVersionFiles(assetDir, asset, versionSet) {
  const files = new Set();
  if (fs.existsSync(assetDir)) {
    for (const name of fs.readdirSync(assetDir)) {
      const m = name.match(/^(v\d+)\./i);
      if (m && versionSet.has(m[1].toLowerCase())) {
        files.add(name);
      }
    }
  }
  for (const v of Array.isArray(asset?.versions) ? asset.versions : []) {
    if (versionSet.has(String(v?.version || '').toLowerCase()) && v?.file) {
      const base = path.basename(String(v.file));
      if (base && fs.existsSync(path.join(assetDir, base))) {
        files.add(base);
      }
    }
  }
  return Array.from(files);
}

export function sumUsage(turns) {
  const total = {
    inputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    outputTokens: 0,
    thinkingTokens: 0,
    totalTokens: 0,
    durationMs: 0,
  };
  let hasUsage = false;
  for (const t of turns) {
    if (t?.usage) {
      hasUsage = true;
      total.inputTokens += Number(t.usage.inputTokens || 0);
      total.cacheReadTokens += Number(t.usage.cacheReadTokens || 0);
      total.cacheWriteTokens += Number(t.usage.cacheWriteTokens || 0);
      total.outputTokens += Number(t.usage.outputTokens || 0);
      total.thinkingTokens += Number(t.usage.thinkingTokens || 0);
      total.totalTokens += Number(t.usage.totalTokens || 0);
    }
    if (typeof t?.durationMs === 'number') {
      total.durationMs += t.durationMs;
    }
  }
  return hasUsage ? total : null;
}

export function decorateConversation(conversation, asset, isRunning, meta = {}) {
  const activePath = getActivePath(conversation);
  const activeVersion = getActiveVersionFromConversation(conversation, asset);
  const activeProvider = conversation.provider || 'claude';

  return {
    ...conversation,
    activePathIds: activePath.map((t) => t.id),
    activeVersion,
    canUndo: Boolean(conversation.activeTurnId) && !isRunning,
    running: isRunning,
    totalUsage: sumUsage(activePath),
    activeSessionId: conversation.sessions?.[activeProvider] || null,
    storagePath: meta.storagePath || (asset?.folderPath ? `${asset.folderPath}/conversation.json` : null),
    workspaceDir: meta.workspaceDir || null,
    assetDir: meta.assetDir || asset?.folderPath || null,
  };
}
