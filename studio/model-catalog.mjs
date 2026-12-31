// Danh mục model & effort lấy trực tiếp từ CLI (cùng nguồn với extension của Claude, Codex, Antigravity).
// Danh sách tĩnh trong file này chỉ dùng khi CLI chưa cài, chưa đăng nhập hoặc không trả lời.
import { spawn } from 'node:child_process';

const PROBE_TIMEOUT_MS = 15000;
const REFRESH_AFTER_MS = 60000;

// Nhãn và mô tả giữ đúng nguyên văn từng CLI/extension
const CLAUDE_EFFORTS = {
  low: ['Low', 'Quick, straightforward implementation with minimal overhead'],
  medium: ['Medium', 'Balanced approach with standard implementation and testing'],
  high: ['High', 'Comprehensive implementation with extensive testing and documentation'],
  xhigh: ['Extra high', 'Deeper reasoning than high, just below maximum'],
  max: ['Max', 'Maximum capability with deepest reasoning'],
};

const CODEX_EFFORTS = {
  none: ['None', ''],
  minimal: ['Minimal', ''],
  low: ['Light', 'Fast responses with lighter reasoning'],
  medium: ['Medium', 'Balances speed and reasoning depth for everyday tasks'],
  high: ['High', 'Greater reasoning depth for complex problems'],
  xhigh: ['Extra High', 'Extra high reasoning depth for complex problems'],
  max: ['Max', 'Maximum reasoning depth for the hardest problems'],
  ultra: ['Ultra', 'Maximum reasoning with automatic task delegation'],
  persistent: ['Persistent', 'Keep working on long-running tasks'],
};

const AGY_EFFORTS = {
  low: ['Low', 'Faster responses and lighter reasoning'],
  medium: ['Medium', 'Balanced speed and reasoning quality for everyday tasks'],
  high: ['High', 'Deeper reasoning for complex work'],
  xhigh: ['Extra', 'Extra-high reasoning'],
  max: ['Max', 'The highest reasoning budget'],
};

function effortOptions(table, levels) {
  return levels.map((value) => {
    const [label, desc] = table[value] || [value, ''];
    return { value, label, desc };
  });
}

const AUTO_EFFORT = { value: '', label: 'Auto', desc: 'Theo cấu hình của CLI' };

const claudeAllEfforts = () => effortOptions(CLAUDE_EFFORTS, ['low', 'medium', 'high', 'xhigh', 'max']);
const agyEfforts = (...levels) => effortOptions(AGY_EFFORTS, levels);

function agyModel(value, label, desc, levels, defaultEffort = '') {
  return { value, label, desc, efforts: agyEfforts(...levels), defaultEffort };
}

const AGY_DEFAULT_MODEL = agyModel(
  '',
  'Default',
  'Gemini Neon (gói Pro/Ultra) · Gemini Helium (gói Free/Plus)',
  ['low', 'medium', 'high', 'xhigh'],
  'high'
);

// Theo https://antigravity.google/docs/models
const AGY_MODELS = [
  agyModel('gemini-4-neon', 'Gemini Neon', 'Flagship Gemini reasoning model · Pro, Ultra', ['low', 'medium', 'high', 'xhigh'], 'high'),
  agyModel('gemini-4-carbon', 'Gemini Carbon', 'Frontier Gemini model · Pro, Ultra', ['low', 'medium', 'high'], 'medium'),
  agyModel('gemini-helium', 'Gemini Helium', 'Fast, high-efficiency model · All plans', ['low', 'medium', 'high', 'xhigh'], 'high'),
  agyModel('gemini-4-hydrogen', 'Gemini Hydrogen', 'Fast, everyday tasks · All plans', ['low', 'medium', 'high', 'xhigh'], 'medium'),
  agyModel('gemini-pro-orchestrator', 'Orchestrator', 'Planner + executor (Neon + Helium) · Pro, Ultra', []),
  agyModel('claude-sonnet-5-5', 'Claude Sonnet 5.5 (thinking)', 'Partner model · Pro, Ultra', ['low', 'medium', 'high', 'max'], 'medium'),
  agyModel('claude-opus-5-5', 'Claude Opus 5.5 (thinking)', 'Partner model · Pro, Ultra', ['low', 'medium', 'high', 'max'], 'medium'),
];

function fallbackCatalog(providerId) {
  if (providerId === 'claude') {
    const efforts = [AUTO_EFFORT, ...claudeAllEfforts()];
    const model = (value, label, desc) => ({ value, label, desc, efforts, defaultEffort: '' });
    return {
      models: [
        model('', 'Default', 'Theo cấu hình của Claude Code'),
        model('opus', 'Opus (mới nhất)', 'For complex work and everyday tasks'),
        model('sonnet', 'Sonnet (mới nhất)', 'Most efficient for simpler tasks'),
        model('fable', 'Fable (mới nhất)', 'For your toughest challenges'),
        model('haiku', 'Haiku (mới nhất)', 'Fastest for quick answers'),
      ],
      defaultModel: '',
    };
  }
  if (providerId === 'codex') {
    const efforts = [AUTO_EFFORT, ...effortOptions(CODEX_EFFORTS, ['low', 'medium', 'high', 'xhigh'])];
    return {
      models: [{ value: '', label: 'Default', desc: 'Theo cấu hình của Codex CLI', efforts, defaultEffort: '' }],
      defaultModel: '',
    };
  }
  return { models: [AGY_DEFAULT_MODEL, ...AGY_MODELS], defaultModel: '' };
}

