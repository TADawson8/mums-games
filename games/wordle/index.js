import {
  MAX_GUESSES,
  WORD_LENGTH,
  buildWordleShareText,
  computeKeyboardState,
  createWordleState,
  getDailyWord,
  getPracticeWord,
  submitWordleGuess,
} from './engine.js';
import {
  loadDailyState,
  loadPracticeState,
  loadPracticeUsed,
  loadWordleSettings,
  loadWordleStats,
  recordPracticeUsed,
  resetWordleStats,
  saveDailyState,
  savePracticeState,
  saveWordleSettings,
  saveWordleStats,
} from './storage.js';
import { copyShareText } from '../../shared/js/share.js';
import {
  playErrorShake,
  playKeyTap,
  playPuzzleWin,
  playTileFlip,
  setSoundEnabled,
  unlockAudio,
} from '../../shared/js/sound.js';

const ICONS = {
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  stats: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.41 1.09H21a2 2 0 1 1 0 4h-.09c-.64.07-1.15.49-1.51 1.09z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>`,
};

const KB_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

const WIN_PRAISE = ['Incredible!', 'Marvellous!', 'Splendid!', 'Well done!', 'Nicely solved!', 'Phew!'];

export function mount(container, { onNavigateHome }) {
  let settings = loadWordleSettings();
  let stats = loadWordleStats();
  setSoundEnabled(settings.soundEnabled);

  let mode = 'daily';
  let state = null;
  let counted = false;
  let currentGuess = '';
  let revealing = false;
  let modalOpen = false;
  let activeModalEl = null;
  let toastEl = null;
  let toastTimer = null;

  function loadMode(nextMode, { forceNewPractice = false } = {}) {
    mode = nextMode;
    currentGuess = '';
    revealing = false;

    if (nextMode === 'daily') {
      const today = getDailyWord();
      const saved = loadDailyState(today.dateKey);
      if (saved) {
        state = saved.state;
        counted = saved.counted;
      } else {
        state = createWordleState({
          mode: 'daily',
          puzzleNumber: today.puzzleNumber,
          dateKey: today.dateKey,
          solution: today.solution,
        });
        counted = false;
        saveDailyState(state, { counted });
      }
    } else {
      const saved = !forceNewPractice ? loadPracticeState() : null;
      if (saved && saved.state.status === 'playing') {
        state = saved.state;
        counted = saved.counted;
      } else {
        const word = getPracticeWord(loadPracticeUsed());
        state = createWordleState({ mode: 'practice', puzzleNumber: 0, solution: word });
        counted = false;
        recordPracticeUsed(word);
        savePracticeState(state, { counted });
      }
    }
  }

  function persist() {
    if (mode === 'daily') saveDailyState(state, { counted });
    else savePracticeState(state, { counted });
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

  function renderShell() {
    container.innerHTML = `
      <div class="wordle-shell${settings.highContrast ? ' high-contrast' : ''}${settings.largeText ? ' large-text' : ''}">
        <header class="wordle-topbar">
          <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
            ${ICONS.back}
            <span>Hub</span>
          </button>

          <div class="wordle-mode-switch" role="tablist" aria-label="Wordle mode">
            <button type="button" class="mode-pill" data-mode="daily" role="tab">Daily</button>
            <button type="button" class="mode-pill" data-mode="practice" role="tab">Practice</button>
          </div>

          <div class="topbar-right">
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics">${ICONS.stats}</button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
          </div>
        </header>

        <main class="wordle-main">
          <div class="wordle-subtitle" data-subtitle></div>
          <div class="wordle-board-wrap">
            <div class="wordle-board" data-board aria-label="Wordle board"></div>
          </div>
          <div class="wordle-side">
            <div class="wordle-end-bar" data-end-bar></div>
            <div class="wordle-keyboard" data-keyboard aria-label="Keyboard"></div>
          </div>
        </main>
      </div>
    `;

    container.querySelector('[data-action="home"]').addEventListener('click', () => {
      persist();
      onNavigateHome();
    });
    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.getAttribute('data-mode');
        if (next === mode && state.status === 'playing') return;
        loadMode(next);
        renderGame();
      });
    });
    container.querySelector('[data-action="stats"]').addEventListener('click', openStatsModal);
    container.querySelector('[data-action="settings"]').addEventListener('click', openSettingsModal);

    const kbEl = container.querySelector('[data-keyboard]');
    kbEl.innerHTML = KB_ROWS.map((row) => `
      <div class="w-kb-row">
        ${row.map((key) => {
          const isWide = key === 'ENTER' || key === 'BACK';
          const label = key === 'BACK' ? '⌫' : key;
          return `<button type="button" class="w-key${isWide ? ' w-key-wide' : ''}" data-key="${key}" aria-label="${key === 'BACK' ? 'Backspace' : key}">${label}</button>`;
        }).join('')}
      </div>
    `).join('');

    kbEl.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        handleKeyInput(btn.getAttribute('data-key'));
      });
    });
  }

  function renderGame({ revealRow = -1, bounceRow = -1, popTile = null } = {}) {
    const shell = container.querySelector('.wordle-shell');
    shell.classList.toggle('high-contrast', Boolean(settings.highContrast));
    shell.classList.toggle('large-text', Boolean(settings.largeText));

    container.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.getAttribute('data-mode') === mode);
    });

    const subtitleEl = container.querySelector('[data-subtitle]');
    subtitleEl.textContent =
      mode === 'daily'
        ? `Daily Wordle #${state.puzzleNumber}`
        : 'Practice Mode (Unlimited UK Words)';

    const boardEl = container.querySelector('[data-board]');
    boardEl.innerHTML = '';

    for (let r = 0; r < MAX_GUESSES; r += 1) {
      const rowEl = document.createElement('div');
      rowEl.className = 'w-row';
      rowEl.dataset.row = String(r);

      const submittedGuess = state.guesses[r];
      const evalRow = state.evaluations[r];
      const isCurrentRow = r === state.guesses.length && state.status === 'playing';

      for (let c = 0; c < WORD_LENGTH; c += 1) {
        const tile = document.createElement('div');
        tile.className = 'w-tile';

        if (submittedGuess) {
          tile.textContent = submittedGuess[c];
          const status = evalRow[c];
          if (r === revealRow) {
            tile.classList.add('is-flipping');
            tile.style.animationDelay = `${c * 120}ms`;
            window.setTimeout(() => {
              tile.classList.add(`is-${status}`);
            }, c * 120 + 150);
          } else {
            tile.classList.add(`is-${status}`);
          }
          if (r === bounceRow) {
            tile.classList.add('is-bounce');
            tile.style.animationDelay = `${c * 70}ms`;
          }
        } else if (isCurrentRow && currentGuess[c]) {
          tile.textContent = currentGuess[c];
          tile.classList.add('is-filled');
          if (popTile && popTile.row === r && popTile.col === c) {
            tile.classList.add('is-pop');
          }
        }

        rowEl.appendChild(tile);
      }

      boardEl.appendChild(rowEl);
    }

    const kbState = computeKeyboardState(state.guesses, state.solution);
    container.querySelectorAll('[data-key]').forEach((btn) => {
      const key = btn.getAttribute('data-key');
      btn.classList.remove('is-correct', 'is-present', 'is-absent');
      if (kbState[key]) {
        btn.classList.add(`is-${kbState[key]}`);
      }
    });

    const endBarEl = container.querySelector('[data-end-bar]');
    if (state.status !== 'playing' && !revealing) {
      endBarEl.innerHTML = `
        <button type="button" class="btn btn-primary" data-w-share>Share Result</button>
        <button type="button" class="btn btn-secondary" data-w-next>
          ${mode === 'daily' ? 'Play Practice Word' : 'Next Practice Word'}
        </button>
      `;
      endBarEl.querySelector('[data-w-share]').addEventListener('click', handleShare);
      endBarEl.querySelector('[data-w-next]').addEventListener('click', () => {
        loadMode('practice', { forceNewPractice: true });
        renderGame();
      });
    } else {
      endBarEl.innerHTML = '';
    }
  }

  function shakeCurrentRow() {
    const rowEl = container.querySelector(`.w-row[data-row="${state.guesses.length}"]`);
    if (!rowEl) return;
    rowEl.classList.remove('is-shake');
    void rowEl.offsetWidth;
    rowEl.classList.add('is-shake');
  }

  function recordFinishStats() {
    if (counted) return;
    counted = true;

    if (mode === 'daily') {
      stats.gamesPlayed += 1;
      stats.lastDailyDateKey = state.dateKey;
      if (state.status === 'won') {
        stats.gamesWon += 1;
        stats.currentStreak += 1;
        stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
        stats.distribution[state.guesses.length - 1] += 1;
      } else {
        stats.currentStreak = 0;
      }
      saveWordleStats(stats);
    }
    persist();
  }

  async function handleShare() {
    const text = buildWordleShareText(state, { highContrast: settings.highContrast });
    const ok = await copyShareText(text);
    showToast(ok ? 'Copied! Ready to paste in WhatsApp or Messages' : 'Could not copy — please try again');
  }

  function openResultModal() {
    const won = state.status === 'won';
    const title = won ? WIN_PRAISE[Math.min(5, state.guesses.length - 1)] : `The word was ${state.solution}`;
    const bodyText = won
      ? `Solved in ${state.guesses.length} of ${MAX_GUESSES} tries.`
      : `Good try! The answer was <strong>${state.solution}</strong>.`;

    openModal({
      title,
      bodyHtml: `<p style="margin:0;">${bodyText}</p>`,
      actionsHtml: `
        <button type="button" class="btn btn-secondary" data-wr-share>Share Result</button>
        <button type="button" class="btn btn-primary" data-wr-next>
          ${mode === 'daily' ? 'Play Practice' : 'Next Word'}
        </button>
      `,
      onBind(el) {
        el.querySelector('[data-wr-share]').addEventListener('click', handleShare);
        el.querySelector('[data-wr-next]').addEventListener('click', () => {
          closeModal();
          loadMode('practice', { forceNewPractice: true });
          renderGame();
        });
      },
    });
  }

  function handleSubmit() {
    if (revealing || state.status !== 'playing') return;

    const result = submitWordleGuess(state, currentGuess, { hardMode: settings.hardMode });
    if (!result.ok) {
      playErrorShake();
      shakeCurrentRow();
      showToast(result.message);
      return;
    }

    const rowIdx = state.guesses.length - 1;
    currentGuess = '';
    revealing = true;
    persist();
    renderGame({ revealRow: rowIdx });

    result.evaluation.forEach((status, i) => {
      window.setTimeout(() => playTileFlip(status), i * 120 + 60);
    });

    window.setTimeout(() => {
      revealing = false;
      if (state.status !== 'playing') {
        recordFinishStats();
        renderGame({ bounceRow: state.status === 'won' ? rowIdx : -1 });
        if (state.status === 'won') {
          playPuzzleWin();
          window.setTimeout(openResultModal, 520);
        } else {
          window.setTimeout(openResultModal, 260);
        }
      } else {
        renderGame();
      }
    }, WORD_LENGTH * 120 + 240);
  }

  function handleKeyInput(rawKey) {
    if (modalOpen || revealing || state.status !== 'playing') return;
    const key = String(rawKey).toUpperCase();

    if (key === 'ENTER') {
      handleSubmit();
      return;
    }
    if (key === 'BACK' || key === 'BACKSPACE') {
      if (currentGuess.length > 0) {
        currentGuess = currentGuess.slice(0, -1);
        playKeyTap();
        renderGame();
      }
      return;
    }
    if (/^[A-Z]$/.test(key) && currentGuess.length < WORD_LENGTH) {
      const col = currentGuess.length;
      currentGuess += key;
      playKeyTap();
      renderGame({ popTile: { row: state.guesses.length, col } });
    }
  }

  function openSettingsModal() {
    openModal({
      title: 'Wordle Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">High Contrast Colours</span>
            <span class="toggle-desc">Orange &amp; blue tiles instead of green &amp; amber</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="highContrast" ${settings.highContrast ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Text</span>
            <span class="toggle-desc">Bigger letters on tiles and keyboard</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largeText" ${settings.largeText ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Hard Mode</span>
            <span class="toggle-desc">Revealed hints must be used in later guesses</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="hardMode" ${settings.hardMode ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Gentle key taps and tile reveal chimes</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-ws-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveWordleSettings(settings);
            if (key === 'soundEnabled') {
              setSoundEnabled(settings.soundEnabled);
              if (settings.soundEnabled) {
                unlockAudio();
                playKeyTap();
              }
            }
            renderGame();
          });
        });
        el.querySelector('[data-ws-done]').addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    const winPct = stats.gamesPlayed > 0 ? `${Math.round((stats.gamesWon / stats.gamesPlayed) * 100)}%` : '—';
    const maxDist = Math.max(1, ...stats.distribution);
    const activeGuessIdx = mode === 'daily' && state.status === 'won' ? state.guesses.length - 1 : -1;

    const barsHtml = stats.distribution.map((count, i) => {
      const pct = Math.max(10, Math.round((count / maxDist) * 100));
      return `
        <div class="w-dist-row">
          <span class="w-dist-label">${i + 1}</span>
          <span class="w-dist-track">
            <span class="w-dist-bar${i === activeGuessIdx ? ' is-highlight' : ''}" style="width:${pct}%">${count}</span>
          </span>
        </div>
      `;
    }).join('');

    openModal({
      title: 'Wordle Stats (Daily)',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-value">${stats.gamesPlayed}</div><div class="stat-tile-label">Played</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${winPct}</div><div class="stat-tile-label">Win Rate</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.currentStreak}</div><div class="stat-tile-label">Streak</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.maxStreak}</div><div class="stat-tile-label">Max Streak</div></div>
        </div>
        <div class="w-dist" aria-label="Guess distribution">${barsHtml}</div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-wst-reset>Reset</button>
        <button type="button" class="btn btn-primary" data-wst-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-wst-close]').addEventListener('click', closeModal);
        el.querySelector('[data-wst-reset]').addEventListener('click', () => {
          stats = resetWordleStats();
          openStatsModal();
        });
      },
    });
  }

  function onKeyDown(event) {
    if (event.key === 'Escape' && modalOpen) {
      closeModal();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === 'Enter' || event.key === 'Backspace' || /^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      unlockAudio();
      handleKeyInput(event.key);
    }
  }

  loadMode('daily');
  renderShell();
  renderGame();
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
