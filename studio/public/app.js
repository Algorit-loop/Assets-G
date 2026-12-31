import {
  CATEGORIES,
  METHODS,
  SIZES,
  METHOD_LABELS,
  STYLE_LABELS,
  STYLE_SHORT_LABELS,
  CATEGORY_LABELS,
  STYLE_DEFAULT_METHOD,
  getRankedStyles,
  EXAMPLE_THEMES,
  TOP_FIT_EXAMPLES,
  METHOD_COMPARE_EXAMPLES,
} from './presets.js';
import { DRAGON_TOP_FIT_EXAMPLES } from './dragon-examples.js';

const BG_CYCLE = [
  { key: 'checker', label: 'Nền: Caro' },
  { key: 'dark', label: 'Nền: Tối' },
  { key: 'light', label: 'Nền: Sáng' },
];

const state = {
  assetsDir: 'assets',
  assets: [],
  assetErrors: [],
  providers: [],
  defaultProvider: 'claude',
  selectedNewProvider: 'claude',
  selectedNewModel: '',
  selectedNewEffort: '',

  activeTab: 'assets', // 'assets' | 'examples'
  exampleTheme: 'dragon',
  exampleMode: 'top90',
  exampleCategory: 'all',
  exampleMethod: 'all',

  // Workspace state
  activeId: null,
  activeAsset: null,
  conversation: null,
  wsProvider: 'claude',
  wsModel: '',
  wsEffort: '',
  activeVersion: null,
  imageBust: Date.now(),
  bgIndex: 0,
  zoomed: false,
  pixelated: false,
  infoOpen: false,
  eventSource: null,

  // Undo modal state
  pendingUndo: null,

  // Create modal state
  newCategory: 'icon',
  newMethod: 'code-svg',
  newSize: '256x256',
  selectedStyle: 'flat-minimal',

  // Active floating popover state
  popover: null,

  // Example modal state
  activeExample: null,
  exBgIndex: 0,
  exZoomed: false,
  exPixelated: false,
};

const els = {
  studioHeader: document.getElementById('studioHeader'),
  galleryMain: document.getElementById('galleryMain'),
  brandLink: document.getElementById('brandLink'),
  workspacePath: document.getElementById('workspacePath'),
  statusTabs: document.getElementById('statusTabs'),
  searchWrap: document.getElementById('searchWrap'),
  searchInput: document.getElementById('searchInput'),
  galleryThemeBtn: document.getElementById('galleryThemeBtn'),
  wsThemeBtn: document.getElementById('wsThemeBtn'),
  newAssetBtn: document.getElementById('newAssetBtn'),
  emptyNewBtn: document.getElementById('emptyNewBtn'),
  assetsView: document.getElementById('assetsView'),
  assetGrid: document.getElementById('assetGrid'),
  emptyState: document.getElementById('emptyState'),

  examplesView: document.getElementById('examplesView'),
  exampleThemeTabs: document.getElementById('exampleThemeTabs'),
  exampleBannerHeading: document.getElementById('exampleBannerHeading'),
  examplePromptTitle: document.getElementById('examplePromptTitle'),
  examplePromptDesc: document.getElementById('examplePromptDesc'),
  exampleModeSwitch: document.getElementById('exampleModeSwitch'),
  exampleMethodFilter: document.getElementById('exampleMethodFilter'),
  examplesGrid: document.getElementById('examplesGrid'),

  // Workspace elements
  workspaceView: document.getElementById('workspaceView'),
  wsBackBtn: document.getElementById('wsBackBtn'),
  wsTitle: document.getElementById('wsTitle'),
  wsRunningBadge: document.getElementById('wsRunningBadge'),
  wsProviderSwitch: document.getElementById('wsProviderSwitch'),
  wsInfoBtn: document.getElementById('wsInfoBtn'),
  wsInfoDrawer: document.getElementById('wsInfoDrawer'),
  wsFolderPath: document.getElementById('wsFolderPath'),
  wsSpecGrid: document.getElementById('wsSpecGrid'),
  wsPromptText: document.getElementById('wsPromptText'),
  wsDeleteBtn: document.getElementById('wsDeleteBtn'),

  wsSplit: document.getElementById('wsSplit'),
  wsSplitter: document.getElementById('wsSplitter'),
  wsSessionStrip: document.getElementById('wsSessionStrip'),
  wsBranchPill: document.getElementById('wsBranchPill'),
  wsUndoBtn: document.getElementById('wsUndoBtn'),
  chatTimeline: document.getElementById('chatTimeline'),
  chatForm: document.getElementById('chatForm'),
  chatInput: document.getElementById('chatInput'),
  chatSendBtn: document.getElementById('chatSendBtn'),
  chatStopBtn: document.getElementById('chatStopBtn'),
  wsModelTrigger: document.getElementById('wsModelTrigger'),
  wsModelLabel: document.getElementById('wsModelLabel'),
  wsEffortTrigger: document.getElementById('wsEffortTrigger'),
  wsEffortBars: document.getElementById('wsEffortBars'),
  wsEffortLabel: document.getElementById('wsEffortLabel'),
  composerTargetHint: document.getElementById('composerTargetHint'),
  composerProviderHint: document.getElementById('composerProviderHint'),

  versionTabs: document.getElementById('versionTabs'),
  wsBgSwitch: document.getElementById('wsBgSwitch'),
  pixelToggleBtn: document.getElementById('pixelToggleBtn'),
  zoomToggleBtn: document.getElementById('zoomToggleBtn'),
  previewStage: document.getElementById('previewStage'),
  stageLivePill: document.getElementById('stageLivePill'),
  stageLiveText: document.getElementById('stageLiveText'),
  previewImg: document.getElementById('previewImg'),
  previewEmpty: document.getElementById('previewEmpty'),
  previewEmptyHint: document.getElementById('previewEmptyHint'),
  previewFooter: document.getElementById('previewFooter'),

  // Example modal
  exampleModal: document.getElementById('exampleModal'),
  closeExModalBtn: document.getElementById('closeExModalBtn'),
  exModalTitle: document.getElementById('exModalTitle'),
  exModalScore: document.getElementById('exModalScore'),
  exModalSize: document.getElementById('exModalSize'),
  exCycleBgBtn: document.getElementById('exCycleBgBtn'),
  exPixelToggleBtn: document.getElementById('exPixelToggleBtn'),
  exPreviewStage: document.getElementById('exPreviewStage'),
  exPreviewImg: document.getElementById('exPreviewImg'),
  exModalNote: document.getElementById('exModalNote'),
  exSpecGrid: document.getElementById('exSpecGrid'),
  exPromptBox: document.getElementById('exPromptBox'),
  exUsePresetBtn: document.getElementById('exUsePresetBtn'),

  // Create modal
  newModal: document.getElementById('newModal'),
  closeNewBtn: document.getElementById('closeNewBtn'),
  cancelNewBtn: document.getElementById('cancelNewBtn'),
  newAssetForm: document.getElementById('newAssetForm'),
  newCategoryTrigger: document.getElementById('newCategoryTrigger'),
  newCategoryLabel: document.getElementById('newCategoryLabel'),
  newMethodTrigger: document.getElementById('newMethodTrigger'),
  newMethodLabel: document.getElementById('newMethodLabel'),
  newSizeTrigger: document.getElementById('newSizeTrigger'),
  newSizeLabel: document.getElementById('newSizeLabel'),
  newProviderPicker: document.getElementById('newProviderPicker'),
  newProviderHint: document.getElementById('newProviderHint'),
  newModelTrigger: document.getElementById('newModelTrigger'),
  newModelLabel: document.getElementById('newModelLabel'),
  newEffortTrigger: document.getElementById('newEffortTrigger'),
  newEffortLabel: document.getElementById('newEffortLabel'),

  styleTrigger: document.getElementById('styleTrigger'),
  styleTriggerLabel: document.getElementById('styleTriggerLabel'),
  styleTriggerScore: document.getElementById('styleTriggerScore'),

  // Undo modal
  undoModal: document.getElementById('undoModal'),
  closeUndoBtn: document.getElementById('closeUndoBtn'),
  undoModalTitle: document.getElementById('undoModalTitle'),
  undoModalDesc: document.getElementById('undoModalDesc'),
  undoCancelBtn: document.getElementById('undoCancelBtn'),
  undoTrashBtn: document.getElementById('undoTrashBtn'),
  undoDeleteBtn: document.getElementById('undoDeleteBtn'),

  uiPopover: document.getElementById('uiPopover'),
  toast: document.getElementById('toast'),
};

