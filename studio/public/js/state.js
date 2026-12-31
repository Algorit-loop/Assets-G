import {
  METHOD_LABELS,
  STYLE_LABELS,
  STYLE_SHORT_LABELS,
  CATEGORY_LABELS,
} from '../presets.js';

export const BG_CYCLE = [
  { key: 'checker', label: 'Nền: Caro' },
  { key: 'dark', label: 'Nền: Tối' },
  { key: 'light', label: 'Nền: Sáng' },
];

export const state = {
  usage: {},
  usageTab: null,
  assets: [],
  assetErrors: [],
  providers: [],
  defaultProvider: 'claude',
  selectedNewProvider: 'claude',
  selectedNewModel: '',
  selectedNewEffort: '',

  activeTab: 'assets', // 'assets' | 'examples'
  assetCategoryFilter: 'all',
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
  streamDisconnected: false,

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

export const els = {
  studioHeader: document.getElementById('studioHeader'),
  galleryMain: document.getElementById('galleryMain'),
  brandLink: document.getElementById('brandLink'),
  statusTabs: document.getElementById('statusTabs'),
  searchInput: document.getElementById('searchInput'),
  galleryThemeBtn: document.getElementById('galleryThemeBtn'),
  wsThemeBtn: document.getElementById('wsThemeBtn'),
  newAssetBtn: document.getElementById('newAssetBtn'),
  emptyNewBtn: document.getElementById('emptyNewBtn'),
  assetsView: document.getElementById('assetsView'),
  galleryStats: document.getElementById('galleryStats'),
  assetCategoryFilter: document.getElementById('assetCategoryFilter'),
  assetGrid: document.getElementById('assetGrid'),
  emptyState: document.getElementById('emptyState'),
  searchEmptyState: document.getElementById('searchEmptyState'),
  searchEmptyText: document.getElementById('searchEmptyText'),
  clearSearchBtn: document.getElementById('clearSearchBtn'),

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
  wsAssetMeta: document.getElementById('wsAssetMeta'),
  wsRunningBadge: document.getElementById('wsRunningBadge'),
  wsConnBadge: document.getElementById('wsConnBadge'),
  wsProviderSwitch: document.getElementById('wsProviderSwitch'),
  wsInfoBtn: document.getElementById('wsInfoBtn'),
  wsInfoDrawer: document.getElementById('wsInfoDrawer'),
  wsSpecGrid: document.getElementById('wsSpecGrid'),
  wsPromptText: document.getElementById('wsPromptText'),
  wsDeleteBtn: document.getElementById('wsDeleteBtn'),

  wsSplit: document.getElementById('wsSplit'),
  wsSplitter: document.getElementById('wsSplitter'),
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

  // Undo & Usage modals
  undoModal: document.getElementById('undoModal'),
  usageModal: document.getElementById('usageModal'),
  usageTabs: document.getElementById('usageTabs'),
  usagePanel: document.getElementById('usagePanel'),
  closeUsageBtn: document.getElementById('closeUsageBtn'),
  closeUndoBtn: document.getElementById('closeUndoBtn'),
  undoModalTitle: document.getElementById('undoModalTitle'),
  undoModalDesc: document.getElementById('undoModalDesc'),
  undoCancelBtn: document.getElementById('undoCancelBtn'),
  undoTrashBtn: document.getElementById('undoTrashBtn'),
  undoDeleteBtn: document.getElementById('undoDeleteBtn'),

  uiPopover: document.getElementById('uiPopover'),
  toast: document.getElementById('toast'),
};

export function scoreClass(score) {
  if (score >= 85) return 'fit-high';
  if (score >= 60) return 'fit-mid';
  return 'fit-low';
}

export function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatTime(iso) {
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

export function formatResetTime(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const sameDay = date.toDateString() === new Date().toDateString();
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? time : `${time} ${date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
}

export function getLatestVersion(asset) {
  return asset?.versions?.length ? asset.versions[asset.versions.length - 1] : null;
}

export function getNextVersionLabel(asset) {
  let maxNum = 0;
  for (const v of asset?.versions || []) {
    const m = String(v?.version || '').match(/^v(\d+)$/i);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `v${maxNum + 1}`;
}

export function styleDisplay(value) {
  return STYLE_LABELS[value] || value || '';
}

export function styleShort(value) {
  return STYLE_SHORT_LABELS[value] || value || '';
}

export function categoryDisplay(value) {
  return CATEGORY_LABELS[value] || value || '';
}

export function getProviderInfo(id) {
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

export function findModel(info, value) {
  return info.models.find((m) => m.value === value) || info.models.find((m) => m.resolvedModel === value) || null;
}

export function getModelLabel(providerId, modelValue) {
  return findModel(getProviderInfo(providerId), modelValue)?.label || modelValue;
}

export function getEffortLabel(providerId, modelValue, effortValue) {
  const { efforts } = resolveSelection(providerId, modelValue, effortValue);
  return efforts.find((e) => e.value === effortValue)?.label || effortValue;
}

// Đổi lựa chọn đã lưu (có thể trống) thành đúng model + effort sẽ gửi cho CLI
export function resolveSelection(providerId, modelValue, effortValue) {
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

export function modelOptions(info) {
  return info.models.map((m) => ({
    value: m.value,
    label: m.label,
    desc: m.desc,
    tag: m.value && m.value === info.defaultModel ? 'Mặc định' : '',
    group: m.more ? 'Model khác' : '',
  }));
}

export function effortOptions(providerId, modelValue, effortValue) {
  const { model, efforts } = resolveSelection(providerId, modelValue, effortValue);
  const defaultEffort = findModel(getProviderInfo(providerId), model)?.defaultEffort;
  return efforts.map((e) => ({ ...e, tag: e.value && e.value === defaultEffort ? 'Mặc định' : '' }));
}

export function formatTokens(n) {
  const num = Number(n || 0);
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}

export function formatDuration(ms) {
  if (typeof ms !== 'number' || ms <= 0) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

let toastTimer = null;
export function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2800);
}

export async function withBusy(btn, fn) {
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } finally {
    if (btn) btn.disabled = false;
  }
}

export async function readErrorMessage(res, fallback) {
  try {
    const data = await res.json();
    if (typeof data?.error === 'string' && data.error.trim()) return data.error.trim();
  } catch {
    // ignore
  }
  return fallback;
}

export function applyStageZoom(stageEl, imgEl, zoomed) {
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

export function getAssetIdFromUrl() {
  const match = window.location.pathname.match(/^\/asset\/([^/]+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export function syncAssetUrl(id, replace = false) {
  const target = id ? `/asset/${encodeURIComponent(id)}` : '/';
  if (window.location.pathname === target) return;
  if (replace) history.replaceState({ assetId: id || null }, '', target);
  else history.pushState({ assetId: id || null }, '', target);
}

export function specGridHtml(item, size) {
  return `
    <dt>Loại</dt><dd>${escapeHtml(categoryDisplay(item.category))}</dd>
    <dt>Phong cách</dt><dd>${escapeHtml(styleDisplay(item.style) || '—')}</dd>
    <dt>Cách tạo</dt><dd>${escapeHtml(METHOD_LABELS[item.method] || item.method)}</dd>
    <dt>Kích thước</dt><dd>${escapeHtml(size)}</dd>
  `;
}
