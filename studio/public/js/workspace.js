import {
  BG_CYCLE,
  state,
  els,
  escapeHtml,
  formatTime,
  formatTokens,
  formatDuration,
  getLatestVersion,
  getNextVersionLabel,
  categoryDisplay,
  getProviderInfo,
  getModelLabel,
  getEffortLabel,
  resolveSelection,
  modelOptions,
  effortOptions,
  showToast,
  withBusy,
  readErrorMessage,
  applyStageZoom,
  syncAssetUrl,
  specGridHtml,
} from './state.js';
import { openPopover, closePopover } from './popover.js';
import { loadUsage } from './usage.js';

let onReloadAssets = () => Promise.resolve();
let openSeq = 0;

function disconnectStream() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
  state.streamDisconnected = false;
  els.wsConnBadge?.classList.add('hidden');
}

function setStreamDisconnected(disconnected) {
  state.streamDisconnected = disconnected;
  els.wsConnBadge?.classList.toggle('hidden', !disconnected);
}

function connectStream(assetId) {
  disconnectStream();
  const es = new EventSource(`/api/assets/${encodeURIComponent(assetId)}/stream`);
  state.eventSource = es;

  es.onerror = () => {
    if (state.activeId !== assetId || state.eventSource !== es) return;
    setStreamDisconnected(true);
  };

  es.addEventListener('connected', (e) => {
    if (state.activeId !== assetId) return;
    setStreamDisconnected(false);
    try {
      const data = JSON.parse(e.data);
      // Không ghi đè provider/model/effort người dùng đang chọn khi SSE kết nối lại
      applyWorkspacePayload(data, { preserveSelectedVersion: true, syncProvider: false });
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
    onReloadAssets().catch(() => {});
    if (data.turn?.provider && !els.usageModal.classList.contains('hidden')) loadUsage(data.turn.provider);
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
    el.classList.toggle('hidden', !turn.assistantText);
    els.chatTimeline.scrollTop = els.chatTimeline.scrollHeight;
  } else {
    renderChatTimeline({ scrollToBottom: true });
  }
}

function applyWorkspacePayload(
  data,
  {
    preserveSelectedVersion = false,
    selectProducedVersion = null,
    selectActiveBranchVersion = false,
    scrollChat = false,
    syncProvider = true,
  } = {}
) {
  if (data.asset) {
    state.activeAsset = data.asset;
  }
  if (data.conversation) {
    // Giữ lại text đang stream nếu snapshot HTTP đến sau sự kiện SSE của cùng lượt đang chạy
    const incoming = data.conversation;
    if (incoming.running && state.conversation?.running) {
      const prevRunning = (state.conversation.turns || []).find((t) => t.status === 'running');
      const nextRunning = (incoming.turns || []).find((t) => t.status === 'running');
      if (prevRunning && nextRunning && prevRunning.id === nextRunning.id) {
        if ((prevRunning.assistantText || '').length > (nextRunning.assistantText || '').length) {
          nextRunning.assistantText = prevRunning.assistantText;
        }
      }
    }
    state.conversation = incoming;
    if (syncProvider && incoming.provider && !incoming.running) {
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

export async function openWorkspace(
  id,
  { updateUrl = true, autoStartInitial = false, preferredProvider = null, preferredModel = null, preferredEffort = null } = {}
) {
  const seq = ++openSeq;
  try {
    const res = await fetch(`/api/assets/${encodeURIComponent(id)}/conversation`, { cache: 'no-store' });
    if (seq !== openSeq) return false;
    if (!res.ok) {
      showToast(await readErrorMessage(res, 'Không tìm thấy asset'));
      return false;
    }
    const data = await res.json();
    if (seq !== openSeq) return false;

    state.activeId = id;
    state.activeAsset = data.asset;
    state.conversation = data.conversation;
    state.wsProvider = preferredProvider || data.conversation?.provider || state.defaultProvider;
    state.wsModel = preferredModel !== null ? preferredModel : data.conversation?.model || '';
    state.wsEffort = preferredEffort !== null ? preferredEffort : data.conversation?.effort || '';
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
    if (seq === openSeq) showToast('Không kết nối được tới server');
    return false;
  }
}

export function closeWorkspace({ updateUrl = true } = {}) {
  openSeq += 1;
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
  onReloadAssets().catch(() => {});
}

export function renderWorkspace({ scrollChat = false } = {}) {
  if (!state.activeAsset) return;
  renderWorkspaceHeader();
  renderWorkspaceDrawer();
  renderChatTimeline({ scrollToBottom: scrollChat });
  renderComposerHints();
  renderWorkspacePreview();
}

export function renderWorkspaceProviderSwitch() {
  if (!state.providers.length) return;
  const isRunning = Boolean(state.conversation?.running);
  els.wsProviderSwitch.innerHTML = state.providers
    .map((p) => {
      const active = p.id === state.wsProvider;
      const title = !p.available
        ? `${p.label} — chưa cài CLI "${p.bin}"`
        : p.signedIn === false
          ? `${p.label} — chưa đăng nhập`
          : `${p.label} (${p.planLabel})`;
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
      if (!(state.conversation?.turns || []).length) {
        renderChatTimeline();
      }
    });
  });
}

function renderWorkspaceHeader() {
  const asset = state.activeAsset;
  const isRunning = Boolean(state.conversation?.running || asset.running);
  els.wsTitle.textContent = asset.title;
  if (els.wsAssetMeta) {
    const catShort = categoryDisplay(asset.category).split(/ [(/]/)[0];
    els.wsAssetMeta.textContent = `${catShort} · ${asset.size}`;
    els.wsAssetMeta.classList.remove('hidden');
  }
  els.wsRunningBadge.classList.toggle('hidden', !isRunning);
  els.wsConnBadge?.classList.toggle('hidden', !state.streamDisconnected);
  els.wsInfoBtn.setAttribute('aria-expanded', String(state.infoOpen));
  els.wsInfoDrawer.classList.toggle('hidden', !state.infoOpen);
  renderWorkspaceProviderSwitch();
}

function renderWorkspaceDrawer() {
  const asset = state.activeAsset;
  els.wsSpecGrid.innerHTML = specGridHtml(asset, asset.size);
  els.wsPromptText.textContent = asset.prompt || '(Không có mô tả gốc)';
}

function renderChatTimeline({ scrollToBottom = false } = {}) {
  const asset = state.activeAsset;
  const conv = state.conversation;
  if (!asset || !conv) return;

  const isRunning = Boolean(conv.running);
  const activeTurns = conv.turns || [];
  const minKeep = activeTurns[0]?.isInitial ? 1 : 0;
  const canUndo = activeTurns.length > minKeep;

  els.wsUndoBtn.classList.toggle('hidden', !canUndo);
  els.wsUndoBtn.disabled = isRunning || !canUndo;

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
                 <button type="button" class="btn btn-primary btn-sm" id="chatStartInitialBtn" ${providerInfo.available && providerInfo.signedIn !== false && !isRunning ? '' : 'disabled'}>
                   Tạo ${escapeHtml(getNextVersionLabel(asset))} bằng ${escapeHtml(providerInfo.label)}
                 </button>
               </div>`
            : `<p class="chat-welcome-note">Asset này đã có ${asset.versions.length} phiên bản. Nhập yêu cầu chỉnh sửa ở ô bên dưới để tạo ${escapeHtml(getNextVersionLabel(asset))}.</p>`
        }
        ${
          !providerInfo.available
            ? `<p class="chat-warn-note">${escapeHtml(providerInfo.installHint)}</p>`
            : providerInfo.signedIn === false
              ? `<p class="chat-warn-note">${escapeHtml(providerInfo.label)} chưa đăng nhập trên máy này.</p>`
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
        if (!isRunning && !isLastTurn) {
          const label = turn.producedVersion ? `↶ Undo về ${turn.producedVersion}` : '↶ Undo về đây';
          undoStepBtn = `<button type="button" class="turn-undo-link" data-undo-to="${escapeHtml(turn.id)}" title="Quay lại mốc này và bỏ các bước sau đó">${escapeHtml(label)}</button>`;
        }

        const textHtml = turn.assistantText
          ? `<div class="turn-text" data-turn-text="${escapeHtml(turn.id)}">${escapeHtml(turn.assistantText)}</div>`
          : `<div class="turn-text hidden" data-turn-text="${escapeHtml(turn.id)}"></div>`;

        const errorHtml = turn.error ? `<div class="turn-error">${escapeHtml(turn.error)}</div>` : '';

        const footerParts = [];
        const shownModel = turn.resolvedModel || turn.model;
        if (shownModel) footerParts.push(getModelLabel(turn.provider, shownModel));
        if (turn.effort) footerParts.push(`effort: ${getEffortLabel(turn.provider, turn.model, turn.effort)}`);
        if (typeof turn.durationMs === 'number' && turn.durationMs > 0) {
          footerParts.push(formatDuration(turn.durationMs));
        }
        const tokenParts = [];
        if (turn.usage) {
          tokenParts.push(`${formatTokens(turn.usage.inputTokens)} in`, `${formatTokens(turn.usage.outputTokens)} out`);
          if (turn.usage.cacheReadTokens > 0) tokenParts.push(`${formatTokens(turn.usage.cacheReadTokens)} cache`);
        }
        const turnFootHtml =
          footerParts.length || tokenParts.length
            ? `<div class="turn-foot">
                <span>${escapeHtml(footerParts.join(' · '))}</span>
                ${tokenParts.length ? `<span class="turn-foot-tokens" title="Token của lượt này">${escapeHtml(tokenParts.join(' · '))}</span>` : ''}
              </div>`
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
      requestUndo(btn.dataset.undoTo);
    });
  });

  if (scrollToBottom) {
    els.chatTimeline.scrollTop = els.chatTimeline.scrollHeight;
  }
}

export function renderComposerHints() {
  const asset = state.activeAsset;
  const conv = state.conversation;
  if (!asset || !conv) return;

  const isRunning = Boolean(conv.running);
  const providerInfo = getProviderInfo(state.wsProvider);
  const nextVer = getNextVersionLabel(asset);
  // Luôn sửa tiếp từ bản mới nhất trên hội thoại, không phụ thuộc tab đang xem bên Preview
  const baseVer = conv.activeVersion;

  els.composerTargetHint.textContent = baseVer ? `Sửa từ ${baseVer} → ${nextVer}` : `Tạo ${nextVer}`;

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

  const providerReady = providerInfo.available && providerInfo.signedIn !== false;
  els.chatInput.disabled = isRunning;
  els.chatSendBtn.classList.toggle('hidden', isRunning);
  els.chatStopBtn.classList.toggle('hidden', !isRunning);
  els.chatSendBtn.disabled = isRunning || !providerReady;
  els.chatSendBtn.title = !providerReady ? providerWarning : 'Gửi yêu cầu (Enter)';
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
  els.previewStage.className = `stage bg-${bg.key}${state.zoomed ? ' zoomed' : ''}${isRunning ? ' is-generating' : ''}`;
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
        <strong>${escapeHtml(selected.file)}</strong>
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

  const providerInfo = getProviderInfo(state.wsProvider);
  if (!providerInfo.available) {
    showToast(`Chưa cài CLI "${providerInfo.bin}"`);
    return;
  }
  if (providerInfo.signedIn === false) {
    showToast(`${providerInfo.label} chưa đăng nhập`);
    return;
  }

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
    if (!res.ok) {
      showToast(await readErrorMessage(res, 'Không chạy được AI'));
      return;
    }
    const data = await res.json();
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
      showToast(await readErrorMessage(res, 'Không dừng được tiến trình'));
    }
  } catch {
    showToast('Không kết nối được tới server');
  }
}

function getUndoPreview(targetTurnId) {
  const conv = state.conversation;
  if (!conv) return null;
  const activeTurns = conv.turns || [];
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
  const minKeep = activeTurns[0]?.isInitial ? 1 : 0;
  if (keepCount < minKeep) return null;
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
  els.undoModalTitle.textContent = plan.targetVer ? `Undo về ${plan.targetVer}` : 'Undo về trạng thái ban đầu';
  els.undoModalDesc.innerHTML = `Khi Undo, bạn muốn xử lý <strong>${escapeHtml(verList)}</strong> như thế nào?`;
  els.undoModal.classList.remove('hidden');
}

export function closeUndoModal() {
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
    if (!res.ok) {
      showToast(await readErrorMessage(res, 'Không thể Undo'));
      return;
    }
    const data = await res.json();
    state.imageBust = Date.now();
    applyWorkspacePayload(data, { selectActiveBranchVersion: true, scrollChat: true });
    const removed = (data.removedVersions || []).join(', ');
    if (removed) {
      showToast(
        mode === 'delete' ? `Đã Undo và xóa vĩnh viễn ${removed}` : `Đã Undo và đưa ${removed} vào thùng rác`
      );
    } else {
      showToast('Đã Undo bước vừa rồi');
    }
  } catch {
    showToast('Không kết nối được tới server');
  }
}

export function initWorkspace({ loadAssets }) {
  onReloadAssets = loadAssets;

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
  const applySplitWidth = (pct) => {
    const clamped = Math.min(72, Math.max(25, Number(pct) || 44));
    els.wsSplit.style.setProperty('--chat-pane-width', `${clamped.toFixed(1)}%`);
    try {
      localStorage.setItem(SPLIT_STORAGE_KEY, String(clamped.toFixed(1)));
    } catch {
      // ignore storage errors
    }
  };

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

  const toggleStageZoom = () => {
    if (els.previewImg.classList.contains('hidden')) return;
    state.zoomed = !state.zoomed;
    els.zoomToggleBtn.setAttribute('aria-pressed', String(state.zoomed));
    applyStageZoom(els.previewStage, els.previewImg, state.zoomed);
  };

  els.zoomToggleBtn.addEventListener('click', toggleStageZoom);
  els.previewStage.addEventListener('click', toggleStageZoom);

  els.wsDeleteBtn.addEventListener('click', () =>
    withBusy(els.wsDeleteBtn, async () => {
      const asset = state.activeAsset;
      if (!asset) return;
      const ok = window.confirm(
        `Xóa asset "${asset.title}" cùng mọi phiên bản? Asset sẽ được chuyển vào thùng rác.`
      );
      if (!ok) return;
      try {
        const res = await fetch(`/api/assets/${encodeURIComponent(asset.id)}`, { method: 'DELETE' });
        if (!res.ok) {
          showToast(await readErrorMessage(res, 'Không xóa được asset'));
          return;
        }
        closeWorkspace();
        showToast('Đã chuyển vào thùng rác');
      } catch {
        showToast('Không kết nối được tới server');
      }
    })
  );
}