function scoreClass(score) {
  if (score >= 85) return 'fit-high';
  if (score >= 60) return 'fit-mid';
  return 'fit-low';
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getLatestVersion(asset) {
  return asset?.versions?.length ? asset.versions[asset.versions.length - 1] : null;
}

function getNextVersionLabel(asset) {
  let maxNum = 0;
  for (const v of asset?.versions || []) {
    const m = String(v?.version || '').match(/^v(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `v${maxNum + 1}`;
}

function styleDisplay(value) {
  return STYLE_LABELS[value] || value || '';
}

function styleShort(value) {
  return STYLE_SHORT_LABELS[value] || value || '';
}

function categoryDisplay(value) {
  return CATEGORY_LABELS[value] || value || '';
}

function getProviderInfo(id) {
  return (
    state.providers.find((p) => p.id === id) || {
      id,
      label: id,
      planLabel: '',
      available: false,
      installHint: '',
      models: [],
      defaultModel: '',
      signedIn: null,
    }
  );
}

function findModel(info, value) {
  return info.models.find((m) => m.value === value) || info.models.find((m) => m.resolvedModel === value) || null;
}

function getModelLabel(providerId, modelValue) {
  return findModel(getProviderInfo(providerId), modelValue)?.label || modelValue;
}

function getEffortLabel(providerId, modelValue, effortValue) {
  const { efforts } = resolveSelection(providerId, modelValue, effortValue);
  return efforts.find((e) => e.value === effortValue)?.label || effortValue;
}

// Đổi lựa chọn đã lưu (có thể trống) thành đúng model + effort sẽ gửi cho CLI
function resolveSelection(providerId, modelValue, effortValue) {
  const info = getProviderInfo(providerId);
  const model = findModel(info, modelValue || info.defaultModel);
  if (!model) {
    // Model nhập tay: không biết mức hỗ trợ nên cho chọn mọi mức của provider
    const efforts = info.models.reduce((best, m) => (m.efforts.length > best.length ? m.efforts : best), []);
    return { model: modelValue, modelLabel: modelValue || 'Default', effort: effortValue, efforts };
  }
  const effort = effortValue && model.efforts.some((e) => e.value === effortValue) ? effortValue : model.defaultEffort;
  return { model: model.value, modelLabel: model.label, effort, efforts: model.efforts };
}

function modelOptions(info) {
  return info.models.map((m) => ({
    value: m.value,
    label: m.label,
    desc: m.desc,
    tag: m.value && m.value === info.defaultModel ? 'Mặc định' : '',
    group: m.more ? 'Model khác' : '',
  }));
}

function effortOptions(providerId, modelValue, effortValue) {
  const { model, efforts } = resolveSelection(providerId, modelValue, effortValue);
  const defaultEffort = findModel(getProviderInfo(providerId), model)?.defaultEffort;
  return efforts.map((e) => ({ ...e, tag: e.value && e.value === defaultEffort ? 'Mặc định' : '' }));
}

function formatTokens(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}

function formatDuration(ms) {
  if (typeof ms !== 'number' || ms <= 0) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

// =========================================================================
// Global Floating Custom Popover Dropdown (Extension-grade, zero native <select>)
// =========================================================================
const CHECK_SVG = `<svg class="ui-opt-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" /></svg>`;

function closePopover() {
  if (!state.popover) return;
  const { trigger } = state.popover;
  if (trigger) trigger.setAttribute('aria-expanded', 'false');
  els.uiPopover.classList.add('hidden');
  els.uiPopover.classList.remove('is-up');
  els.uiPopover.innerHTML = '';
  state.popover = null;
}

function positionPopover(trigger, preferUp = false, minWidth = 240) {
  const rect = trigger.getBoundingClientRect();
  const pop = els.uiPopover;
  const width = Math.min(380, Math.max(minWidth, rect.width));
  pop.style.width = `${Math.round(width)}px`;

  // Đo chiều cao thực tế sau khi hiển thị
  const popHeight = pop.offsetHeight || 280;
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const spaceAbove = rect.top - 12;
  const openUp = preferUp ? spaceAbove >= Math.min(popHeight, 180) || spaceAbove > spaceBelow : spaceBelow < popHeight && spaceAbove > spaceBelow;

  pop.classList.toggle('is-up', openUp);

  let left = rect.left;
  if (left + width > window.innerWidth - 12) {
    left = Math.max(12, window.innerWidth - width - 12);
  }
  const top = openUp
    ? Math.max(10, rect.top - popHeight - 6)
    : Math.min(window.innerHeight - popHeight - 10, rect.bottom + 6);

  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function openPopover({
  trigger,
  title = '',
  subtitle = '',
  options = [],
  value = '',
  preferUp = false,
  searchable = false,
  allowCustom = false,
  minWidth = 250,
  onSelect,
}) {
  if (state.popover?.trigger === trigger) {
    closePopover();
    return;
  }
  closePopover();

  trigger.setAttribute('aria-expanded', 'true');
  let query = '';
  let focusIdx = Math.max(0, options.findIndex((o) => o.value === value));

  const getVisibleOptions = () => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? options.filter((o) => `${o.label} ${o.value} ${o.desc || ''} ${o.tag || ''}`.toLowerCase().includes(q))
      : options;
    if (allowCustom && query.trim() && !options.some((o) => o.value.toLowerCase() === q)) {
      return [
        ...filtered,
        {
          value: query.trim(),
          label: `Dùng "${query.trim()}"`,
          desc: 'Tên model tùy chỉnh gửi thẳng cho CLI',
          tag: 'Custom',
        },
      ];
    }
    return filtered;
  };

  const renderList = () => {
    const visible = getVisibleOptions();
    if (focusIdx >= visible.length) focusIdx = Math.max(0, visible.length - 1);
    const listEl = els.uiPopover.querySelector('.ui-popover-list');
    if (!listEl) return;

    if (!visible.length) {
      listEl.innerHTML = `<li class="ui-popover-opt" style="pointer-events:none;opacity:.6"><span class="ui-opt-desc">Không tìm thấy lựa chọn phù hợp</span></li>`;
      return;
    }

    listEl.innerHTML = visible
      .map((opt, idx) => {
        const isSel = opt.value === value;
        const badgeHtml =
          typeof opt.score === 'number'
            ? `<span class="fit-badge ${scoreClass(opt.score)}">${opt.score}%</span>`
            : opt.tag
              ? `<span class="ui-opt-tag">${escapeHtml(opt.tag)}</span>`
              : '';
        const groupHtml =
          opt.group && opt.group !== visible[idx - 1]?.group
            ? `<li class="ui-popover-group" role="presentation">${escapeHtml(opt.group)}</li>`
            : '';
        return `
          ${groupHtml}
          <li>
            <button
              type="button"
              role="option"
              aria-selected="${isSel}"
              class="ui-popover-opt ${idx === focusIdx ? 'is-focused' : ''}"
              data-idx="${idx}"
            >
              <span class="ui-opt-main">
                <span class="ui-opt-title-row">
                  <span class="ui-opt-title">${escapeHtml(opt.label)}</span>
                </span>
                ${opt.desc ? `<span class="ui-opt-desc">${escapeHtml(opt.desc)}</span>` : ''}
              </span>
              <span class="ui-opt-right">
                ${badgeHtml}
                ${CHECK_SVG}
              </span>
            </button>
          </li>
        `;
      })
      .join('');

    listEl.querySelectorAll('.ui-popover-opt').forEach((btn) => {
      btn.addEventListener('mouseenter', () => {
        focusIdx = Number(btn.dataset.idx);
        listEl.querySelectorAll('.ui-popover-opt').forEach((b, i) => b.classList.toggle('is-focused', i === focusIdx));
      });
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const chosen = visible[Number(btn.dataset.idx)];
        if (!chosen) return;
        closePopover();
        onSelect(chosen.value);
        trigger.focus();
      });
    });
  };

  els.uiPopover.innerHTML = `
    ${title ? `<div class="ui-popover-head"><span>${escapeHtml(title)}</span>${subtitle ? `<span>${escapeHtml(subtitle)}</span>` : ''}</div>` : ''}
    ${searchable ? `<div class="ui-popover-search-wrap"><input type="text" class="ui-popover-search" placeholder="Tìm hoặc nhập tên model..." autocomplete="off" /></div>` : ''}
    <ul class="ui-popover-list" role="listbox"></ul>
  `;

  els.uiPopover.classList.remove('hidden');
  renderList();
  positionPopover(trigger, preferUp, minWidth);

  const searchInput = els.uiPopover.querySelector('.ui-popover-search');
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      query = searchInput.value;
      focusIdx = 0;
      renderList();
      positionPopover(trigger, preferUp, minWidth);
    });
    setTimeout(() => searchInput.focus(), 0);
  }

  state.popover = {
    trigger,
    handleKey(e) {
      const visible = getVisibleOptions();
      if (!visible.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        focusIdx = (focusIdx + 1) % visible.length;
        renderList();
        els.uiPopover.querySelector(`.ui-popover-opt[data-idx="${focusIdx}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        focusIdx = (focusIdx - 1 + visible.length) % visible.length;
        renderList();
        els.uiPopover.querySelector(`.ui-popover-opt[data-idx="${focusIdx}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = visible[focusIdx];
        if (chosen) {
          closePopover();
          onSelect(chosen.value);
          trigger.focus();
        }
      }
    },
  };
}

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
}

async function withBusy(btn, fn) {
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } finally {
    if (btn) btn.disabled = false;
  }
}

function applyStageZoom(stageEl, imgEl, zoomed) {
  if (!zoomed) {
    imgEl.style.width = '';
    imgEl.style.height = '';
    stageEl.classList.remove('zoomed');
    return;
  }
  const rect = imgEl.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    imgEl.style.width = `${Math.round(rect.width * 2)}px`;
    imgEl.style.height = `${Math.round(rect.height * 2)}px`;
  }
  stageEl.classList.add('zoomed');
  stageEl.scrollLeft = Math.max(0, (stageEl.scrollWidth - stageEl.clientWidth) / 2);
  stageEl.scrollTop = Math.max(0, (stageEl.scrollHeight - stageEl.clientHeight) / 2);
}

