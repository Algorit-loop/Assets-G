import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAgyCatalog, parseClaudeCatalog, parseCodexCatalog } from './model-catalog.mjs';
import { buildSpawnSpec, buildTurnPrompt, getClaudeAllowedTools, parseProviderLine } from './providers.mjs';
import { getUsage, invalidateUsage, parseAgyUsage, parseClaudeUsage, parseCodexUsage } from './usage.mjs';
import { collectSessions, deleteProviderSession } from './sessions.mjs';

const SERVER = fileURLToPath(new URL('./server.mjs', import.meta.url));
let dir;
let binDir;
let child;
let base;

function writeMockCli(name, scriptBody) {
  const filePath = path.join(binDir, name);
  fs.writeFileSync(filePath, `#!/usr/bin/env node\n${scriptBody}\n`, { mode: 0o755 });
  return filePath;
}

async function api(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

async function waitForTurnDone(assetId, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { data } = await api('GET', `/api/assets/${assetId}/conversation`);
    if (!data.conversation.running) return data;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error('Hết thời gian chờ AI hoàn tất lượt');
}

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-interactive-test-'));
  binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-mock-bin-'));

  // Mock Claude CLI: phát NDJSON stream-json chuẩn, tạo file v<n>.svg trong assetsDir
  const mockClaude = writeMockCli(
    'mock-claude',
    `
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
const signedOut = fs.existsSync(path.join(__dirname, 'claude-signed-out'));
if (args[0] === 'auth') {
  console.log(JSON.stringify({ loggedIn: !signedOut }));
  process.exitCode = signedOut ? 1 : 0;
  return;
}
if (args.includes('--input-format')) {
  const efforts = ['low', 'medium', 'high'];
  const reply = (request_id, response) =>
    console.log(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id, response } }));
  reply('init', { models: [
    { value: 'default', resolvedModel: 'claude-sonnet-9-1', displayName: 'Default (recommended)' },
    { value: 'opus', resolvedModel: 'claude-opus-9-2', displayName: 'Opus 9.2', description: 'Complex work', supportsEffort: true, supportedEffortLevels: efforts },
    { value: 'haiku', resolvedModel: 'claude-haiku-9', displayName: 'Haiku 9', description: 'Fastest' },
  ] });
  reply('settings', { effective: { model: 'opus' }, applied: { model: 'claude-opus-9-2', effort: 'medium' } });
  if (signedOut) return reply('usage', { subscription_type: null, rate_limits: null });
  reply('usage', { subscription_type: 'max', rate_limits: { limits: [
    { kind: 'session', percent: 12, percent_precise: 12.4, resets_at: '2030-01-01T05:00:00+00:00' },
    { kind: 'weekly_all', percent: 81, resets_at: '2030-01-03T00:00:00+00:00' },
  ] } });
  return;
}
const sepIdx = args.indexOf('--');
const pIdx = args.indexOf('-p');
const prompt = sepIdx >= 0 ? args[sepIdx + 1] : pIdx >= 0 ? args[pIdx + 1] : '';
const sysIdx = args.indexOf('--append-system-prompt');
const systemPrompt = sysIdx >= 0 ? args[sysIdx + 1] : '';
fs.writeFileSync(path.join(__dirname, 'last-claude-args.json'), JSON.stringify(args));
const resumeIdx = args.indexOf('--resume');
const resumedSession = resumeIdx >= 0 ? args[resumeIdx + 1] : null;
if (resumedSession && fs.existsSync(path.join(__dirname, 'sessions-expired'))) {
  console.log(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'stale-partial ' } } }));
  console.log(JSON.stringify({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'stale-error', duration_ms: 0, session_id: resumedSession, errors: ['No conversation found with session ID: ' + resumedSession], startup_failure_reason: 'resume_target_not_found' }));
  console.error('No conversation found with session ID: ' + resumedSession);
  process.exitCode = 1;
  return;
}
const modelIdx = args.indexOf('--model');
const reqModel = modelIdx >= 0 ? args[modelIdx + 1] : 'claude-sonnet-4-5';
const effortIdx = args.indexOf('--effort');
const reqEffort = effortIdx >= 0 ? args[effortIdx + 1] : '';

if (prompt.includes('__SLEEP__')) {
  console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: 'sess-sleep' }));
  setTimeout(() => {}, 30000);
  process.on('SIGTERM', () => process.exit(143));
  return;
}

const targetMatch = (prompt + '\\n' + systemPrompt).match(/Lưu bản mới lần này thành: ([^\\s]+)\\/(v\\d+)\\./);
const relDir = targetMatch ? targetMatch[1] : null;
const nextVer = targetMatch ? targetMatch[2] : 'v1';

console.log(JSON.stringify({ type: 'system', subtype: 'init', session_id: resumedSession || ('claude-sess-' + nextVer), model: reqModel }));
console.log(JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: relDir + '/' + nextVer + '.svg' } }] } }));

if (relDir) {
  const absDir = path.resolve(process.cwd(), relDir);
  fs.mkdirSync(absDir, { recursive: true });
  fs.writeFileSync(path.join(absDir, nextVer + '.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="gold"/></svg>');
}

console.log(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Đã tạo ' + nextVer + (resumedSession ? ' (resumed:' + resumedSession + ')' : ' (fresh)') + (reqEffort ? ' [effort:' + reqEffort + ']' : '') + ' [cwd:' + process.cwd() + ']' } } }));
console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, duration_ms: 1200, usage: { input_tokens: 1000, cache_read_input_tokens: 200, output_tokens: 300 }, result: 'Hoàn tất ' + nextVer }));
`
  );

  // Mock Codex CLI: phát JSONL format của codex exec --json
  const mockCodex = writeMockCli(
    'mock-codex',
    `
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args[0] === 'app-server') {
  console.log(JSON.stringify({ id: 2, result: { data: [
    { model: 'gpt-9-sol', displayName: 'GPT-9-Sol', description: 'Everyday', isDefault: true, defaultReasoningEffort: 'low', supportedReasoningEfforts: [{ reasoningEffort: 'low', description: 'Fast' }, { reasoningEffort: 'ultra', description: 'Most' }] },
  ] } }));
  console.log(JSON.stringify({ id: 3, result: { config: {} } }));
  console.log(JSON.stringify({ id: 4, result: { account: null, requiresOpenaiAuth: true } }));
  console.log(JSON.stringify({ id: 5, error: { code: -32600, message: 'codex account authentication required to read rate limits' } }));
  return;
}
if (args.includes('-a')) { console.error("error: unexpected argument '-a' found"); process.exit(2); }
const prompt = args[args.length - 1] || '';
fs.writeFileSync(path.join(__dirname, 'last-codex-args.json'), JSON.stringify(args));
const targetMatch = args.join('\\n').match(/Lưu bản mới lần này thành: ([^\\s]+)\\/(v\\d+)\\./);
const relDir = targetMatch ? targetMatch[1] : null;
const nextVer = targetMatch ? targetMatch[2] : 'v1';

console.log(JSON.stringify({ type: 'thread.started', thread_id: 'codex-thread-' + nextVer }));
console.log(JSON.stringify({ type: 'item.started', item: { id: 'i1', type: 'file_change', path: relDir + '/' + nextVer + '.svg' } }));
if (relDir) {
  const absDir = path.resolve(process.cwd(), relDir);
  fs.mkdirSync(absDir, { recursive: true });
  fs.writeFileSync(path.join(absDir, nextVer + '.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="teal"/></svg>');
}
console.log(JSON.stringify({ type: 'item.completed', item: { id: 'i2', type: 'agent_message', text: 'Codex đã xuất ' + nextVer } }));
console.log(JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 10, output_tokens: 5 } }));
`
  );

  child = spawn(process.execPath, [SERVER], {
    env: {
      ...process.env,
      ASSETS_DIR: dir,
      CLAUDE_CONFIG_DIR: path.join(dir, '.claude-config'),
      HOST: '127.0.0.1',
      PORT: '0',
      STUDIO_CLAUDE_BIN: mockClaude,
      STUDIO_CODEX_BIN: mockCodex,
      STUDIO_AGY_BIN: path.join(binDir, 'non-existent-agy'),
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  });

  base = await new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (chunk) => {
      out += chunk;
      const match = out.match(/localhost:(\d+)/);
      if (match) resolve(`http://127.0.0.1:${match[1]}`);
    });
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Server thoát sớm, mã ${code}`)));
  });
});

after(() => {
  child?.kill();
  fs.rmSync(dir, { recursive: true, force: true });
  fs.rmSync(binDir, { recursive: true, force: true });
});

beforeEach(() => {
  for (const name of fs.readdirSync(dir)) {
    fs.rmSync(path.join(dir, name), { recursive: true, force: true });
  }
});

test('buildTurnPrompt trỏ tới docs/ai-workflow.md và asset.json, không nhúng block JSON', () => {
  const prompt = buildTurnPrompt({
    asset: {
      id: 'khien-go',
      title: 'Khiên gỗ',
      category: 'icon',
      style: 'cel-shaded',
      method: 'code-svg',
      size: '256x256',
      prompt: 'Khiên gỗ viền sắt',
      versions: [],
      folderPath: 'assets/khien-go',
      specPath: 'assets/khien-go/asset.json',
    },
    userPrompt: 'Khiên gỗ viền sắt',
    nextVersion: 'v1',
    baseVersion: null,
    isInitial: true,
    historySummary: '',
    rootDirRel: '..',
  });

  assert.match(prompt, /docs\/ai-workflow\.md/);
  assert.match(prompt, /assets\/khien-go\/asset\.json/);
  assert.match(prompt, /Từ chối ngắn gọn mọi yêu cầu ngoài phạm vi/);
  assert.doesNotMatch(prompt, /```json/);
});

