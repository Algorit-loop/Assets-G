import { state, els, escapeHtml, formatResetTime, readErrorMessage } from './state.js';

const usageLoadSeq = new Map();

export async function loadUsage(providerId, { force = false } = {}) {
  if (!providerId) return;
  const seq = (usageLoadSeq.get(providerId) || 0) + 1;
  usageLoadSeq.set(providerId, seq);

  if (force || state.usage[providerId]?.error) {
    state.usage[providerId] = { loading: true };
    if (state.usageTab === providerId) renderUsagePanel();
  }

  try {
    const query = force ? `&force=1` : '';
    const res = await fetch(`/api/usage?provider=${encodeURIComponent(providerId)}${query}`, { cache: 'no-store' });
    if (usageLoadSeq.get(providerId) !== seq) return;
    if (!res.ok) {
      const msg = await readErrorMessage(res, 'Không đọc được dữ liệu hạn mức từ server.');
      state.usage[providerId] = { error: msg };
    } else {
      state.usage[providerId] = await res.json();
    }
  } catch {
    if (usageLoadSeq.get(providerId) !== seq) return;
    state.usage[providerId] = { error: 'Không kết nối được tới server.' };
  }
  if (state.usageTab === providerId) renderUsagePanel();
}

export function openUsageModal() {
  const ids = state.providers.map((p) => p.id);
  const preferred = state.activeId ? state.wsProvider : state.defaultProvider;
  state.usageTab = ids.includes(preferred) ? preferred : ids[0] || 'claude';
  els.usageModal.classList.remove('hidden');
  renderUsageTabs();
  renderUsagePanel();
  loadUsage(state.usageTab);
}

export function closeUsageModal() {
  els.usageModal.classList.add('hidden');
}

export function syncUsageModalOnProvidersLoaded() {
  if (els.usageModal.classList.contains('hidden')) return;
  const ids = state.providers.map((p) => p.id);
  if (!ids.includes(state.usageTab)) {
    const preferred = state.activeId ? state.wsProvider : state.defaultProvider;
    state.usageTab = ids.includes(preferred) ? preferred : ids[0] || 'claude';
  }
  renderUsageTabs();
  renderUsagePanel();
  if (state.usageTab && !state.usage[state.usageTab]) {
    loadUsage(state.usageTab);
  }
}

export function renderUsageTabs() {
  if (!state.providers.length) {
    els.usageTabs.innerHTML = `<span class="usage-empty">Đang nhận diện CLI...</span>`;
    return;
  }
  els.usageTabs.innerHTML = state.providers
    .map(
      (p) =>
        `<button type="button" class="tab-btn ${p.id === state.usageTab ? 'active' : ''}" data-usage-tab="${escapeHtml(p.id)}">${escapeHtml(p.label)}</button>`
    )
    .join('');
  els.usageTabs.querySelectorAll('[data-usage-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.usageTab = btn.dataset.usageTab;
      renderUsageTabs();
      renderUsagePanel();
      loadUsage(state.usageTab);
    });
  });
}

export function renderUsagePanel() {
  const providerId = state.usageTab;
  const usage = state.usage[providerId];

  if (!usage || usage.loading) {
    els.usagePanel.innerHTML = `<p class="usage-empty">Đang tải...</p>`;
    return;
  }

  let message = '';
  let canRetry = false;
  if (usage.error) {
    message = usage.error;
    canRetry = true;
  } else if (!usage.available) {
    message = 'Chưa cài CLI trên máy.';
  } else if (usage.signedIn === false) {
    message = 'Chưa đăng nhập.';
    canRetry = true;
  } else if (!usage.limits?.length) {
    message = 'CLI không trả dữ liệu hạn mức.';
    canRetry = true;
  }

  if (message) {
    els.usagePanel.innerHTML = `
      <div class="usage-empty-wrap">
        <p class="usage-empty">${escapeHtml(message)}</p>
        ${canRetry ? `<button type="button" class="btn btn-ghost btn-xs" id="usageRetryBtn">Thử lại</button>` : ''}
      </div>`;
    document.getElementById('usageRetryBtn')?.addEventListener('click', () => {
      loadUsage(providerId, { force: true });
    });
    return;
  }

  const bars = usage.limits
    .map((l) => {
      const level = l.percent >= 90 ? 'is-critical' : l.percent >= 75 ? 'is-warn' : '';
      const reset = formatResetTime(l.resetsAt);
      return `
        <div class="usage-row">
          <div class="usage-row-head">
            <strong>${escapeHtml(l.label)}</strong>
            <span class="usage-percent ${level}">${l.percent}%</span>
          </div>
          <div class="usage-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${l.percent}" aria-label="${escapeHtml(l.label)}">
            <div class="usage-bar-fill ${level}" style="width: ${l.percent}%"></div>
          </div>
          ${reset ? `<span class="usage-reset">Reset lúc ${escapeHtml(reset)}</span>` : ''}
        </div>`;
    })
    .join('');

  const plan = usage.plan ? `<p class="usage-plan">Gói <strong>${escapeHtml(usage.plan)}</strong></p>` : '<span></span>';
  const header = `
    <div class="usage-panel-head">
      ${plan}
      <button type="button" class="btn btn-ghost btn-xs" id="usageRefreshBtn">Làm mới</button>
    </div>`;

  els.usagePanel.innerHTML = header + bars;
  document.getElementById('usageRefreshBtn')?.addEventListener('click', () => {
    loadUsage(providerId, { force: true });
  });
}

export function initUsageModal() {
  document.querySelectorAll('[data-usage-open]').forEach((btn) => btn.addEventListener('click', openUsageModal));
  els.closeUsageBtn.addEventListener('click', closeUsageModal);
  els.usageModal.addEventListener('click', (e) => {
    if (e.target === els.usageModal) closeUsageModal();
  });
}
