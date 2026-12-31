import {
  CATEGORIES,
  METHOD_LABELS,
  EXAMPLE_THEMES,
  TOP_FIT_EXAMPLES,
  METHOD_COMPARE_EXAMPLES,
} from '../presets.js';
import { DRAGON_TOP_FIT_EXAMPLES } from '../dragon-examples.js';
import {
  BG_CYCLE,
  state,
  els,
  escapeHtml,
  categoryDisplay,
  styleShort,
  applyStageZoom,
  specGridHtml,
} from './state.js';

let onUsePreset = () => {};

export function getCurrentExampleTheme() {
  return EXAMPLE_THEMES[state.exampleTheme] || EXAMPLE_THEMES.dragon;
}

export function renderExamples() {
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
      onUsePreset({
        category: preset.category,
        method: preset.method,
        size: theme.size,
        style: preset.style,
      });
    });
  });
}

export function openExampleModal(item) {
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

export function closeExampleModal() {
  state.activeExample = null;
  els.exampleModal.classList.add('hidden');
}

export function initExamples({ openNewModal }) {
  onUsePreset = openNewModal;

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
    onUsePreset({
      category: item.category,
      method: item.method,
      size: theme.size,
      style: item.style,
    });
  });
}
