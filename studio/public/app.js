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

const STATUS_META = {
  idea: { label: 'Chờ AI', cls: 'st-idea' },
  in_progress: { label: 'Đang tạo', cls: 'st-in_progress' },
  review: { label: 'Chờ duyệt', cls: 'st-review' },
  revision: { label: 'Cần sửa', cls: 'st-revision' },
  approved: { label: 'Đã duyệt', cls: 'st-approved' },
};

const BG_CYCLE = [
  { key: 'checker', label: 'Nền: Caro' },
  { key: 'dark', label: 'Nền: Tối' },
  { key: 'light', label: 'Nền: Sáng' },
];

const state = {
  assetsDir: 'assets',
  assets: [],
  assetErrors: [], // asset.json không đọc được
  activeTab: 'all', // 'all' | 'idea' | 'review' | 'revision' | 'approved' | 'examples'
  exampleTheme: 'dragon', // 'dragon' | 'knight'
  exampleMode: 'top90', // 'top90' | 'methods'
  exampleCategory: 'all',
  exampleMethod: 'all',
  activeId: null,
  activeVersion: null,
  bgIndex: 0,
  zoomed: false,
  pixelated: false,
  originalPrompt: '',
  editingFeedbackId: null,
  editingFeedbackDraft: '',
  selectedStyle: 'flat-minimal',
  styleFocusIndex: -1,
  activeExample: null,
  exBgIndex: 0,
  exZoomed: false,
  exPixelated: false,
};

const els = {
  workspacePath: document.getElementById('workspacePath'),
  statusTabs: document.getElementById('statusTabs'),
  searchInput: document.getElementById('searchInput'),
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

  detailModal: document.getElementById('detailModal'),
  closeDetailBtn: document.getElementById('closeDetailBtn'),
  detailTitle: document.getElementById('detailTitle'),
  detailStatusBadge: document.getElementById('detailStatusBadge'),
  versionTabs: document.getElementById('versionTabs'),
  cycleBgBtn: document.getElementById('cycleBgBtn'),
  pixelToggleBtn: document.getElementById('pixelToggleBtn'),
  previewStage: document.getElementById('previewStage'),
  previewImg: document.getElementById('previewImg'),
  previewEmpty: document.getElementById('previewEmpty'),
  handoffSection: document.getElementById('handoffSection'),
  reviewSection: document.getElementById('reviewSection'),
  detailFilePath: document.getElementById('detailFilePath'),
  copyAiBtn: document.getElementById('copyAiBtn'),
  detailSpecGrid: document.getElementById('detailSpecGrid'),
  detailPrompt: document.getElementById('detailPrompt'),
  updatePromptBtn: document.getElementById('updatePromptBtn'),
  revertPromptBtn: document.getElementById('revertPromptBtn'),
  approveBtn: document.getElementById('approveBtn'),
  deleteBtn: document.getElementById('deleteBtn'),
  feedbackList: document.getElementById('feedbackList'),
  revisionForm: document.getElementById('revisionForm'),
  feedbackInput: document.getElementById('feedbackInput'),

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

  newModal: document.getElementById('newModal'),
  closeNewBtn: document.getElementById('closeNewBtn'),
  cancelNewBtn: document.getElementById('cancelNewBtn'),
  newAssetForm: document.getElementById('newAssetForm'),
  newCategory: document.getElementById('newCategory'),
  newMethod: document.getElementById('newMethod'),
  newSize: document.getElementById('newSize'),

  styleDropdown: document.getElementById('styleDropdown'),
  styleTrigger: document.getElementById('styleTrigger'),
  styleTriggerLabel: document.getElementById('styleTriggerLabel'),
  styleTriggerScore: document.getElementById('styleTriggerScore'),
  styleMenu: document.getElementById('styleMenu'),

  toast: document.getElementById('toast'),
};

function populateSelect(selectEl, options, defaultValue) {
  selectEl.innerHTML = options
    .map((opt) => `<option value="${escapeHtml(opt.value)}">${escapeHtml(opt.label)}</option>`)
    .join('');
  if (defaultValue) selectEl.value = defaultValue;
}

function scoreClass(score) {
  if (score >= 85) return 'fit-high';
  if (score >= 60) return 'fit-mid';
  return 'fit-low';
}

function selectStyleValue(value) {
  state.selectedStyle = value;
  const suggestedMethod = STYLE_DEFAULT_METHOD[state.selectedStyle];
  if (suggestedMethod) els.newMethod.value = suggestedMethod;
  renderRankedStyleDropdown(false);
  closeStyleMenu();
  els.styleTrigger.focus();
}