export function parseClaudeCatalog(init, settings) {
  const raw = Array.isArray(init?.models) ? init.models : [];
  const applied = settings?.applied || {};
  const effective = settings?.effective || {};
  // Bỏ dòng "default": model mặc định thực tế được gắn nhãn ngay trên dòng của nó.
  const listed = raw.filter((m) => m?.value && m.value !== 'default');
  if (!listed.length) return null;

  const models = listed.map((m) => {
    const levels = m.supportsEffort ? m.supportedEffortLevels || ['low', 'medium', 'high'] : [];
    const saved = effective.modelSettings?.[m.resolvedModel]?.effortLevel || applied.effort || '';
    const canAuto = levels.length && !levels.includes(saved);
    return {
      value: m.value,
      resolvedModel: m.resolvedModel || m.value,
      label: m.displayName || m.value,
      desc: m.description || '',
      more: Boolean(m.overflow),
      efforts: [...(canAuto ? [AUTO_EFFORT] : []), ...effortOptions(CLAUDE_EFFORTS, levels)],
      defaultEffort: levels.includes(saved) ? saved : '',
    };
  });

  const fromDefaultRow = raw.find((m) => m?.value === 'default')?.resolvedModel;
  const current =
    models.find((m) => m.value === effective.model) ||
    models.find((m) => m.resolvedModel === applied.model) ||
    models.find((m) => m.resolvedModel === fromDefaultRow) ||
    models[0];
  return { models, defaultModel: current.value };
}

export function parseCodexCatalog(list, config) {
  const raw = (Array.isArray(list?.data) ? list.data : []).filter((m) => m?.model && !m.hidden);
  if (!raw.length) return null;

  const configured = config?.config || {};
  const models = raw.map((m) => {
    const efforts = (m.supportedReasoningEfforts || []).map((e) => ({
      value: e.reasoningEffort,
      label: CODEX_EFFORTS[e.reasoningEffort]?.[0] || e.reasoningEffort,
      desc: e.description || '',
    }));
    const preferred = configured.model_reasoning_effort;
    return {
      value: m.model,
      resolvedModel: m.model,
      label: m.displayName || m.model,
      desc: m.description || '',
      efforts,
      defaultEffort: efforts.some((e) => e.value === preferred) ? preferred : m.defaultReasoningEffort || '',
    };
  });

  const current =
    models.find((m) => m.value === configured.model) ||
    models.find((m) => m.value === raw.find((r) => r.isDefault)?.model) ||
    models[0];
  return { models, defaultModel: current.value };
}

// `agy models` liệt kê từng biến thể model + effort (vd. gemini-helium-high); gộp lại theo model.
export function parseAgyCatalog(stdout) {
  const order = ['low', 'medium', 'high', 'xhigh', 'max'];
  const groups = new Map();
  for (const line of String(stdout || '').split('\n')) {
    const cells = line.replace(/^[\s*•>-]+/, '').split(/\t+|\s{2,}/).map((c) => c.trim()).filter(Boolean);
    if (!cells.length || /:$|\.\.\.$/.test(cells[0])) continue;
    const id = cells.find((c) => /^[a-z0-9][a-z0-9._]*(-[a-z0-9._]+)+$/.test(c));
    const name = cells.find((c) => c !== id && /[A-Z]/.test(c)) || '';
    if (!id && !name) continue;

    const suffix = id?.match(/-(low|medium|high|xhigh|max)$/)?.[1];
    const nameLevel = name.match(/\((low|medium|high|extra|max)\)$/i)?.[1]?.toLowerCase();
    const level = suffix || (nameLevel === 'extra' ? 'xhigh' : nameLevel);
    const label = name.replace(/\s*\((low|medium|high|extra|max)\)$/i, '');
    const value = id ? (suffix ? id.slice(0, -suffix.length - 1) : id) : label;

    const group = groups.get(value) || { label: label || value, levels: new Set() };
    if (level) group.levels.add(level);
    groups.set(value, group);
  }
  if (!groups.size) return null;

  const models = [...groups].map(([value, { label, levels }]) => {
    const known = AGY_MODELS.find((m) => m.value === value);
    const sorted = order.filter((l) => levels.has(l));
    const fallbackLevel = levels.has('medium') ? 'medium' : sorted[0] || '';
    return {
      value,
      resolvedModel: value,
      label: known?.label || label,
      desc: known?.desc || '',
      efforts: agyEfforts(...sorted),
      defaultEffort: known && levels.has(known.defaultEffort) ? known.defaultEffort : fallbackLevel,
    };
  });
  return { models: [AGY_DEFAULT_MODEL, ...models], defaultModel: '' };
}