test('buildSpawnSpec tách prompt bắt đầu bằng "-" bằng "--" và escape effort an toàn cho Codex', () => {
  const dashPrompt = '- Đổi màu sang đỏ\n- Thêm viền vàng';

  const claudeSpec = buildSpawnSpec('claude', '/bin/claude', dashPrompt, 'sess-1', 'opus', 'high', 'code-svg', ['../docs'], 'sys');
  const claudeSep = claudeSpec.args.indexOf('--');
  assert.ok(claudeSep > 0);
  assert.equal(claudeSpec.args[claudeSep + 1], dashPrompt);

  const codexNew = buildSpawnSpec('codex', '/bin/codex', dashPrompt, null, 'gpt-5', 'high"injected', 'code-svg', [], 'sys');
  const codexSep = codexNew.args.indexOf('--');
  assert.ok(codexSep > 0);
  assert.equal(codexNew.args[codexSep + 1], dashPrompt);
  assert.ok(codexNew.args.includes('model_reasoning_effort="high\\"injected"'));

  const codexResume = buildSpawnSpec('codex', '/bin/codex', dashPrompt, 'thread-1', '', 'medium', 'code-svg', [], '');
  const resumeIdx = codexResume.args.indexOf('resume');
  assert.deepEqual(codexResume.args.slice(resumeIdx), ['resume', '--', 'thread-1', dashPrompt]);
});