function updateStyleOptionHighlight() {
  const options = els.styleMenu.querySelectorAll('.ranked-option');
  options.forEach((li, idx) => {
    const isActive = idx === state.styleFocusIndex;
    li.classList.toggle('active', isActive);
    if (isActive) li.scrollIntoView({ block: 'nearest' });
  });
}

function renderRankedStyleDropdown(autoPickTop = false) {
  const category = els.newCategory.value || 'icon';
  const ranked = getRankedStyles(category);

  if (autoPickTop || !ranked.some((s) => s.value === state.selectedStyle)) {
    state.selectedStyle = ranked[0].value;
  }

  const current = ranked.find((s) => s.value === state.selectedStyle) || ranked[0];
  els.styleTriggerLabel.textContent = `${current.label} (${current.desc})`;
  els.styleTriggerScore.textContent = `${current.score}%`;
  els.styleTriggerScore.className = `fit-badge ${scoreClass(current.score)}`;

  els.styleMenu.innerHTML = ranked
    .map(
      (item) => `
      <li
        class="ranked-option"
        role="option"
        data-value="${escapeHtml(item.value)}"
        aria-selected="${item.value === state.selectedStyle ? 'true' : 'false'}"
      >
        <span class="ranked-opt-text">
          <span>${escapeHtml(item.label)}</span>
          <span class="ranked-opt-desc">${escapeHtml(item.desc)}</span>
        </span>
        <span class="fit-badge ${scoreClass(item.score)}">${item.score}%</span>
      </li>
    `
    )
    .join('');

  els.styleMenu.querySelectorAll('.ranked-option').forEach((li, idx) => {
    li.addEventListener('click', () => selectStyleValue(li.dataset.value));
    li.addEventListener('mouseenter', () => {
      state.styleFocusIndex = idx;
      updateStyleOptionHighlight();
    });
  });

  if (autoPickTop) {
    const suggestedMethod = STYLE_DEFAULT_METHOD[state.selectedStyle];
    if (suggestedMethod) els.newMethod.value = suggestedMethod;
  }
}

function openStyleMenu() {
  els.styleMenu.classList.remove('hidden');
  els.styleTrigger.setAttribute('aria-expanded', 'true');
  const options = Array.from(els.styleMenu.querySelectorAll('.ranked-option'));
  state.styleFocusIndex = Math.max(
    0,
    options.findIndex((li) => li.dataset.value === state.selectedStyle)
  );
  updateStyleOptionHighlight();
}

function closeStyleMenu() {
  els.styleMenu.classList.add('hidden');
  els.styleTrigger.setAttribute('aria-expanded', 'false');
  state.styleFocusIndex = -1;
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

async function withBusy(btn, fn) {
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  try {
    return await fn();
  } finally {
    if (btn) btn.disabled = false;
  }
}

let toastTimer = null;
function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.add('hidden'), 2600);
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
  return asset.versions?.length ? asset.versions[asset.versions.length - 1] : null;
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

// Quy trình chi tiết cho AI, tính từ thư mục gốc dự án
const AI_WORKFLOW_PATH = 'docs/ai-workflow.md';

function getPendingFeedback(asset) {
  if (!asset?.pendingFeedbackId) return null;
  return (asset.feedback || []).find((item) => item.id === asset.pendingFeedbackId) || null;
}

function buildAiCommand(asset) {
  const pendingFb = getPendingFeedback(asset);

  const lines = [
    `Hãy tạo bản tiếp theo cho asset 2D dưới đây (đường dẫn tính từ thư mục gốc dự án).`,
    ``,
    `- Quy trình bắt buộc, đọc trước khi làm: ${AI_WORKFLOW_PATH}`,
    `- File yêu cầu: ${asset.specPath}`,
    `- Phạm vi độc lập: chỉ đọc/ghi trong ${asset.folderPath}/, KHÔNG liệt kê hay đọc các thư mục asset khác trong ${state.assetsDir}/.`,
    ``,
    `- Asset: ${asset.title} (${asset.id})`,
    `- Loại: ${categoryDisplay(asset.category)} | Cách tạo: ${METHOD_LABELS[asset.method] || asset.method} | Kích thước: ${asset.size}`,
    asset.style ? `- Phong cách: ${styleDisplay(asset.style)}` : null,
    asset.hasPendingPromptUpdate ? `- Lưu ý: Mô tả yêu cầu trong file đã được cập nhật.` : null,
    pendingFb ? `- Feedback mới nhất cần sửa: ${pendingFb.comment}` : null,
    ``,
    `Tự xác định số bản tiếp theo theo quy trình, không ghi đè bản cũ.`,
  ].filter((line) => line !== null);

  return lines.join('\n');
}