function getAssetIdFromUrl() {
  const match = window.location.pathname.match(/^\/asset\/([^/]+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

function syncAssetUrl(id, replace = false) {
  const target = id ? `/asset/${encodeURIComponent(id)}` : '/';
  if (window.location.pathname === target) return;
  if (replace) history.replaceState({ assetId: id || null }, '', target);
  else history.pushState({ assetId: id || null }, '', target);
}

function specGridHtml(item, size) {
  return `
    <dt>Loại</dt><dd>${escapeHtml(categoryDisplay(item.category))}</dd>
    <dt>Phong cách</dt><dd>${escapeHtml(styleDisplay(item.style) || '—')}</dd>
    <dt>Cách tạo</dt><dd>${escapeHtml(METHOD_LABELS[item.method] || item.method)}</dd>
    <dt>Kích thước</dt><dd>${escapeHtml(size)}</dd>
  `;
}

// =========================================================================
// Providers (Subscription CLIs: Claude, Codex, Antigravity)
// =========================================================================
async function loadProviders() {
  try {
    const res = await fetch('/api/providers', { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    state.providers = data.providers || [];
    state.defaultProvider = data.defaultProvider || 'claude';
    if (!state.providers.some((p) => p.id === state.selectedNewProvider)) {
      state.selectedNewProvider = state.defaultProvider;
    } else if (!getProviderInfo(state.selectedNewProvider).available) {
      state.selectedNewProvider = state.defaultProvider;
    }
    renderNewProviderPicker();
    if (state.activeId) {
      renderWorkspaceProviderSwitch();
      renderComposerHints();
    }
  } catch {
    // Ignore transient network errors
  }
}

function renderNewProviderPicker() {
  if (!state.providers.length) return;
  els.newProviderPicker.innerHTML = state.providers
    .map((p) => {
      const selected = p.id === state.selectedNewProvider;
      return `
        <button
          type="button"
          role="radio"
          aria-checked="${selected}"
          class="provider-card ${selected ? 'active' : ''} ${p.available ? 'is-ready' : 'is-missing'}"
          data-provider="${escapeHtml(p.id)}"
        >
          <span class="provider-card-head">
            <span class="avail-dot ${p.available && p.signedIn !== false ? 'ready' : ''}" aria-hidden="true"></span>
            <strong>${escapeHtml(p.label)}</strong>
          </span>
          <span class="provider-card-sub">${escapeHtml(p.planLabel)}</span>
          <span class="provider-card-state">${!p.available ? 'Chưa cài CLI' : p.signedIn === false ? 'Chưa đăng nhập' : 'Sẵn sàng'}</span>
        </button>
      `;
    })
    .join('');

  els.newProviderPicker.querySelectorAll('.provider-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.selectedNewProvider !== btn.dataset.provider) {
        state.selectedNewProvider = btn.dataset.provider;
        state.selectedNewModel = '';
        state.selectedNewEffort = '';
      }
      renderNewProviderPicker();
    });
  });

  renderNewFormTriggers();

  const current = getProviderInfo(state.selectedNewProvider);
  if (current.available && current.signedIn === false) {
    els.newProviderHint.textContent = `${current.label} chưa đăng nhập trên máy này. (Bạn vẫn có thể tạo asset trước rồi chạy sau.)`;
    els.newProviderHint.classList.add('is-warn');
  } else if (current.available) {
    els.newProviderHint.textContent = `Dùng trực tiếp gói ${current.planLabel} qua CLI "${current.bin}" trên máy local.`;
    els.newProviderHint.classList.remove('is-warn');
  } else {
    els.newProviderHint.textContent = `${current.installHint} (Bạn vẫn có thể tạo asset trước rồi chạy sau.)`;
    els.newProviderHint.classList.add('is-warn');
  }
}

function renderWorkspaceProviderSwitch() {
  if (!state.providers.length) return;
  const isRunning = Boolean(state.conversation?.running);
  els.wsProviderSwitch.innerHTML = state.providers
    .map((p) => {
      const active = p.id === state.wsProvider;
      const title = p.available ? `${p.label} (${p.planLabel})` : `${p.label} — chưa cài CLI "${p.bin}"`;
      return `
        <button
          type="button"
          class="provider-pill ${active ? 'active' : ''} ${p.available ? '' : 'is-missing'}"
          data-provider="${escapeHtml(p.id)}"
          title="${escapeHtml(title)}"
          ${isRunning ? 'disabled' : ''}
        >
          <span class="avail-dot ${p.available && p.signedIn !== false ? 'ready' : ''}" aria-hidden="true"></span>
          ${escapeHtml(p.label)}
        </button>
      `;
    })
    .join('');

  els.wsProviderSwitch.querySelectorAll('.provider-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.wsProvider !== btn.dataset.provider) {
        state.wsProvider = btn.dataset.provider;
        state.wsModel = '';
        state.wsEffort = '';
        closePopover();
      }
      renderWorkspaceProviderSwitch();
      renderComposerHints();
    });
  });
}

// =========================================================================
// Gallery & Examples
// =========================================================================
async function loadAssets() {
  const res = await fetch('/api/assets', { cache: 'no-store' });
  if (!res.ok) throw new Error('Không tải được danh sách asset');
  const data = await res.json();
  state.assetsDir = data.assetsDir || 'assets';
  state.assets = data.assets || [];
  state.assetErrors = data.errors || [];
  els.workspacePath.textContent = `${state.assetsDir}/`;
  renderTabs();
  renderCurrentView();
}

function renderTabs() {
  const totalAssets = state.assets.length + state.assetErrors.length;
  const totalExamples = TOP_FIT_EXAMPLES.length + DRAGON_TOP_FIT_EXAMPLES.length;

  els.statusTabs.innerHTML = `
    <button type="button" class="tab-btn ${state.activeTab === 'assets' ? 'active' : ''}" data-tab="assets">
      Asset của tôi
      <span class="tab-count">${totalAssets}</span>
    </button>
    <span class="tab-divider" aria-hidden="true"></span>
    <button type="button" class="tab-btn ${state.activeTab === 'examples' ? 'active' : ''}" data-tab="examples">
      Mẫu tham khảo
      <span class="tab-count">${totalExamples}</span>
    </button>
  `;

  els.statusTabs.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      renderTabs();
      renderCurrentView();
      window.scrollTo(0, 0);
    });
  });
}

function renderCurrentView() {
  const isExamples = state.activeTab === 'examples';
  els.assetsView.classList.toggle('hidden', isExamples);
  els.examplesView.classList.toggle('hidden', !isExamples);
  els.searchWrap.classList.toggle('hidden', isExamples);

  if (isExamples) renderExamples();
  else renderGrid();
}

