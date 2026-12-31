import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { getCatalog } from './model-catalog.mjs';

export const PROVIDERS = [
  {
    id: 'claude',
    label: 'Claude',
    planLabel: 'Claude Pro / Max',
    bin: 'claude',
    envBin: process.env.STUDIO_CLAUDE_BIN || '',
    installHint: 'Cài Claude Code CLI và đăng nhập bằng gói Claude (`claude` → `/login`).',
  },
  {
    id: 'codex',
    label: 'Codex',
    planLabel: 'ChatGPT Plus / Pro',
    bin: 'codex',
    envBin: process.env.STUDIO_CODEX_BIN || '',
    installHint: 'Cài OpenAI Codex CLI và đăng nhập bằng gói ChatGPT (`codex login`).',
  },
  {
    id: 'antigravity',
    label: 'Antigravity',
    planLabel: 'Google AI Pro / Ultra',
    bin: 'agy',
    envBin: process.env.STUDIO_AGY_BIN || '',
    installHint: 'Cài Antigravity CLI (`agy`) và đăng nhập tài khoản Google của bạn.',
  },
];

export const VALID_PROVIDER_IDS = new Set(PROVIDERS.map((p) => p.id));

function isExecutableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform === 'win32') return true;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function resolveBinary(bin) {
  if (!bin) return null;
  const hasSep = bin.includes('/') || bin.includes('\\');
  const exts =
    process.platform === 'win32'
      ? (process.env.PATHEXT || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)
      : [''];

  if (hasSep) {
    if (isExecutableFile(bin)) return bin;
    for (const ext of exts) {
      if (ext && isExecutableFile(bin + ext)) return bin + ext;
    }
    return null;
  }

  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    for (const ext of exts) {
      const candidate = path.join(dir, bin + ext);
      if (isExecutableFile(candidate)) return candidate;
    }
  }
  return null;
}

const EDITOR_EXTENSION_DIRS = [
  '.local/share/code-server/extensions',
  '.vscode-server/extensions',
  '.vscode/extensions',
].map((dir) => path.join(os.homedir(), dir));

function listDir(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

// Các CLI đi kèm extension trong editor, bản mới nhất trước
function bundledBinaries(providerId) {
  const exe = process.platform === 'win32' ? '.exe' : '';
  if (providerId === 'antigravity') return [path.join(os.homedir(), '.gemini/bin', `agy${exe}`)];

  const prefix = providerId === 'claude' ? 'anthropic.claude-code-' : 'openai.chatgpt-';
  return EDITOR_EXTENSION_DIRS.flatMap((root) =>
    listDir(root)
      .filter((name) => name.startsWith(prefix))
      .map((name) => ({ version: name.slice(prefix.length), dir: path.join(root, name) }))
  )
    .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))
    .flatMap(({ dir }) =>
      providerId === 'claude'
        ? [path.join(dir, 'resources/native-binary', `claude${exe}`)]
        : listDir(path.join(dir, 'bin')).map((platform) => path.join(dir, 'bin', platform, `codex${exe}`))
    );
}

// Ưu tiên biến môi trường, rồi CLI của extension (để model khớp với extension), cuối cùng là PATH
export function resolveProviderBinary(meta) {
  if (meta.envBin) return resolveBinary(meta.envBin);
  return bundledBinaries(meta.id).find(isExecutableFile) || resolveBinary(meta.bin);
}

export function detectProviders() {
  const list = PROVIDERS.map((p) => {
    const resolvedPath = resolveProviderBinary(p);
    return {
      id: p.id,
      label: p.label,
      planLabel: p.planLabel,
      bin: p.bin,
      available: Boolean(resolvedPath),
      installHint: p.installHint,
    };
  });
  const defaultProvider = list.find((p) => p.available)?.id || 'claude';
  return { providers: list, defaultProvider };
}

