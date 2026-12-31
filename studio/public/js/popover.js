import { state, els, escapeHtml, scoreClass } from './state.js';

const CHECK_SVG = `<svg class="ui-opt-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round" /></svg>`;

export function closePopover() {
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
  const openUp = preferUp
    ? spaceAbove >= Math.min(popHeight, 180) || spaceAbove > spaceBelow
    : spaceBelow < popHeight && spaceAbove > spaceBelow;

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

export function openPopover({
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

export function initPopover() {
  document.addEventListener('click', (e) => {
    if (state.popover && !els.uiPopover.contains(e.target) && !state.popover.trigger.contains(e.target)) {
      closePopover();
    }
  });

  // Đóng popover khi cuộn trang hoặc cuộn bên trong modal để tránh trôi lệch khỏi nút
  document.addEventListener(
    'scroll',
    (e) => {
      if (state.popover && !els.uiPopover.contains(e.target)) {
        closePopover();
      }
    },
    true
  );

  window.addEventListener('resize', () => closePopover());
}