test('getClaudeAllowedTools siết quyền Bash theo từng method', () => {
  assert.equal(getClaudeAllowedTools('code-svg'), 'Read,Write,Edit');
  assert.equal(getClaudeAllowedTools('image-gen'), 'Read,Write,Edit');
  assert.equal(getClaudeAllowedTools('code-canvas'), 'Read,Write,Edit,Bash(python3 *),Bash(node *)');
  assert.equal(getClaudeAllowedTools('hybrid'), 'Read,Write,Edit,Bash(python3 *),Bash(node *)');
});

test('parseProviderLine xử lý đúng stream JSON của Claude, Codex và Antigravity', () => {
  assert.deepEqual(
    parseProviderLine(
      'claude',
      JSON.stringify({
        type: 'stream_event',
        session_id: 's1',
        event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'Xin chào' } },
      })
    ),
    [
      { kind: 'session', sessionId: 's1' },
      { kind: 'delta', text: 'Xin chào' },
    ]
  );

  assert.deepEqual(
    parseProviderLine(
      'claude',
      JSON.stringify({
        type: 'result',
        is_error: false,
        duration_ms: 1500,
        usage: { input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 25 },
        result: 'Xong',
      })
    ),
    [
      {
        kind: 'usage',
        durationMs: 1500,
        usage: {
          inputTokens: 100,
          cacheReadTokens: 50,
          cacheWriteTokens: 0,
          outputTokens: 25,
          thinkingTokens: 0,
          totalTokens: 175,
        },
      },
      { kind: 'final', text: 'Xong' },
    ]
  );

  assert.deepEqual(
    parseProviderLine('codex', JSON.stringify({ type: 'thread.started', thread_id: 't1' })),
    [{ kind: 'session', sessionId: 't1' }]
  );
  assert.deepEqual(
    parseProviderLine('codex', JSON.stringify({ type: 'turn.completed', usage: { input_tokens: 40, cached_input_tokens: 10, output_tokens: 20 } })),
    [
      {
        kind: 'usage',
        durationMs: null,
        usage: {
          inputTokens: 40,
          cacheReadTokens: 10,
          cacheWriteTokens: 0,
          outputTokens: 20,
          thinkingTokens: 0,
          totalTokens: 70,
        },
      },
    ]
  );
  assert.deepEqual(
    parseProviderLine('codex', JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Xong' } })),
    [{ kind: 'final', text: 'Xong' }]
  );

  assert.deepEqual(
    parseProviderLine(
      'antigravity',
      JSON.stringify({
        event: 'step_update',
        conversation_id: 'c1',
        step_update: { text_delta: 'Đang vẽ', tool_name: 'write_file', tool_input: { path: 'v1.svg' } },
      })
    ),
    [
      { kind: 'session', sessionId: 'c1' },
      { kind: 'delta', text: 'Đang vẽ' },
    ]
  );
});

