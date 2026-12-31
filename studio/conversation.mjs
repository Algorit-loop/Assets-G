import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from './fs-utils.mjs';

const IMAGE_EXTS = new Set(['.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif']);

// Hội thoại là một danh sách lượt thẳng: Undo cắt các lượt sau mốc. Mỗi lượt tự giữ session ID của mình.
export function readConversation(assetDir, fallbackProvider = 'claude') {
  let raw = {};
  try {
    raw = JSON.parse(fs.readFileSync(path.join(assetDir, 'conversation.json'), 'utf-8')) || {};
  } catch {
    // chưa có hội thoại hoặc file hỏng
  }
  return {
    provider: typeof raw.provider === 'string' && raw.provider ? raw.provider : fallbackProvider,
    model: typeof raw.model === 'string' ? raw.model : '',
    effort: typeof raw.effort === 'string' ? raw.effort : '',
    turns: Array.isArray(raw.turns) ? raw.turns : [],
  };
}

export function writeConversation(assetDir, conversation) {
  fs.mkdirSync(assetDir, { recursive: true });
  const filePath = path.join(assetDir, 'conversation.json');
  writeFileAtomic(filePath, JSON.stringify(conversation, null, 2) + '\n');
  return conversation;
}

export function getActiveVersionFromConversation(conversation, asset) {
  const { turns } = conversation;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    if (turns[i].producedVersion) return turns[i].producedVersion;
  }
  // Chưa có lượt nào (asset cũ chưa từng chat) thì lấy version mới nhất của asset
  if (turns.length === 0 && Array.isArray(asset?.versions) && asset.versions.length > 0) {
    return asset.versions[asset.versions.length - 1].version;
  }
  return null;
}

export function buildHistorySummary(conversation) {
  const chain = conversation.turns.filter((t) => t.status === 'done');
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

export function decorateConversation(conversation, asset, isRunning) {
  return {
    ...conversation,
    activeVersion: getActiveVersionFromConversation(conversation, asset),
    running: isRunning,
  };
}