// Chạy CLI, gửi `input`, gọi onLine cho từng dòng stdout; kết thúc khi onLine trả true, CLI thoát hoặc hết giờ.
export function runProbe(binPath, args, { cwd, input = [], onLine = () => false }) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let pending = '';
    let settled = false;
    const child = spawn(binPath, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: process.platform === 'win32' && /\.(cmd|bat)$/i.test(binPath),
      windowsHide: true,
    });
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (pending.trim()) {
        onLine(pending);
        pending = '';
      }
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }, 1500).unref();
      resolve({ stdout, stderr });
    };
    const timer = setTimeout(finish, PROBE_TIMEOUT_MS);

    child.stdout.setEncoding('utf-8');
    child.stderr.setEncoding('utf-8');
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
      pending += chunk;
      const lines = pending.split('\n');
      pending = lines.pop();
      for (const line of lines) {
        if (!settled && onLine(line)) finish();
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.once('error', finish);
    child.once('close', finish);
    child.stdin.on('error', () => {});
    for (const message of input) child.stdin.write(`${JSON.stringify(message)}\n`);
    if (!input.length) child.stdin.end();
  });
}

export function parseJson(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

// Stream-json của Claude vẫn trả lời bình thường khi chưa đăng nhập, nên phải hỏi riêng `auth status`.
// Trả true/false, hoặc null khi CLI không trả lời được.
export async function probeClaudeSignedIn(binPath, cwd) {
  const { stdout } = await runProbe(binPath, ['auth', 'status', '--json'], { cwd });
  const loggedIn = parseJson(stdout.trim())?.loggedIn;
  return typeof loggedIn === 'boolean' ? loggedIn : null;
}

async function probeClaude(binPath, cwd) {
  const replies = {};
  const auth = probeClaudeSignedIn(binPath, cwd);
  await runProbe(
    binPath,
    ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence'],
    {
      cwd,
      input: [
        { type: 'control_request', request_id: 'init', request: { subtype: 'initialize' } },
        { type: 'control_request', request_id: 'settings', request: { subtype: 'get_settings' } },
      ],
      onLine(line) {
        const msg = parseJson(line);
        if (msg?.type === 'control_response') {
          replies[msg.response?.request_id] = msg.response?.response || {};
        }
        return Boolean(replies.init && replies.settings);
      },
    }
  );
  return { catalog: parseClaudeCatalog(replies.init, replies.settings), signedIn: await auth };
}

async function probeCodex(binPath, cwd) {
  const replies = {};
  await runProbe(binPath, ['app-server'], {
    cwd,
    input: [
      { id: 1, method: 'initialize', params: { clientInfo: { name: 'asset-studio', version: '1.0.0' } } },
      { method: 'initialized' },
      { id: 2, method: 'model/list', params: {} },
      { id: 3, method: 'config/read', params: {} },
      { id: 4, method: 'account/read', params: {} },
    ],
    onLine(line) {
      const msg = parseJson(line);
      if (msg?.id) replies[msg.id] = msg.result || {};
      return Boolean(replies[2] && replies[3] && replies[4]);
    },
  });
  const account = replies[4];
  const signedIn = account && 'account' in account ? Boolean(account.account) || account.requiresOpenaiAuth === false : null;
  return { catalog: parseCodexCatalog(replies[2], replies[3]), signedIn };
}

async function probeAgy(binPath, cwd) {
  const { stdout, stderr } = await runProbe(binPath, ['models'], { cwd });
  if (/sign in/i.test(stderr)) return { catalog: null, signedIn: false };
  const catalog = parseAgyCatalog(stdout);
  return { catalog, signedIn: catalog ? true : null };
}

const PROBES = { claude: probeClaude, codex: probeCodex, antigravity: probeAgy };
const cache = new Map();

// Trả bản đã lưu ngay nếu có, đồng thời làm mới ngầm khi bản đó đã cũ.
export async function getCatalog(providerId, binPath, cwd) {
  if (!binPath) return { ...fallbackCatalog(providerId), signedIn: null, live: false };

  const key = `${providerId}:${binPath}`;
  const entry = cache.get(key) || { value: null, at: 0, pending: null };
  cache.set(key, entry);
  // Chưa đăng nhập thì hỏi lại mỗi lần, để đăng nhập xong tải lại trang là thấy ngay
  const signedOut = entry.value?.signedIn === false;
  if (!entry.pending && (signedOut || Date.now() - entry.at > REFRESH_AFTER_MS)) {
    entry.pending = PROBES[providerId](binPath, cwd)
      .catch(() => ({ catalog: null, signedIn: null }))
      .then(({ catalog, signedIn }) => {
        // CLI lỗi tạm thời thì giữ danh sách thật đã lấy được trước đó
        if (catalog || signedIn === false || !entry.value?.live) {
          entry.value = { ...(catalog || fallbackCatalog(providerId)), signedIn, live: Boolean(catalog) };
        }
        entry.at = Date.now();
        entry.pending = null;
      });
  }
  if (!entry.value || signedOut) await entry.pending;
  return entry.value;
}