test('GET /api/providers trả về đủ 3 subscription provider và trạng thái cài đặt', async () => {
  const { status, data } = await api('GET', '/api/providers');
  assert.equal(status, 200);
  assert.deepEqual(
    data.providers.map((p) => [p.id, p.available]),
    [
      ['claude', true],
      ['codex', true],
      ['antigravity', false],
    ]
  );
  assert.equal(data.defaultProvider, 'claude');

  const [claude, codex, agy] = data.providers;
  assert.deepEqual(claude.models.map((m) => m.label), ['Opus 9.2', 'Haiku 9']);
  assert.equal(claude.defaultModel, 'opus');
  assert.equal(claude.models[0].defaultEffort, 'medium');
  assert.deepEqual(claude.models[1].efforts, []);

  assert.equal(codex.defaultModel, 'gpt-9-sol');
  assert.equal(codex.signedIn, false);
  assert.deepEqual(codex.models[0].efforts.map((e) => [e.value, e.label, e.desc]), [
    ['low', 'Light', 'Fast'],
    ['ultra', 'Ultra', 'Most'],
  ]);

  assert.ok(agy.models.some((m) => m.value === 'gemini-helium'));
});

test('API usage: đọc hạn mức gói từ CLI, báo chưa đăng nhập hoặc chưa cài', async () => {
  const claude = await api('GET', '/api/usage?provider=claude');
  assert.equal(claude.status, 200);
  assert.equal(claude.data.signedIn, true);
  assert.equal(claude.data.plan, 'max');
  assert.deepEqual(claude.data.limits, [
    { label: '5 giờ', percent: 12, resetsAt: '2030-01-01T05:00:00.000Z' },
    { label: 'Tuần', percent: 81, resetsAt: '2030-01-03T00:00:00.000Z' },
  ]);

  const codex = await api('GET', '/api/usage?provider=codex');
  assert.equal(codex.data.signedIn, false);
  assert.equal(codex.data.limits, null);

  const agy = await api('GET', '/api/usage?provider=antigravity');
  assert.equal(agy.data.available, false);

  assert.equal((await api('GET', '/api/usage?provider=foo')).status, 400);
});

test('dọn session Claude: xóa file của đúng ID, bỏ qua ID không an toàn', async () => {
  const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-claude-config-'));
  const prevConfig = process.env.CLAUDE_CONFIG_DIR;
  process.env.CLAUDE_CONFIG_DIR = configDir;
  try {
    const project = path.join(configDir, 'projects', '-x-assets');
    fs.mkdirSync(path.join(project, 'sess-aaaa1111'), { recursive: true });
    fs.writeFileSync(path.join(project, 'sess-aaaa1111.jsonl'), '{}');
    fs.writeFileSync(path.join(project, 'sess-keep2222.jsonl'), '{}');
    fs.mkdirSync(path.join(configDir, 'file-history', 'sess-aaaa1111'), { recursive: true });

    await deleteProviderSession({ providerId: 'claude', sessionId: 'sess-aaaa1111' });
    await deleteProviderSession({ providerId: 'claude', sessionId: '../projects' });

    assert.ok(!fs.existsSync(path.join(project, 'sess-aaaa1111.jsonl')));
    assert.ok(!fs.existsSync(path.join(project, 'sess-aaaa1111')));
    assert.ok(!fs.existsSync(path.join(configDir, 'file-history', 'sess-aaaa1111')));
    assert.ok(fs.existsSync(path.join(project, 'sess-keep2222.jsonl')));
    assert.ok(fs.existsSync(path.join(configDir, 'projects')));
  } finally {
    if (prevConfig === undefined) delete process.env.CLAUDE_CONFIG_DIR;
    else process.env.CLAUDE_CONFIG_DIR = prevConfig;
    fs.rmSync(configDir, { recursive: true, force: true });
  }

  assert.deepEqual(
    collectSessions([
      { provider: 'claude', sessionId: 's-1' },
      { provider: 'claude', sessionId: 's-1' },
      { provider: 'codex', sessionId: 't-9' },
      { provider: 'claude', sessionId: null },
    ]),
    [{ providerId: 'claude', sessionId: 's-1' }, { providerId: 'codex', sessionId: 't-9' }]
  );
});

test('parse usage của từng CLI', () => {
  assert.deepEqual(
    parseCodexUsage({ rateLimits: { planType: 'plus', primary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: 1893456000 }, secondary: { usedPercent: 7.6, windowDurationMins: 300, resetsAt: null } } }),
    { plan: 'plus', limits: [
      { label: '5 giờ', percent: 8, resetsAt: null },
      { label: 'Tuần', percent: 40, resetsAt: '2030-01-01T00:00:00.000Z' },
    ] }
  );
  assert.deepEqual(
    parseClaudeUsage({ subscription_type: 'pro', rate_limits: { five_hour: { utilization: 3 }, seven_day: { utilization: 79, resets_at: '2030-01-01T00:00:00Z' } } }).limits,
    [
      { label: '5 giờ', percent: 3, resetsAt: null },
      { label: 'Tuần', percent: 79, resetsAt: '2030-01-01T00:00:00.000Z' },
    ]
  );
  assert.deepEqual(
    parseAgyUsage(JSON.stringify({ quota_info: { buckets: [{ display_name: 'Gemini Pro', remaining_fraction: 0.25, reset_time: '2030-01-01T00:00:00Z' }, { display_name: 'Rỗng', remaining_fraction: '' }] } })).limits,
    [{ label: 'Gemini Pro', percent: 75, resetsAt: '2030-01-01T00:00:00.000Z' }]
  );
  assert.equal(parseAgyUsage(''), null);
  assert.equal(parseCodexUsage({}), null);
});