// Trả về true nếu copy được, không ném lỗi
async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Trình duyệt từ chối: thử cách cũ bên dưới
    }
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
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

async function loadAssets() {
  const res = await fetch('/api/assets', { cache: 'no-store' });
  if (!res.ok) throw new Error('Không tải được danh sách asset');
  const data = await res.json();
  state.assetsDir = data.assetsDir || 'assets';
  const prevActive = state.assets.find((a) => a.id === state.activeId);
  state.assets = data.assets || [];
  state.assetErrors = data.errors || [];
  els.workspacePath.textContent = `${state.assetsDir}/`;
  renderTabs();
  renderCurrentView();
  if (state.activeId) {
    const updated = state.assets.find((a) => a.id === state.activeId);
    if (updated) {
      // Đang xem bản mới nhất thì tự chuyển sang bản mới hơn; đang xem bản cũ thì giữ nguyên
      const prevLatest = prevActive ? getLatestVersion(prevActive)?.version ?? null : null;
      const stillExists = updated.versions.some((v) => v.version === state.activeVersion);
      if (state.activeVersion === prevLatest || !stillExists) {
        state.activeVersion = getLatestVersion(updated)?.version ?? null;
      }
      renderDetail(updated);
    } else {
      closeDetail(true);
      showToast('Asset này không còn tồn tại');
    }
  }
}

function renderTabs() {
  const counts = {
    all: state.assets.length + state.assetErrors.length,
    idea: state.assets.filter((a) => a.status === 'idea' || a.status === 'in_progress').length,
    review: state.assets.filter((a) => a.status === 'review').length,
    revision: state.assets.filter((a) => a.status === 'revision').length,
    approved: state.assets.filter((a) => a.status === 'approved').length,
  };

  const tabs = [
    { key: 'all', label: 'Tất cả' },
    { key: 'idea', label: 'Chờ AI' },
    { key: 'review', label: 'Chờ duyệt' },
    { key: 'revision', label: 'Cần sửa' },
    { key: 'approved', label: 'Đã duyệt' },
  ];

  const assetTabsHtml = tabs
    .map(
      (t) => `
      <button type="button" class="tab-btn ${state.activeTab === t.key ? 'active' : ''}" data-tab="${t.key}">
        ${t.label}
        <span class="tab-count">${counts[t.key]}</span>
      </button>
    `
    )
    .join('');

  const totalExamples = TOP_FIT_EXAMPLES.length + DRAGON_TOP_FIT_EXAMPLES.length;
  const exampleTabHtml = `
    <span class="tab-divider" aria-hidden="true"></span>
    <button type="button" class="tab-btn ${state.activeTab === 'examples' ? 'active' : ''}" data-tab="examples">
      Mẫu tham khảo
      <span class="tab-count">${totalExamples}</span>
    </button>
  `;

  els.statusTabs.innerHTML = assetTabsHtml + exampleTabHtml;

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
  els.searchInput.classList.toggle('hidden', isExamples);

  if (isExamples) {
    renderExamples();
  } else {
    renderGrid();
  }
}

