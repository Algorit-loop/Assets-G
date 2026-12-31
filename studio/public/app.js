import { CATEGORIES, TOP_FIT_EXAMPLES } from './presets.js';
import { DRAGON_TOP_FIT_EXAMPLES } from './dragon-examples.js';
import {
  state,
  els,
  escapeHtml,
  getLatestVersion,
  categoryDisplay,
  styleShort,
  getProviderInfo,
  showToast,
  getAssetIdFromUrl,
  syncAssetUrl,
} from './js/state.js';
import { closePopover, initPopover } from './js/popover.js';
import { closeUsageModal, initUsageModal, syncUsageModalOnProvidersLoaded } from './js/usage.js';
import { renderExamples, closeExampleModal, initExamples } from './js/examples.js';
import {
  renderNewProviderPicker,
  renderNewFormTriggers,
  openNewModal,
  closeNewModal,
  initCreateModal,
} from './js/create-modal.js';
import {
  openWorkspace,
  closeWorkspace,
  closeUndoModal,
  renderWorkspaceProviderSwitch,
  renderComposerHints,
  initWorkspace,
} from './js/workspace.js';

// =========================================================================
// Providers & Assets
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
    syncUsageModalOnProvidersLoaded();
    if (state.activeId) {
      renderWorkspaceProviderSwitch();
      renderComposerHints();
    }
  } catch {
    // Ignore transient network errors
  }
}

async function loadAssets() {
  const res = await fetch('/api/assets', { cache: 'no-store' });
  if (!res.ok) throw new Error('Không tải được danh sách asset');
  const data = await res.json();
  state.assets = data.assets || [];
  state.assetErrors = data.errors || [];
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

  if (isExamples) renderExamples();
  else renderGrid();
}

function getFilteredAssets() {
  const q = els.searchInput.value.trim().toLowerCase();
  const cat = state.assetCategoryFilter;
  return state.assets.filter((a) => {
    if (cat !== 'all' && a.category !== cat) return false;
    if (!q) return true;
    const hay = [a.id, a.title, a.category, a.method, a.style, a.prompt].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function renderGalleryMeta() {
  const totalVersions = state.assets.reduce((sum, a) => sum + (a.versions?.length || 0), 0);
  const runningCount = state.assets.filter((a) => a.running).length;

  els.galleryStats.innerHTML = `
    <span class="stat-chip"><strong>${state.assets.length}</strong> asset</span>
    <span class="stat-chip"><strong>${totalVersions}</strong> phiên bản</span>
    ${runningCount > 0 ? `<span class="stat-chip is-live"><span class="pulse-dot" aria-hidden="true"></span><strong>${runningCount}</strong> đang tạo</span>` : ''}
  `;

  const counts = new Map();
  for (const a of state.assets) {
    counts.set(a.category, (counts.get(a.category) || 0) + 1);
  }
  if (state.assetCategoryFilter !== 'all' && !counts.has(state.assetCategoryFilter)) {
    state.assetCategoryFilter = 'all';
  }

  const usedCats = CATEGORIES.filter((c) => counts.has(c.value));
  if (usedCats.length <= 1) {
    els.assetCategoryFilter.innerHTML = '';
    els.assetCategoryFilter.classList.add('hidden');
    return;
  }

  els.assetCategoryFilter.classList.remove('hidden');
  const pills = [
    `<button type="button" role="tab" aria-selected="${state.assetCategoryFilter === 'all'}" class="cat-filter-pill ${state.assetCategoryFilter === 'all' ? 'active' : ''}" data-cat-filter="all">
      Tất cả <span class="cat-filter-count">${state.assets.length}</span>
    </button>`,
    ...usedCats.map((c) => {
      const shortLabel = c.label.split(/ [(/]/)[0];
      const active = state.assetCategoryFilter === c.value;
      return `
        <button type="button" role="tab" aria-selected="${active}" class="cat-filter-pill ${active ? 'active' : ''}" data-cat="${escapeHtml(c.value)}" data-cat-filter="${escapeHtml(c.value)}">
          <span class="cat-filter-dot" aria-hidden="true"></span>
          ${escapeHtml(shortLabel)}
          <span class="cat-filter-count">${counts.get(c.value)}</span>
        </button>
      `;
    }),
  ];
  els.assetCategoryFilter.innerHTML = pills.join('');

  els.assetCategoryFilter.querySelectorAll('[data-cat-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.assetCategoryFilter = btn.dataset.catFilter;
      renderGrid();
    });
  });
}

function renderGrid() {
  renderGalleryMeta();
  const rawQuery = els.searchInput.value.trim();
  const hasFilter = Boolean(rawQuery) || state.assetCategoryFilter !== 'all';
  const list = getFilteredAssets();
  const hasAnyAsset = state.assets.length > 0 || state.assetErrors.length > 0;

  els.emptyState.classList.toggle('hidden', hasAnyAsset);
  const showSearchEmpty = hasAnyAsset && hasFilter && list.length === 0;
  els.searchEmptyState.classList.toggle('hidden', !showSearchEmpty);
  if (showSearchEmpty) {
    els.searchEmptyText.textContent = rawQuery
      ? `Không tìm thấy asset nào khớp với "${rawQuery}".`
      : 'Không có asset nào thuộc loại đã chọn.';
  }

  const errorCards = !hasFilter
    ? state.assetErrors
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
        .join('')
    : '';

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
              <span class="artwork-meta-left">
                <span class="cat-tag" data-cat="${escapeHtml(asset.category)}">${escapeHtml(catShort)}</span>
                ${stShort ? `<span class="artwork-style">${escapeHtml(stShort)}</span>` : ''}
              </span>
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
// Theme, Search, Shortcuts & Navigation
// =========================================================================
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

els.searchInput.addEventListener('input', renderGrid);
els.clearSearchBtn.addEventListener('click', () => {
  els.searchInput.value = '';
  state.assetCategoryFilter = 'all';
  renderGrid();
  els.searchInput.focus();
});

els.brandLink.addEventListener('click', (e) => {
  e.preventDefault();
  state.activeTab = 'assets';
  renderTabs();
  renderCurrentView();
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
    if (!els.usageModal.classList.contains('hidden')) closeUsageModal();
    else if (!els.undoModal.classList.contains('hidden')) closeUndoModal();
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

// =========================================================================
// Bootstrap
// =========================================================================
initPopover();
initUsageModal();
initExamples({ openNewModal });
initCreateModal({ loadAssets, openWorkspace });
initWorkspace({ loadAssets });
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