test('Claude chưa đăng nhập: báo ở cả danh sách provider và usage, đăng nhập xong nhận ra ngay', async () => {
  const marker = path.join(binDir, 'claude-signed-out');
  const claudeSignedIn = async () =>
    (await api('GET', '/api/providers')).data.providers.find((p) => p.id === 'claude').signedIn;

  fs.writeFileSync(marker, '');
  try {
    const usage = await api('GET', '/api/usage?provider=claude&force=1');
    assert.equal(usage.data.signedIn, false);
    assert.equal(usage.data.limits, null);

    // Danh mục model được làm mới sau 60 giây, nên kiểm tra trực tiếp với cache mới
    const { getCatalog } = await import('./model-catalog.mjs');
    const bin = path.join(binDir, process.platform === 'win32' ? 'mock-claude.cmd' : 'mock-claude');
    assert.equal((await getCatalog('claude', bin, dir)).signedIn, false);

    fs.rmSync(marker);
    assert.equal((await getCatalog('claude', bin, dir)).signedIn, true);
    assert.equal(await claudeSignedIn(), true);
  } finally {
    fs.rmSync(marker, { force: true });
  }
});

test('usage cache: không ghi đè dữ liệu cũ sau invalidateUsage và không cache lỗi chưa đăng nhập', async () => {
  const counterFile = path.join(binDir, 'usage-count.txt');
  const slowUsageCli = writeMockCli(
    'slow-claude-usage',
    `
const fs = require('node:fs');
if (process.argv[2] === 'auth') {
  console.log(JSON.stringify({ loggedIn: true }));
  return;
}
const countFile = ${JSON.stringify(counterFile)};
const n = fs.existsSync(countFile) ? Number(fs.readFileSync(countFile, 'utf-8')) + 1 : 1;
fs.writeFileSync(countFile, String(n));
const delay = n === 1 ? 180 : 10;
setTimeout(() => {
  if (n === 1) {
    console.log(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: 'usage', response: { subscription_type: 'pro', rate_limits: { limits: [{ kind: 'session', percent: 10 }] } } } }));
  } else if (n === 2) {
    console.log(JSON.stringify({ type: 'control_response', response: { subtype: 'error', request_id: 'usage', error: 'Please log in' } }));
  } else {
    console.log(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: 'usage', response: { subscription_type: 'pro', rate_limits: { limits: [{ kind: 'session', percent: 55 }] } } } }));
  }
}, delay);
`
  );

  // Lần 1 đang chạy thì bị invalidate → kết quả lần 1 không được ghi đè cache cho lần gọi sau
  const p1 = getUsage('claude', slowUsageCli, dir);
  await new Promise((r) => setTimeout(r, 40));
  invalidateUsage('claude');
  const r1 = await p1;
  assert.equal(r1.limits[0].percent, 10);

  // Lần 2 trả chưa đăng nhập → không bị cache 60s
  const r2 = await getUsage('claude', slowUsageCli, dir);
  assert.equal(r2.signedIn, false);
  assert.equal(r2.limits, null);

  // Lần 3 gọi ngay lập tức vẫn hỏi lại CLI và lấy được 55%
  const r3 = await getUsage('claude', slowUsageCli, dir);
  assert.equal(r3.signedIn, true);
  assert.equal(r3.limits[0].percent, 55);
});

test('danh mục model: chọn đúng mặc định, gộp biến thể effort của agy, trả null khi CLI không có dữ liệu', () => {
  const claude = parseClaudeCatalog(
    { models: [{ value: 'default', resolvedModel: 'claude-b-2' }, { value: 'a', resolvedModel: 'claude-a-1' }, { value: 'b', resolvedModel: 'claude-b-2' }] },
    {}
  );
  assert.equal(claude.defaultModel, 'b');

  const codexModel = (model) => ({ model, supportedReasoningEfforts: [{ reasoningEffort: 'high' }], defaultReasoningEffort: 'high' });
  assert.equal(parseCodexCatalog({ data: [codexModel('x'), codexModel('y')] }, { config: { model: 'y' } }).defaultModel, 'y');

  const agy = parseAgyCatalog('Available models:\ngemini-helium-low\tGemini Helium (Low)\ngemini-helium-xhigh\tGemini Helium (Extra)\ngemini-pro-orchestrator\tOrchestrator\n');
  assert.deepEqual(agy.models.map((m) => m.value), ['', 'gemini-helium', 'gemini-pro-orchestrator']);
  assert.deepEqual(agy.models[1].efforts.map((e) => e.label), ['Low', 'Extra']);
  assert.deepEqual(agy.models[2].efforts, []);

  assert.equal(parseClaudeCatalog(undefined, undefined), null);
  assert.equal(parseCodexCatalog(undefined, undefined), null);
  assert.equal(parseAgyCatalog(''), null);
});