export async function detectProvidersWithCatalog(cwd) {
  const { providers, defaultProvider } = detectProviders();
  const withCatalog = await Promise.all(
    providers.map(async (p) => ({
      ...p,
      ...(await getCatalog(p.id, resolveProviderBinary(getProviderMeta(p.id)), cwd)),
    }))
  );
  return { providers: withCatalog, defaultProvider };
}

export function getProviderMeta(id) {
  return PROVIDERS.find((p) => p.id === id) || null;
}

export function buildTurnPrompt({
  asset,
  userPrompt,
  nextVersion,
  baseVersion,
  isInitial,
  isBranchedFromUndo,
  historySummary,
  assetsDirRel,
  rootDirRel = '',
}) {
  const root = rootDirRel ? `${rootDirRel}/` : '';
  const lines = [
    `Bạn đang làm việc trực tiếp trong 2D Asset Studio cho asset "${asset.title}" (${asset.id}).`,
    ``,
    `Quy tắc bắt buộc:`,
    `- Đọc và tuân theo quy tắc tạo ảnh tại: ${root}docs/ai-workflow.md (và ${root}.agents/skills/ nếu style là pixel-16bit).`,
    `- Đọc cấu hình cố định (category, style, method, size, prompt) từ ${asset.specPath}. Chỉ đọc, KHÔNG tự sửa file này.`,
    `- CHỈ xử lý yêu cầu liên quan đến tạo/chỉnh sửa asset 2D này. Từ chối ngắn gọn mọi yêu cầu ngoài phạm vi (giải toán, hỏi đáp ngoài lề, truy cập hệ thống, xóa/sửa file ngoài ${asset.folderPath}/).`,
    `- Phạm vi độc lập: CHỈ đọc/ghi trong thư mục ${asset.folderPath}/ (cùng ${root}docs/ai-workflow.md và ${root}.agents/skills/ khi cần). KHÔNG liệt kê hay đọc các thư mục asset khác trong ${assetsDirRel}/.`,
    `- KHÔNG ghi đè, đổi tên hay xóa bất kỳ bản vẽ hoặc script cũ nào.`,
    `- Lưu bản mới lần này thành: ${asset.folderPath}/${nextVersion}.<đuôi> (đúng theo method "${asset.method}"; nếu sinh từ script thì lưu kèm ${asset.folderPath}/${nextVersion}.py hoặc ${nextVersion}.mjs).`,
  ];

  if (baseVersion) {
    lines.push(
      ``,
      `Phiên bản gốc cần chỉnh sửa: ${baseVersion} (trong ${asset.folderPath}/).`,
      isBranchedFromUndo
        ? `Lưu ý quan trọng: Người dùng vừa Undo về bản ${baseVersion}. Hãy dựa trực tiếp vào ${baseVersion} (và script ${baseVersion}.* nếu có), bỏ qua mọi phiên bản tạo sau đó, rồi xuất ra bản mới ${nextVersion}.`
        : `Hãy đọc bản ${baseVersion} (và script ${baseVersion}.* nếu có) làm nền để chỉnh sửa, rồi xuất ra bản mới ${nextVersion}.`
    );
  }

  if (historySummary) {
    lines.push(``, `Tóm tắt các lượt trao đổi trước trên nhánh hiện tại:`, historySummary);
  }

  lines.push(
    ``,
    isInitial
      ? `Yêu cầu lần đầu: Hãy tạo phiên bản ${nextVersion} bám sát thông số và mô tả trong ${asset.specPath}.${userPrompt && userPrompt !== asset.prompt ? `\nGhi chú thêm: ${userPrompt}` : ''}`
      : `Yêu cầu chỉnh sửa của người dùng:\n${userPrompt}`,
    ``,
    `Trả lời ngắn gọn bằng tiếng Việt về những gì bạn đã tạo/chỉnh sửa sau khi hoàn tất.`
  );

  return lines.join('\n');
}

function summarizeToolInput(name, input) {
  if (!input || typeof input !== 'object') return '';
  if (typeof input.file_path === 'string') return input.file_path;
  if (typeof input.path === 'string') return input.path;
  if (typeof input.command === 'string') {
    return input.command.length > 90 ? `${input.command.slice(0, 90)}…` : input.command;
  }
  if (typeof input.pattern === 'string') return input.pattern;
  return '';
}