function getFilteredAssets() {
  const q = els.searchInput.value.trim().toLowerCase();
  if (!q) return state.assets;
  return state.assets.filter((a) => {
    const hay = [a.id, a.title, a.category, a.method, a.style, a.prompt].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function renderGrid() {
  const list = getFilteredAssets();
  els.emptyState.classList.toggle('hidden', list.length > 0 || state.assetErrors.length > 0);
  const errorCards = state.assetErrors
    .map(
      (err) => `
        <div class="asset-error" role="alert">
          <strong>${escapeHtml(err.id)}: asset.json bị lỗi</strong>
          <code>${escapeHtml(err.specPath)}</code>
          <span>${escapeHtml(err.message)}</span>
          <span>Sửa file này rồi tải lại trang.</span>
        </div>
      `
    )
    .join('');

  const tiles = list
    .map((asset) => {
      const latest = getLatestVersion(asset);
      const thumb = latest
        ? `<img src="${escapeHtml(latest.url)}?t=${encodeURIComponent(asset.updatedAt || '')}" alt="${escapeHtml(asset.title)}" class="${asset.style === 'pixel-16bit' ? 'pixelated' : ''}" />`
        : `<div class="artwork-placeholder">Chưa có bản vẽ</div>`;

      const catShort = categoryDisplay(asset.category).split(/ [(/]/)[0];
      const stShort = asset.style ? styleShort(asset.style).split(' / ')[0] : '';
      const runningBadge = asset.running
        ? `<span class="live-badge"><span class="pulse-dot"></span>Đang tạo</span>`
        : '';
      const verCorner = latest
        ? `<span class="artwork-corner-badge">${escapeHtml(latest.version)}</span>`
        : '';

      return `
        <a href="/asset/${encodeURIComponent(asset.id)}" class="artwork-tile" data-id="${escapeHtml(asset.id)}">
          <div class="artwork-frame">${thumb}${verCorner}</div>
          <div class="artwork-caption">
            <div class="artwork-row">
              <span class="artwork-name">${escapeHtml(asset.title)}</span>
              ${runningBadge}
            </div>
            <div class="artwork-row artwork-sub">
              <span class="artwork-kind">${escapeHtml([catShort, stShort].filter(Boolean).join(' · '))}</span>
              <span class="artwork-ver">${escapeHtml(asset.size)}</span>
            </div>
          </div>
        </a>
      `;
    })
    .join('');

  els.assetGrid.innerHTML = errorCards + tiles;

  els.assetGrid.querySelectorAll('.artwork-tile').forEach((tile) => {
    tile.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openWorkspace(tile.dataset.id);
    });
  });
}

// =========================================================================
// Interactive Split-View Workspace (/asset/<id>)
// =========================================================================
function disconnectStream() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
}

function connectStream(assetId) {
  disconnectStream();
  const es = new EventSource(`/api/assets/${encodeURIComponent(assetId)}/stream`);
  state.eventSource = es;

  es.addEventListener('connected', (e) => {
    if (state.activeId !== assetId) return;
    try {
      const data = JSON.parse(e.data);
      applyWorkspacePayload(data, { preserveSelectedVersion: true });
    } catch {
      // ignore
    }
  });

  es.addEventListener('turn_started', (e) => {
    if (state.activeId !== assetId) return;
    const data = JSON.parse(e.data);
    applyWorkspacePayload(data, { preserveSelectedVersion: true, scrollChat: true });
  });

  es.addEventListener('turn_delta', (e) => {
    if (state.activeId !== assetId || !state.conversation) return;
    const { turnId, text } = JSON.parse(e.data);
    const turn = state.conversation.turns.find((t) => t.id === turnId);
    if (!turn) return;
    turn.assistantText = (turn.assistantText || '') + text;
    updateStreamingTurnDom(turn);
  });

  es.addEventListener('turn_text', (e) => {
    if (state.activeId !== assetId || !state.conversation) return;
    const { turnId, text } = JSON.parse(e.data);
    const turn = state.conversation.turns.find((t) => t.id === turnId);
    if (!turn) return;
    turn.assistantText = text;
    updateStreamingTurnDom(turn);
  });

  es.addEventListener('turn_tool', (e) => {
    if (state.activeId !== assetId || !state.conversation) return;
    const { turnId, tool } = JSON.parse(e.data);
    const turn = state.conversation.turns.find((t) => t.id === turnId);
    if (!turn) return;
    if (!Array.isArray(turn.tools)) turn.tools = [];
    turn.tools.push(tool);
    renderChatTimeline({ scrollToBottom: true });
  });

  es.addEventListener('asset_updated', (e) => {
    if (state.activeId !== assetId) return;
    const { asset } = JSON.parse(e.data);
    if (!asset) return;
    const prevLatest = getLatestVersion(state.activeAsset)?.version || null;
    state.activeAsset = asset;
    state.imageBust = Date.now();
    const newLatest = getLatestVersion(asset)?.version || null;
    if (newLatest && (!state.activeVersion || state.activeVersion === prevLatest)) {
      state.activeVersion = newLatest;
    }
    renderWorkspaceHeader();
    renderWorkspacePreview();
  });

  es.addEventListener('turn_completed', (e) => {
    if (state.activeId !== assetId) return;
    const data = JSON.parse(e.data);
    state.imageBust = Date.now();
    applyWorkspacePayload(data, { selectProducedVersion: data.turn?.producedVersion || null, scrollChat: true });
    if (data.turn?.producedVersion) {
      showToast(`Đã tạo xong ${data.turn.producedVersion}`);
    } else if (data.turn?.status === 'error') {
      showToast(data.turn.error || 'AI gặp lỗi khi chạy');
    } else if (data.turn?.status === 'aborted') {
      showToast('Đã dừng tiến trình AI');
    }
    loadAssets().catch(() => {});
  });

  es.addEventListener('conversation_updated', (e) => {
    if (state.activeId !== assetId) return;
    const data = JSON.parse(e.data);
    applyWorkspacePayload(data, { selectActiveBranchVersion: true });
  });
}

function updateStreamingTurnDom(turn) {
  const el = els.chatTimeline.querySelector(`[data-turn-text="${CSS.escape(turn.id)}"]`);
  if (el) {
    el.textContent = turn.assistantText;
    el.classList.remove('hidden');
    els.chatTimeline.scrollTop = els.chatTimeline.scrollHeight;
  } else {
    renderChatTimeline({ scrollToBottom: true });
  }
}

function applyWorkspacePayload(
  data,
  { preserveSelectedVersion = false, selectProducedVersion = null, selectActiveBranchVersion = false, scrollChat = false } = {}
) {
  if (data.asset) {
    state.activeAsset = data.asset;
  }
  if (data.conversation) {
    // Giữ lại text/tools đang stream nếu snapshot HTTP đến sau sự kiện SSE của cùng lượt đang chạy
    const incoming = data.conversation;
    if (incoming.running && state.conversation?.running) {
      const prevRunning = (state.conversation.turns || []).find((t) => t.status === 'running');
      const nextRunning = (incoming.turns || []).find((t) => t.status === 'running');
      if (prevRunning && nextRunning && prevRunning.id === nextRunning.id) {
        if ((prevRunning.assistantText || '').length > (nextRunning.assistantText || '').length) {
          nextRunning.assistantText = prevRunning.assistantText;
        }
        if ((prevRunning.tools || []).length > (nextRunning.tools || []).length) {
          nextRunning.tools = prevRunning.tools;
        }
      }
    }
    state.conversation = incoming;
    if (incoming.provider && !incoming.running) {
      state.wsProvider = incoming.provider;
      if (typeof incoming.model === 'string') {
        state.wsModel = incoming.model;
      }
      if (typeof incoming.effort === 'string') {
        state.wsEffort = incoming.effort;
      }
    }
  }

  const asset = state.activeAsset;
  const conv = state.conversation;
  if (!asset) return;

  if (selectProducedVersion) {
    state.activeVersion = selectProducedVersion;
  } else if (selectActiveBranchVersion) {
    state.activeVersion = conv?.activeVersion || null;
  } else if (!preserveSelectedVersion || !asset.versions.some((v) => v.version === state.activeVersion)) {
    state.activeVersion = conv?.activeVersion || getLatestVersion(asset)?.version || null;
  }

  renderWorkspace({ scrollChat });
}

async function openWorkspace(
  id,
  { updateUrl = true, autoStartInitial = false, preferredProvider = null, preferredModel = null, preferredEffort = null } = {}
) {
  try {
    const res = await fetch(`/api/assets/${encodeURIComponent(id)}/conversation`, { cache: 'no-store' });
    if (!res.ok) {
      showToast('Không tìm thấy asset');
      return false;
    }
    const data = await res.json();
    state.activeId = id;
    state.activeAsset = data.asset;
    state.conversation = data.conversation;
    state.wsProvider = preferredProvider || data.conversation?.provider || state.defaultProvider;
    state.wsModel = preferredModel !== null ? preferredModel : (data.conversation?.model || '');
    state.wsEffort = preferredEffort !== null ? preferredEffort : (data.conversation?.effort || '');
    state.activeVersion = data.conversation?.activeVersion || getLatestVersion(data.asset)?.version || null;
    state.imageBust = Date.now();
    state.zoomed = false;
    applyStageZoom(els.previewStage, els.previewImg, false);
    state.pixelated = data.asset.category === 'sprite' || data.asset.style === 'pixel-16bit';
    state.infoOpen = false;

    els.studioHeader.classList.add('hidden');
    els.galleryMain.classList.add('hidden');
    els.workspaceView.classList.remove('hidden');
    document.body.classList.add('is-workspace');
    document.title = `${data.asset.title} — 2D Asset Studio`;

    if (updateUrl) syncAssetUrl(id);

    renderWorkspace({ scrollChat: true });
    connectStream(id);

    if (autoStartInitial) {
      const providerInfo = getProviderInfo(state.wsProvider);
      if (providerInfo.available && providerInfo.signedIn !== false) {
        await triggerTurn({ prompt: data.asset.prompt, isInitial: true });
      } else if (providerInfo.available) {
        showToast(`${providerInfo.label} chưa đăng nhập. Đăng nhập rồi tải lại trang để chạy.`);
      } else {
        showToast(`Chưa cài CLI "${providerInfo.bin}". ${providerInfo.installHint}`);
      }
    }
    return true;
  } catch {
    showToast('Không kết nối được tới server');
    return false;
  }
}

function closeWorkspace({ updateUrl = true } = {}) {
  disconnectStream();
  state.activeId = null;
  state.activeAsset = null;
  state.conversation = null;
  state.infoOpen = false;
  state.zoomed = false;
  applyStageZoom(els.previewStage, els.previewImg, false);

  els.workspaceView.classList.add('hidden');
  els.studioHeader.classList.remove('hidden');
  els.galleryMain.classList.remove('hidden');
  document.body.classList.remove('is-workspace');
  document.title = '2D Asset Studio';

  if (updateUrl) syncAssetUrl(null);
  loadAssets().catch(() => {});
}

function renderWorkspace({ scrollChat = false } = {}) {
  if (!state.activeAsset) return;
  renderWorkspaceHeader();
  renderWorkspaceDrawer();
  renderSessionStrip();
  renderChatTimeline({ scrollToBottom: scrollChat });
  renderComposerHints();
  renderWorkspacePreview();
}

function renderSessionStrip() {
  const conv = state.conversation;
  const asset = state.activeAsset;
  if (!conv || !asset) return;

  const u = conv.totalUsage;
  let usageHtml = `<span class="strip-item" title="Thống kê token từ CLI sau khi hoàn tất lượt"><strong>Usage:</strong> chưa có</span>`;
  if (u) {
    const parts = [`${formatTokens(u.inputTokens)} in`, `${formatTokens(u.outputTokens)} out`];
    if (u.cacheReadTokens > 0) parts.push(`${formatTokens(u.cacheReadTokens)} cache`);
    if (u.thinkingTokens > 0) parts.push(`${formatTokens(u.thinkingTokens)} think`);
    const title = `Tổng ${u.totalTokens.toLocaleString('vi-VN')} tokens (${parts.join(' · ')})${u.durationMs ? ` · Tổng thời gian ${formatDuration(u.durationMs)}` : ''}`;
    usageHtml = `<span class="strip-item strip-usage" title="${escapeHtml(title)}"><strong>Usage:</strong> ${escapeHtml(formatTokens(u.totalTokens))} tok (${escapeHtml(parts.slice(0, 2).join(' / '))})</span>`;
  }

  const workspaceDir = conv.workspaceDir || '.';
  const storagePath = conv.storagePath || `${asset.folderPath}/conversation.json`;
  const sessionShort = conv.activeSessionId
    ? conv.activeSessionId.length > 14
      ? `${conv.activeSessionId.slice(0, 12)}…`
      : conv.activeSessionId
    : 'mới';

  els.wsSessionStrip.innerHTML = `
    <span class="strip-item" title="Thư mục gốc workspace mà AI CLI đang tham chiếu (phạm vi ghi: ${escapeHtml(asset.folderPath)}/)">
      <strong>Workspace:</strong> <code>${escapeHtml(workspaceDir)}</code>
    </span>
    <span class="strip-item" title="File lưu lịch sử hội thoại và session của asset này">
      <strong>Lưu:</strong> <code>${escapeHtml(storagePath)}</code>
    </span>
    <span class="strip-item" title="Session ID hiện tại của CLI: ${escapeHtml(conv.activeSessionId || 'chưa có')}">
      <strong>Session:</strong> <code>${escapeHtml(sessionShort)}</code>
    </span>
    ${usageHtml}
  `;
}

function renderWorkspaceHeader() {
  const asset = state.activeAsset;
  const isRunning = Boolean(state.conversation?.running || asset.running);
  els.wsTitle.textContent = asset.title;
  els.wsRunningBadge.classList.toggle('hidden', !isRunning);
  els.wsInfoBtn.setAttribute('aria-expanded', String(state.infoOpen));
  els.wsInfoDrawer.classList.toggle('hidden', !state.infoOpen);
  renderWorkspaceProviderSwitch();
}

function renderWorkspaceDrawer() {
  const asset = state.activeAsset;
  els.wsFolderPath.textContent = `${asset.folderPath}/`;
  els.wsSpecGrid.innerHTML = specGridHtml(asset, asset.size);
  els.wsPromptText.textContent = asset.prompt || '(Không có mô tả gốc)';
}

function renderChatTimeline({ scrollToBottom = false } = {}) {
  const asset = state.activeAsset;
  const conv = state.conversation;
  if (!asset || !conv) return;

  const isRunning = Boolean(conv.running);
  const byId = new Map((conv.turns || []).map((t) => [t.id, t]));
  const activeTurns = (conv.activePathIds || []).map((tid) => byId.get(tid)).filter(Boolean);

  els.wsUndoBtn.disabled = !conv.canUndo;
  els.wsBranchPill.textContent = conv.activeVersion ? `Bản hiện tại: ${conv.activeVersion}` : 'Chưa tạo bản nào';

  let html = '';

  if (activeTurns.length === 0) {
    const providerInfo = getProviderInfo(state.wsProvider);
    const hasExistingVersions = (asset.versions || []).length > 0;
    html += `
      <div class="chat-welcome">
        <div class="chat-welcome-title">${hasExistingVersions ? 'Sẵn sàng chỉnh sửa tiếp' : 'Bắt đầu tạo phiên bản đầu tiên'}</div>
        <p class="chat-welcome-desc">${escapeHtml(asset.prompt || 'Chưa có mô tả chi tiết.')}</p>
        ${
          !hasExistingVersions
            ? `<div class="chat-welcome-actions">
                 <button type="button" class="btn btn-primary btn-sm" id="chatStartInitialBtn" ${providerInfo.available && !isRunning ? '' : 'disabled'}>
                   Tạo ${escapeHtml(getNextVersionLabel(asset))} bằng ${escapeHtml(providerInfo.label)}
                 </button>
               </div>`
            : `<p class="chat-welcome-note">Asset này đã có ${asset.versions.length} phiên bản. Nhập yêu cầu chỉnh sửa ở ô bên dưới để tạo ${escapeHtml(getNextVersionLabel(asset))}.</p>`
        }
        ${
          !providerInfo.available
            ? `<p class="chat-warn-note">${escapeHtml(providerInfo.installHint)}</p>`
            : ''
        }
      </div>
    `;
  } else {
    html += activeTurns
      .map((turn, idx) => {
        const providerMeta = getProviderInfo(turn.provider);
        const userMeta = turn.isInitial
          ? 'Tạo ban đầu'
          : turn.baseVersion
            ? `Sửa từ ${turn.baseVersion}`
            : 'Yêu cầu chỉnh sửa';

        const toolsHtml =
          Array.isArray(turn.tools) && turn.tools.length > 0
            ? `
              <details class="turn-tools" ${turn.status === 'running' ? 'open' : ''}>
                <summary>Hoạt động của AI (${turn.tools.length} bước)</summary>
                <ul class="tool-list">
                  ${turn.tools
                    .map(
                      (tool) => `
                        <li>
                          <span class="tool-name">${escapeHtml(tool.name)}</span>
                          ${tool.detail ? `<code class="tool-detail">${escapeHtml(tool.detail)}</code>` : ''}
                        </li>
                      `
                    )
                    .join('')}
                </ul>
              </details>
            `
            : '';

        let statusBadge = '';
        if (turn.status === 'running') {
          statusBadge = `<span class="turn-badge turn-badge-running"><span class="pulse-dot"></span> Đang tạo ${escapeHtml(turn.targetVersion || '')}...</span>`;
        } else if (turn.status === 'error') {
          statusBadge = `<span class="turn-badge turn-badge-error">Lỗi</span>`;
        } else if (turn.status === 'aborted') {
          statusBadge = `<span class="turn-badge turn-badge-aborted">Đã dừng</span>`;
        } else if (turn.producedVersion) {
          statusBadge = `<button type="button" class="turn-ver-btn" data-select-ver="${escapeHtml(turn.producedVersion)}">→ Tạo ${escapeHtml(turn.producedVersion)}</button>`;
        } else {
          statusBadge = `<span class="turn-badge turn-badge-done">Hoàn tất</span>`;
        }

        const isLastTurn = idx === activeTurns.length - 1;
        let undoStepBtn = '';
        if (!isRunning && turn.status !== 'running') {
          if (!isLastTurn) {
            const label = turn.producedVersion ? `↶ Undo về ${turn.producedVersion}` : '↶ Undo về đây';
            undoStepBtn = `<button type="button" class="turn-undo-link" data-undo-to="${escapeHtml(turn.id)}" title="Quay lại mốc này và bỏ các bước sau đó">${escapeHtml(label)}</button>`;
          } else {
            undoStepBtn = `<button type="button" class="turn-undo-link" data-undo-to="${escapeHtml(turn.parentTurnId || '')}" title="Undo bước vừa tạo này">↶ Undo bước này</button>`;
          }
        }

        const textHtml = turn.assistantText
          ? `<div class="turn-text" data-turn-text="${escapeHtml(turn.id)}">${escapeHtml(turn.assistantText)}</div>`
          : `<div class="turn-text hidden" data-turn-text="${escapeHtml(turn.id)}"></div>`;

        const errorHtml = turn.error
          ? `<div class="turn-error">${escapeHtml(turn.error)}</div>`
          : '';

        const footerParts = [];
        const shownModel = turn.resolvedModel || turn.model;
        if (shownModel) footerParts.push(getModelLabel(turn.provider, shownModel));
        if (turn.effort) footerParts.push(`effort: ${getEffortLabel(turn.provider, turn.model, turn.effort)}`);
        if (turn.usage) {
          let tokStr = `${formatTokens(turn.usage.inputTokens)} in / ${formatTokens(turn.usage.outputTokens)} out`;
          if (turn.usage.cacheReadTokens > 0) tokStr += ` (${formatTokens(turn.usage.cacheReadTokens)} cache)`;
          footerParts.push(tokStr);
        }
        if (typeof turn.durationMs === 'number' && turn.durationMs > 0) {
          footerParts.push(formatDuration(turn.durationMs));
        }
        const turnFootHtml = footerParts.length
          ? `<div class="turn-foot">${escapeHtml(footerParts.join(' · '))}</div>`
          : '';

        return `
          <article class="chat-turn" data-turn-id="${escapeHtml(turn.id)}">
            <div class="msg-user">
              <div class="msg-meta">
                <span>${escapeHtml(userMeta)}</span>
                <span>${escapeHtml(formatTime(turn.createdAt))}</span>
              </div>
              <div class="msg-user-body">${escapeHtml(turn.prompt)}</div>
            </div>

            <div class="msg-ai ${turn.status === 'running' ? 'is-running' : ''}">
              <div class="msg-ai-head">
                <span class="msg-ai-provider">${escapeHtml(providerMeta.label)}</span>
                <div class="msg-ai-badges">
                  ${statusBadge}
                  ${undoStepBtn}
                </div>
              </div>
              ${toolsHtml}
              ${textHtml}
              ${errorHtml}
              ${turnFootHtml}
            </div>
          </article>
        `;
      })
      .join('');
  }

  els.chatTimeline.innerHTML = html;

  const startBtn = document.getElementById('chatStartInitialBtn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      triggerTurn({ prompt: asset.prompt, isInitial: true });
    });
  }

  els.chatTimeline.querySelectorAll('[data-select-ver]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeVersion = btn.dataset.selectVer;
      state.zoomed = false;
      applyStageZoom(els.previewStage, els.previewImg, false);
      renderWorkspacePreview();
    });
  });

  els.chatTimeline.querySelectorAll('[data-undo-to]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.undoTo || null;
      requestUndo(target);
    });
  });

  if (scrollToBottom) {
    els.chatTimeline.scrollTop = els.chatTimeline.scrollHeight;
  }
}

