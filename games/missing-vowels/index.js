import { CATEGORIES } from './categories.js';
import {
  advanceClue,
  buildMissingVowelsShareText,
  createMatchState,
  getDailyMatch,
  getHintDisplay,
  revealCurrentClue,
  submitMissingVowelsGuess,
} from './engine.js';
import {
  loadCompletedCats,
  loadDailyMvState,
  loadMvSettings,
  loadMvStats,
  markCategoryCompleted,
  resetMvStats,
  saveDailyMvState,
  saveMvSettings,
  saveMvStats,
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

function formatTime(secs) {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function mount(container, { onNavigateHome }) {
  let settings = loadMvSettings();
  let stats = loadMvStats();
  setSoundEnabled(settings.soundEnabled);

  let state = null;
  let counted = false;
  let modalOpen = false;
  let activeModalEl = null;
  let toastEl = null;
  let toastTimer = null;
  let awaitingNext = false;
  let lastAnswerState = null; // { kind: 'solved' | 'revealed', answer }

  function loadDaily() {
    const today = getDailyMatch();
    const saved = loadDailyMvState(today.dateKey);
    if (saved) {
      state = saved.state;
      counted = saved.counted;
    } else {
      state = createMatchState({
        mode: 'daily',
        matchNumber: today.matchNumber,
        dateKey: today.dateKey,
        categories: today.categories,
      });
      counted = false;
      saveDailyMvState(state, { counted });
    }
    awaitingNext = false;
    lastAnswerState = null;
    render();
  }

  function loadCategoryPack(cat) {
    state = createMatchState({
      mode: 'pack',
      matchNumber: cat.id,
      categories: [cat],
    });
    counted = false;
    awaitingNext = false;
    lastAnswerState = null;
    render();
  }

  function persist() {
    if (state?.mode === 'daily') saveDailyMvState(state, { counted });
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

  function finishMatch() {
    const solved = state.results.filter((r) => r === 'solved').length;
    if (state.mode === 'daily' && !counted) {
      counted = true;
      stats.matchesPlayed += 1;
      stats.cluesSolved += solved;
      stats.bestScore = Math.max(stats.bestScore, solved);
      saveMvStats(stats);
    }
    if (state.mode === 'pack') {
      markCategoryCompleted(state.categoryIds[0]);
    }
    persist();
    playPuzzleWin();
  }

  function render() {
    const isWon = state.status === 'won';
    const current = !isWon ? state.rounds[state.index] : null;
    const solvedCount = state.results.filter((r) => r === 'solved').length;

    const dotsHtml = state.rounds.map((_, i) => {
      const r = state.results[i];
      const cls = [
        'mv-dot',
        i === state.index && !isWon ? 'is-current' : '',
        r === 'solved' ? 'is-solved' : '',
        r === 'revealed' ? 'is-revealed' : '',
      ].filter(Boolean).join(' ');
      return `<span class="${cls}"></span>`;
    }).join('');

    container.innerHTML = `
      <div class="mv-shell${settings.largeText ? ' large-text' : ''}">
        <header class="mv-topbar">
          <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
            ${ICONS.back}
            <span>Hub</span>
          </button>

          <button type="button" class="conn-wall-btn" data-action="archive">
            ${state.mode === 'daily' ? `Daily #${state.matchNumber}` : 'Category Pack'} ▾
          </button>

          <div class="topbar-right">
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics">${ICONS.stats}</button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
          </div>
        </header>

        <main class="mv-main">
          <div class="mv-meta">
            <span>Score: ${solvedCount}/${state.rounds.length}</span>
            <span>${settings.showTimer ? formatTime(state.elapsedSeconds) : `Clue ${Math.min(state.index + 1, state.rounds.length)} of ${state.rounds.length}`}</span>
          </div>

          <div class="mv-dots">${dotsHtml}</div>

          ${isWon ? `
            <section class="mv-card mv-summary-card">
              <h2 style="margin:0;color:#143626;">Round Complete!</h2>
              <div class="mv-summary-score">${solvedCount} / ${state.rounds.length}</div>
              <p style="margin:0;color:#5d626a;">${solvedCount === state.rounds.length ? 'Victoria Coren Mitchell would be impressed!' : 'Great fun — try another category pack anytime.'}</p>
              <div style="display:flex;gap:10px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary" style="flex:1;" data-action="share">Share Result</button>
                <button type="button" class="btn btn-secondary" style="flex:1;background:#e5e1d6;color:#1c1e22;border:1px solid #cbc5b7;" data-action="archive">More Categories</button>
              </div>
            </section>
          ` : `
            <section class="mv-card">
              <div class="mv-category">${current.categoryTitle}</div>
              <div class="mv-clue-area">
                <div class="mv-prompt" aria-label="Missing vowels clue">${current.prompt}</div>
                ${state.hintLevel > 0 && !awaitingNext ? `<div class="mv-hint-box">${getHintDisplay(current.answer, state.hintLevel)}</div>` : ''}
                ${lastAnswerState ? `<div class="mv-answer-reveal is-${lastAnswerState.kind}">${lastAnswerState.kind === 'solved' ? '✓ ' : ''}${lastAnswerState.answer}</div>` : ''}
              </div>
            </section>

            ${awaitingNext ? `
              <button type="button" class="btn btn-primary" style="width:100%;min-height:50px;font-size:1.02rem;" data-action="next">
                ${state.index + 1 >= state.rounds.length ? 'See Final Score' : 'Next Clue →'}
              </button>
            ` : `
              <form class="mv-form" data-form>
                <input
                  type="text"
                  class="mv-input"
                  data-input
                  placeholder="Type the answer…"
                  autocomplete="off"
                  autocorrect="off"
                  autocapitalize="characters"
                  spellcheck="false"
                >
                <div class="mv-actions">
                  <button type="button" class="mv-btn mv-btn-hint" data-action="hint">Hint</button>
                  <button type="button" class="mv-btn" data-action="reveal">Reveal</button>
                  <button type="submit" class="mv-btn mv-btn-submit">Submit</button>
                </div>
              </form>
            `}
          `}
        </main>
      </div>
    `;

    container.querySelector('[data-action="home"]').addEventListener('click', () => {
      persist();
      onNavigateHome();
    });
    container.querySelectorAll('[data-action="archive"]').forEach((btn) => {
      btn.addEventListener('click', openArchiveModal);
    });
    container.querySelector('[data-action="stats"]').addEventListener('click', openStatsModal);
    container.querySelector('[data-action="settings"]').addEventListener('click', openSettingsModal);
    container.querySelector('[data-action="share"]')?.addEventListener('click', handleShare);

    container.querySelector('[data-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      unlockAudio();
      const inputEl = container.querySelector('[data-input]');
      const res = submitMissingVowelsGuess(state, inputEl.value);
      if (!res.ok) {
        showToast(res.message);
        return;
      }
      if (res.correct) {
        playGroupSolved(2);
        lastAnswerState = { kind: 'solved', answer: res.answer };
        awaitingNext = true;
        persist();
        render();
      } else {
        playErrorShake();
        inputEl.classList.remove('is-shake');
        void inputEl.offsetWidth;
        inputEl.classList.add('is-shake');
        showToast(res.message);
      }
    });

    container.querySelector('[data-action="hint"]')?.addEventListener('click', () => {
      unlockAudio();
      state.hintLevel = state.hintLevel < 1 ? 1 : 2;
      playTileSelect(true);
      persist();
      render();
      container.querySelector('[data-input]')?.focus();
    });

    container.querySelector('[data-action="reveal"]')?.addEventListener('click', () => {
      unlockAudio();
      const answer = revealCurrentClue(state);
      playTileSelect(false);
      lastAnswerState = { kind: 'revealed', answer };
      awaitingNext = true;
      persist();
      render();
    });

    container.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      unlockAudio();
      lastAnswerState = null;
      awaitingNext = false;
      const done = advanceClue(state);
      if (done) finishMatch();
      else playTileSelect(true);
      persist();
      render();
    });

    if (!isWon && !awaitingNext) {
      container.querySelector('[data-input]')?.focus();
    }
  }

  async function handleShare() {
    const ok = await copyShareText(buildMissingVowelsShareText(state));
    showToast(ok ? 'Copied! Ready to paste in WhatsApp or Messages' : 'Could not copy — please try again');
  }

  function openArchiveModal() {
    const doneSet = new Set(loadCompletedCats());
    const catHtml = CATEGORIES.map((c) => `
      <button type="button" class="mv-cat-btn${doneSet.has(c.id) ? ' is-done' : ''}" data-cat="${c.id}">
        ${doneSet.has(c.id) ? '✓ ' : ''}${c.title}
      </button>
    `).join('');

    openModal({
      title: 'Missing Vowels Packs',
      bodyHtml: `
        <div class="archive-quick">
          <button type="button" class="btn btn-primary" data-mv-daily>Today's Daily Match</button>
        </div>
        <div class="mv-cat-list">${catHtml}</div>
      `,
      actionsHtml: `<button type="button" class="btn btn-ghost" data-mv-close>Close</button>`,
      onBind(el) {
        el.querySelector('[data-mv-close]').addEventListener('click', closeModal);
        el.querySelector('[data-mv-daily]').addEventListener('click', () => {
          closeModal();
          loadDaily();
        });
        el.querySelectorAll('[data-cat]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cat = CATEGORIES.find((x) => x.id === Number(btn.getAttribute('data-cat')));
            closeModal();
            if (cat) loadCategoryPack(cat);
          });
        });
      },
    });
  }

  function openSettingsModal() {
    openModal({
      title: 'Missing Vowels Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Show Timer</span>
            <span class="toggle-desc">Untimed by default for relaxed play</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="showTimer" ${settings.showTimer ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Text</span>
            <span class="toggle-desc">Bigger missing-vowel letters</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largeText" ${settings.largeText ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Soft chimes for correct answers</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-mvs-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveMvSettings(settings);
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
        el.querySelector('[data-mvs-done]').addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    openModal({
      title: 'Missing Vowels Stats',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-value">${stats.matchesPlayed}</div><div class="stat-tile-label">Daily Rounds</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.cluesSolved}</div><div class="stat-tile-label">Clues Solved</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.bestScore}</div><div class="stat-tile-label">Best Round</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${loadCompletedCats().length}/${CATEGORIES.length}</div><div class="stat-tile-label">Packs Done</div></div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-mvst-reset>Reset</button>
        <button type="button" class="btn btn-primary" data-mvst-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-mvst-close]').addEventListener('click', closeModal);
        el.querySelector('[data-mvst-reset]').addEventListener('click', () => {
          stats = resetMvStats();
          openStatsModal();
        });
      },
    });
  }

  const timerId = window.setInterval(() => {
    if (document.hidden || modalOpen || !state || state.status !== 'playing') return;
    state.elapsedSeconds += 1;
    if (settings.showTimer) {
      const metaRight = container.querySelector('.mv-meta span:last-child');
      if (metaRight) metaRight.textContent = formatTime(state.elapsedSeconds);
    }
  }, 1000);

  function onKeyDown(e) {
    if (e.key === 'Escape' && modalOpen) closeModal();
  }

  loadDaily();
  window.addEventListener('keydown', onKeyDown);

  return {
    unmount() {
      persist();
      closeModal();
      window.clearInterval(timerId);
      if (toastEl) toastEl.remove();
      if (toastTimer) window.clearTimeout(toastTimer);
      window.removeEventListener('keydown', onKeyDown);
    },
  };
}
