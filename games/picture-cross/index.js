import { NONOGRAM_PUZZLES } from './puzzles.js';
import {
  NONOGRAM_TUTORIAL_STEPS,
  buildNonogramShareText,
  clearNonogram,
  computePuzzleClues,
  createNonogramState,
  getDailyNonogram,
  getNonogramHint,
  getNonogramTutorialStep,
  isLineSatisfied,
  paintCell,
  pushUndoSnapshot,
  undoNonogram,
} from './engine.js';
import {
  getSolvedIds,
  loadNonogramProgress,
  loadNonogramSettings,
  loadNonogramStats,
  resetNonogramStats,
  saveNonogramProgress,
  saveNonogramSettings,
  saveNonogramStats,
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

function renderMiniThumb(puzzle) {
  const cells = puzzle.rows.flatMap((row) =>
    row.split('').map((ch) => `<span style="background:${ch === '#' ? puzzle.color : 'transparent'}"></span>`)
  ).join('');
  return `<div class="pc-thumb" style="grid-template-columns:repeat(${puzzle.size},1fr);">${cells}</div>`;
}

export function mount(container, { onNavigateHome }) {
  let settings = loadNonogramSettings();
  let stats = loadNonogramStats();
  setSoundEnabled(settings.soundEnabled);

  const daily = getDailyNonogram().puzzle;
  let puzzle = daily;
  let state = null;
  let counted = false;
  let tool = 1; // 1 = Fill, -1 = Cross
  let highlightCell = null;
  let modalOpen = false;
  let activeModalEl = null;
  let toastEl = null;
  let toastTimer = null;

  function openPuzzle(puzzleId) {
    puzzle = NONOGRAM_PUZZLES.find((p) => p.id === puzzleId) || daily;
    const saved = loadNonogramProgress(puzzle.id);
    if (saved) {
      state = saved.state;
      counted = saved.counted;
    } else {
      state = createNonogramState(puzzle);
      counted = false;
      saveNonogramProgress(state, { counted });
    }
    highlightCell = null;
    render();
  }

  function persist() {
    saveNonogramProgress(state, { counted });
  }

  function showToast(message, durationMs = 2400) {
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

  function markWonIfNeeded() {
    if (state.status === 'won' && !counted) {
      counted = true;
      stats.solvedCount = getSolvedIds().length + (loadNonogramProgress(puzzle.id)?.state.status === 'won' ? 0 : 1);
      saveNonogramStats(stats);
      playPuzzleWin();
      showToast(`You revealed: ${puzzle.title}!`);
    }
  }

  function findNextUnsolvedId() {
    const solved = new Set(getSolvedIds());
    const idx = NONOGRAM_PUZZLES.findIndex((p) => p.id === puzzle.id);
    for (let off = 1; off <= NONOGRAM_PUZZLES.length; off += 1) {
      const cand = NONOGRAM_PUZZLES[(idx + off) % NONOGRAM_PUZZLES.length];
      if (!solved.has(cand.id)) return cand.id;
    }
    return NONOGRAM_PUZZLES[(idx + 1) % NONOGRAM_PUZZLES.length].id;
  }

  function render() {
    const n = puzzle.size;
    const isWon = state.status === 'won';
    const { rowClues, colClues } = computePuzzleClues(puzzle);
    const clueColWidth = n === 8 ? '58px' : '46px';
    const tutStep = puzzle.isTutorial && !isWon ? getNonogramTutorialStep(state) : -1;

    const cellsHtml = [];
    cellsHtml.push(`<div class="pc-corner">${n}×${n}</div>`);
    for (let c = 0; c < n; c += 1) {
      const colVals = state.grid.map((row) => row[c]);
      const done = isLineSatisfied(colVals, colClues[c]);
      const divCls = n === 8 && c === 3 ? ' is-group-div' : '';
      cellsHtml.push(`<div class="pc-col-clue${done ? ' is-done' : ''}${divCls}">${colClues[c].map((x) => `<span>${x}</span>`).join('')}</div>`);
    }

    for (let r = 0; r < n; r += 1) {
      const done = isLineSatisfied(state.grid[r], rowClues[r]);
      const rowDivCls = n === 8 && r === 3 ? ' is-group-div' : '';
      cellsHtml.push(`<div class="pc-row-clue${done ? ' is-done' : ''}${rowDivCls}">${rowClues[r].map((x) => `<span>${x}</span>`).join('')}</div>`);
      for (let c = 0; c < n; c += 1) {
        const val = state.grid[r][c];
        const cls = [
          'pc-cell',
          val === 1 ? 'is-filled' : val === -1 ? 'is-crossed' : '',
          n === 8 && c === 3 ? 'is-group-right' : '',
          n === 8 && r === 3 ? 'is-group-bottom' : '',
          highlightCell && highlightCell.r === r && highlightCell.c === c
            ? (highlightCell.type === 'mistake' ? 'is-mistake-pulse' : 'is-hint-pulse')
            : '',
        ].filter(Boolean).join(' ');
        cellsHtml.push(`<div class="${cls}" data-r="${r}" data-c="${c}" role="button" aria-label="Row ${r + 1} Column ${c + 1}">${val === -1 ? '✕' : ''}</div>`);
      }
    }

    container.innerHTML = `
      <div class="pc-shell${settings.largeText ? ' large-text' : ''}">
        <header class="pc-topbar">
          <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
            ${ICONS.back}
            <span>Hub</span>
          </button>

          <button type="button" class="conn-wall-btn" data-action="gallery">
            #${puzzle.id}${isWon ? ` • ${puzzle.title}` : ` • ${n}×${n}`} ▾
          </button>

          <div class="topbar-right">
            <button type="button" class="icon-btn" data-action="help" aria-label="How to play &amp; tutorial">${ICONS.help}</button>
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics">${ICONS.stats}</button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
          </div>
        </header>

        <main class="pc-main">
          <div class="pc-board-wrap">
            <div class="pc-board${isWon ? ' is-won' : ''}" data-board style="--pc-fill:${puzzle.color};grid-template-columns:${clueColWidth} repeat(${n}, minmax(0, 1fr));">
              ${cellsHtml.join('')}
            </div>
          </div>

          <div class="pc-side">
            ${tutStep >= 0 ? `
              <div class="m-tutorial-coach" style="width:100%;max-width:440px;">
                <div class="m-tut-head">
                  <span class="m-tut-step">Heart Tutorial • Step ${tutStep + 1} of 4</span>
                </div>
                <p class="m-tut-text">${NONOGRAM_TUTORIAL_STEPS[tutStep].text}</p>
              </div>
            ` : `<div class="pc-title-bar">${isWon ? `Revealed: ${puzzle.title}!` : 'Fill squares using row & column clues'}</div>`}

            ${isWon ? `
              <section class="pc-won-card">
                <h2 class="pc-won-title">You Revealed: ${puzzle.title}! 🎉</h2>
                <div class="pc-won-actions">
                  <button type="button" class="btn btn-primary" data-action="share">Share</button>
                  <button type="button" class="btn btn-secondary" data-action="next" style="background:#fff;color:#143626;border:1px solid #2b8a5b;">Next Picture</button>
                </div>
              </section>
            ` : `
              <div class="pc-tool-switch" role="group" aria-label="Drawing tool">
                <button type="button" class="pc-mode-btn${tool === 1 ? ' is-active' : ''}" data-tool="1">■ Fill</button>
                <button type="button" class="pc-mode-btn${tool === -1 ? ' is-active' : ''}" data-tool="-1">✕ Cross</button>
              </div>

              <div class="pc-actions">
                <button type="button" class="pc-btn" data-action="undo"${state.history.length === 0 ? ' disabled' : ''}>Undo</button>
                <button type="button" class="pc-btn" data-action="clear">Clear</button>
                <button type="button" class="pc-btn pc-btn-hint" data-action="hint">Hint</button>
              </div>
            `}
          </div>
        </main>
      </div>
    `;

    // Drag-to-paint Pointer Events
    const boardEl = container.querySelector('[data-board]');
    let painting = false;
    let strokeTargetValue = 1;

    function applyPaintAt(clientX, clientY) {
      const target = document.elementFromPoint(clientX, clientY);
      const cell = target?.closest?.('.pc-cell');
      if (!cell || !boardEl.contains(cell)) return;
      const r = Number(cell.dataset.r);
      const c = Number(cell.dataset.c);
      highlightCell = null;
      const changed = paintCell(state, puzzle, r, c, strokeTargetValue, {
        autoCrossLines: settings.autoCrossLines,
        recordUndo: false,
      });
      if (changed) {
        if (state.status === 'won') markWonIfNeeded();
        persist();
        render();
      }
    }

    boardEl.addEventListener('contextmenu', (e) => e.preventDefault());
    boardEl.addEventListener('pointerdown', (e) => {
      if (state.status === 'won') return;
      const cell = e.target.closest?.('.pc-cell');
      if (!cell) return;
      unlockAudio();
      const r = Number(cell.dataset.r);
      const c = Number(cell.dataset.c);
      const activeTool = e.button === 2 ? -1 : tool;
      strokeTargetValue = state.grid[r][c] === activeTool ? 0 : activeTool;
      pushUndoSnapshot(state);
      painting = true;
      highlightCell = null;
      const changed = paintCell(state, puzzle, r, c, strokeTargetValue, {
        autoCrossLines: settings.autoCrossLines,
        recordUndo: false,
      });
      if (changed) {
        playTileSelect(strokeTargetValue === 1);
        if (state.status === 'won') markWonIfNeeded();
        persist();
        render();
      }
    });

    const onPointerMove = (e) => {
      if (!painting || state.status === 'won') return;
      applyPaintAt(e.clientX, e.clientY);
    };
    const onPointerUp = () => {
      painting = false;
    };
    boardEl.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp, { once: true });

    container.querySelector('[data-action="home"]').addEventListener('click', () => {
      persist();
      onNavigateHome();
    });
    container.querySelector('[data-action="gallery"]').addEventListener('click', openGalleryModal);
    container.querySelector('[data-action="help"]').addEventListener('click', openHelpModal);
    container.querySelector('[data-action="stats"]').addEventListener('click', openStatsModal);
    container.querySelector('[data-action="settings"]').addEventListener('click', openSettingsModal);

    container.querySelectorAll('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        tool = Number(btn.getAttribute('data-tool'));
        playTileSelect(tool === 1);
        render();
      });
    });
    container.querySelector('[data-action="undo"]')?.addEventListener('click', () => {
      if (undoNonogram(state)) {
        highlightCell = null;
        playTileSelect(false);
        persist();
        render();
      }
    });
    container.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
      clearNonogram(state);
      highlightCell = null;
      playTileSelect(false);
      persist();
      render();
    });
    container.querySelector('[data-action="hint"]')?.addEventListener('click', () => {
      unlockAudio();
      const hint = getNonogramHint(state, puzzle, { autoCrossLines: settings.autoCrossLines });
      if (!hint) return;
      highlightCell = { r: hint.r, c: hint.c, type: hint.type };
      if (hint.type === 'mistake') playErrorShake();
      else if (hint.won) markWonIfNeeded();
      else playGroupSolved(1);
      showToast(hint.message);
      persist();
      render();
    });
    container.querySelector('[data-action="share"]')?.addEventListener('click', async () => {
      const ok = await copyShareText(buildNonogramShareText(state, puzzle));
      showToast(ok ? 'Copied! Ready to paste in WhatsApp or Messages' : 'Could not copy');
    });
    container.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      openPuzzle(findNextUnsolvedId());
    });
  }

  function openGalleryModal() {
    const solvedSet = new Set(getSolvedIds());
    const tiles = NONOGRAM_PUZZLES.map((p) => {
      const won = solvedSet.has(p.id);
      return `
        <button type="button" class="pc-gal-tile${p.id === puzzle.id ? ' is-current' : ''}${won ? ' is-won' : ''}" data-pick="${p.id}">
          ${won ? renderMiniThumb(p) : `<div class="pc-thumb-hidden">?</div>`}
          <span>${won ? p.title : `#${p.id} (${p.size}×${p.size})`}</span>
        </button>
      `;
    }).join('');

    openModal({
      title: 'Picture Cross Gallery',
      bodyHtml: `<div class="pc-gallery">${tiles}</div>`,
      actionsHtml: `<button type="button" class="btn btn-ghost" data-pcg-close>Close</button>`,
      onBind(el) {
        el.querySelector('[data-pcg-close]').addEventListener('click', closeModal);
        el.querySelectorAll('[data-pick]').forEach((btn) => {
          btn.addEventListener('click', () => {
            closeModal();
            openPuzzle(Number(btn.getAttribute('data-pick')));
          });
        });
      },
    });
  }

  function openHelpModal() {
    openModal({
      title: 'How to Play Picture Cross',
      bodyHtml: `
        <p style="margin:0 0 10px;">Think of it just like a <strong>Fair Isle knitting chart</strong>! The numbers beside each row and column tell you the lengths of consecutive filled squares.</p>
        <p style="margin:0;">For example, <strong>2 1</strong> means a group of 2 filled squares, at least one blank space, then 1 filled square. Use <strong>✕ Cross</strong> to mark squares you know are empty.</p>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary" data-pch-close>Close</button>
        <button type="button" class="btn btn-primary" data-pch-tut>Heart Tutorial (5×5)</button>
      `,
      onBind(el) {
        el.querySelector('[data-pch-close]').addEventListener('click', closeModal);
        el.querySelector('[data-pch-tut]').addEventListener('click', () => {
          closeModal();
          openPuzzle(1);
        });
      },
    });
  }

  function openSettingsModal() {
    openModal({
      title: 'Picture Cross Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Auto-Cross Completed Lines</span>
            <span class="toggle-desc">Marks remaining squares ✕ once a row or column matches its clue</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="autoCrossLines" ${settings.autoCrossLines ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Clue Numbers</span>
            <span class="toggle-desc">Bigger numbers along the top and side</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largeText" ${settings.largeText ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Soft taps and completion chimes</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-pcs-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveNonogramSettings(settings);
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
        el.querySelector('[data-pcs-done]').addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    const total = NONOGRAM_PUZZLES.length;
    const solved = getSolvedIds().length;
    openModal({
      title: 'Picture Cross Stats',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-value">${solved}</div><div class="stat-tile-label">Pictures Revealed</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${total - solved}</div><div class="stat-tile-label">Left to Find</div></div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-pcst-reset>Reset</button>
        <button type="button" class="btn btn-primary" data-pcst-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-pcst-close]').addEventListener('click', closeModal);
        el.querySelector('[data-pcst-reset]').addEventListener('click', () => {
          stats = resetNonogramStats();
          openStatsModal();
        });
      },
    });
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && modalOpen) closeModal();
  }

  openPuzzle(daily.id);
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
