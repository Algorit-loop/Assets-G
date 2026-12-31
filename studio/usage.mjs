import { parseJson, probeClaudeSignedIn, runProbe } from './model-catalog.mjs';

const CACHE_MS = 60000;

function toPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.min(100, Math.max(0, Math.round(n)));
}

function toIsoTime(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'object' && value.seconds != null) return toIsoTime(Number(value.seconds));
  // Số nhỏ là giây Unix, số lớn là mili giây
  const date = typeof value === 'number' ? new Date(value < 1e12 ? value * 1000 : value) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function windowLabel(minutes) {
  const m = Number(minutes);
  if (!Number.isFinite(m) || m <= 0) return 'Hạn mức';
  if (Math.abs(m - 300) <= 1) return '5 giờ';
  if (Math.abs(m - 10080) <= 1) return 'Tuần';
  if (Math.abs(m - 43200) <= 60) return 'Tháng';
  if (m % 1440 === 0) return `${m / 1440} ngày`;
  if (m % 60 === 0) return `${m / 60} giờ`;
  return `${m} phút`;
}

function claudeLabel(kind) {
  if (kind === 'session') return '5 giờ';
  if (kind === 'weekly_all') return 'Tuần';
  if (typeof kind === 'string' && kind.startsWith('weekly_')) {
    const scope = kind.slice('weekly_'.length).replace(/_/g, ' ');
    return `Tuần · ${scope.charAt(0).toUpperCase()}${scope.slice(1)}`;
  }
  return String(kind || 'Hạn mức');
}

// Phản hồi control_request "get_usage" của Claude Code
export function parseClaudeUsage(resp) {
  if (!resp || typeof resp !== 'object') return null;
  const rateLimits = resp.rate_limits || {};
  let limits = [];
  if (Array.isArray(rateLimits.limits)) {
    limits = rateLimits.limits.map((l) => ({
      label: claudeLabel(l.kind),
      percent: toPercent(l.percent_precise ?? l.percent),
      resetsAt: toIsoTime(l.resets_at),
    }));
  } else {
    for (const [key, label] of [['five_hour', '5 giờ'], ['seven_day', 'Tuần']]) {
      const bucket = rateLimits[key];
      if (bucket) limits.push({ label, percent: toPercent(bucket.utilization_precise ?? bucket.utilization), resetsAt: toIsoTime(bucket.resets_at) });
    }
  }
  return { plan: resp.subscription_type || null, limits: limits.filter((l) => l.percent != null) };
}

// Kết quả account/rateLimits/read của Codex app-server
export function parseCodexUsage(result) {
  const snapshot = result?.rateLimits;
  if (!snapshot || typeof snapshot !== 'object') return null;
  const limits = [snapshot.primary, snapshot.secondary]
    .filter((b) => b && b.usedPercent != null)
    .sort((a, b) => (a.windowDurationMins ?? 0) - (b.windowDurationMins ?? 0))
    .map((b) => ({ label: windowLabel(b.windowDurationMins), percent: toPercent(b.usedPercent), resetsAt: toIsoTime(b.resetsAt) }));
  return { plan: snapshot.planType || null, limits };
}

// Output `agy usage --json`: lấy mọi bucket có phần còn lại hoặc phần trăm đã dùng
export function parseAgyUsage(stdout) {
  const text = String(stdout || '').trim();
  if (!text) return null;
  const data = parseJson(text) ?? parseJson(text.split('\n').filter(Boolean).pop() || '');
  if (!data || typeof data !== 'object') return null;

  const limits = [];
  let plan = null;
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    plan ||= node.tier_name || node.tierName || node.plan || null;
    const remaining = node.remaining_fraction ?? node.remainingFraction;
    const used = node.used_percentage ?? node.usedPercentage;
    const hasUsed = used != null && used !== '';
    const hasRemaining = remaining != null && remaining !== '';
    if (hasRemaining || hasUsed) {
      limits.push({
        label: node.display_name || node.displayName || node.description || node.bucket_id || node.bucketId || 'Hạn mức',
        percent: toPercent(hasUsed ? used : (1 - Number(remaining)) * 100),
        resetsAt: toIsoTime(node.reset_time ?? node.resetTime),
      });
    }
    Object.values(node).forEach(visit);
  };
  visit(data);
  return { plan: typeof plan === 'string' ? plan : null, limits: limits.filter((l) => l.percent != null) };
}