function getFilteredAssets() {
  const q = els.searchInput.value.trim().toLowerCase();
  return state.assets.filter((a) => {
    if (state.activeTab === 'idea') {
      if (a.status !== 'idea' && a.status !== 'in_progress') return false;
    } else if (state.activeTab !== 'all' && a.status !== state.activeTab) {
      return false;
    }
    if (q) {
      const hay = [a.id, a.title, a.category, a.method, a.style, a.prompt].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderGrid() {
  const list = getFilteredAssets();
  els.emptyState.classList.toggle('hidden', list.length > 0 || state.assetErrors.length > 0);
  // Asset lỗi luôn hiện ở mọi tab vì không đọc được trạng thái của nó
  const errorCards = state.assetErrors
    .map(
      (err) => `
        <div class="asset-error" role="alert">
          <strong>${escapeHtml(err.id)}: asset.json bị lỗi</strong>
          <code>${escapeHtml(err.specPath)}</code>
          <span>${escapeHtml(err.message)}</span>
          <span>Sửa file này rồi quay lại trang để tải lại.</span>
        </div>
      `
    )
    .join('');
  const tiles = list
    .map((asset) => {
      const latest = getLatestVersion(asset);
      const st = STATUS_META[asset.status] || STATUS_META.idea;
      const thumb = latest
        ? `<img src="${escapeHtml(latest.url)}?t=${encodeURIComponent(asset.updatedAt || '')}" alt="${escapeHtml(asset.title)}" class="${asset.style === 'pixel-16bit' ? 'pixelated' : ''}" />`
        : `<div class="artwork-placeholder">Chưa có bản vẽ</div>`;

      // Thẻ hẹp nên chỉ lấy phần đầu của nhãn, ví dụ "Sprite / Nhân vật game" thành "Sprite"
      const catShort = categoryDisplay(asset.category).split(/ [(/]/)[0];
      const stShort = asset.style ? styleShort(asset.style).split(' / ')[0] : '';
      return `
        <a href="/asset/${encodeURIComponent(asset.id)}" class="artwork-tile" data-id="${escapeHtml(asset.id)}">
          <div class="artwork-frame">${thumb}</div>
          <div class="artwork-caption">
            <div class="artwork-row">
              <span class="artwork-name">${escapeHtml(asset.title)}</span>
              <span class="status-pill ${st.cls}">${st.label}</span>
            </div>
            <div class="artwork-row artwork-sub">
              <span class="artwork-kind">${escapeHtml([catShort, stShort].filter(Boolean).join(', '))}</span>
              <span class="artwork-ver">${escapeHtml([asset.size, latest?.version].filter(Boolean).join(', '))}</span>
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
      openDetail(tile.dataset.id);
    });
  });
}

function getCurrentExampleTheme() {
  return EXAMPLE_THEMES[state.exampleTheme] || EXAMPLE_THEMES.dragon;
}

function renderExamples() {
  const theme = getCurrentExampleTheme();
  const isDragon = state.exampleTheme === 'dragon';

  // Theme sub-tabs: Hiệp sĩ | Rồng
  const dragonReadyCount = DRAGON_TOP_FIT_EXAMPLES.filter((e) => !e.pendingImageGen).length;
  const themeTabs = [
    { key: 'knight', label: 'Hiệp sĩ', badge: `${TOP_FIT_EXAMPLES.length}` },
    {
      key: 'dragon',
      label: 'Rồng',
      badge: dragonReadyCount === DRAGON_TOP_FIT_EXAMPLES.length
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

function specGridHtml(item, size) {
  return `
    <dt>Loại</dt><dd>${escapeHtml(categoryDisplay(item.category))}</dd>
    <dt>Phong cách</dt><dd>${escapeHtml(styleDisplay(item.style) || '—')}</dd>
    <dt>Cách tạo</dt><dd>${escapeHtml(METHOD_LABELS[item.method] || item.method)}</dd>
    <dt>Kích thước</dt><dd>${escapeHtml(size)}</dd>
  `;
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

function openDetail(id, { updateUrl = true } = {}) {
  const asset = state.assets.find((a) => a.id === id);
  if (!asset) return false;
  state.activeId = id;
  const latest = getLatestVersion(asset);
  state.activeVersion = latest ? latest.version : null;
  state.zoomed = false;
  applyStageZoom(els.previewStage, els.previewImg, false);
  state.pixelated = asset.category === 'sprite' || asset.style === 'pixel-16bit';
  state.editingFeedbackId = null;
  state.editingFeedbackDraft = '';
  els.detailPrompt.value = state.originalPrompt = asset.prompt || '';
  renderDetail(asset);
  els.detailModal.classList.remove('hidden');
  if (updateUrl) syncAssetUrl(id);
  return true;
}

function closeDetail(force = false, { updateUrl = true } = {}) {
  if (!force && state.activeId && !els.detailPrompt.readOnly && els.detailPrompt.value !== state.originalPrompt) {
    if (!window.confirm('Mô tả yêu cầu có thay đổi chưa lưu. Đóng và bỏ thay đổi?')) {
      return false;
    }
  }
  state.activeId = null;
  state.editingFeedbackId = null;
  state.editingFeedbackDraft = '';
  state.zoomed = false;
  applyStageZoom(els.previewStage, els.previewImg, false);
  els.detailModal.classList.add('hidden');
  if (updateUrl) syncAssetUrl(null);
  return true;
}

function renderDetail(asset) {
  const st = STATUS_META[asset.status] || STATUS_META.idea;
  els.detailTitle.textContent = asset.title;
  els.detailStatusBadge.textContent = st.label;
  els.detailStatusBadge.className = `status-pill ${st.cls}`;

  const pendingFb = getPendingFeedback(asset);
  const hasPendingPrompt = Boolean(asset.hasPendingPromptUpdate);
  const showHandoff =
    asset.status === 'idea' ||
    asset.status === 'in_progress' ||
    Boolean(pendingFb) ||
    hasPendingPrompt;

  els.handoffSection.classList.toggle('hidden', !showHandoff);
  if (showHandoff) {
    if (els.handoffSection.parentElement.firstElementChild !== els.handoffSection) {
      els.handoffSection.parentElement.prepend(els.handoffSection);
    }
    els.copyAiBtn.classList.add('btn-primary');
    els.copyAiBtn.classList.remove('btn-ghost');
  }

  els.detailFilePath.textContent = asset.specPath;
  els.detailSpecGrid.innerHTML = specGridHtml(asset, asset.size);

  if (hasPendingPrompt) {
    els.detailPrompt.readOnly = true;
    state.originalPrompt = asset.prompt || '';
    els.detailPrompt.value = state.originalPrompt;
    els.updatePromptBtn.classList.add('hidden');
    els.revertPromptBtn.classList.remove('hidden');
  } else {
    els.detailPrompt.readOnly = false;
    // Giữ phần mô tả đang gõ dở khi trang tự tải lại
    const hasDraft = els.detailPrompt.value !== state.originalPrompt;
    state.originalPrompt = asset.prompt || '';
    if (!hasDraft) els.detailPrompt.value = state.originalPrompt;
    els.updatePromptBtn.classList.toggle('hidden', els.detailPrompt.value.trim() === state.originalPrompt.trim());
    els.revertPromptBtn.classList.add('hidden');
  }

  els.approveBtn.classList.toggle('hidden', asset.status === 'approved');
  els.revisionForm.classList.toggle('hidden', Boolean(pendingFb));

  if (state.editingFeedbackId && (!pendingFb || state.editingFeedbackId !== pendingFb.id)) {
    state.editingFeedbackId = null;
    state.editingFeedbackDraft = '';
  }

  const versions = asset.versions || [];
  if (versions.length > 1) {
    els.versionTabs.innerHTML = versions
      .map(
        (v) =>
          `<button type="button" class="version-tab ${v.version === state.activeVersion ? 'active' : ''}" data-ver="${escapeHtml(v.version)}">${escapeHtml(v.version)}</button>`
      )
      .join('');
    els.versionTabs.querySelectorAll('.version-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeVersion = btn.dataset.ver;
        state.zoomed = false;
        applyStageZoom(els.previewStage, els.previewImg, false);
        renderDetail(asset);
      });
    });
  } else {
    els.versionTabs.innerHTML =
      versions.length === 1 ? `<span class="artwork-ver">${escapeHtml(versions[0].version)}</span>` : '';
  }

  const bg = BG_CYCLE[state.bgIndex];
  els.cycleBgBtn.textContent = bg.label;
  els.previewStage.className = `stage bg-${bg.key}${state.zoomed ? ' zoomed' : ''}`;
  els.pixelToggleBtn.setAttribute('aria-pressed', String(state.pixelated));

  const selected = versions.find((v) => v.version === state.activeVersion) || getLatestVersion(asset);
  if (selected) {
    els.previewImg.src = `${selected.url}?t=${encodeURIComponent(asset.updatedAt || '')}`;
    els.previewImg.classList.remove('hidden');
    els.previewImg.classList.toggle('pixelated', state.pixelated);
    els.previewEmpty.classList.add('hidden');
  } else {
    els.previewImg.classList.add('hidden');
    els.previewEmpty.classList.remove('hidden');
  }

  const fb = asset.feedback || [];
  const editingInput = els.feedbackList.querySelector('.feedback-edit-input');
  const isActivelyEditing = Boolean(editingInput && document.activeElement === editingInput && state.editingFeedbackId);
  if (!isActivelyEditing) {
    els.feedbackList.innerHTML = fb.length
      ? fb
          .map((item) => {
            const isPending = Boolean(pendingFb && item.id === pendingFb.id);
            const meta = `${item.version ? `${escapeHtml(item.version)}, ` : ''}${formatTime(item.createdAt)}`;
            if (isPending && state.editingFeedbackId === item.id) {
              return `
                <div class="feedback-item feedback-item-pending" data-fb-id="${escapeHtml(item.id)}">
                  <div class="feedback-head">
                    <div class="feedback-meta">${meta}</div>
                  </div>
                  <div class="feedback-edit-form">
                    <textarea class="textarea feedback-edit-input" rows="2">${escapeHtml(state.editingFeedbackDraft)}</textarea>
                    <div class="feedback-edit-actions">
                      <button type="button" class="btn btn-ghost btn-sm feedback-action-btn" data-action="cancel-edit">Hủy</button>
                      <button type="button" class="btn btn-primary btn-sm feedback-action-btn" data-action="save-edit">Lưu</button>
                    </div>
                  </div>
                </div>
              `;
            }
            const actionsHtml = isPending
              ? `
                <div class="feedback-actions">
                  <button type="button" class="btn btn-ghost btn-sm feedback-action-btn" data-action="edit">Chỉnh sửa</button>
                  <button type="button" class="btn btn-ghost btn-sm feedback-action-btn feedback-action-delete" data-action="delete">Xóa</button>
                </div>
              `
              : '';
            return `
              <div class="feedback-item${isPending ? ' feedback-item-pending' : ''}" data-fb-id="${escapeHtml(item.id)}">
                <div class="feedback-head">
                  <div class="feedback-meta">${meta}</div>
                  ${actionsHtml}
                </div>
                <div>${escapeHtml(item.comment)}</div>
              </div>
            `;
          })
          .join('')
      : '';
  }
}

// Events
els.searchInput.addEventListener('input', renderGrid);

els.closeDetailBtn.addEventListener('click', () => closeDetail());
els.detailModal.addEventListener('click', (e) => {
  if (e.target === els.detailModal) closeDetail();
});

els.cycleBgBtn.addEventListener('click', () => {
  state.bgIndex = (state.bgIndex + 1) % BG_CYCLE.length;
  const bg = BG_CYCLE[state.bgIndex];
  els.cycleBgBtn.textContent = bg.label;
  els.previewStage.className = `stage bg-${bg.key}${state.zoomed ? ' zoomed' : ''}`;
});

els.pixelToggleBtn.addEventListener('click', () => {
  state.pixelated = !state.pixelated;
  els.pixelToggleBtn.setAttribute('aria-pressed', String(state.pixelated));
  els.previewImg.classList.toggle('pixelated', state.pixelated);
});

els.previewStage.addEventListener('click', () => {
  if (els.previewImg.classList.contains('hidden')) return;
  state.zoomed = !state.zoomed;
  applyStageZoom(els.previewStage, els.previewImg, state.zoomed);
});

els.copyAiBtn.addEventListener('click', () =>
  withBusy(els.copyAiBtn, async () => {
    const id = state.activeId;
    if (!id) return;
    const asset = state.assets.find((a) => a.id === id);
    if (!asset) return;
    const copied = await copyText(buildAiCommand(asset));
    showToast(
      copied
        ? 'Đã copy prompt cho AI — dán vào khung chat để chạy'
        : 'Trình duyệt không cho copy, hãy thử bấm lại'
    );
  })
);

els.detailPrompt.addEventListener('input', () => {
  if (els.detailPrompt.readOnly) return;
  const dirty = els.detailPrompt.value.trim() !== state.originalPrompt.trim();
  els.updatePromptBtn.classList.toggle('hidden', !dirty);
});

els.updatePromptBtn.addEventListener('click', () =>
  withBusy(els.updatePromptBtn, async () => {
    const id = state.activeId;
    if (!id) return;
    const nextPrompt = els.detailPrompt.value.trim();
    if (nextPrompt === state.originalPrompt.trim()) return;
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: nextPrompt, savePreviousPrompt: true }),
      });
      if (!res.ok) return showToast('Cập nhật mô tả thất bại');
      state.originalPrompt = nextPrompt;
      await loadAssets();
      showToast('Đã cập nhật mô tả — bấm "Copy prompt cho AI" hoặc "Quay lại" nếu cần sửa');
    } catch {
      showToast('Không kết nối được tới server');
    }
  })
);

els.revertPromptBtn.addEventListener('click', () =>
  withBusy(els.revertPromptBtn, async () => {
    const id = state.activeId;
    if (!id) return;
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revertPrompt: true }),
      });
      if (!res.ok) return showToast('Không thể quay lại mô tả cũ');
      const updated = await res.json();
      state.originalPrompt = updated.prompt || '';
      els.detailPrompt.value = state.originalPrompt;
      await loadAssets();
      showToast('Đã quay lại mô tả trước đó');
    } catch {
      showToast('Không kết nối được tới server');
    }
  })
);

els.approveBtn.addEventListener('click', () =>
  withBusy(els.approveBtn, async () => {
    const id = state.activeId;
    if (!id) return;
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved' }),
      });
      if (!res.ok) return showToast('Không cập nhật được trạng thái');
      await loadAssets();
      showToast('Đã duyệt asset');
    } catch {
      showToast('Không kết nối được tới server');
    }
  })
);

els.deleteBtn.addEventListener('click', () =>
  withBusy(els.deleteBtn, async () => {
    const asset = state.assets.find((a) => a.id === state.activeId);
    if (!asset) return;
    const ok = window.confirm(
      `Xóa asset "${asset.title}" (${asset.id}) cùng mọi phiên bản?\nThư mục được chuyển vào ${state.assetsDir}/.trash/.`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(asset.id)}`, { method: 'DELETE' });
      if (!res.ok) return showToast('Không xóa được asset');
      closeDetail(true);
      await loadAssets();
      showToast(`Đã chuyển vào ${state.assetsDir}/.trash/`);
    } catch {
      showToast('Không kết nối được tới server');
    }
  })
);

els.feedbackList.addEventListener('input', (e) => {
  if (e.target.classList.contains('feedback-edit-input')) {
    state.editingFeedbackDraft = e.target.value;
  }
});

els.feedbackList.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const itemEl = btn.closest('.feedback-item');
  const fbId = itemEl?.dataset.fbId;
  const id = state.activeId;
  if (!id || !fbId) return;

  const action = btn.dataset.action;
  const asset = state.assets.find((a) => a.id === id);
  if (!asset) return;

  if (action === 'edit') {
    const pendingFb = getPendingFeedback(asset);
    if (!pendingFb || pendingFb.id !== fbId) return;
    state.editingFeedbackId = fbId;
    state.editingFeedbackDraft = pendingFb.comment || '';
    renderDetail(asset);
    const input = els.feedbackList.querySelector('.feedback-edit-input');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
    return;
  }

  if (action === 'cancel-edit') {
    state.editingFeedbackId = null;
    state.editingFeedbackDraft = '';
    renderDetail(asset);
    return;
  }

  if (action === 'save-edit') {
    const comment = state.editingFeedbackDraft.trim();
    if (!comment) return showToast('Nội dung yêu cầu sửa không được trống');
    withBusy(btn, async () => {
      try {
        const res = await fetch(`/api/assets/${encodeURIComponent(id)}/feedback/${encodeURIComponent(fbId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ comment }),
        });
        if (!res.ok) return showToast('Không cập nhật được yêu cầu sửa');
        state.editingFeedbackId = null;
        state.editingFeedbackDraft = '';
        await loadAssets();
        showToast('Đã cập nhật yêu cầu sửa');
      } catch {
        showToast('Không kết nối được tới server');
      }
    });
    return;
  }

  if (action === 'delete') {
    withBusy(btn, async () => {
      try {
        const res = await fetch(`/api/assets/${encodeURIComponent(id)}/feedback/${encodeURIComponent(fbId)}`, {
          method: 'DELETE',
        });
        if (!res.ok) return showToast('Không xóa được yêu cầu sửa');
        state.editingFeedbackId = null;
        state.editingFeedbackDraft = '';
        await loadAssets();
        showToast('Đã xóa yêu cầu sửa và quay lại trạng thái cũ');
      } catch {
        showToast('Không kết nối được tới server');
      }
    });
  }
});

els.revisionForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const submitBtn = els.revisionForm.querySelector('button[type="submit"]');
  withBusy(submitBtn, async () => {
    const id = state.activeId;
    if (!id) return;
    const comment = els.feedbackInput.value.trim();
    if (!comment) return;
    const reviewedVersion = state.activeVersion; // bản đang xem lúc bấm gửi

    try {
      const res = await fetch(`/api/assets/${encodeURIComponent(id)}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: reviewedVersion,
          comment,
          status: 'revision',
        }),
      });
      if (!res.ok) return showToast('Lưu feedback thất bại');
      const updated = await res.json();
      els.feedbackInput.value = '';
      await loadAssets();
      const copied = await copyText(buildAiCommand(updated));
      showToast(
        copied
          ? 'Đã lưu yêu cầu sửa & copy prompt cho AI'
          : 'Đã lưu yêu cầu sửa, chưa copy được — bấm "Copy prompt cho AI"'
      );
    } catch {
      showToast('Không kết nối được tới server');
    }
  });
});

