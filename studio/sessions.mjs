import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runProbe } from './model-catalog.mjs';

// Chỉ nhận ID dạng chữ/số/gạch để không bao giờ xóa nhầm ra ngoài thư mục session
const SAFE_ID = /^[A-Za-z0-9_-]{8,128}$/;

function claudeConfigDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
}

// Claude Code lưu session ở <config>/projects/<cwd đã mã hóa>/<id>.jsonl kèm vài thư mục phụ theo ID.
// Tìm ở mọi thư mục project vì session cũ có thể được tạo từ cwd khác.
function deleteClaudeSession(sessionId) {
  const root = claudeConfigDir();
  const projectsDir = path.join(root, 'projects');
  let projects = [];
  try {
    projects = fs.readdirSync(projectsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    // chưa có thư mục projects
  }
  const targets = projects.flatMap((d) => [
    path.join(projectsDir, d.name, `${sessionId}.jsonl`),
    path.join(projectsDir, d.name, sessionId),
  ]);
  targets.push(path.join(root, 'session-env', sessionId), path.join(root, 'file-history', sessionId));
  for (const target of targets) {
    fs.rmSync(target, { recursive: true, force: true });
  }
}

async function deleteCodexThread(binPath, sessionId, cwd) {
  await runProbe(binPath, ['app-server'], {
    cwd,
    input: [
      { id: 1, method: 'initialize', params: { clientInfo: { name: 'asset-studio', version: '1.0.0' } } },
      { method: 'initialized' },
      { id: 2, method: 'thread/delete', params: { threadId: sessionId } },
    ],
    onLine(line) {
      try {
        return JSON.parse(line)?.id === 2;
      } catch {
        return false;
      }
    },
  });
}

async function deleteAgyConversation(binPath, sessionId, cwd) {
  await runProbe(binPath, ['conversations', 'clean', '--yes', sessionId], { cwd });
}

// Xóa session của CLI mà Studio không dùng lại nữa. Lỗi được bỏ qua: đây chỉ là dọn dẹp.
export async function deleteProviderSession({ providerId, sessionId, binPath, cwd }) {
  if (typeof sessionId !== 'string' || !SAFE_ID.test(sessionId)) return;
  try {
    if (providerId === 'claude') deleteClaudeSession(sessionId);
    else if (providerId === 'codex' && binPath) await deleteCodexThread(binPath, sessionId, cwd);
    else if (providerId === 'antigravity' && binPath) await deleteAgyConversation(binPath, sessionId, cwd);
  } catch {
    // bỏ qua
  }
}

// Các cặp { providerId, sessionId } mà những lượt này đã dùng, bỏ trùng
export function collectSessions(turns) {
  const seen = new Map();
  for (const { provider, sessionId } of turns) {
    if (provider && sessionId) seen.set(sessionId, { providerId: provider, sessionId });
  }
  return [...seen.values()];
}
