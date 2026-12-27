import { BIRTHDAY_PUZZLE, PUZZLES } from './puzzles.js';
import {
  MAX_MISTAKES,
  buildConnectionsShareText,
  createConnectionsState,
  deselectAll,
  getDailyConnectionsIndex,
  getProgressiveHint,
  getTodaysConnectionsPuzzle,
  shuffleRemaining,
  submitConnectionsGuess,
  toggleTile,
} from './engine.js';
import {
  getResumeConnectionsPuzzleId,
  loadAllProgress,
  loadConnectionsSettings,
  loadConnectionsStats,
  loadPuzzleProgress,
  resetConnectionsStats,
  saveConnectionsSettings,
  saveConnectionsStats,
  saveLastWallId,
  savePuzzleProgress,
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
  stats: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20V10"/><path d="M12 20V4"/><path d="M6 20v-6"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1.02 1.41 1.09H21a2 2 0 1 1 0 4h-.09c-.64.07-1.15.49-1.51 1.09z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6L6 18"/><path d="M6 6l12 12"/></svg>`,
};

function tileLengthClass(text) {
  const longestWord = Math.max(...text.split(/\s+/).map((w) => w.length));
  if (longestWord >= 11 || text.length >= 14) return 'len-long';
  if (longestWord >= 8 || text.length >= 10) return 'len-med';
  return '';
}

export function mount(container, { onNavigateHome }) {
  let settings = loadConnectionsSettings();
  let stats = loadConnectionsStats();
  setSoundEnabled(settings.soundEnabled);

  const dailyIndex = getDailyConnectionsIndex(new Date(), PUZZLES.length);
  const todaysPuzzle = getTodaysConnectionsPuzzle(PUZZLES, BIRTHDAY_PUZZLE);
  const previewBirthday = window.location.hash.includes('birthday=1');
  let state = null;
  let counted = false;
  let modalOpen = false;
  let activeModalEl = null;
  let toastEl = null;
  let toastTimer = null;

  function findPuzzleById(puzzleId) {
    if (puzzleId === BIRTHDAY_PUZZLE.id) return BIRTHDAY_PUZZLE;
    return PUZZLES.find((p) => p.id === puzzleId) || todaysPuzzle;
  }

  function openPuzzle(puzzleId) {
    const puzzle = findPuzzleById(puzzleId);
    if (puzzle.id !== BIRTHDAY_PUZZLE.id) {
      saveLastWallId(puzzle.id);
    }
    const saved = loadPuzzleProgress(puzzle.id);
    if (saved) {
      state = saved.state;
      counted = saved.counted;
    } else {
      state = createConnectionsState(puzzle);
      counted = false;
      savePuzzleProgress(state, { counted });
    }
    render();
  }

  function persist() {
    if (state) savePuzzleProgress(state, { counted });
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

  function findNextUnplayedId() {
    const all = loadAllProgress();
    const curIdx = PUZZLES.findIndex((p) => p.id === state?.puzzleId);
    const startIdx = curIdx >= 0 ? curIdx : dailyIndex;
    for (let offset = 1; offset <= PUZZLES.length; offset += 1) {
      const idx = (startIdx + offset) % PUZZLES.length;
      const id = PUZZLES[idx].id;
      const entry = all[String(id)];
      if (!entry || entry.state?.status === 'playing') return id;
    }
    return PUZZLES[(startIdx + 1) % PUZZLES.length].id;
  }

  function render() {
    const isBirthdayWall = state.puzzleId === BIRTHDAY_PUZZLE.id;
    const isDaily = !isBirthdayWall && state.puzzleId === PUZZLES[dailyIndex].id;
    const wallLabel = isBirthdayWall
      ? 'Birthday Wall 🎂 ▾'
      : `Wall #${state.puzzleId}${isDaily ? ' • Today' : ''} ▾`;
    const promptText =
      state.status === 'playing'
        ? (isBirthdayWall ? 'Happy Birthday, Mum! 🎂 Find four groups of four!' : 'Create four groups of four!')
        : state.status === 'won'
          ? (isBirthdayWall ? 'Happy Birthday, Mum! All four groups solved! 🎂' : 'Brilliant! All four groups solved.')
          : 'Better luck next time! Here were the groups:';

    container.innerHTML = `
      <div class="conn-shell${settings.largeText ? ' large-text' : ''}">
        <header class="conn-topbar">
          <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
            ${ICONS.back}
            <span>Hub</span>
          </button>

          <button type="button" class="conn-wall-btn" data-action="archive" aria-label="Open puzzle archive">
            ${wallLabel}
          </button>

          <div class="topbar-right">
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics">${ICONS.stats}</button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
          </div>
        </header>

        <main class="conn-main">
          <div class="conn-prompt">${promptText}</div>

          <section class="conn-board" data-board aria-label="Connections board">
            ${state.solvedGroups.map((g) => `
              <div class="conn-solved-group tier-${g.tier}">
                <div class="conn-group-title">${g.title}</div>
                <div class="conn-group-items">${g.items.join(', ')}</div>
              </div>
            `).join('')}

            ${state.revealedGroups.map((g) => `
              <div class="conn-solved-group tier-${g.tier}">
                <div class="conn-group-title">${g.title}</div>
                <div class="conn-group-items">${g.items.join(', ')}</div>
              </div>
            `).join('')}

            ${state.remainingTiles.length > 0 ? `
              <div class="conn-grid" data-grid>
                ${state.remainingTiles.map((word) => {
                  const selected = state.selectedTiles.includes(word);
                  const hinted = state.hintItems.includes(word);
                  const lenClass = tileLengthClass(word);
                  return `
                    <button
                      type="button"
                      class="c-tile ${lenClass}${selected ? ' is-selected' : ''}${hinted ? ' is-hinted' : ''}"
                      data-tile="${word.replace(/"/g, '&quot;')}"
                      aria-pressed="${selected}"
                    >${word}</button>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </section>

          <section class="conn-controls">
            ${state.status === 'playing' ? `
              <div class="conn-mistakes">
                ${settings.relaxedMode
                  ? '<span class="relaxed-pill">Relaxed Mode • Unlimited Tries</span>'
                  : `<span>Mistakes remaining:</span><span class="mistake-dots">${Array.from({ length: MAX_MISTAKES }, (_, i) => `<span class="mistake-dot${i >= state.mistakesRemaining ? ' is-spent' : ''}"></span>`).join('')}</span>`
                }
              </div>
              <div class="conn-buttons">
                <button type="button" class="conn-btn" data-action="shuffle">Shuffle</button>
                <button type="button" class="conn-btn" data-action="deselect"${state.selectedTiles.length === 0 ? ' disabled' : ''}>Deselect</button>
                <button type="button" class="conn-btn conn-btn-hint" data-action="hint">Hint</button>
                <button type="button" class="conn-btn conn-btn-submit" data-action="submit"${state.selectedTiles.length !== 4 ? ' disabled' : ''}>Submit</button>
              </div>
            ` : `
              <div class="conn-end-bar">
                <button type="button" class="btn btn-primary" data-action="share">Share Result</button>
                <button type="button" class="btn btn-secondary" data-action="next" style="background:#e5e1d6;color:#1c1e22;border:1px solid #cbc5b7;">Next Wall</button>
              </div>
            `}
          </section>
        </main>
      </div>
    `;

    container.querySelector('[data-action="home"]').addEventListener('click', () => {
      persist();
      onNavigateHome();
    });
    container.querySelector('[data-action="archive"]').addEventListener('click', openArchiveModal);
    container.querySelector('[data-action="stats"]').addEventListener('click', openStatsModal);
    container.querySelector('[data-action="settings"]').addEventListener('click', openSettingsModal);

    container.querySelectorAll('[data-tile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        const word = btn.getAttribute('data-tile');
        const res = toggleTile(state, word);
        if (res.ok) {
          playTileSelect(res.selected);
          persist();
          render();
        } else if (res.reason === 'max-selected') {
          showToast('4 words selected — tap Submit or deselect one');
        }
      });
    });

    container.querySelector('[data-action="shuffle"]')?.addEventListener('click', () => {
      shuffleRemaining(state);
      playTileSelect(true);
      persist();
      render();
    });

    container.querySelector('[data-action="deselect"]')?.addEventListener('click', () => {
      deselectAll(state);
      playTileSelect(false);
      persist();
      render();
    });

    container.querySelector('[data-action="hint"]')?.addEventListener('click', () => {
      unlockAudio();
      const hint = getProgressiveHint(state);
      if (hint) {
        playTileSelect(true);
        showToast(hint.message, 2600);
        persist();
        render();
      }
    });

    container.querySelector('[data-action="submit"]')?.addEventListener('click', handleSubmit);
    container.querySelector('[data-action="share"]')?.addEventListener('click', handleShare);
    container.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      openPuzzle(findNextUnplayedId());
    });
  }

  function recordFinishStats() {
    if (counted) return;
    counted = true;
    stats.wallsPlayed += 1;
    if (state.status === 'won') {
      stats.wallsWon += 1;
      stats.currentStreak += 1;
      stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
      if (state.mistakesRemaining === MAX_MISTAKES && state.guessHistory.length === 4) {
        stats.perfectWalls += 1;
      }
    } else {
      stats.currentStreak = 0;
    }
    saveConnectionsStats(stats);
    persist();
  }

  function handleSubmit() {
    unlockAudio();
    const res = submitConnectionsGuess(state, { relaxedMode: settings.relaxedMode });
    if (!res.ok) {
      playErrorShake();
      showToast(res.message);
      return;
    }

    if (res.matchedGroup) {
      playGroupSolved(res.matchedGroup.tier);
      if (res.won) {
        recordFinishStats();
        window.setTimeout(playPuzzleWin, 280);
        showToast('Splendid! Wall solved!');
      } else {
        showToast(`${res.matchedGroup.title}!`);
      }
      persist();
      render();
      return;
    }

    playErrorShake();
    if (res.status === 'lost') {
      recordFinishStats();
      showToast('Out of guesses — here were the remaining links');
      persist();
      render();
      return;
    }

    persist();
    render();
    const gridEl = container.querySelector('[data-grid]');
    if (gridEl) {
      gridEl.classList.remove('is-shake');
      void gridEl.offsetWidth;
      gridEl.classList.add('is-shake');
    }
    showToast(res.oneAway ? 'One away...' : 'Not quite — try another combination');
  }

  async function handleShare() {
    const ok = await copyShareText(buildConnectionsShareText(state));
    showToast(ok ? 'Copied! Ready to paste in WhatsApp or Messages' : 'Could not copy — please try again');
  }

  function openArchiveModal() {
    const all = loadAllProgress();
    const dailyId = PUZZLES[dailyIndex].id;

    const tilesHtml = PUZZLES.map((p) => {
      const entry = all[String(p.id)];
      const status = entry?.state?.status;
      const isPlaying = status === 'playing' && (entry.state.guessHistory?.length > 0 || entry.state.solvedGroups?.length > 0);
      const cls = [
        'archive-tile',
        p.id === state.puzzleId ? 'is-current' : '',
        status === 'won' ? 'is-won' : '',
        isPlaying ? 'is-playing' : '',
      ].filter(Boolean).join(' ');
      const mark = status === 'won' ? '✓' : isPlaying ? '◔' : p.id === dailyId ? 'Today' : '';
      return `
        <button type="button" class="${cls}" data-pick-wall="${p.id}">
          <span>#${p.id}</span>
          ${mark ? `<span class="archive-mark">${mark}</span>` : ''}
        </button>
      `;
    }).join('');

    openModal({
      title: 'UK Connections Archive',
      bodyHtml: `
        <div class="archive-quick">
          <button type="button" class="btn btn-primary" data-arch-today>Today's Wall (#${dailyId})</button>
          <button type="button" class="btn btn-secondary" data-arch-next>Next Unplayed</button>
        </div>
        <div class="archive-grid">${tilesHtml}</div>
      `,
      actionsHtml: `<button type="button" class="btn btn-ghost" data-arch-close>Close</button>`,
      onBind(el) {
        el.querySelector('[data-arch-close]').addEventListener('click', closeModal);
        el.querySelector('[data-arch-today]').addEventListener('click', () => {
          closeModal();
          openPuzzle(dailyId);
        });
        el.querySelector('[data-arch-next]').addEventListener('click', () => {
          closeModal();
          openPuzzle(findNextUnplayedId());
        });
        el.querySelectorAll('[data-pick-wall]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = Number(btn.getAttribute('data-pick-wall'));
            closeModal();
            openPuzzle(id);
          });
        });
      },
    });
  }

  function openSettingsModal() {
    openModal({
      title: 'Connections Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Relaxed Mode</span>
            <span class="toggle-desc">Unlimited tries so you can always finish a wall</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="relaxedMode" ${settings.relaxedMode ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Text</span>
            <span class="toggle-desc">Bigger, bolder words on every tile</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largeText" ${settings.largeText ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Soft clicks and group-solved chimes</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-cs-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveConnectionsSettings(settings);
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
        el.querySelector('[data-cs-done]').addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    const winPct = stats.wallsPlayed > 0 ? `${Math.round((stats.wallsWon / stats.wallsPlayed) * 100)}%` : '—';
    openModal({
      title: 'Connections Stats',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-value">${stats.wallsWon}</div><div class="stat-tile-label">Walls Solved</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.wallsPlayed}</div><div class="stat-tile-label">Walls Played</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${winPct}</div><div class="stat-tile-label">Solve Rate</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.perfectWalls}</div><div class="stat-tile-label">Perfect Walls</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.currentStreak}</div><div class="stat-tile-label">Current Streak</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.maxStreak}</div><div class="stat-tile-label">Max Streak</div></div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-cst-reset>Reset</button>
        <button type="button" class="btn btn-primary" data-cst-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-cst-close]').addEventListener('click', closeModal);
        el.querySelector('[data-cst-reset]').addEventListener('click', () => {
          stats = resetConnectionsStats();
          openStatsModal();
        });
      },
    });
  }

  function onKeyDown(event) {
    if (event.key === 'Escape' && modalOpen) {
      closeModal();
    }
  }

  openPuzzle(previewBirthday ? BIRTHDAY_PUZZLE.id : getResumeConnectionsPuzzleId(PUZZLES, BIRTHDAY_PUZZLE));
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
