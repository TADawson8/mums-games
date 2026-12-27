import {
  WIN_RUNS,
  createNewGame,
  dealFromStock,
  moveStack,
  undo,
} from './engine.js';
import { getNextHint } from './hints.js';
import { attachDragController } from './drag.js';
import { renderBoard, spawnConfetti } from './renderer.js';
import {
  loadSavedGame,
  loadSettings,
  loadStats,
  resetStats,
  saveGame,
  saveSettings,
  saveStats,
} from './storage.js';
import {
  playBlocked,
  playCompleteRun,
  playDeal,
  playDrop,
  playNewGameDeal,
  playPick,
  playUndo,
  playWin,
  setSoundEnabled,
  unlockAudio,
} from '../../shared/js/sound.js';

const ICONS = {
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  undo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>`,
  hint: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.7.6 1 1.4 1 2.3h6c0-.9.3-1.7 1-2.3A7 7 0 0 0 12 2z"/></svg>`,
  newGame: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>`,
  stats: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.41 1.09H21a2 2 0 1 1 0 4h-.09c-.64.07-1.15.49-1.51 1.09z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>`,
};

function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function mount(container, { onNavigateHome }) {
  let settings = loadSettings();
  let stats = loadStats();
  setSoundEnabled(settings.soundEnabled);

  const saved = loadSavedGame();
  const resumable = saved && !saved.state.won ? saved : null;
  let state = resumable ? resumable.state : createNewGame({ suitCount: 1 });
  let elapsedSeconds = resumable ? resumable.elapsedSeconds : 0;
  let countedAsPlayed = resumable ? resumable.countedAsPlayed : false;

  let hint = null;
  let hintCycle = 0;
  let modalOpen = false;
  let activeModalEl = null;
  let toastTimer = null;
  let toastEl = null;
  let justCompletedIndex = -1;
  let emptyPulseCols = [];

  const foundationsHtml = Array.from({ length: WIN_RUNS }, () => '<div class="foundation-slot"></div>').join('');

  container.innerHTML = `
    <div class="spider-shell${settings.largePrint ? ' large-print' : ''}">
      <div class="spider-rail">
        <header class="spider-topbar">
          <div class="topbar-left">
            <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
              ${ICONS.back}
              <span>Hub</span>
            </button>
            <span class="topbar-brand">Spider Solitaire</span>
          </div>

          <div class="spider-metrics${settings.showScoreTimer ? '' : ' hidden'}" data-metrics>
            <span class="metric-item">
              <span class="metric-label">Score</span>
              <span class="metric-value" data-score>${state.score}</span>
            </span>
            <span class="metric-item">
              <span class="metric-label">Moves</span>
              <span class="metric-value" data-moves>${state.moves}</span>
            </span>
            <span class="metric-item">
              <span class="metric-label">Time</span>
              <span class="metric-value" data-time>${formatTime(elapsedSeconds)}</span>
            </span>
          </div>

          <div class="topbar-right rail-row">
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics" title="Statistics">
              ${ICONS.stats}
            </button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings" title="Settings">
              ${ICONS.settings}
            </button>
          </div>
        </header>

        <footer class="spider-dock">
          <div class="dock-tray">
            <div class="foundation-strip" aria-label="Completed suits">${foundationsHtml}</div>
            <div class="foundation-counter" data-foundation-counter></div>
            <button type="button" class="stock-btn" data-action="deal">
              <span class="stock-cards" data-stock-cards aria-hidden="true"></span>
              <span class="stock-label">
                <span class="stock-count" data-stock-count>5</span>
                <span class="stock-text">Deal</span>
              </span>
            </button>
          </div>

          <div class="dock-actions">
            <button type="button" class="action-btn" data-action="undo">
              ${ICONS.undo}
              <span>Undo</span>
            </button>
            <button type="button" class="action-btn action-btn-hint" data-action="hint">
              ${ICONS.hint}
              <span>Hint</span>
            </button>
            <button type="button" class="action-btn" data-action="new">
              ${ICONS.newGame}
              <span>New</span>
            </button>
          </div>
        </footer>
      </div>

      <main class="spider-tableau" data-tableau aria-label="Spider Solitaire board"></main>
      <div class="spider-won-overlay hidden" data-won-overlay role="region" aria-label="Game completed">
        <div class="spider-won-card">
          <h2>You Won! Well Done!</h2>
          <p>All 8 Spade runs completed — ready for another deal?</p>
          <div class="spider-won-actions">
            <button type="button" class="btn btn-secondary" data-overlay-home>Back to Hub</button>
            <button type="button" class="btn btn-primary" data-overlay-new>New Game</button>
          </div>
        </div>
      </div>
      <div class="drag-layer" data-drag-layer aria-hidden="true"></div>
    </div>
  `;

  const shellEl = container.querySelector('.spider-shell');
  const tableauEl = container.querySelector('[data-tableau]');
  const dragLayerEl = container.querySelector('[data-drag-layer]');
  const scoreEl = container.querySelector('[data-score]');
  const movesEl = container.querySelector('[data-moves]');
  const timeEl = container.querySelector('[data-time]');
  const metricsEl = container.querySelector('[data-metrics]');
  const foundationEls = Array.from(container.querySelectorAll('.foundation-slot'));
  const foundationCounterEl = container.querySelector('[data-foundation-counter]');
  const stockBtnEl = container.querySelector('[data-action="deal"]');
  const stockCardsEl = container.querySelector('[data-stock-cards]');
  const stockCountEl = container.querySelector('[data-stock-count]');
  const undoBtnEl = container.querySelector('[data-action="undo"]');
  const wonOverlayEl = container.querySelector('[data-won-overlay]');

  // Re-organize DOM seamlessly for portrait/desktop vs landscape side rail via media query watcher
  const landscapeMq = window.matchMedia('(orientation: landscape) and (max-height: 540px)');
  const railEl = container.querySelector('.spider-rail');
  const topbarEl = container.querySelector('.spider-topbar');
  const dockEl = container.querySelector('.spider-dock');
  const homeBtnEl = container.querySelector('[data-action="home"]');
  const topbarRightEl = container.querySelector('.topbar-right');
  const foundationCounterNode = container.querySelector('[data-foundation-counter]');
  const dockActionsEl = container.querySelector('.dock-actions');
  const topbarLeftEl = container.querySelector('.topbar-left');
  const dockTrayEl = container.querySelector('.dock-tray');

  function syncLayoutStructure() {
    if (landscapeMq.matches) {
      // Side rail order: Hub, Icon row, Metrics, Foundation counter, Stock, Actions
      railEl.appendChild(homeBtnEl);
      railEl.appendChild(topbarRightEl);
      railEl.appendChild(metricsEl);
      railEl.appendChild(foundationCounterNode);
      railEl.appendChild(stockBtnEl);
      railEl.appendChild(dockActionsEl);
    } else {
      // Restore topbar order: Left (Hub + brand), Metrics, Right (Stats + Settings)
      topbarLeftEl.insertBefore(homeBtnEl, topbarLeftEl.firstChild);
      topbarEl.appendChild(topbarLeftEl);
      topbarEl.appendChild(metricsEl);
      topbarEl.appendChild(topbarRightEl);
      // Restore dock order: Tray (Foundations + counter + Stock), Actions
      dockTrayEl.appendChild(foundationCounterNode);
      dockTrayEl.appendChild(stockBtnEl);
      dockEl.appendChild(dockTrayEl);
      dockEl.appendChild(dockActionsEl);
      // Keep topbar and dock inside rail wrapper (display: contents in portrait/desktop)
      railEl.appendChild(topbarEl);
      railEl.appendChild(dockEl);
    }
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

  function updateHUD() {
    scoreEl.textContent = String(state.score);
    movesEl.textContent = String(state.moves);
    timeEl.textContent = formatTime(elapsedSeconds);
    metricsEl.classList.toggle('hidden', !settings.showScoreTimer);
    shellEl.classList.toggle('large-print', Boolean(settings.largePrint));
    undoBtnEl.disabled = state.history.length === 0;
    wonOverlayEl?.classList.toggle('hidden', !state.won);
  }

  function persist() {
    saveGame(state, { elapsedSeconds, countedAsPlayed });
  }

  function markPlayedIfNeeded() {
    if (!countedAsPlayed && state.moves > 0) {
      countedAsPlayed = true;
      stats.gamesPlayed += 1;
      saveStats(stats);
    }
  }

  function redraw({ dealAnimate = false } = {}) {
    updateHUD();
    renderBoard({
      tableauEl,
      foundationEls,
      foundationCounterEl,
      stockBtnEl,
      stockCardsEl,
      stockCountEl,
      state,
      settings,
      hint,
      dealAnimate,
      justCompletedIndex,
      emptyPulseCols,
    });
    justCompletedIndex = -1;
  }

  function clearHint() {
    if (!hint) return;
    hint = null;
    hintCycle = 0;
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
          <button type="button" class="icon-btn" data-modal-close aria-label="Close">
            ${ICONS.close}
          </button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
        ${actionsHtml ? `<div class="modal-actions">${actionsHtml}</div>` : ''}
      </div>
    `;

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    backdrop.querySelector('[data-modal-close]')?.addEventListener('click', closeModal);

    activeModalEl = backdrop;
    document.body.appendChild(backdrop);
    onBind?.(backdrop);
  }

  function handleWin() {
    markPlayedIfNeeded();
    stats.gamesWon += 1;
    stats.currentStreak += 1;
    if (state.score > stats.bestScore) stats.bestScore = state.score;
    if (stats.fewestMoves === null || state.moves < stats.fewestMoves) {
      stats.fewestMoves = state.moves;
    }
    saveStats(stats);
    persist();

    playWin();
    spawnConfetti(document.body);

    window.setTimeout(() => {
      openModal({
        title: 'You Won! Well Done!',
        bodyHtml: `
          <p style="margin:0;">All 8 Spade runs completed — lovely game!</p>
          <div class="win-summary">
            <div class="stat-tile">
              <div class="stat-tile-value">${state.score}</div>
              <div class="stat-tile-label">Score</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-value">${state.moves}</div>
              <div class="stat-tile-label">Moves</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile-value">${formatTime(elapsedSeconds)}</div>
              <div class="stat-tile-label">Time</div>
            </div>
          </div>
        `,
        actionsHtml: `
          <button type="button" class="btn btn-secondary" data-win-home>Back to Hub</button>
          <button type="button" class="btn btn-primary" data-win-new>Play Again</button>
        `,
        onBind(el) {
          el.querySelector('[data-win-home]')?.addEventListener('click', () => {
            closeModal();
            onNavigateHome();
          });
          el.querySelector('[data-win-new]')?.addEventListener('click', () => {
            closeModal();
            startNewGame();
          });
        },
      });
    }, 320);
  }

  function startNewGame() {
    if (!state.won && countedAsPlayed) {
      stats.currentStreak = 0;
      saveStats(stats);
    }
    state = createNewGame({ suitCount: 1 });
    elapsedSeconds = 0;
    countedAsPlayed = false;
    clearHint();
    emptyPulseCols = [];
    persist();
    playNewGameDeal();
    redraw({ dealAnimate: true });
  }

  function handleMove(fromCol, cardIndex, toCol) {
    clearHint();
    emptyPulseCols = [];

    const result = moveStack(state, fromCol, cardIndex, toCol);
    if (!result.ok) {
      redraw();
      return;
    }

    markPlayedIfNeeded();
    if (result.completedRun) {
      justCompletedIndex = state.completedSets.length - 1;
      playCompleteRun();
      showToast('Nice! Completed a K → A Spade run (+100)');
    } else {
      playDrop();
    }

    persist();
    redraw();

    if (result.won) {
      handleWin();
    }
  }

  function handleDeal() {
    if (state.won) return;
    clearHint();

    const result = dealFromStock(state);
    if (!result.ok) {
      playBlocked();
      if (result.reason === 'empty-column') {
        emptyPulseCols = result.emptyCols.slice();
        showToast('Place a card in every empty column before dealing');
        redraw();
        window.setTimeout(() => {
          emptyPulseCols = [];
          tableauEl.querySelectorAll('.empty-col-pulse').forEach((el) => {
            el.classList.remove('empty-col-pulse');
          });
        }, 1900);
      } else {
        showToast('No more deals left in the stock pile');
      }
      return;
    }

    markPlayedIfNeeded();
    playDeal();

    if (result.completedRuns.length > 0) {
      justCompletedIndex = state.completedSets.length - 1;
      window.setTimeout(() => playCompleteRun(), 460);
      showToast(
        result.completedRuns.length === 1
          ? 'Lucky deal! Completed a K → A run (+100)'
          : `Amazing deal! Completed ${result.completedRuns.length} runs!`
      );
    }

    persist();
    redraw({ dealAnimate: true });

    if (result.won) {
      handleWin();
    }
  }

  function handleUndo() {
    if (state.history.length === 0) return;
    clearHint();
    emptyPulseCols = [];
    const res = undo(state);
    if (res.ok) {
      playUndo();
      persist();
      redraw();
    }
  }

  function handleHint() {
    if (state.won) return;
    const next = getNextHint(state, hintCycle);
    if (!next) {
      playBlocked();
      showToast('No helpful moves found — try Undo to explore another line');
      return;
    }

    hint = next;
    hintCycle += 1;
    redraw();

    if (next.type === 'deal') {
      showToast('No tableau moves left — tap Deal for a new row');
    } else if (next.forDeal) {
      showToast('Move a card to the empty column so you can Deal');
    }
  }

  function openConfirmNewGame() {
    if (state.moves === 0 || state.won) {
      startNewGame();
      return;
    }

    openModal({
      title: 'Start a New Game?',
      bodyHtml: '<p style="margin:0;">Your current game will be replaced with a fresh deal.</p>',
      actionsHtml: `
        <button type="button" class="btn btn-secondary" data-cancel-new>Keep Playing</button>
        <button type="button" class="btn btn-primary" data-confirm-new>New Deal</button>
      `,
      onBind(el) {
        el.querySelector('[data-cancel-new]')?.addEventListener('click', closeModal);
        el.querySelector('[data-confirm-new]')?.addEventListener('click', () => {
          closeModal();
          startNewGame();
        });
      },
    });
  }

  function openSettingsModal() {
    openModal({
      title: 'Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Card Numbers &amp; Suits</span>
            <span class="toggle-desc">Bigger, bolder ranks for easier reading</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largePrint" ${settings.largePrint ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Soft card clicks and completion chimes</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Show Score &amp; Timer</span>
            <span class="toggle-desc">Display score, moves, and time while playing</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="showScoreTimer" ${settings.showScoreTimer ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-settings-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveSettings(settings);
            if (key === 'soundEnabled') {
              setSoundEnabled(settings.soundEnabled);
              if (settings.soundEnabled) {
                unlockAudio();
                playPick();
              }
            }
            redraw();
          });
        });
        el.querySelector('[data-settings-done]')?.addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    const winPct =
      stats.gamesPlayed > 0
        ? `${Math.round((stats.gamesWon / stats.gamesPlayed) * 100)}%`
        : '—';
    const bestScore = stats.bestScore > 0 ? stats.bestScore : '—';
    const fewest = stats.fewestMoves !== null ? stats.fewestMoves : '—';

    openModal({
      title: 'Your Stats',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile">
            <div class="stat-tile-value">${stats.gamesWon}</div>
            <div class="stat-tile-label">Games Won</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${stats.gamesPlayed}</div>
            <div class="stat-tile-label">Games Played</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${winPct}</div>
            <div class="stat-tile-label">Win Rate</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${stats.currentStreak}</div>
            <div class="stat-tile-label">Win Streak</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${bestScore}</div>
            <div class="stat-tile-label">Best Score</div>
          </div>
          <div class="stat-tile">
            <div class="stat-tile-value">${fewest}</div>
            <div class="stat-tile-label">Fewest Moves</div>
          </div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-stats-reset>Reset Stats</button>
        <button type="button" class="btn btn-primary" data-stats-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-stats-close]')?.addEventListener('click', closeModal);
        el.querySelector('[data-stats-reset]')?.addEventListener('click', () => {
          openModal({
            title: 'Reset Statistics?',
            bodyHtml: '<p style="margin:0;">This clears your win history and best scores. Your current game stays safe.</p>',
            actionsHtml: `
              <button type="button" class="btn btn-secondary" data-reset-cancel>Cancel</button>
              <button type="button" class="btn btn-danger" data-reset-confirm>Reset</button>
            `,
            onBind(confirmEl) {
              confirmEl.querySelector('[data-reset-cancel]')?.addEventListener('click', openStatsModal);
              confirmEl.querySelector('[data-reset-confirm]')?.addEventListener('click', () => {
                stats = resetStats();
                openStatsModal();
              });
            },
          });
        });
      },
    });
  }

  // Bind buttons
  homeBtnEl.addEventListener('click', () => {
    persist();
    onNavigateHome();
  });
  undoBtnEl.addEventListener('click', handleUndo);
  container.querySelector('[data-action="hint"]').addEventListener('click', handleHint);
  container.querySelector('[data-action="new"]').addEventListener('click', openConfirmNewGame);
  container.querySelector('[data-action="stats"]').addEventListener('click', openStatsModal);
  container.querySelector('[data-action="settings"]').addEventListener('click', openSettingsModal);
  stockBtnEl.addEventListener('click', handleDeal);
  container.querySelector('[data-overlay-new]')?.addEventListener('click', startNewGame);
  container.querySelector('[data-overlay-home]')?.addEventListener('click', () => {
    persist();
    onNavigateHome();
  });

  // Drag & drop controller
  const dragController = attachDragController({
    tableauEl,
    dragLayerEl,
    getState: () => state,
    onDragStart: () => {
      playPick();
      if (hint) {
        clearHint();
        tableauEl.querySelectorAll('.hint-source, .hint-target').forEach((el) => {
          el.classList.remove('hint-source', 'hint-target');
        });
        stockBtnEl.classList.remove('hint-stock');
      }
    },
    onMove: handleMove,
    onDragEnd: () => {},
  });

  // Keyboard shortcuts for MacBook / desktop
  function onKeyDown(event) {
    if (event.key === 'Escape' && modalOpen) {
      closeModal();
      return;
    }
    if (modalOpen) return;

    const isMeta = event.metaKey || event.ctrlKey;
    if (isMeta && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      handleUndo();
      return;
    }
    if (isMeta || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === 'h') {
      event.preventDefault();
      handleHint();
    } else if (key === 'd') {
      event.preventDefault();
      handleDeal();
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // Timer (pauses when tab hidden, game won, or modal open)
  const timerId = window.setInterval(() => {
    if (document.hidden || modalOpen || state.won || state.moves === 0) return;
    elapsedSeconds += 1;
    timeEl.textContent = formatTime(elapsedSeconds);
  }, 1000);

  // Save on hide / unload
  function onVisibilityChange() {
    if (document.hidden) persist();
  }
  function onPageHide() {
    persist();
  }
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);

  // Responsive layout & dynamic stack compression
  let resizeRaf = 0;
  function scheduleRedraw() {
    if (resizeRaf) return;
    resizeRaf = window.requestAnimationFrame(() => {
      resizeRaf = 0;
      syncLayoutStructure();
      redraw();
    });
  }

  const resizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(scheduleRedraw)
    : null;
  resizeObserver?.observe(tableauEl);

  if (typeof landscapeMq.addEventListener === 'function') {
    landscapeMq.addEventListener('change', scheduleRedraw);
  }
  window.addEventListener('resize', scheduleRedraw);
  window.addEventListener('orientationchange', scheduleRedraw);

  // Initial render
  syncLayoutStructure();
  redraw({ dealAnimate: !resumable });
  if (!resumable) {
    persist();
    playNewGameDeal();
  }

  return {
    unmount() {
      persist();
      closeModal();
      if (toastEl) {
        toastEl.remove();
        toastEl = null;
      }
      if (toastTimer) window.clearTimeout(toastTimer);
      if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
      window.clearInterval(timerId);
      dragController.destroy();
      resizeObserver?.disconnect();
      if (typeof landscapeMq.removeEventListener === 'function') {
        landscapeMq.removeEventListener('change', scheduleRedraw);
      }
      window.removeEventListener('resize', scheduleRedraw);
      window.removeEventListener('orientationchange', scheduleRedraw);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
    },
  };
}