export function getClaudeAllowedTools(method) {
  if (method === 'code-canvas' || method === 'hybrid') {
    return 'Read,Write,Edit,Bash(python3 *),Bash(node *)';
  }
  return 'Read,Write,Edit';
}

function buildSpawnSpec(providerId, binPath, prompt, sessionId, model, effort, method, extraDirs = []) {
  const cleanModel = typeof model === 'string' ? model.trim() : '';
  const cleanEffort = typeof effort === 'string' ? effort.trim() : '';

  if (providerId === 'claude') {
    const args = [
      '-p',
      prompt,
      '--output-format',
      'stream-json',
      '--verbose',
      '--include-partial-messages',
      '--permission-mode',
      'acceptEdits',
      '--allowedTools',
      getClaudeAllowedTools(method),
    ];
    for (const dir of extraDirs) {
      args.push('--add-dir', dir);
    }
    if (cleanModel) {
      args.push('--model', cleanModel);
    }
    if (cleanEffort) {
      args.push('--effort', cleanEffort);
    }
    if (sessionId) {
      args.push('--resume', sessionId);
    }
    return { cmd: binPath, args };
  }

  if (providerId === 'codex') {
    const args = ['exec', '--json', '--sandbox', 'workspace-write', '-c', 'approval_policy="never"'];
    if (cleanModel) {
      args.push('-m', cleanModel);
    }
    if (cleanEffort) {
      args.push('-c', `model_reasoning_effort="${cleanEffort}"`);
    }
    if (sessionId) {
      args.push('resume', sessionId, prompt);
    } else {
      args.push(prompt);
    }
    return { cmd: binPath, args };
  }

  if (providerId === 'antigravity') {
    const args = [];
    if (cleanModel) {
      args.push('--model', cleanModel);
    }
    if (cleanEffort) {
      args.push('--effort', cleanEffort);
    }
    if (sessionId) {
      args.push('--conversation', sessionId);
    }
    args.push('-p', prompt, '--output-format', 'stream-json');
    return { cmd: binPath, args };
  }

  throw new Error(`Provider không hỗ trợ: ${providerId}`);
}

function normalizeUsage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inputTokens = Number(raw.input_tokens ?? raw.inputTokens ?? 0) || 0;
  const cacheReadTokens = Number(raw.cache_read_input_tokens ?? raw.cached_input_tokens ?? raw.cacheReadTokens ?? 0) || 0;
  const cacheWriteTokens = Number(raw.cache_creation_input_tokens ?? raw.cacheWriteTokens ?? 0) || 0;
  const outputTokens = Number(raw.output_tokens ?? raw.outputTokens ?? 0) || 0;
  const thinkingTokens = Number(raw.thinking_tokens ?? raw.thinkingTokens ?? 0) || 0;
  const totalTokens = inputTokens + cacheReadTokens + cacheWriteTokens + outputTokens + thinkingTokens;
  if (totalTokens === 0) return null;
  return {
    inputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    outputTokens,
    thinkingTokens,
    totalTokens,
  };
}