function renderComposerHints() {
  const asset = state.activeAsset;
  const conv = state.conversation;
  if (!asset || !conv) return;

  const isRunning = Boolean(conv.running);
  const providerInfo = getProviderInfo(state.wsProvider);
  const nextVer = getNextVersionLabel(asset);
  // Luôn sửa tiếp từ bản mới nhất trên hội thoại, không phụ thuộc tab đang xem bên Preview
  const baseVer = conv.activeVersion;

  els.composerTargetHint.textContent = baseVer
    ? `Sửa từ ${baseVer} → ${nextVer}`
    : `Tạo ${nextVer}`;

  const selection = resolveSelection(state.wsProvider, state.wsModel, state.wsEffort);
  els.wsModelLabel.textContent = selection.modelLabel;
  els.wsModelTrigger.disabled = isRunning;

  els.wsEffortTrigger.classList.toggle('hidden', !selection.efforts.length);
  els.wsEffortLabel.textContent =
    selection.efforts.find((e) => e.value === selection.effort)?.label || selection.effort || 'Auto';
  els.wsEffortBars.dataset.level = selection.effort || 'default';
  els.wsEffortTrigger.disabled = isRunning;

  const providerWarning = !providerInfo.available
    ? `Chưa cài CLI "${providerInfo.bin}"`
    : providerInfo.signedIn === false
      ? `${providerInfo.label} chưa đăng nhập`
      : '';
  els.composerProviderHint.textContent = providerWarning;
  els.composerProviderHint.classList.toggle('is-warn', Boolean(providerWarning));

  els.chatInput.disabled = isRunning;
  els.chatSendBtn.classList.toggle('hidden', isRunning);
  els.chatStopBtn.classList.toggle('hidden', !isRunning);
  els.chatSendBtn.disabled = isRunning || !providerInfo.available;
}

function renderWorkspacePreview() {
  const asset = state.activeAsset;
  const conv = state.conversation;
  if (!asset) return;

  const versions = asset.versions || [];

  if (versions.length > 0) {
    els.versionTabs.innerHTML = versions
      .map((v) => {
        const isSelected = v.version === state.activeVersion;
        return `
          <button
            type="button"
            class="version-tab ${isSelected ? 'active' : ''}"
            data-ver="${escapeHtml(v.version)}"
            title="Xem ${escapeHtml(v.version)} (chỉ xem, không ảnh hưởng hội thoại)"
          >
            ${escapeHtml(v.version)}
          </button>
        `;
      })
      .join('');

    els.versionTabs.querySelectorAll('.version-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeVersion = btn.dataset.ver;
        state.zoomed = false;
        applyStageZoom(els.previewStage, els.previewImg, false);
        renderWorkspacePreview();
      });
    });
  } else {
    els.versionTabs.innerHTML = `<span class="artwork-ver">Chưa có phiên bản</span>`;
  }

  const bg = BG_CYCLE[state.bgIndex];
  const isRunning = Boolean(conv?.running);
  els.wsBgSwitch.querySelectorAll('.bg-opt').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bg === bg.key);
  });
  els.previewStage.className = `stage bg-${bg.key} ws-stage${state.zoomed ? ' zoomed' : ''}${isRunning ? ' is-generating' : ''}`;
  els.pixelToggleBtn.setAttribute('aria-pressed', String(state.pixelated));
  els.zoomToggleBtn.setAttribute('aria-pressed', String(state.zoomed));

  if (isRunning) {
    const runningTurn = (conv?.turns || []).find((t) => t.status === 'running');
    els.stageLiveText.textContent = `AI đang tạo ${runningTurn?.targetVersion || 'bản mới'}...`;
    els.stageLivePill.classList.remove('hidden');
  } else {
    els.stageLivePill.classList.add('hidden');
  }

  const selected = versions.find((v) => v.version === state.activeVersion) || null;
  if (selected) {
    els.previewImg.src = `${selected.url}?t=${encodeURIComponent(asset.updatedAt || '')}&b=${state.imageBust}`;
    els.previewImg.alt = `${asset.title} ${selected.version}`;
    els.previewImg.classList.remove('hidden');
    els.previewImg.classList.toggle('pixelated', state.pixelated);
    els.previewEmpty.classList.add('hidden');

    els.previewFooter.innerHTML = `
      <div class="ws-preview-meta">
        <strong>${escapeHtml(selected.version)}</strong>
        <span>${escapeHtml(selected.file)}</span>
        <span>${escapeHtml(asset.size)}</span>
        ${selected.createdAt ? `<span>${escapeHtml(formatTime(selected.createdAt))}</span>` : ''}
      </div>
      <div class="ws-preview-actions">
        <a class="btn btn-ghost btn-xs" href="${escapeHtml(selected.url)}" download="${escapeHtml(asset.id)}-${escapeHtml(selected.file)}">Tải về</a>
        <a class="btn btn-ghost btn-xs" href="${escapeHtml(selected.url)}" target="_blank" rel="noopener">Mở gốc</a>
      </div>
    `;
  } else {
    els.previewImg.classList.add('hidden');
    els.previewEmpty.classList.remove('hidden');
    els.previewEmptyHint.textContent = isRunning
      ? 'AI đang tạo v1 — ảnh sẽ tự hiển thị ngay khi hoàn tất.'
      : 'AI sẽ tạo v1 ngay khi chạy hoặc bạn có thể gửi yêu cầu ở khung bên trái.';
    els.previewFooter.innerHTML = '';
  }
}