test('luồng đầy đủ: v1 → v2 → v3 → Undo về v1 (thùng rác) → tạo lại v2 (fresh) → Undo xóa hẳn → đổi Codex', async () => {
  const created = await api('POST', '/api/assets', {
    title: 'Khiên vàng',
    category: 'icon',
    method: 'code-svg',
    style: 'flat-minimal',
    size: '256x256',
    prompt: 'Khiên vàng tròn có viền đậm',
    provider: 'claude',
  });
  assert.equal(created.status, 201);
  const id = created.data.id;

  // Lượt 1: tạo v1 với model 'opus' và effort 'high'
  const t1 = await api('POST', `/api/assets/${id}/turns`, {
    prompt: 'Khiên vàng tròn có viền đậm',
    provider: 'claude',
    model: 'opus',
    effort: 'high',
    isInitial: true,
  });
  assert.equal(t1.status, 202);
  const afterT1 = await waitForTurnDone(id);
  const turn1Id = afterT1.conversation.turns[0].id;
  assert.deepEqual(afterT1.asset.versions.map((v) => v.version), ['v1']);
  assert.equal(afterT1.conversation.activeVersion, 'v1');
  assert.equal(afterT1.conversation.turns[0].resolvedModel, 'opus');
  assert.equal(afterT1.conversation.turns[0].effort, 'high');
  // Claude chạy trong thư mục assets nên session được CLI lưu theo thư mục đó
  assert.ok(afterT1.conversation.turns[0].assistantText.includes(`[cwd:${fs.realpathSync(dir)}]`));
  assert.equal(afterT1.conversation.turns[0].usage.totalTokens, 1500);
  const firstArgs = JSON.parse(fs.readFileSync(path.join(binDir, 'last-claude-args.json'), 'utf-8'));
  assert.match(firstArgs[firstArgs.indexOf('--') + 1], /Quy tắc bắt buộc/);
  assert.ok(!firstArgs.includes('--append-system-prompt'));
  assert.match(afterT1.conversation.turns[0].assistantText, /Đã tạo v1 \(fresh\) \[effort:high\]/);

  // Lượt 2: chỉnh sửa liên tiếp → tự resume session lượt 1, tạo v2
  const t2 = await api('POST', `/api/assets/${id}/turns`, {
    prompt: 'Đổi viền dày hơn',
    provider: 'claude',
  });
  assert.equal(t2.status, 202);
  const afterT2 = await waitForTurnDone(id);
  assert.deepEqual(afterT2.asset.versions.map((v) => v.version), ['v1', 'v2']);
  assert.match(afterT2.conversation.turns[1].assistantText, /resumed:claude-sess-v1/);
  // Lượt chỉnh sửa: tin nhắn đúng bằng chữ người dùng gõ (sau "--"), quy tắc đi qua system prompt
  const editArgs = JSON.parse(fs.readFileSync(path.join(binDir, 'last-claude-args.json'), 'utf-8'));
  assert.equal(editArgs[editArgs.indexOf('--') + 1], 'Đổi viền dày hơn');
  assert.match(editArgs[editArgs.indexOf('--append-system-prompt') + 1], /Lưu bản mới lần này thành: [^\s]+\/v2\./);
  for (const dir of editArgs.filter((_, i) => editArgs[i - 1] === '--add-dir')) assert.ok(!path.isAbsolute(dir));

  // Lượt 3: tạo v3
  const t3 = await api('POST', `/api/assets/${id}/turns`, {
    prompt: 'Thêm viền sáng',
    provider: 'claude',
  });
  assert.equal(t3.status, 202);
  const afterT3 = await waitForTurnDone(id);
  assert.deepEqual(afterT3.asset.versions.map((v) => v.version), ['v1', 'v2', 'v3']);

  // Undo về v1 với mode='trash': v2 và v3 chuyển vào assets/.trash/, chỉ còn v1
  // Giả lập file session của lượt bị Undo (kể cả session cũ đã nằm trong removedTurns)
  const claudeProj = path.join(dir, '.claude-config', 'projects', '-tmp');
  fs.mkdirSync(claudeProj, { recursive: true });
  const convPath = path.join(dir, id, 'conversation.json');
  const convRaw = JSON.parse(fs.readFileSync(convPath, 'utf-8'));
  convRaw.turns[1].sessionId = 'claude-removed-turn2';
  fs.writeFileSync(convPath, JSON.stringify(convRaw, null, 2));
  fs.writeFileSync(path.join(claudeProj, 'claude-sess-v1.jsonl'), '{}');
  fs.writeFileSync(path.join(claudeProj, 'claude-removed-turn2.jsonl'), '{}');

  const undoneTrash = await api('POST', `/api/assets/${id}/undo`, {
    targetTurnId: turn1Id,
    mode: 'trash',
  });
  assert.equal(undoneTrash.status, 200);
  // Chờ setTimeout(..., 0) dọn session hoàn tất
  await new Promise((r) => setTimeout(r, 80));
  // v1 được giữ lại nên session của nó còn nguyên; session chỉ thuộc lượt bị Undo thì bị xóa
  assert.ok(fs.existsSync(path.join(claudeProj, 'claude-sess-v1.jsonl')));
  assert.ok(!fs.existsSync(path.join(claudeProj, 'claude-removed-turn2.jsonl')));
  assert.deepEqual(undoneTrash.data.removedVersions, ['v2', 'v3']);
  assert.equal(undoneTrash.data.conversation.activeVersion, 'v1');
  assert.deepEqual(undoneTrash.data.asset.versions.map((v) => v.version), ['v1']);
  assert.ok(fs.existsSync(path.join(dir, id, 'v1.svg')));
  assert.ok(!fs.existsSync(path.join(dir, id, 'v2.svg')));
  assert.ok(!fs.existsSync(path.join(dir, id, 'v3.svg')));
  assert.ok(undoneTrash.data.trashPath);
  const trashEntries = fs.readdirSync(path.join(dir, '.trash'));
  assert.equal(trashEntries.length, 1);
  const trashFolder = path.join(dir, '.trash', trashEntries[0]);
  assert.ok(fs.existsSync(path.join(trashFolder, 'v2.svg')));
  assert.ok(fs.existsSync(path.join(trashFolder, 'v3.svg')));
  assert.ok(fs.existsSync(path.join(trashFolder, 'undo-meta.json')));

  // Tạo tiếp sau Undo: mở session mới (fresh), tạo lại v2 sạch
  const tNew2 = await api('POST', `/api/assets/${id}/turns`, {
    prompt: 'Thêm biểu tượng ngôi sao ở giữa',
    provider: 'claude',
  });
  assert.equal(tNew2.status, 202);
  const afterNew2 = await waitForTurnDone(id);
  assert.deepEqual(afterNew2.asset.versions.map((v) => v.version), ['v1', 'v2']);
  assert.match(afterNew2.conversation.turns[1].assistantText, /Đã tạo v2 \(fresh\)/);

  // Undo 1 bước với mode='delete': xóa hẳn v2, không thêm thư mục mới vào .trash
  const undoneDelete = await api('POST', `/api/assets/${id}/undo`, { mode: 'delete' });
  assert.equal(undoneDelete.status, 200);
  assert.deepEqual(undoneDelete.data.removedVersions, ['v2']);
  assert.equal(undoneDelete.data.trashPath, null);
  assert.deepEqual(undoneDelete.data.asset.versions.map((v) => v.version), ['v1']);

  // Không cho phép Undo tin nhắn đầu tiên (isInitial)
  const undoInitial = await api('POST', `/api/assets/${id}/undo`, { mode: 'delete' });
  assert.equal(undoInitial.status, 400);
  const undoNull = await api('POST', `/api/assets/${id}/undo`, { targetTurnId: null, mode: 'delete' });
  assert.equal(undoNull.status, 400);
  assert.ok(!fs.existsSync(path.join(dir, id, 'v2.svg')));
  assert.equal(fs.readdirSync(path.join(dir, '.trash')).length, 1);

  // Đổi sang Codex tạo v2 mới
  const tCodex = await api('POST', `/api/assets/${id}/turns`, {
    prompt: 'Đổi màu nền sang xanh ngọc',
    provider: 'codex',
  });
  assert.equal(tCodex.status, 202);
  const afterCodex = await waitForTurnDone(id);
  assert.deepEqual(afterCodex.asset.versions.map((v) => v.version), ['v1', 'v2']);
  assert.equal(afterCodex.conversation.turns[1].assistantText, 'Codex đã xuất v2');
  const codexArgs = JSON.parse(fs.readFileSync(path.join(binDir, 'last-codex-args.json'), 'utf-8'));
  assert.equal(codexArgs[codexArgs.length - 1], 'Đổi màu nền sang xanh ngọc');
  assert.ok(codexArgs.some((a) => a.startsWith('developer_instructions=') && a.includes(`thành: ${id}/v2.`)));
});