// Parse một dòng NDJSON từ 3 CLI về danh sách event thống nhất:
// { kind: 'session', sessionId } | { kind: 'session_missing' } | { kind: 'model', model } | { kind: 'usage', usage, durationMs } | { kind: 'delta', text } | { kind: 'assistant_block', text } | { kind: 'final', text } | { kind: 'tool', name, detail } | { kind: 'error', message }
export function parseProviderLine(providerId, line) {
  const trimmed = line.trim();
  if (!trimmed) return [];

  let obj;
  try {
    obj = JSON.parse(trimmed);
  } catch {
    return [];
  }
  if (!obj || typeof obj !== 'object') return [];

  const events = [];

  if (providerId === 'claude') {
    // Session cần resume không còn trên máy: kết quả vẫn mang ID cũ nên không được ghi nhận lại ID đó
    if (
      obj.type === 'result' &&
      (obj.startup_failure_reason === 'resume_target_not_found' ||
        (Array.isArray(obj.errors) && obj.errors.some((e) => /No conversation found with session ID/i.test(e))))
    ) {
      return [{ kind: 'session_missing' }];
    }
    if (obj.session_id && typeof obj.session_id === 'string') {
      events.push({ kind: 'session', sessionId: obj.session_id });
    }
    if (obj.type === 'system' && typeof obj.model === 'string' && obj.model) {
      events.push({ kind: 'model', model: obj.model });
    }
    if (obj.type === 'stream_event' && obj.event?.type === 'content_block_delta') {
      const delta = obj.event.delta;
      if (delta?.type === 'text_delta' && typeof delta.text === 'string' && delta.text) {
        events.push({ kind: 'delta', text: delta.text });
      }
    } else if (obj.type === 'assistant' && Array.isArray(obj.message?.content)) {
      if (typeof obj.message?.model === 'string' && obj.message.model) {
        events.push({ kind: 'model', model: obj.message.model });
      }
      const textParts = [];
      for (const block of obj.message.content) {
        if (block?.type === 'tool_use') {
          events.push({
            kind: 'tool',
            name: block.name || 'Tool',
            detail: summarizeToolInput(block.name, block.input),
          });
        } else if (block?.type === 'text' && typeof block.text === 'string') {
          textParts.push(block.text);
        }
      }
      if (textParts.length) {
        events.push({ kind: 'assistant_block', text: textParts.join('') });
      }
    } else if (obj.type === 'result') {
      const usage = normalizeUsage(obj.usage);
      const durationMs = typeof obj.duration_ms === 'number' ? obj.duration_ms : null;
      if (usage || durationMs !== null) {
        events.push({ kind: 'usage', usage, durationMs });
      }
      if (obj.is_error) {
        events.push({ kind: 'error', message: obj.result || 'Claude trả về lỗi' });
      } else if (typeof obj.result === 'string' && obj.result) {
        events.push({ kind: 'final', text: obj.result });
      }
    }
    return events;
  }

  if (providerId === 'codex') {
    if (obj.type === 'thread.started' && typeof obj.thread_id === 'string') {
      events.push({ kind: 'session', sessionId: obj.thread_id });
      if (typeof obj.model === 'string' && obj.model) {
        events.push({ kind: 'model', model: obj.model });
      }
    } else if (obj.type === 'item.started' && obj.item) {
      if (obj.item.type === 'command_execution') {
        events.push({
          kind: 'tool',
          name: 'Command',
          detail: String(obj.item.command || '').slice(0, 100),
        });
      } else if (obj.item.type === 'file_change') {
        const paths = Array.isArray(obj.item.changes)
          ? obj.item.changes.map((c) => c.path).filter(Boolean).join(', ')
          : obj.item.path || '';
        events.push({ kind: 'tool', name: 'File', detail: paths });
      }
    } else if (obj.type === 'item.completed' && obj.item) {
      if (obj.item.type === 'agent_message' && typeof obj.item.text === 'string') {
        events.push({ kind: 'final', text: obj.item.text });
      } else if (obj.item.type === 'file_change') {
        const paths = Array.isArray(obj.item.changes)
          ? obj.item.changes.map((c) => c.path).filter(Boolean).join(', ')
          : obj.item.path || '';
        events.push({ kind: 'tool', name: 'File', detail: paths });
      }
    } else if (obj.type === 'turn.completed') {
      const usage = normalizeUsage(obj.usage);
      if (usage) {
        events.push({ kind: 'usage', usage, durationMs: null });
      }
    } else if (obj.type === 'turn.failed' || obj.type === 'error') {
      const msg = obj.error?.message || obj.message || 'Codex trả về lỗi';
      events.push({ kind: 'error', message: msg });
    }
    return events;
  }

  if (providerId === 'antigravity') {
    const sid = obj.session_id || obj.conversation_id || obj.init?.conversation_id || obj.init?.session_id;
    if (typeof sid === 'string' && sid) {
      events.push({ kind: 'session', sessionId: sid });
    }
    const agyModel = obj.model || obj.init?.model;
    if (typeof agyModel === 'string' && agyModel) {
      events.push({ kind: 'model', model: agyModel });
    }
    if (obj.event === 'step_update' && obj.step_update) {
      if (typeof obj.step_update.text_delta === 'string' && obj.step_update.text_delta) {
        events.push({ kind: 'delta', text: obj.step_update.text_delta });
      }
      if (obj.step_update.tool_name || obj.step_update.tool_call?.name) {
        const name = obj.step_update.tool_name || obj.step_update.tool_call?.name;
        const detail = summarizeToolInput(name, obj.step_update.tool_input || obj.step_update.tool_call?.input);
        events.push({ kind: 'tool', name, detail });
      }
    } else if (obj.event === 'result' && obj.result) {
      const usage = normalizeUsage(obj.result.usage);
      const durationMs = typeof obj.result.duration_ms === 'number' ? obj.result.duration_ms : null;
      if (usage || durationMs !== null) {
        events.push({ kind: 'usage', usage, durationMs });
      }
      if (obj.result.status && obj.result.status !== 'SUCCESS') {
        events.push({ kind: 'error', message: obj.result.error || `Antigravity kết thúc với trạng thái ${obj.result.status}` });
      } else if (typeof obj.result.response === 'string' && obj.result.response) {
        events.push({ kind: 'final', text: obj.result.response });
      } else if (typeof obj.result.text === 'string' && obj.result.text) {
        events.push({ kind: 'final', text: obj.result.text });
      }
    } else if (obj.type === 'error' || obj.event === 'error') {
      events.push({ kind: 'error', message: obj.message || obj.error || 'Antigravity trả về lỗi' });
    }
    return events;
  }

  return events;
}