async function triggerTurn({ prompt, isInitial = false }) {
  const id = state.activeId;
  if (!id) return;
  const trimmed = String(prompt || '').trim();
  if (!trimmed) return;

  const selection = resolveSelection(state.wsProvider, state.wsModel, state.wsEffort);
  try {
    const res = await fetch(`/api/assets/${encodeURIComponent(id)}/turns`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: trimmed,
        provider: state.wsProvider,
        model: selection.model,
        effort: selection.effort,
        isInitial,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không chạy được AI');
      return;
    }
    els.chatInput.value = '';
    applyWorkspacePayload(data, { preserveSelectedVersion: true, scrollChat: true });
  } catch {
    showToast('Không kết nối được tới server');
  }
}

async function stopActiveTurn() {
  const id = state.activeId;
  if (!id) return;
  try {
    const res = await fetch(`/api/assets/${encodeURIComponent(id)}/turns/stop`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Không dừng được tiến trình');
    }
  } catch {
    showToast('Không kết nối được tới server');
  }
}

function getUndoPreview(targetTurnId) {
  const conv = state.conversation;
  if (!conv) return null;
  const byId = new Map((conv.turns || []).map((t) => [t.id, t]));
  const activeTurns = (conv.activePathIds || []).map((tid) => byId.get(tid)).filter(Boolean);
  if (!activeTurns.length) return null;

  let keepCount;
  if (targetTurnId === undefined) {
    keepCount = activeTurns.length - 1;
  } else if (targetTurnId === null) {
    keepCount = 0;
  } else {
    const idx = activeTurns.findIndex((t) => t.id === targetTurnId);
    if (idx === -1) return null;
    keepCount = idx + 1;
  }

  const removedTurns = activeTurns.slice(keepCount);
  if (!removedTurns.length) return null;
  const resolvedTargetId = keepCount > 0 ? activeTurns[keepCount - 1].id : null;
  const targetVer = keepCount > 0 ? activeTurns[keepCount - 1].producedVersion || null : null;
  const removedVersions = removedTurns
    .map((t) => t.producedVersion)
    .filter((v) => typeof v === 'string' && v.trim());

  return { targetTurnId: resolvedTargetId, targetVer, removedVersions };
}

function openUndoModal(plan) {
  state.pendingUndo = plan;
  const verList = plan.removedVersions.join(', ');
  els.undoModalTitle.textContent = plan.targetVer
    ? `Undo về ${plan.targetVer}`
    : 'Undo về trạng thái ban đầu';
  els.undoModalDesc.innerHTML = `Bạn có muốn xóa hẳn <strong>${escapeHtml(verList)}</strong> không?`;
  els.undoModal.classList.remove('hidden');
}

function closeUndoModal() {
  state.pendingUndo = null;
  els.undoModal.classList.add('hidden');
}

function requestUndo(targetTurnId) {
  const plan = getUndoPreview(targetTurnId);
  if (!plan) return;
  if (plan.removedVersions.length > 0) {
    openUndoModal(plan);
  } else {
    executeUndo(plan.targetTurnId, 'trash');
  }
}