// Example Preview Modal events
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

// Ranked Style Dropdown interactions
els.newCategory.addEventListener('change', () => {
  renderRankedStyleDropdown(true);
});

els.styleTrigger.addEventListener('click', (e) => {
  e.stopPropagation();
  const isOpen = !els.styleMenu.classList.contains('hidden');
  if (isOpen) closeStyleMenu();
  else openStyleMenu();
});

els.styleTrigger.addEventListener('keydown', (e) => {
  const isOpen = !els.styleMenu.classList.contains('hidden');
  const options = Array.from(els.styleMenu.querySelectorAll('.ranked-option'));
  if (!options.length) return;

  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!isOpen) {
      openStyleMenu();
      return;
    }
    const delta = e.key === 'ArrowDown' ? 1 : -1;
    state.styleFocusIndex = (state.styleFocusIndex + delta + options.length) % options.length;
    updateStyleOptionHighlight();
  } else if (e.key === 'Home' && isOpen) {
    e.preventDefault();
    state.styleFocusIndex = 0;
    updateStyleOptionHighlight();
  } else if (e.key === 'End' && isOpen) {
    e.preventDefault();
    state.styleFocusIndex = options.length - 1;
    updateStyleOptionHighlight();
  } else if ((e.key === 'Enter' || e.key === ' ') && isOpen) {
    e.preventDefault();
    const focused = options[state.styleFocusIndex];
    if (focused) selectStyleValue(focused.dataset.value);
  }
});

