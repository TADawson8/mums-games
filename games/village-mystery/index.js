import {
  TUTORIAL_STEPS,
  buildMysteryShareText,
  clearGrid,
  createMysteryState,
  createTutorialMystery,
  generateMystery,
  getDailyMystery,
  getLogicHint,
  getTutorialStepIndex,
  submitAccusation,
  toggleClueCrossed,
  toggleGridCell,
  undoGridStep,
} from './engine.js';
import {
  loadDailyMysteryState,
  loadMysterySettings,
  loadMysteryStats,
  loadPracticeMysteryState,
  resetMysteryStats,
  saveDailyMysteryState,
  saveMysterySettings,
  saveMysteryStats,
  savePracticeMysteryState,
} from './storage.js';
import { copyShareText } from '../../shared/js/share.js';
import {
  playErrorShake,
  playGroupSolved,
  playPuzzleWin,
  playTileSelect,
  setSoundEnabled,
  unlockAudio,
} from '../../shared/js/sound.js';

const ICONS = {
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  help: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`,
  stats: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.41 1.09H21a2 2 0 1 1 0 4h-.09c-.64.07-1.15.49-1.51 1.09z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>`,
};

export function mount(container, { onNavigateHome }) {
  let settings = loadMysterySettings();
  let stats = loadMysteryStats();
  setSoundEnabled(settings.soundEnabled);

  let size = 3;
  let mode = 'daily'; // 'daily' | 'practice'
  let state = null;
  let counted = false;
  let highlightCell = null; // { subgrid, r, c, type }
  let draftAccuse = { suspect: '', location: '', item: '' };
  let dismissTutorialPrompt = false;
  let modalOpen = false;
  let activeModalEl = null;
  let toastEl = null;
  let toastTimer = null;

  function loadCase(nextSize = size, nextMode = mode, { forceNewPractice = false } = {}) {
    size = nextSize;
    mode = nextMode;
    highlightCell = null;
    if (toastEl) {
      toastEl.remove();
      toastEl = null;
    }
    if (toastTimer) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }

    if (mode === 'tutorial') {
      size = 3;
      state = createMysteryState(createTutorialMystery());
      counted = false;
    } else if (mode === 'daily') {
      const todayPuzzle = getDailyMystery(size);
      const saved = loadDailyMysteryState(size, todayPuzzle.dateKey);
      if (saved) {
        state = saved.state;
        counted = saved.counted;
      } else {
        state = createMysteryState(todayPuzzle);
        counted = false;
        saveDailyMysteryState(state, { counted });
      }
    } else {
      const saved = !forceNewPractice ? loadPracticeMysteryState(size) : null;
      if (saved && saved.state.status === 'playing') {
        state = saved.state;
        counted = saved.counted;
      } else {
        const seed = Math.floor(Math.random() * 900000) + 10000;
        const puzzle = generateMystery({ size, seed, puzzleNumber: 0, mode: 'practice' });
        state = createMysteryState(puzzle);
        counted = false;
        savePracticeMysteryState(state, { counted });
      }
    }

    draftAccuse = {
      suspect: state.accusation.suspect !== null ? String(state.accusation.suspect) : '',
      location: state.accusation.location !== null ? String(state.accusation.location) : '',
      item: state.accusation.item !== null ? String(state.accusation.item) : '',
    };
    render();
  }

  function persist() {
    if (mode === 'tutorial') return;
    if (mode === 'daily') saveDailyMysteryState(state, { counted });
    else savePracticeMysteryState(state, { counted });
  }

  function showToast(message, durationMs = 2600) {
    if (toastEl) toastEl.remove();
    if (toastTimer) window.clearTimeout(toastTimer);
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.textContent = message;
    document.body.appendChild(toastEl);
    toastTimer = window.setTimeout(() => {
      if (!toastEl) return;
      const el = toastEl;
      el.classList.add('toast-hide');
      window.setTimeout(() => el.remove(), 220);
      toastEl = null;
    }, durationMs);
  }

  function closeModal() {
    if (activeModalEl) {
      activeModalEl.remove();
      activeModalEl = null;
    }
    modalOpen = false;
  }

  function openModal({ title, bodyHtml, actionsHtml, onBind }) {
    closeModal();
    modalOpen = true;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="${title}">
        <div class="modal-header">
          <h2 class="modal-title">${title}</h2>
          <button type="button" class="icon-btn" data-modal-close aria-label="Close">${ICONS.close}</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${actionsHtml ? `<div class="modal-actions">${actionsHtml}</div>` : ''}
      </div>
    `;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    backdrop.querySelector('[data-modal-close]')?.addEventListener('click', closeModal);
    activeModalEl = backdrop;
    document.body.appendChild(backdrop);
    onBind?.(backdrop);
  }

  function cellClasses(sg, r, c, extra = []) {
    const val = state.grid[sg][r][c];
    const classes = ['m-cell', ...extra];
    if (val === 1) classes.push('is-yes');
    else if (val === -1) classes.push('is-no');
    if (highlightCell && highlightCell.subgrid === sg && highlightCell.r === r && highlightCell.c === c) {
      classes.push(highlightCell.type === 'mistake' ? 'is-mistake-pulse' : 'is-hint-pulse');
    }
    return classes.join(' ');
  }

  function cellSymbol(sg, r, c) {
    const val = state.grid[sg][r][c];
    return val === 1 ? '✓' : val === -1 ? '✕' : '';
  }

  function buildGridHtml() {
    const { size: n, suspects, locations, items } = state.puzzle;
    const parts = [];

    // Band 0: Category banners
    parts.push(`<div class="m-group-corner">TAP</div>`);
    parts.push(`<div class="m-group-banner" style="grid-column: span ${n};">Locations</div>`);
    parts.push(`<div class="m-group-banner is-left-div" style="grid-column: span ${n};">Items</div>`);

    // Band 1: Column headers
    parts.push(`<div class="m-group-corner" style="border-bottom:2px solid var(--m-divider);">✕ / ✓</div>`);
    locations.forEach((loc, idx) => {
      parts.push(`
        <button type="button" class="m-col-hdr" data-info="${loc.name}">
          <span class="m-col-icon">${loc.icon}</span>
          <span class="m-col-short">${loc.short}</span>
        </button>
      `);
    });
    items.forEach((it, idx) => {
      parts.push(`
        <button type="button" class="m-col-hdr${idx === 0 ? ' is-left-div' : ''}" data-info="${it.name}">
          <span class="m-col-icon">${it.icon}</span>
          <span class="m-col-short">${it.short}</span>
        </button>
      `);
    });

    // Band 2: Suspect rows (SL + SI)
    suspects.forEach((s, r) => {
      parts.push(`
        <button type="button" class="m-row-hdr" data-info="${s.name} — ${s.role}">
          <span class="m-row-icon">${s.icon}</span>
          <span class="m-row-short">${s.short}</span>
        </button>
      `);
      for (let c = 0; c < n; c += 1) {
        parts.push(`<button type="button" class="${cellClasses('sl', r, c)}" data-sg="sl" data-r="${r}" data-c="${c}" aria-label="${s.name} at ${locations[c].name}">${cellSymbol('sl', r, c)}</button>`);
      }
      for (let c = 0; c < n; c += 1) {
        const extra = c === 0 ? ['is-left-div'] : [];
        parts.push(`<button type="button" class="${cellClasses('si', r, c, extra)}" data-sg="si" data-r="${r}" data-c="${c}" aria-label="${s.name} with ${items[c].name}">${cellSymbol('si', r, c)}</button>`);
      }
    });

    // Band 3: Item rows (IL: Items x Locations) + Legend/Void
    items.forEach((it, r) => {
      const topCls = r === 0 ? ' is-top-div' : '';
      parts.push(`
        <button type="button" class="m-row-hdr${topCls}" data-info="${it.name}">
          <span class="m-row-icon">${it.icon}</span>
          <span class="m-row-short">${it.short}</span>
        </button>
      `);
      for (let c = 0; c < n; c += 1) {
        const extra = [];
        if (r === 0) extra.push('is-top-div');
        parts.push(`<button type="button" class="${cellClasses('il', r, c, extra)}" data-sg="il" data-r="${r}" data-c="${c}" aria-label="${it.name} at ${locations[c].name}">${cellSymbol('il', r, c)}</button>`);
      }
      if (r === 0) {
        parts.push(`
          <div class="m-void" style="grid-column: span ${n}; grid-row: span ${n};">
            <div>Tap any square:<br><strong>✕</strong> ruled out<br><strong>✓</strong> match</div>
          </div>
        `);
      }
    });

    return `<div class="m-logic-grid size-${n}">${parts.join('')}</div>`;
  }

  function render() {
    const p = state.puzzle;
    const isWon = state.status === 'won';
    const isTutorial = mode === 'tutorial';
    const tutStepIdx = isTutorial && !isWon ? getTutorialStepIndex(state) : -1;
    const tutStep = tutStepIdx >= 0 ? TUTORIAL_STEPS[tutStepIdx] : null;
    if (tutStep && tutStep.subgrid) {
      highlightCell = { subgrid: tutStep.subgrid, r: tutStep.r, c: tutStep.c, type: 'deduce' };
    }

    container.innerHTML = `
      <div class="mystery-shell${settings.largeText ? ' large-text' : ''}">
        <header class="mystery-topbar">
          <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
            ${ICONS.back}
            <span>Hub</span>
          </button>

          <div class="mystery-size-switch" role="tablist" aria-label="Difficulty">
            <button type="button" class="mode-pill${!isTutorial && size === 3 ? ' is-active' : ''}" data-size="3">Gentle 3×3</button>
            <button type="button" class="mode-pill${!isTutorial && size === 4 ? ' is-active' : ''}" data-size="4">Sleuth 4×4</button>
          </div>

          <div class="topbar-right">
            <button type="button" class="icon-btn" data-action="help" aria-label="How to play &amp; tutorial" title="How to play">${ICONS.help}</button>
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics">${ICONS.stats}</button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
          </div>
        </header>

        <main class="mystery-main">
          <div class="m-left-col">
            ${isTutorial && tutStep ? `
              <section class="m-tutorial-coach" role="status">
                <div class="m-tut-head">
                  <span class="m-tut-step">Tutorial • Step ${tutStepIdx + 1} of ${TUTORIAL_STEPS.length}</span>
                  <button type="button" class="m-mini-btn" data-mode="daily">Skip</button>
                </div>
                <p class="m-tut-text">${tutStep.text}</p>
              </section>
            ` : (!isTutorial && stats.casesSolved === 0 && !dismissTutorialPrompt ? `
              <section class="m-tut-prompt">
                <span>New to logic grids?</span>
                <div class="m-tut-prompt-actions">
                  <button type="button" class="m-mini-btn is-active" data-action="start-tutorial">1-Min Tutorial</button>
                  <button type="button" class="m-mini-btn" data-action="dismiss-tutorial" aria-label="Dismiss">✕</button>
                </div>
              </section>
            ` : '')}
            <section class="m-card m-grid-card">
              <div class="m-grid-help">Tap a square to cycle Blank → ✕ → ✓ (tap any name for details)</div>
              ${buildGridHtml()}
              <div class="m-grid-tools">
                <button type="button" class="m-tool-btn" data-action="undo"${state.history.length === 0 || isWon ? ' disabled' : ''}>Undo</button>
                <button type="button" class="m-tool-btn" data-action="clear"${isWon ? ' disabled' : ''}>Clear Grid</button>
                <button type="button" class="m-tool-btn m-tool-btn-hint" data-action="hint"${isWon ? ' disabled' : ''}>Hint</button>
              </div>
            </section>
          </div>

          <div class="m-right-col">
            <section class="m-card">
              <div class="m-case-top">
                <span class="m-case-badge">${isTutorial ? 'Guided Tutorial' : mode === 'daily' ? `Daily Case #${p.puzzleNumber}` : 'Practice Case'}</span>
                <div class="m-mode-links">
                  <button type="button" class="m-mini-btn${mode === 'daily' ? ' is-active' : ''}" data-mode="daily">Daily</button>
                  <button type="button" class="m-mini-btn${mode === 'practice' ? ' is-active' : ''}" data-mode="practice">New Case</button>
                </div>
              </div>
              <h1 class="m-case-title">${p.caperTitle}</h1>
              <p class="m-case-intro">${p.intro}</p>
              <div class="m-scene-clue">
                <span aria-hidden="true">🔍</span>
                <span><strong>Scene Clue:</strong> ${p.sceneClue}</span>
              </div>
            </section>

            <section class="m-card">
              <h2 class="m-section-title">
                <span>Clues</span>
                <span class="m-section-sub">Tap a clue to cross it off</span>
              </h2>
              <ul class="m-clue-list">
                ${p.clues.map((clue, idx) => {
                  const crossed = state.crossedClues.includes(idx);
                  return `
                    <li>
                      <button type="button" class="m-clue-btn${crossed ? ' is-crossed' : ''}" data-clue="${idx}">
                        <span class="m-clue-num">${idx + 1}</span>
                        <span>${clue.text}</span>
                      </button>
                    </li>
                  `;
                }).join('')}
              </ul>
            </section>

            ${isWon ? `
              <section class="m-card m-solved-card">
                <h2 class="m-solved-title">Case Closed! Well Done! 🎉</h2>
                <p class="m-solved-wrap">${p.wrapUp}</p>
                <div class="m-solved-actions">
                  ${isTutorial
                    ? '<button type="button" class="btn btn-primary" data-mode="daily">Play Today’s Case</button>'
                    : `<button type="button" class="btn btn-primary" data-action="share">Share Result</button>
                       <button type="button" class="btn btn-secondary" data-action="new-practice" style="background:#fff;color:#143626;border:1px solid #2b8a5b;">Next Mystery</button>`
                  }
                </div>
              </section>
            ` : `
              <section class="m-card">
                <h2 class="m-section-title">Make Your Accusation</h2>
                <div class="m-accuse-fields">
                  <label class="m-field">
                    <span class="m-field-label">Who?</span>
                    <select class="m-select" data-accuse="suspect">
                      <option value="">Suspect…</option>
                      ${p.suspects.map((s, i) => `<option value="${i}"${draftAccuse.suspect === String(i) ? ' selected' : ''}>${s.icon} ${s.name}</option>`).join('')}
                    </select>
                  </label>
                  <label class="m-field">
                    <span class="m-field-label">Where?</span>
                    <select class="m-select" data-accuse="location">
                      <option value="">Place…</option>
                      ${p.locations.map((l, i) => `<option value="${i}"${draftAccuse.location === String(i) ? ' selected' : ''}>${l.icon} ${l.name}</option>`).join('')}
                    </select>
                  </label>
                  <label class="m-field">
                    <span class="m-field-label">With What?</span>
                    <select class="m-select" data-accuse="item">
                      <option value="">Item…</option>
                      ${p.items.map((it, i) => `<option value="${i}"${draftAccuse.item === String(i) ? ' selected' : ''}>${it.icon} ${it.name}</option>`).join('')}
                    </select>
                  </label>
                </div>
                <button type="button" class="btn btn-primary m-accuse-btn" data-action="accuse">Accuse!</button>
                ${state.lastFeedback ? `<div class="m-feedback">${state.lastFeedback}</div>` : ''}
              </section>
            `}
          </div>
        </main>
      </div>
    `;

    // Bind navigation & top bar
    container.querySelector('[data-action="home"]').addEventListener('click', () => {
      persist();
      onNavigateHome();
    });
    container.querySelectorAll('[data-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSize = Number(btn.getAttribute('data-size'));
        const nextMode = mode === 'tutorial' ? 'daily' : mode;
        if (nextSize === size && mode !== 'tutorial') return;
        loadCase(nextSize, nextMode);
      });
    });
    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-mode');
        loadCase(size, nextMode, { forceNewPractice: nextMode === 'practice' });
      });
    });
    container.querySelector('[data-action="help"]').addEventListener('click', openHelpModal);
    container.querySelector('[data-action="start-tutorial"]')?.addEventListener('click', () => {
      loadCase(3, 'tutorial');
    });
    container.querySelector('[data-action="dismiss-tutorial"]')?.addEventListener('click', () => {
      dismissTutorialPrompt = true;
      render();
    });
    container.querySelector('[data-action="stats"]').addEventListener('click', openStatsModal);
    container.querySelector('[data-action="settings"]').addEventListener('click', openSettingsModal);

    // Header info tooltips
    container.querySelectorAll('[data-info]').forEach((btn) => {
      btn.addEventListener('click', () => showToast(btn.getAttribute('data-info'), 2200));
    });

    // Grid cell toggles
    container.querySelectorAll('[data-sg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        const sg = btn.getAttribute('data-sg');
        const r = Number(btn.getAttribute('data-r'));
        const c = Number(btn.getAttribute('data-c'));
        highlightCell = null;
        const next = toggleGridCell(state, sg, r, c, { autoCross: settings.autoCross });
        if (next !== null) {
          playTileSelect(next === 1);
          persist();
          render();
        }
      });
    });

    // Grid tools
    container.querySelector('[data-action="undo"]')?.addEventListener('click', () => {
      if (undoGridStep(state)) {
        highlightCell = null;
        playTileSelect(false);
        persist();
        render();
      }
    });
    container.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
      clearGrid(state);
      highlightCell = null;
      playTileSelect(false);
      persist();
      render();
    });
    container.querySelector('[data-action="hint"]')?.addEventListener('click', () => {
      unlockAudio();
      const hint = getLogicHint(state, { autoCross: settings.autoCross });
      if (!hint) return;
      highlightCell = hint.subgrid ? { subgrid: hint.subgrid, r: hint.r, c: hint.c, type: hint.type } : null;
      if (hint.type === 'mistake') playErrorShake();
      else playGroupSolved(1);
      showToast(hint.message, 3200);
      persist();
      render();
    });

    // Clue toggles
    container.querySelectorAll('[data-clue]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        toggleClueCrossed(state, Number(btn.getAttribute('data-clue')));
        playTileSelect(false);
        persist();
        render();
      });
    });

    // Accusation selects
    container.querySelectorAll('[data-accuse]').forEach((sel) => {
      sel.addEventListener('change', () => {
        draftAccuse[sel.getAttribute('data-accuse')] = sel.value;
      });
    });
    container.querySelector('[data-action="accuse"]')?.addEventListener('click', handleAccuse);
    container.querySelector('[data-action="share"]')?.addEventListener('click', handleShare);
    container.querySelector('[data-action="new-practice"]')?.addEventListener('click', () => {
      loadCase(size, 'practice', { forceNewPractice: true });
    });
  }

  function handleAccuse() {
    unlockAudio();
    const suspect = draftAccuse.suspect === '' ? null : Number(draftAccuse.suspect);
    const location = draftAccuse.location === '' ? null : Number(draftAccuse.location);
    const item = draftAccuse.item === '' ? null : Number(draftAccuse.item);

    const res = submitAccusation(state, { suspect, location, item });
    if (!res.ok) {
      playErrorShake();
      showToast(res.message);
      return;
    }

    if (res.won) {
      if (mode !== 'tutorial' && !counted) {
        counted = true;
        stats.casesSolved += 1;
        if (res.attempts === 1) stats.firstTrySolves += 1;
        stats.currentStreak += 1;
        stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
        saveMysteryStats(stats);
      }
      playPuzzleWin();
      showToast(mode === 'tutorial' ? 'Tutorial complete! Ready for today’s case!' : 'Case Closed! Brilliant sleuthing!');
    } else {
      playErrorShake();
      showToast(res.message, 2800);
    }

    persist();
    render();
  }

  async function handleShare() {
    const ok = await copyShareText(buildMysteryShareText(state));
    showToast(ok ? 'Copied! Ready to paste in WhatsApp or Messages' : 'Could not copy — please try again');
  }

  function openHelpModal() {
    openModal({
      title: 'How to Play',
      bodyHtml: `
        <p style="margin:0 0 10px;">Every case has one culprit, one place, and one item. The grid has three handy sections:</p>
        <ul style="margin:0 0 12px;padding-left:18px;display:grid;gap:6px;">
          <li><strong>Top-left (Suspects × Locations):</strong> who was where.</li>
          <li><strong>Top-right (Suspects × Items):</strong> who carried what.</li>
          <li><strong>Bottom-left (Items × Locations):</strong> which item was found where — super helpful for linking the other two!</li>
        </ul>
        <p style="margin:0;">Tap any square to cycle <strong>Blank → ✕ (no) → ✓ (yes)</strong>. When you place a <strong>✓</strong>, the rest of that row and column cross out automatically.</p>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary" data-help-close>Close</button>
        <button type="button" class="btn btn-primary" data-help-tut>Start 1-Min Tutorial</button>
      `,
      onBind(el) {
        el.querySelector('[data-help-close]').addEventListener('click', closeModal);
        el.querySelector('[data-help-tut]').addEventListener('click', () => {
          closeModal();
          loadCase(3, 'tutorial');
        });
      },
    });
  }

  function openSettingsModal() {
    openModal({
      title: 'Mystery Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Auto-Cross Rows &amp; Columns</span>
            <span class="toggle-desc">Automatically fills ✕ when you place a ✓ match</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="autoCross" ${settings.autoCross ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Text</span>
            <span class="toggle-desc">Bigger clues and header labels</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largeText" ${settings.largeText ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Gentle clicks and case-closed chimes</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-ms-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveMysterySettings(settings);
            if (key === 'soundEnabled') {
              setSoundEnabled(settings.soundEnabled);
              if (settings.soundEnabled) {
                unlockAudio();
                playTileSelect(true);
              }
            }
            render();
          });
        });
        el.querySelector('[data-ms-done]').addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    openModal({
      title: 'Detective Stats',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-value">${stats.casesSolved}</div><div class="stat-tile-label">Cases Solved</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.firstTrySolves}</div><div class="stat-tile-label">1st-Try Solves</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.currentStreak}</div><div class="stat-tile-label">Current Streak</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.maxStreak}</div><div class="stat-tile-label">Best Streak</div></div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-mst-reset>Reset</button>
        <button type="button" class="btn btn-primary" data-mst-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-mst-close]').addEventListener('click', closeModal);
        el.querySelector('[data-mst-reset]').addEventListener('click', () => {
          stats = resetMysteryStats();
          openStatsModal();
        });
      },
    });
  }

  function onKeyDown(event) {
    if (event.key === 'Escape' && modalOpen) closeModal();
  }

  loadCase(3, 'daily');
  window.addEventListener('keydown', onKeyDown);

  return {
    unmount() {
      persist();
      closeModal();
      if (toastEl) toastEl.remove();
      if (toastTimer) window.clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