async function executeUndo(targetTurnId, mode) {
  const id = state.activeId;
  if (!id) return;
  closeUndoModal();
  try {
    const res = await fetch(`/api/assets/${encodeURIComponent(id)}/undo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetTurnId, mode }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Không thể Undo');
      return;
    }
    state.imageBust = Date.now();
    applyWorkspacePayload(data, { selectActiveBranchVersion: true, scrollChat: true });
    const removed = (data.removedVersions || []).join(', ');
    if (removed) {
      showToast(
        mode === 'delete'
          ? `Đã Undo và xóa hẳn ${removed}`
          : `Đã Undo và chuyển ${removed} vào thùng rác (${state.assetsDir}/.trash/)`
      );
    } else {
      showToast('Đã Undo bước vừa rồi');
    }
  } catch {
    showToast('Không kết nối được tới server');
  }
}

// =========================================================================
// Examples Gallery & Example Modal
// =========================================================================
function getCurrentExampleTheme() {
  return EXAMPLE_THEMES[state.exampleTheme] || EXAMPLE_THEMES.dragon;
}

function renderExamples() {
  const theme = getCurrentExampleTheme();
  const isDragon = state.exampleTheme === 'dragon';

  const dragonReadyCount = DRAGON_TOP_FIT_EXAMPLES.filter((e) => !e.pendingImageGen).length;
  const themeTabs = [
    { key: 'knight', label: 'Hiệp sĩ', badge: `${TOP_FIT_EXAMPLES.length}` },
    {
      key: 'dragon',
      label: 'Rồng',
      badge:
        dragonReadyCount === DRAGON_TOP_FIT_EXAMPLES.length
          ? `${DRAGON_TOP_FIT_EXAMPLES.length}`
          : `${dragonReadyCount}/${DRAGON_TOP_FIT_EXAMPLES.length}`,
    },
  ];

  els.exampleThemeTabs.innerHTML = themeTabs
    .map(
      (t) => `
      <button type="button" role="tab" aria-selected="${state.exampleTheme === t.key}" class="theme-subtab ${state.exampleTheme === t.key ? 'active' : ''}" data-theme="${t.key}">
        ${t.label}
        <span class="tab-count">${t.badge}</span>
      </button>
    `
    )
    .join('');

  els.exampleThemeTabs.querySelectorAll('.theme-subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exampleTheme = btn.dataset.theme;
      if (state.exampleTheme === 'dragon') state.exampleMode = 'top90';
      renderExamples();
    });
  });

  els.exampleBannerHeading.textContent = `Mẫu chủ đề ${theme.label}`;
  els.examplePromptTitle.textContent = theme.title;
  els.examplePromptDesc.textContent = theme.description;

  const activeTopList = isDragon ? DRAGON_TOP_FIT_EXAMPLES : TOP_FIT_EXAMPLES;

  if (isDragon) {
    els.exampleModeSwitch.classList.add('hidden');
  } else {
    els.exampleModeSwitch.classList.remove('hidden');
    const modes = [
      { key: 'top90', label: `Tất cả tổ hợp ≥ 90% (${TOP_FIT_EXAMPLES.length})` },
      { key: 'methods', label: `So sánh Cách tạo (${METHOD_COMPARE_EXAMPLES.length})` },
    ];
    els.exampleModeSwitch.innerHTML = modes
      .map(
        (m) =>
          `<button type="button" class="mode-btn ${state.exampleMode === m.key ? 'active' : ''}" data-mode="${m.key}">${m.label}</button>`
      )
      .join('');
    els.exampleModeSwitch.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exampleMode = btn.dataset.mode;
        renderExamples();
      });
    });
  }

  els.exampleMethodFilter.classList.remove('hidden');

  if (isDragon || state.exampleMode === 'top90') {
    const catFilters = [
      { key: 'all', label: 'Tất cả Loại' },
      ...CATEGORIES.map((c) => ({ key: c.value, label: c.label.split(' (')[0] })),
    ];
    els.exampleMethodFilter.innerHTML = catFilters
      .map(
        (opt) =>
          `<button type="button" class="pill-btn ${state.exampleCategory === opt.key ? 'active' : ''}" data-filter="${opt.key}">${opt.label}</button>`
      )
      .join('');

    els.exampleMethodFilter.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exampleCategory = btn.dataset.filter;
        renderExamples();
      });
    });
  } else {
    const methodFilters = [
      { key: 'all', label: 'Tất cả' },
      { key: 'code-svg', label: 'Code SVG' },
      { key: 'code-canvas', label: 'Code Canvas / Pixel' },
      { key: 'image-gen', label: 'Image Gen (AI)' },
    ];
    els.exampleMethodFilter.innerHTML = methodFilters
      .map(
        (opt) =>
          `<button type="button" class="pill-btn ${state.exampleMethod === opt.key ? 'active' : ''}" data-filter="${opt.key}">${opt.label}</button>`
      )
      .join('');

    els.exampleMethodFilter.querySelectorAll('.pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.exampleMethod = btn.dataset.filter;
        renderExamples();
      });
    });
  }

  const sourceList =
    isDragon || state.exampleMode === 'top90'
      ? state.exampleCategory === 'all'
        ? activeTopList
        : activeTopList.filter((item) => item.category === state.exampleCategory)
      : state.exampleMethod === 'all'
        ? METHOD_COMPARE_EXAMPLES
        : METHOD_COMPARE_EXAMPLES.filter((item) => item.method === state.exampleMethod);

  els.examplesGrid.innerHTML = sourceList
    .map((item) => {
      const catShort = categoryDisplay(item.category).split(' (')[0];
      const heading =
        isDragon || state.exampleMode === 'top90'
          ? `${catShort} × ${styleShort(item.style)}`
          : styleShort(item.style);
      const rightBadge =
        typeof item.score === 'number'
          ? `<span class="fit-badge fit-high">${item.score}%</span>`
          : `<span class="artwork-ver">${theme.size}</span>`;

      const frameContent = item.file
        ? `<img src="${escapeHtml(item.file)}" alt="${escapeHtml(heading)}" class="${item.pixelated ? 'pixelated' : ''}" />`
        : `<div class="pending-placeholder"><strong>Chờ quota Image Gen</strong><span>Sẽ sinh ảnh thật khi hết 429</span></div>`;

      const frameHtml = item.file
        ? `<button type="button" class="example-frame-btn view-example-btn" data-id="${escapeHtml(item.id)}" title="Xem chi tiết">
             <div class="artwork-frame ${item.darkBg ? 'is-dark' : ''}">${frameContent}</div>
           </button>`
        : `<div class="artwork-frame ${item.darkBg ? 'is-dark' : ''}">${frameContent}</div>`;

      return `
      <article class="example-card">
        ${frameHtml}
        <div class="example-body">
          <div class="artwork-row">
            <span class="artwork-name">${escapeHtml(heading)}</span>
            ${rightBadge}
          </div>
          <span class="example-method">${escapeHtml(METHOD_LABELS[item.method] || item.method)}</span>
          <p class="example-note">${escapeHtml(item.note)}</p>
          <div class="example-actions">
            <button type="button" class="btn btn-ghost btn-sm view-example-btn" data-id="${escapeHtml(item.id)}" ${item.file ? '' : 'disabled'}>
              Xem
            </button>
            <button type="button" class="btn btn-soft btn-sm use-preset-btn" data-id="${escapeHtml(item.id)}">
              Dùng lựa chọn này
            </button>
          </div>
        </div>
      </article>
    `;
    })
    .join('');

  els.examplesGrid.querySelectorAll('.view-example-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = sourceList.find((e) => e.id === btn.dataset.id);
      if (item && item.file) openExampleModal(item);
    });
  });

  els.examplesGrid.querySelectorAll('.use-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = sourceList.find((e) => e.id === btn.dataset.id);
      if (!preset) return;
      openNewModal({
        category: preset.category,
        method: preset.method,
        size: theme.size,
        style: preset.style,
      });
    });
  });
}

function openExampleModal(item) {
  const theme = getCurrentExampleTheme();
  state.activeExample = item;
  state.exBgIndex = item.darkBg ? 1 : 0;
  state.exZoomed = false;
  state.exPixelated = Boolean(item.pixelated);

  const catShort = categoryDisplay(item.category).split(' (')[0];
  els.exModalTitle.textContent = `${catShort} × ${styleShort(item.style)}`;
  els.exModalSize.textContent = theme.size;

  if (typeof item.score === 'number') {
    els.exModalScore.textContent = `${item.score}% phù hợp`;
    els.exModalScore.classList.remove('hidden');
  } else {
    els.exModalScore.classList.add('hidden');
  }

  const bg = BG_CYCLE[state.exBgIndex];
  els.exCycleBgBtn.textContent = bg.label;
  els.exPreviewStage.className = `stage bg-${bg.key}`;
  applyStageZoom(els.exPreviewStage, els.exPreviewImg, false);
  els.exPixelToggleBtn.setAttribute('aria-pressed', String(state.exPixelated));
  els.exPreviewImg.src = item.file;
  els.exPreviewImg.alt = els.exModalTitle.textContent;
  els.exPreviewImg.classList.toggle('pixelated', state.exPixelated);
  els.exModalNote.textContent = item.note || '';

  els.exSpecGrid.innerHTML = specGridHtml(item, theme.size);
  els.exPromptBox.innerHTML = `<strong>${escapeHtml(theme.title)}</strong><br/>${escapeHtml(theme.description)}`;

  els.exampleModal.classList.remove('hidden');
}

function closeExampleModal() {
  state.activeExample = null;
  els.exampleModal.classList.add('hidden');
}

// =========================================================================
// Create Asset Modal & Custom Popover Triggers
// =========================================================================
function renderNewFormTriggers(autoPickTopStyle = false) {
  const catOpt = CATEGORIES.find((c) => c.value === state.newCategory) || CATEGORIES[0];
  els.newCategoryLabel.textContent = catOpt.label;

  const ranked = getRankedStyles(state.newCategory);
  if (autoPickTopStyle || !ranked.some((s) => s.value === state.selectedStyle)) {
    state.selectedStyle = ranked[0].value;
    const suggestedMethod = STYLE_DEFAULT_METHOD[state.selectedStyle];
    if (suggestedMethod) state.newMethod = suggestedMethod;
  }
  const curStyle = ranked.find((s) => s.value === state.selectedStyle) || ranked[0];
  els.styleTriggerLabel.textContent = `${curStyle.label} (${curStyle.desc})`;
  els.styleTriggerScore.textContent = `${curStyle.score}%`;
  els.styleTriggerScore.className = `fit-badge ${scoreClass(curStyle.score)}`;

  const methodOpt = METHODS.find((m) => m.value === state.newMethod) || METHODS[0];
  els.newMethodLabel.textContent = methodOpt.label;

  const sizeOpt = SIZES.find((s) => s.value === state.newSize) || SIZES[3];
  els.newSizeLabel.textContent = sizeOpt.label;

  const selection = resolveSelection(state.selectedNewProvider, state.selectedNewModel, state.selectedNewEffort);
  els.newModelLabel.textContent = selection.modelLabel;
  els.newEffortLabel.textContent = selection.efforts.length
    ? selection.efforts.find((e) => e.value === selection.effort)?.label || selection.effort || 'Auto'
    : 'Không áp dụng';
  els.newEffortTrigger.disabled = !selection.efforts.length;
}

function openNewModal(preset = null) {
  closePopover();
  if (preset) {
    if (preset.category) state.newCategory = preset.category;
    if (preset.style) state.selectedStyle = preset.style;
    if (preset.method) state.newMethod = preset.method;
    if (preset.size) state.newSize = preset.size;
  }
  renderNewProviderPicker();
  renderNewFormTriggers(false);
  els.newModal.classList.remove('hidden');
  document.getElementById('newTitle').focus();
}

function closeNewModal() {
  closePopover();
  els.newModal.classList.add('hidden');
}

// =========================================================================
// Event Listeners
// =========================================================================
els.searchInput.addEventListener('input', renderGrid);

// Workspace events
els.wsBackBtn.addEventListener('click', () => {
  closePopover();
  closeWorkspace();
});
els.wsInfoBtn.addEventListener('click', () => {
  state.infoOpen = !state.infoOpen;
  renderWorkspaceHeader();
});

els.wsModelTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  const info = getProviderInfo(state.wsProvider);
  openPopover({
    trigger: els.wsModelTrigger,
    title: `Chọn model · ${info.label}`,
    subtitle: info.planLabel,
    options: modelOptions(info),
    value: resolveSelection(state.wsProvider, state.wsModel, state.wsEffort).model,
    preferUp: true,
    searchable: true,
    allowCustom: true,
    minWidth: 320,
    onSelect: (val) => {
      state.wsModel = val;
      renderComposerHints();
    },
  });
});

els.wsEffortTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  const info = getProviderInfo(state.wsProvider);
  openPopover({
    trigger: els.wsEffortTrigger,
    title: `Effort · ${info.label}`,
    options: effortOptions(state.wsProvider, state.wsModel, state.wsEffort),
    value: resolveSelection(state.wsProvider, state.wsModel, state.wsEffort).effort,
    preferUp: true,
    minWidth: 270,
    onSelect: (val) => {
      state.wsEffort = val;
      renderComposerHints();
    },
  });
});

// Resizable Split-View Divider (Conversation ↔ Preview)
const SPLIT_STORAGE_KEY = 'studio.chatPaneWidthPct';
function applySplitWidth(pct) {
  const clamped = Math.min(72, Math.max(25, Number(pct) || 44));
  els.wsSplit.style.setProperty('--chat-pane-width', `${clamped.toFixed(1)}%`);
  try {
    localStorage.setItem(SPLIT_STORAGE_KEY, String(clamped.toFixed(1)));
  } catch {
    // ignore storage errors
  }
}

try {
  const savedSplit = localStorage.getItem(SPLIT_STORAGE_KEY);
  if (savedSplit) applySplitWidth(Number(savedSplit));
} catch {
  // ignore
}

els.wsSplitter.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  els.wsSplitter.setPointerCapture(e.pointerId);
  els.wsSplitter.classList.add('is-dragging');
  document.body.classList.add('is-resizing');

  const onMove = (ev) => {
    const rect = els.wsSplit.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((ev.clientX - rect.left) / rect.width) * 100;
    applySplitWidth(pct);
  };

  const onUp = () => {
    els.wsSplitter.classList.remove('is-dragging');
    document.body.classList.remove('is-resizing');
    els.wsSplitter.removeEventListener('pointermove', onMove);
    els.wsSplitter.removeEventListener('pointerup', onUp);
    els.wsSplitter.removeEventListener('pointercancel', onUp);
  };

  els.wsSplitter.addEventListener('pointermove', onMove);
  els.wsSplitter.addEventListener('pointerup', onUp);
  els.wsSplitter.addEventListener('pointercancel', onUp);
});

els.wsSplitter.addEventListener('dblclick', () => applySplitWidth(44));
els.wsSplitter.addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  e.preventDefault();
  const current = parseFloat(els.wsSplit.style.getPropertyValue('--chat-pane-width')) || 44;
  applySplitWidth(current + (e.key === 'ArrowRight' ? 3 : -3));
});

els.wsUndoBtn.addEventListener('click', () => requestUndo());

els.closeUndoBtn.addEventListener('click', closeUndoModal);
els.undoCancelBtn.addEventListener('click', closeUndoModal);
els.undoModal.addEventListener('click', (e) => {
  if (e.target === els.undoModal) closeUndoModal();
});
els.undoTrashBtn.addEventListener('click', () => {
  if (!state.pendingUndo) return;
  executeUndo(state.pendingUndo.targetTurnId, 'trash');
});
els.undoDeleteBtn.addEventListener('click', () => {
  if (!state.pendingUndo) return;
  executeUndo(state.pendingUndo.targetTurnId, 'delete');
});

els.chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const prompt = els.chatInput.value.trim();
  if (!prompt) return;
  const isInitial = (state.activeAsset?.versions || []).length === 0 && (state.conversation?.turns || []).length === 0;
  triggerTurn({ prompt, isInitial });
});

els.chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    els.chatForm.requestSubmit();
  }
});

els.chatStopBtn.addEventListener('click', () => stopActiveTurn());

// Theme switcher (Dark / Light Studio)
const THEME_STORAGE_KEY = 'studio.theme';
function applyTheme(theme) {
  const next = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore
  }
}

try {
  applyTheme(localStorage.getItem(THEME_STORAGE_KEY) || 'dark');
} catch {
  applyTheme('dark');
}

function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
}

els.galleryThemeBtn.addEventListener('click', toggleTheme);
els.wsThemeBtn.addEventListener('click', toggleTheme);

els.brandLink.addEventListener('click', (e) => {
  e.preventDefault();
  state.activeTab = 'assets';
  renderTabs();
  renderCurrentView();
});

els.wsBgSwitch.querySelectorAll('.bg-opt').forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = BG_CYCLE.findIndex((b) => b.key === btn.dataset.bg);
    if (idx !== -1) {
      state.bgIndex = idx;
      renderWorkspacePreview();
    }
  });
});

els.pixelToggleBtn.addEventListener('click', () => {
  state.pixelated = !state.pixelated;
  els.pixelToggleBtn.setAttribute('aria-pressed', String(state.pixelated));
  els.previewImg.classList.toggle('pixelated', state.pixelated);
});

function toggleStageZoom() {
  if (els.previewImg.classList.contains('hidden')) return;
  state.zoomed = !state.zoomed;
  els.zoomToggleBtn.setAttribute('aria-pressed', String(state.zoomed));
  applyStageZoom(els.previewStage, els.previewImg, state.zoomed);
}

els.zoomToggleBtn.addEventListener('click', toggleStageZoom);
els.previewStage.addEventListener('click', toggleStageZoom);

els.wsDeleteBtn.addEventListener('click', () =>
  withBusy(els.wsDeleteBtn, async () => {
    const asset = state.activeAsset;
    if (!asset) return;
    const ok = window.confirm(
      `Xóa asset "${asset.title}" (${asset.id}) cùng mọi phiên bản?\nThư mục được chuyển vào ${state.assetsDir}/.trash/.`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(asset.id)}`, { method: 'DELETE' });
      if (!res.ok) return showToast('Không xóa được asset');
      closeWorkspace();
      showToast(`Đã chuyển vào ${state.assetsDir}/.trash/`);
    } catch {
      showToast('Không kết nối được tới server');
    }
  })
);

