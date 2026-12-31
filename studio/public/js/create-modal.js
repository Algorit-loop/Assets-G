import {
  CATEGORIES,
  METHODS,
  SIZES,
  STYLE_DEFAULT_METHOD,
  getRankedStyles,
} from '../presets.js';
import {
  state,
  els,
  escapeHtml,
  scoreClass,
  getProviderInfo,
  resolveSelection,
  modelOptions,
  effortOptions,
  showToast,
  withBusy,
  readErrorMessage,
} from './state.js';
import { openPopover, closePopover } from './popover.js';

export function renderNewProviderPicker() {
  if (!state.providers.length) return;
  els.newProviderPicker.innerHTML = state.providers
    .map((p) => {
      const selected = p.id === state.selectedNewProvider;
      return `
        <button
          type="button"
          role="radio"
          aria-checked="${selected}"
          class="provider-card ${selected ? 'active' : ''} ${p.available && p.signedIn !== false ? 'is-ready' : 'is-missing'}"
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
    els.newProviderHint.textContent = '';
    els.newProviderHint.classList.remove('is-warn');
  } else {
    els.newProviderHint.textContent = `${current.installHint} (Bạn vẫn có thể tạo asset trước rồi chạy sau.)`;
    els.newProviderHint.classList.add('is-warn');
  }
}

export function renderNewFormTriggers(autoPickTopStyle = false) {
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

export function openNewModal(preset = null) {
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

export function closeNewModal() {
  closePopover();
  els.newModal.classList.add('hidden');
}

export function initCreateModal({ loadAssets, openWorkspace }) {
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
        if (!res.ok) {
          showToast(await readErrorMessage(res, 'Không tạo được asset'));
          return;
        }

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
}