test('Undo lượt của provider khác không đụng tới session Claude của lượt được giữ lại', async () => {
  const created = await api('POST', '/api/assets', { title: 'Khiên giữ', prompt: 'Khiên gỗ', provider: 'claude' });
  const id = created.data.id;
  await api('POST', `/api/assets/${id}/turns`, { prompt: 'Khiên gỗ', provider: 'claude', isInitial: true });
  await waitForTurnDone(id);
  const claudeProj = path.join(dir, '.claude-config', 'projects', '-tmp');
  fs.mkdirSync(claudeProj, { recursive: true });
  const sessionFile = path.join(claudeProj, 'claude-sess-v1.jsonl');
  fs.writeFileSync(sessionFile, '{}');

  await api('POST', `/api/assets/${id}/turns`, { prompt: 'Đổi màu', provider: 'codex' });
  await waitForTurnDone(id);
  await api('POST', `/api/assets/${id}/undo`, { mode: 'delete' });
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(fs.existsSync(sessionFile));

  await api('POST', `/api/assets/${id}/turns`, { prompt: 'Thêm viền', provider: 'claude' });
  const after = await waitForTurnDone(id);
  assert.match(after.conversation.turns[1].assistantText, /resumed:claude-sess-v1/);

  // Xóa asset thì session đi theo
  await api('DELETE', `/api/assets/${id}`);
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(!fs.existsSync(sessionFile));
});