export function spawnProviderTurn({
  providerId,
  prompt,
  sessionId,
  model,
  effort,
  method,
  cwd,
  extraDirs = [],
  onEvent,
  onExit,
}) {
  const meta = getProviderMeta(providerId);
  if (!meta) throw new Error(`Provider không hợp lệ: ${providerId}`);
  const binPath = resolveProviderBinary(meta);
  if (!binPath) {
    throw new Error(`Chưa tìm thấy CLI "${meta.bin}" trên máy. ${meta.installHint}`);
  }

  const { cmd, args } = buildSpawnSpec(providerId, binPath, prompt, sessionId, model, effort, method, extraDirs);
  const needsShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd);
  const child = spawn(cmd, args, {
    cwd,
    env: { ...process.env },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: needsShell,
    windowsHide: true,
  });

  let stdoutBuf = '';
  let stderrText = '';
  let settled = false;

  const finish = (code, signal, spawnErr = null) => {
    if (settled) return;
    settled = true;
    if (stdoutBuf.trim()) {
      for (const ev of parseProviderLine(providerId, stdoutBuf)) {
        onEvent(ev);
      }
      stdoutBuf = '';
    }
    onExit({ code, signal, stderr: stderrText.trim(), spawnErr });
  };

  child.stdout.setEncoding('utf-8');
  child.stdout.on('data', (chunk) => {
    stdoutBuf += chunk;
    let idx;
    while ((idx = stdoutBuf.indexOf('\n')) !== -1) {
      const line = stdoutBuf.slice(0, idx);
      stdoutBuf = stdoutBuf.slice(idx + 1);
      for (const ev of parseProviderLine(providerId, line)) {
        onEvent(ev);
      }
    }
  });

  child.stderr.setEncoding('utf-8');
  child.stderr.on('data', (chunk) => {
    if (stderrText.length < 8000) stderrText += chunk;
  });

  child.once('error', (err) => finish(null, null, err));
  child.once('close', (code, signal) => finish(code, signal, null));

  return {
    pid: child.pid,
    stop() {
      if (settled) return;
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      setTimeout(() => {
        if (!settled) {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      }, 2500).unref();
    },
  };
}