// Example modal events
els.closeExModalBtn.addEventListener('click', closeExampleModal);
els.exampleModal.addEventListener('click', (e) => {
  if (e.target === els.exampleModal) closeExampleModal();
});
els.exCycleBgBtn.addEventListener('click', () => {
  state.exBgIndex = (state.exBgIndex + 1) % BG_CYCLE.length;
  const bg = BG_CYCLE[state.exBgIndex];
  els.exCycleBgBtn.textContent = bg.label;
  els.exPreviewStage.className = `stage bg-${bg.key}${state.exZoomed ? ' zoomed' : ''}`;
});
els.exPixelToggleBtn.addEventListener('click', () => {
  state.exPixelated = !state.exPixelated;
  els.exPixelToggleBtn.setAttribute('aria-pressed', String(state.exPixelated));
  els.exPreviewImg.classList.toggle('pixelated', state.exPixelated);
});
els.exPreviewStage.addEventListener('click', () => {
  state.exZoomed = !state.exZoomed;
  applyStageZoom(els.exPreviewStage, els.exPreviewImg, state.exZoomed);
});
els.exUsePresetBtn.addEventListener('click', () => {
  const item = state.activeExample;
  if (!item) return;
  const theme = getCurrentExampleTheme();
  closeExampleModal();
  openNewModal({
    category: item.category,
    method: item.method,
    size: theme.size,
    style: item.style,
  });
});

// Create modal custom popover triggers
els.newCategoryTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  openPopover({
    trigger: els.newCategoryTrigger,
    title: 'Chọn loại asset',
    options: CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
    value: state.newCategory,
    onSelect: (val) => {
      state.newCategory = val;
      renderNewFormTriggers(true);
    },
  });
});

els.styleTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  const ranked = getRankedStyles(state.newCategory);
  openPopover({
    trigger: els.styleTrigger,
    title: 'Phong cách phù hợp',
    subtitle: 'Xếp hạng %',
    options: ranked.map((s) => ({ value: s.value, label: s.label, desc: s.desc, score: s.score })),
    value: state.selectedStyle,
    minWidth: 340,
    onSelect: (val) => {
      state.selectedStyle = val;
      const suggestedMethod = STYLE_DEFAULT_METHOD[val];
      if (suggestedMethod) state.newMethod = suggestedMethod;
      renderNewFormTriggers(false);
    },
  });
});

els.newMethodTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  openPopover({
    trigger: els.newMethodTrigger,
    title: 'Cách tạo ưu tiên',
    options: METHODS.map((m) => ({ value: m.value, label: m.label })),
    value: state.newMethod,
    onSelect: (val) => {
      state.newMethod = val;
      renderNewFormTriggers(false);
    },
  });
});

els.newSizeTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  openPopover({
    trigger: els.newSizeTrigger,
    title: 'Kích thước đầu ra',
    options: SIZES.map((s) => ({ value: s.value, label: s.label })),
    value: state.newSize,
    onSelect: (val) => {
      state.newSize = val;
      renderNewFormTriggers(false);
    },
  });
});

els.newModelTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  const info = getProviderInfo(state.selectedNewProvider);
  openPopover({
    trigger: els.newModelTrigger,
    title: `Chọn model · ${info.label}`,
    subtitle: info.planLabel,
    options: modelOptions(info),
    value: resolveSelection(state.selectedNewProvider, state.selectedNewModel, state.selectedNewEffort).model,
    searchable: true,
    allowCustom: true,
    minWidth: 320,
    onSelect: (val) => {
      state.selectedNewModel = val;
      renderNewFormTriggers(false);
    },
  });
});

els.newEffortTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  const info = getProviderInfo(state.selectedNewProvider);
  openPopover({
    trigger: els.newEffortTrigger,
    title: `Effort · ${info.label}`,
    options: effortOptions(state.selectedNewProvider, state.selectedNewModel, state.selectedNewEffort),
    value: resolveSelection(state.selectedNewProvider, state.selectedNewModel, state.selectedNewEffort).effort,
    minWidth: 270,
    onSelect: (val) => {
      state.selectedNewEffort = val;
      renderNewFormTriggers(false);
    },
  });
});

document.addEventListener('click', (e) => {
  if (state.popover && !els.uiPopover.contains(e.target) && !state.popover.trigger.contains(e.target)) {
    closePopover();
  }
});

window.addEventListener('resize', () => closePopover());

els.newAssetBtn.addEventListener('click', () => openNewModal());
els.emptyNewBtn.addEventListener('click', () => openNewModal());
els.closeNewBtn.addEventListener('click', closeNewModal);
els.cancelNewBtn.addEventListener('click', closeNewModal);
els.newModal.addEventListener('click', (e) => {
  if (e.target === els.newModal) closeNewModal();
});

els.newAssetForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const submitBtn = els.newAssetForm.querySelector('button[type="submit"]');
  withBusy(submitBtn, async () => {
    const chosenProvider = state.selectedNewProvider;
    const { model: chosenModel, effort: chosenEffort } = resolveSelection(
      chosenProvider,
      state.selectedNewModel,
      state.selectedNewEffort
    );
    const payload = {
      title: document.getElementById('newTitle').value,
      category: state.newCategory,
      method: state.newMethod,
      size: state.newSize,
      style: state.selectedStyle,
      prompt: document.getElementById('newPrompt').value,
      provider: chosenProvider,
      model: chosenModel,
      effort: chosenEffort,
    };
    try {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return showToast('Không tạo được asset');

      const created = await res.json();
      els.newAssetForm.reset();
      state.newCategory = 'icon';
      state.newSize = '256x256';
      renderNewFormTriggers(true);
      closeNewModal();
      state.activeTab = 'assets';
      loadAssets().catch(() => {});
      await openWorkspace(created.id, {
        autoStartInitial: true,
        preferredProvider: chosenProvider,
        preferredModel: chosenModel,
        preferredEffort: chosenEffort,
      });
    } catch {
      showToast('Không kết nối được tới server');
    }
  });
});

window.addEventListener('focus', () => {
  if (!state.activeId) {
    loadAssets().catch(() => {});
  }
});

window.addEventListener('keydown', (e) => {
  if (state.popover) {
    if (e.key === 'Escape') {
      e.preventDefault();
      const trigger = state.popover.trigger;
      closePopover();
      trigger?.focus();
      return;
    }
    state.popover.handleKey(e);
    return;
  }
  if (
    e.key === '/' &&
    !state.activeId &&
    state.activeTab === 'assets' &&
    document.activeElement?.tagName !== 'INPUT' &&
    document.activeElement?.tagName !== 'TEXTAREA' &&
    els.newModal.classList.contains('hidden')
  ) {
    e.preventDefault();
    els.searchInput.focus();
    return;
  }
  if (e.key === 'Escape') {
    if (!els.undoModal.classList.contains('hidden')) closeUndoModal();
    else if (!els.newModal.classList.contains('hidden')) closeNewModal();
    else if (!els.exampleModal.classList.contains('hidden')) closeExampleModal();
  }
});

window.addEventListener('popstate', () => {
  closePopover();
  const id = getAssetIdFromUrl();
  if (id) {
    openWorkspace(id, { updateUrl: false }).then((ok) => {
      if (!ok) syncAssetUrl(null, true);
    });
  } else if (state.activeId) {
    closeWorkspace({ updateUrl: false });
  }
});

// Initialize
renderNewFormTriggers(true);

Promise.all([loadProviders(), loadAssets()])
  .then(() => {
    const initialId = getAssetIdFromUrl();
    if (initialId) {
      openWorkspace(initialId, { updateUrl: false }).then((ok) => {
        if (!ok) syncAssetUrl(null, true);
      });
    }
  })
  .catch((err) => {
    console.error(err);
    showToast('Không kết nối được tới server');
  });