document.addEventListener('click', (e) => {
  if (!els.styleDropdown.contains(e.target)) {
    closeStyleMenu();
  }
});

// New Request Modal
function openNewModal(preset = null) {
  if (preset) {
    if (preset.category) els.newCategory.value = preset.category;
    if (preset.style) state.selectedStyle = preset.style;
    renderRankedStyleDropdown(false);
    if (preset.method) els.newMethod.value = preset.method;
    if (preset.size) els.newSize.value = preset.size;
  } else {
    renderRankedStyleDropdown(false);
  }
  closeStyleMenu();
  els.newModal.classList.remove('hidden');
  document.getElementById('newTitle').focus();
}

function closeNewModal() {
  closeStyleMenu();
  els.newModal.classList.add('hidden');
}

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
    const payload = {
      title: document.getElementById('newTitle').value,
      category: els.newCategory.value,
      method: els.newMethod.value,
      size: els.newSize.value,
      style: state.selectedStyle,
      prompt: document.getElementById('newPrompt').value,
    };
    try {
      const res = await fetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) return showToast('Không tạo được yêu cầu');

      const created = await res.json();
      els.newAssetForm.reset();
      els.newCategory.value = 'icon';
      els.newSize.value = '256x256';
      renderRankedStyleDropdown(true);
      closeNewModal();
      state.activeTab = 'all';
      await loadAssets();
      const copied = await copyText(buildAiCommand(created));
      openDetail(created.id);
      showToast(
        copied
          ? 'Đã tạo asset.json & copy prompt cho AI'
          : 'Đã tạo asset, chưa copy được — bấm "Copy prompt cho AI"'
      );
    } catch {
      showToast('Không kết nối được tới server');
    }
  });
});