async function probeClaudeUsage(binPath, cwd) {
  let reply = null;
  const auth = probeClaudeSignedIn(binPath, cwd);
  await runProbe(
    binPath,
    ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--no-session-persistence'],
    {
      cwd,
      input: [
        { type: 'control_request', request_id: 'init', request: { subtype: 'initialize' } },
        { type: 'control_request', request_id: 'usage', request: { subtype: 'get_usage' } },
      ],
      onLine(line) {
        const msg = parseJson(line);
        if (msg?.type === 'control_response' && msg.response?.request_id === 'usage') reply = msg.response;
        return Boolean(reply);
      },
    }
  );
  // Chưa đăng nhập thì get_usage vẫn trả success nhưng không có hạn mức
  if ((await auth) === false) return { signedIn: false, usage: null };
  if (!reply) return { signedIn: null, usage: null };
  if (reply.subtype !== 'success') {
    return { signedIn: /log ?in|auth/i.test(String(reply.error || '')) ? false : null, usage: null };
  }
  return { signedIn: true, usage: parseClaudeUsage(reply.response) };
}

async function probeCodexUsage(binPath, cwd) {
  let reply = null;
  await runProbe(binPath, ['app-server'], {
    cwd,
    input: [
      { id: 1, method: 'initialize', params: { clientInfo: { name: 'asset-studio', version: '1.0.0' } } },
      { method: 'initialized' },
      { id: 5, method: 'account/rateLimits/read' },
    ],
    onLine(line) {
      const msg = parseJson(line);
      if (msg?.id === 5) reply = msg;
      return Boolean(reply);
    },
  });
  if (!reply) return { signedIn: null, usage: null };
  if (reply.error) {
    return { signedIn: /auth|sign ?in|log ?in/i.test(String(reply.error.message || '')) ? false : null, usage: null };
  }
  return { signedIn: true, usage: parseCodexUsage(reply.result) };
}

async function probeAgyUsage(binPath, cwd) {
  const { stdout, stderr } = await runProbe(binPath, ['usage', '--json'], { cwd });
  if (/sign in/i.test(`${stderr}\n${stdout}`) && !parseJson(stdout.trim())) return { signedIn: false, usage: null };
  const usage = parseAgyUsage(stdout);
  return { signedIn: usage ? true : null, usage };
}

const PROBES = { claude: probeClaudeUsage, codex: probeCodexUsage, antigravity: probeAgyUsage };
const cache = new Map();
const generations = new Map();

function getGeneration(providerId) {
  return generations.get(providerId) || 0;
}

// Xóa bản lưu và tăng generation để probe cũ đang chạy dở không ghi đè dữ liệu mới
export function invalidateUsage(providerId) {
  generations.set(providerId, getGeneration(providerId) + 1);
  for (const key of cache.keys()) {
    if (key.startsWith(`${providerId}:`)) cache.delete(key);
  }
}

// { signedIn, plan, limits: [{ label, percent, resetsAt }] | null, fetchedAt }
export async function getUsage(providerId, binPath, cwd, { force = false } = {}) {
  if (!binPath || !PROBES[providerId]) return { signedIn: null, plan: null, limits: null, fetchedAt: null };

  const key = `${providerId}:${binPath}`;
  if (force) invalidateUsage(providerId);

  const entry = cache.get(key);
  if (entry?.pending) return entry.pending;
  // Chỉ dùng cache khi lần trước đọc được hạn mức hợp lệ; chưa đăng nhập hoặc lỗi tạm thời thì hỏi lại ngay
  if (entry?.value && entry.value.signedIn === true && entry.value.limits && Date.now() - entry.at < CACHE_MS) {
    return entry.value;
  }

  const gen = getGeneration(providerId);
  const pending = PROBES[providerId](binPath, cwd)
    .catch(() => ({ signedIn: null, usage: null }))
    .then(({ signedIn, usage }) => {
      const value = {
        signedIn,
        plan: usage?.plan || null,
        limits: usage ? usage.limits : null,
        fetchedAt: new Date().toISOString(),
      };
      if (getGeneration(providerId) === gen) {
        if (signedIn === true && usage) {
          cache.set(key, { value, at: Date.now(), pending: null });
        } else {
          cache.delete(key);
        }
      }
      return value;
    });
  cache.set(key, { value: entry?.value || null, at: entry?.at || 0, pending });
  return pending;
}