test('session Claude không còn trên máy: tự chạy lại bằng session mới trong cùng lượt', async () => {
  const created = await api('POST', '/api/assets', { title: 'Khiên cũ', prompt: 'Khiên gỗ', provider: 'claude' });
  const id = created.data.id;
  await api('POST', `/api/assets/${id}/turns`, { prompt: 'Khiên gỗ', provider: 'claude', isInitial: true });
  const first = await waitForTurnDone(id);
  assert.equal(first.conversation.turns[0].sessionId, 'claude-sess-v1');

  const marker = path.join(binDir, 'sessions-expired');
  fs.writeFileSync(marker, '');
  try {
    await api('POST', `/api/assets/${id}/turns`, { prompt: 'Thêm viền', provider: 'claude' });
    const { conversation } = await waitForTurnDone(id);
    assert.equal(conversation.turns.length, 2);
    const turn = conversation.turns[1];
    assert.equal(turn.status, 'done');
    assert.equal(turn.error, null);
    assert.equal(turn.producedVersion, 'v2');
    assert.match(turn.assistantText, /\(fresh\)/);
    assert.doesNotMatch(turn.assistantText, /stale-partial/);
    assert.equal(turn.sessionId, 'claude-sess-v2');
  } finally {
    fs.rmSync(marker);
  }

  // Lượt sau resume bình thường bằng session mới
  await api('POST', `/api/assets/${id}/turns`, { prompt: 'Đổi màu', provider: 'claude' });
  const third = await waitForTurnDone(id);
  assert.match(third.conversation.turns[2].assistantText, /resumed:claude-sess-v2/);
});

test('SSE stream gửi sự kiện thời gian thực và hỗ trợ dừng tiến trình AI', async () => {
  const created = await api('POST', '/api/assets', {
    title: 'Kiếm bạc',
    prompt: 'Kiếm bạc cổ điển',
    provider: 'claude',
  });
  const id = created.data.id;

  // Mở kết nối SSE
  const controller = new AbortController();
  const sseRes = await fetch(`${base}/api/assets/${id}/stream`, { signal: controller.signal });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);

  const reader = sseRes.body.getReader();
  const firstChunk = await reader.read();
  const text = new TextDecoder().decode(firstChunk.value);
  assert.match(text, /event: connected/);

  // Chạy lượt giả lập treo lâu rồi bấm Dừng
  const started = await api('POST', `/api/assets/${id}/turns`, {
    prompt: '__SLEEP__',
    provider: 'claude',
  });
  assert.equal(started.status, 202);

  // Chặn chạy song song 2 lượt trên cùng asset
  const conflict = await api('POST', `/api/assets/${id}/turns`, {
    prompt: 'lượt trùng',
    provider: 'claude',
  });
  assert.equal(conflict.status, 409);

  const stopped = await api('POST', `/api/assets/${id}/turns/stop`, {});
  assert.equal(stopped.status, 200);

  const afterStop = await waitForTurnDone(id);
  assert.equal(afterStop.conversation.turns[0].status, 'aborted');

  controller.abort();

  // Xóa asset khi lượt đầu còn đang chạy: session chưa kịp ghi vào file vẫn được dọn
  const other = await api('POST', '/api/assets', { title: 'Kiếm đang chạy', prompt: 'Kiếm', provider: 'claude' });
  await api('POST', `/api/assets/${other.data.id}/turns`, { prompt: '__SLEEP__', provider: 'claude' });
  const proj = path.join(dir, '.claude-config', 'projects', '-tmp');
  fs.mkdirSync(proj, { recursive: true });
  const sessionFile = path.join(proj, 'sess-sleep.jsonl');
  fs.writeFileSync(sessionFile, '{}');
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline) {
    const { data } = await api('GET', `/api/assets/${other.data.id}/conversation`);
    if (data.conversation.turns[0].sessionId) break;
    await new Promise((r) => setTimeout(r, 30));
  }
  await api('DELETE', `/api/assets/${other.data.id}`);
  await new Promise((r) => setTimeout(r, 2200));
  assert.ok(!fs.existsSync(sessionFile));
});