window.addEventListener('focus', () => {
  loadAssets().catch(() => {});
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!els.styleMenu.classList.contains('hidden')) closeStyleMenu();
    else if (!els.newModal.classList.contains('hidden')) closeNewModal();
    else if (!els.exampleModal.classList.contains('hidden')) closeExampleModal();
    else if (!els.detailModal.classList.contains('hidden')) closeDetail();
  }
});

window.addEventListener('popstate', () => {
  const id = getAssetIdFromUrl();
  if (id) {
    if (!openDetail(id, { updateUrl: false })) {
      syncAssetUrl(null, true);
      showToast('Không tìm thấy asset trong đường dẫn');
    }
  } else if (state.activeId) {
    if (!closeDetail(false, { updateUrl: false })) {
      syncAssetUrl(state.activeId, true);
    }
  }
});

// Initialize dropdown options
populateSelect(els.newCategory, CATEGORIES, 'icon');
populateSelect(els.newMethod, METHODS, 'code-svg');
populateSelect(els.newSize, SIZES, '256x256');
renderRankedStyleDropdown(true);

loadAssets()
  .then(() => {
    const initialId = getAssetIdFromUrl();
    if (initialId && !openDetail(initialId, { updateUrl: false })) {
      syncAssetUrl(null, true);
      showToast('Không tìm thấy asset trong đường dẫn');
    }
  })
  .catch((err) => {
    console.error(err);
    showToast('Không kết nối được tới server');
  });
