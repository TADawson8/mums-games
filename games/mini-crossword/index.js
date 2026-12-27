import { MINI_CROSSWORDS } from './puzzles.js';
import {
  buildCrosswordShareText,
  checkPuzzle,
  clearCell,
  createCrosswordState,
  formatCrosswordTime,
  getDailyCrossword,
  isCrosswordFull,
  parseCrossword,
  revealCell,
  setCellLetter,
} from './engine.js';
import {
  getSolvedCwIds,
  loadCwProgress,
  loadCwSettings,
  loadCwStats,
  resetCwStats,
  saveCwProgress,
  saveCwSettings,
  saveCwStats,
} from './storage.js';
import { copyShareText } from '../../shared/js/share.js';
import {
  playErrorShake,
  playKeyTap,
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

const KB_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['CLUES', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
];

export function mount(container, { onNavigateHome }) {
  let settings = loadCwSettings();
  let stats = loadCwStats();
  setSoundEnabled(settings.soundEnabled);

  const dailyPuzzle = getDailyCrossword().puzzle;
  let puzzle = dailyPuzzle;
  let parsed = parseCrossword(puzzle);
  let state = null;
  let counted = false;
  let activeDir = 'across';
  let cursor = { r: 0, c: 0 };
  let modalOpen = false;
  let activeModalEl = null;
  let toastEl = null;
  let toastTimer = null;

  function openPuzzle(puzzleId) {
    puzzle = MINI_CROSSWORDS.find((p) => p.id === puzzleId) || dailyPuzzle;
    parsed = parseCrossword(puzzle);
    const saved = loadCwProgress(puzzle.id);
    if (saved) {
      state = saved.state;
      counted = saved.counted;
    } else {
      state = createCrosswordState(puzzle);
      counted = false;
      saveCwProgress(state, { counted });
    }
    activeDir = 'across';
    cursor = { r: parsed.acrossClues[0].r, c: parsed.acrossClues[0].c };
    render();
  }

  function persist() {
    saveCwProgress(state, { counted });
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

  function allCluesOrdered() {
    return [...parsed.acrossClues, ...parsed.downClues];
  }

  function getActiveClue() {
    const key = `${cursor.r},${cursor.c}`;
    if (activeDir === 'across' && parsed.cellToAcross[key]) return parsed.cellToAcross[key];
    if (activeDir === 'down' && parsed.cellToDown[key]) return parsed.cellToDown[key];
    return parsed.cellToAcross[key] || parsed.cellToDown[key] || parsed.acrossClues[0];
  }

  function stepClue(delta) {
    const list = allCluesOrdered();
    const active = getActiveClue();
    const idx = list.findIndex((c) => c.dir === active.dir && c.num === active.num);
    const next = list[(idx + delta + list.length) % list.length];
    activeDir = next.dir;
    const firstEmpty = next.cells.find((pt) => !state.entries[pt.r][pt.c]);
    cursor = firstEmpty ? { ...firstEmpty } : { r: next.r, c: next.c };
    render();
  }

  function moveCursorInWord(step = 1) {
    const clue = getActiveClue();
    const idx = clue.cells.findIndex((pt) => pt.r === cursor.r && pt.c === cursor.c);
    if (idx === -1) return;
    const nextIdx = idx + step;
    if (nextIdx >= 0 && nextIdx < clue.cells.length) {
      cursor = { ...clue.cells[nextIdx] };
    }
  }

  function markWonIfNeeded() {
    if (state.status === 'won' && !counted) {
      counted = true;
      stats.solvedCount = Math.max(stats.solvedCount + 1, getSolvedCwIds().length);
      if (stats.bestSeconds === null || state.elapsedSeconds < stats.bestSeconds) {
        stats.bestSeconds = state.elapsedSeconds;
      }
      saveCwStats(stats);
      playPuzzleWin();
      showToast('Mini complete! Marvellous!');
    }
  }

  function handleLetter(letter) {
    if (state.status !== 'playing') return;
    if (setCellLetter(state, puzzle, cursor.r, cursor.c, letter)) {
      playKeyTap();
      if (state.status === 'won') markWonIfNeeded();
      else {
        if (isCrosswordFull(state, puzzle)) {
          playErrorShake();
          showToast("Almost there — a letter or two isn't quite right. Tap Check to spot it!", 3200);
        }
        moveCursorInWord(1);
      }
      persist();
      render();
    }
  }

  function handleBackspace() {
    if (state.status !== 'playing') return;
    if (state.entries[cursor.r][cursor.c]) {
      clearCell(state, puzzle, cursor.r, cursor.c);
    } else {
      moveCursorInWord(-1);
      clearCell(state, puzzle, cursor.r, cursor.c);
    }
    playKeyTap();
    persist();
    render();
  }

  function findNextUnsolvedId() {
    const solved = new Set(getSolvedCwIds());
    const idx = MINI_CROSSWORDS.findIndex((p) => p.id === puzzle.id);
    for (let off = 1; off <= MINI_CROSSWORDS.length; off += 1) {
      const cand = MINI_CROSSWORDS[(idx + off) % MINI_CROSSWORDS.length];
      if (!solved.has(cand.id)) return cand.id;
    }
    return MINI_CROSSWORDS[(idx + 1) % MINI_CROSSWORDS.length].id;
  }

  function render() {
    const activeClue = getActiveClue();
    const wordKeys = new Set(activeClue.cells.map((pt) => `${pt.r},${pt.c}`));
    const wrongSet = new Set(state.wrongCells);
    const revealedSet = new Set(state.revealedCells);
    const isWon = state.status === 'won';

    const gridHtml = [];
    for (let r = 0; r < parsed.h; r += 1) {
      for (let c = 0; c < parsed.w; c += 1) {
        if (puzzle.grid[r][c] === '#') {
          gridHtml.push(`<div class="cw-cell is-block"></div>`);
          continue;
        }
        const key = `${r},${c}`;
        const num = parsed.numbers[r][c];
        const isActive = !isWon && cursor.r === r && cursor.c === c;
        const isWord = !isWon && wordKeys.has(key);
        const cls = [
          'cw-cell',
          isWord ? 'is-word' : '',
          isActive ? 'is-active' : '',
          wrongSet.has(key) ? 'is-wrong' : '',
          revealedSet.has(key) ? 'is-revealed' : '',
        ].filter(Boolean).join(' ');
        gridHtml.push(`
          <button type="button" class="${cls}" data-r="${r}" data-c="${c}" aria-label="Row ${r + 1} Col ${c + 1}">
            ${num ? `<span class="cw-num">${num}</span>` : ''}
            <span>${state.entries[r][c]}</span>
          </button>
        `);
      }
    }

    const clueBtnHtml = (c, clsName) => {
      const active = c.dir === activeClue.dir && c.num === activeClue.num;
      return `<button type="button" class="${clsName}${active ? ' is-active' : ''}" data-jump-dir="${c.dir}" data-jump-num="${c.num}"><strong>${c.num}${c.dir === 'across' ? 'A' : 'D'}.</strong> ${c.clue}</button>`;
    };

    container.innerHTML = `
      <div class="cw-shell${settings.largeText ? ' large-text' : ''}">
        <header class="cw-topbar">
          <button type="button" class="home-btn" data-action="home" aria-label="Back to Mum's Games">
            ${ICONS.back}
            <span>Hub</span>
          </button>

          <button type="button" class="conn-wall-btn" data-action="archive">
            Mini #${puzzle.id} ▾
          </button>

          <div class="topbar-right">
            <button type="button" class="icon-btn" data-action="stats" aria-label="Statistics">${ICONS.stats}</button>
            <button type="button" class="icon-btn" data-action="settings" aria-label="Settings">${ICONS.settings}</button>
          </div>
        </header>

        <main class="cw-main">
          <div class="cw-top-meta">
            <span data-cw-time>${settings.showTimer ? formatCrosswordTime(state.elapsedSeconds) : `Mini #${puzzle.id}`}</span>
            <div class="cw-mini-actions">
              <button type="button" class="m-mini-btn" data-action="check"${isWon ? ' disabled' : ''}>Check</button>
              <button type="button" class="m-mini-btn" data-action="reveal"${isWon ? ' disabled' : ''}>Reveal</button>
            </div>
          </div>

          <div class="cw-board-wrap">
            <div class="cw-grid" role="grid" aria-label="5x5 Mini Crossword">${gridHtml.join('')}</div>
          </div>

          <aside class="cw-clues-panel" aria-label="Clues">
            <div>
              <h3>Across</h3>
              ${parsed.acrossClues.map((c) => clueBtnHtml(c, 'cw-desktop-clue')).join('')}
            </div>
            <div>
              <h3>Down</h3>
              ${parsed.downClues.map((c) => clueBtnHtml(c, 'cw-desktop-clue')).join('')}
            </div>
          </aside>

          <div class="cw-bottom">
            ${isWon ? `
              <section class="cw-won-card">
                <h2>Solved in ${formatCrosswordTime(state.elapsedSeconds)}! 🎉</h2>
                <div style="display:flex;gap:8px;">
                  <button type="button" class="btn btn-primary" style="flex:1;" data-action="share">Share</button>
                  <button type="button" class="btn btn-secondary" style="flex:1;background:#fff;color:#143626;border:1px solid #2b8a5b;" data-action="next">Next Mini</button>
                </div>
              </section>
            ` : `
              <div class="cw-clue-bar">
                <button type="button" class="cw-nav-btn" data-action="prev-clue" aria-label="Previous clue">‹</button>
                <button type="button" class="cw-active-clue" data-action="flip-dir">
                  <strong>${activeClue.num}${activeClue.dir === 'across' ? 'A' : 'D'}:</strong> ${activeClue.clue}
                </button>
                <button type="button" class="cw-nav-btn" data-action="next-clue" aria-label="Next clue">›</button>
              </div>
              <div class="wordle-keyboard" aria-label="Keyboard">
                ${KB_ROWS.map((row) => `
                  <div class="w-kb-row">
                    ${row.map((key) => {
                      const wide = key === 'CLUES' || key === 'BACK';
                      const label = key === 'BACK' ? '⌫' : key;
                      return `<button type="button" class="w-key${wide ? ' w-key-wide' : ''}" data-key="${key}">${label}</button>`;
                    }).join('')}
                  </div>
                `).join('')}
              </div>
            `}
          </div>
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

    container.querySelectorAll('.cw-cell[data-r]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const r = Number(btn.dataset.r);
        const c = Number(btn.dataset.c);
        if (cursor.r === r && cursor.c === c) {
          activeDir = activeDir === 'across' ? 'down' : 'across';
        } else {
          cursor = { r, c };
        }
        playTileSelect(true);
        render();
      });
    });

    container.querySelectorAll('[data-jump-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.getAttribute('data-jump-dir');
        const num = Number(btn.getAttribute('data-jump-num'));
        const clue = allCluesOrdered().find((x) => x.dir === dir && x.num === num);
        if (clue) {
          activeDir = dir;
          cursor = { r: clue.r, c: clue.c };
          render();
        }
      });
    });

    container.querySelector('[data-action="prev-clue"]')?.addEventListener('click', () => stepClue(-1));
    container.querySelector('[data-action="next-clue"]')?.addEventListener('click', () => stepClue(1));
    container.querySelector('[data-action="flip-dir"]')?.addEventListener('click', () => {
      activeDir = activeDir === 'across' ? 'down' : 'across';
      render();
    });

    container.querySelector('[data-action="check"]')?.addEventListener('click', () => {
      unlockAudio();
      const res = checkPuzzle(state, puzzle);
      if (res.checked === 0) {
        showToast('Type a few letters first!');
      } else if (res.wrong > 0) {
        playErrorShake();
        showToast(`${res.wrong} letter${res.wrong > 1 ? 's' : ''} marked in red`);
      } else if (res.empty > 0) {
        playTileSelect(true);
        showToast('Everything filled in so far looks right!');
      } else {
        playTileSelect(true);
        showToast('Everything looks right!');
      }
      persist();
      render();
    });

    container.querySelector('[data-action="reveal"]')?.addEventListener('click', () => {
      unlockAudio();
      revealCell(state, puzzle, cursor.r, cursor.c);
      playTileSelect(true);
      if (state.status === 'won') markWonIfNeeded();
      persist();
      render();
    });

    container.querySelector('[data-action="share"]')?.addEventListener('click', async () => {
      const ok = await copyShareText(buildCrosswordShareText(state, puzzle));
      showToast(ok ? 'Copied! Ready to paste in WhatsApp or Messages' : 'Could not copy');
    });
    container.querySelector('[data-action="next"]')?.addEventListener('click', () => {
      openPuzzle(findNextUnsolvedId());
    });

    container.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        unlockAudio();
        const k = btn.getAttribute('data-key');
        if (k === 'BACK') handleBackspace();
        else if (k === 'CLUES') openCluesModal();
        else handleLetter(k);
      });
    });
  }

  function openCluesModal() {
    const active = getActiveClue();
    const listHtml = allCluesOrdered().map((c) => {
      const isAct = c.dir === active.dir && c.num === active.num;
      return `<button type="button" class="cw-clue-item${isAct ? ' is-active' : ''}" data-mc-dir="${c.dir}" data-mc-num="${c.num}"><strong>${c.num}${c.dir === 'across' ? 'A' : 'D'}.</strong> ${c.clue}</button>`;
    }).join('');
    openModal({
      title: `Mini #${puzzle.id} Clues`,
      bodyHtml: `<div class="cw-clues-modal-list">${listHtml}</div>`,
      actionsHtml: `<button type="button" class="btn btn-primary" data-mc-close>Close</button>`,
      onBind(el) {
        el.querySelector('[data-mc-close]').addEventListener('click', closeModal);
        el.querySelectorAll('[data-mc-dir]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const dir = btn.getAttribute('data-mc-dir');
            const num = Number(btn.getAttribute('data-mc-num'));
            const clue = allCluesOrdered().find((x) => x.dir === dir && x.num === num);
            closeModal();
            if (clue) {
              activeDir = dir;
              cursor = { r: clue.r, c: clue.c };
              render();
            }
          });
        });
      },
    });
  }

  function openArchiveModal() {
    const solvedSet = new Set(getSolvedCwIds());
    const tiles = MINI_CROSSWORDS.map((p) => {
      const won = solvedSet.has(p.id);
      return `<button type="button" class="archive-tile${p.id === puzzle.id ? ' is-current' : ''}${won ? ' is-won' : ''}" data-cw-pick="${p.id}"><span>#${p.id}</span>${won ? '<span class="archive-mark">✓</span>' : ''}</button>`;
    }).join('');
    openModal({
      title: 'Mini Crossword Archive',
      bodyHtml: `
        <div class="archive-quick">
          <button type="button" class="btn btn-primary" data-cw-today>Today's Mini (#${dailyPuzzle.id})</button>
          <button type="button" class="btn btn-secondary" data-cw-next>Next Unplayed</button>
        </div>
        <div class="archive-grid">${tiles}</div>
      `,
      actionsHtml: `<button type="button" class="btn btn-ghost" data-cwa-close>Close</button>`,
      onBind(el) {
        el.querySelector('[data-cwa-close]').addEventListener('click', closeModal);
        el.querySelector('[data-cw-today]').addEventListener('click', () => {
          closeModal();
          openPuzzle(dailyPuzzle.id);
        });
        el.querySelector('[data-cw-next]').addEventListener('click', () => {
          closeModal();
          openPuzzle(findNextUnsolvedId());
        });
        el.querySelectorAll('[data-cw-pick]').forEach((btn) => {
          btn.addEventListener('click', () => {
            closeModal();
            openPuzzle(Number(btn.getAttribute('data-cw-pick')));
          });
        });
      },
    });
  }

  function openSettingsModal() {
    openModal({
      title: 'Mini Crossword Settings',
      bodyHtml: `
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Show Timer</span>
            <span class="toggle-desc">Track how quickly you solve each mini</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="showTimer" ${settings.showTimer ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Large Text</span>
            <span class="toggle-desc">Bigger letters inside grid squares</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="largeText" ${settings.largeText ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
        <label class="toggle-row">
          <span class="toggle-text">
            <span class="toggle-label">Sound Effects</span>
            <span class="toggle-desc">Soft key taps and solved chimes</span>
          </span>
          <span class="toggle-switch">
            <input type="checkbox" data-opt="soundEnabled" ${settings.soundEnabled ? 'checked' : ''}>
            <span class="toggle-track"></span>
          </span>
        </label>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary" data-cws-done>Done</button>`,
      onBind(el) {
        el.querySelectorAll('[data-opt]').forEach((input) => {
          input.addEventListener('change', () => {
            const key = input.getAttribute('data-opt');
            settings = { ...settings, [key]: input.checked };
            saveCwSettings(settings);
            if (key === 'soundEnabled') {
              setSoundEnabled(settings.soundEnabled);
              if (settings.soundEnabled) {
                unlockAudio();
                playKeyTap();
              }
            }
            render();
          });
        });
        el.querySelector('[data-cws-done]').addEventListener('click', closeModal);
      },
    });
  }

  function openStatsModal() {
    const solved = getSolvedCwIds().length;
    openModal({
      title: 'Mini Crossword Stats',
      bodyHtml: `
        <div class="stats-grid">
          <div class="stat-tile"><div class="stat-tile-value">${solved}</div><div class="stat-tile-label">Minis Solved</div></div>
          <div class="stat-tile"><div class="stat-tile-value">${stats.bestSeconds !== null ? formatCrosswordTime(stats.bestSeconds) : '—'}</div><div class="stat-tile-label">Best Time</div></div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-ghost" data-cwst-reset>Reset</button>
        <button type="button" class="btn btn-primary" data-cwst-close>Done</button>
      `,
      onBind(el) {
        el.querySelector('[data-cwst-close]').addEventListener('click', closeModal);
        el.querySelector('[data-cwst-reset]').addEventListener('click', () => {
          stats = resetCwStats();
          openStatsModal();
        });
      },
    });
  }

  function onKeyDown(e) {
    if (e.key === 'Escape' && modalOpen) {
      closeModal();
      return;
    }
    if (modalOpen || state.status !== 'playing' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[a-zA-Z]$/.test(e.key)) {
      e.preventDefault();
      unlockAudio();
      handleLetter(e.key);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      handleBackspace();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      stepClue(e.shiftKey ? -1 : 1);
    } else if (e.key === ' ') {
      e.preventDefault();
      activeDir = activeDir === 'across' ? 'down' : 'across';
      render();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      cursor = { r: cursor.r, c: (cursor.c + 1) % 5 };
      render();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cursor = { r: cursor.r, c: (cursor.c + 4) % 5 };
      render();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      cursor = { r: (cursor.r + 1) % 5, c: cursor.c };
      render();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      cursor = { r: (cursor.r + 4) % 5, c: cursor.c };
      render();
    }
  }

  const timerId = window.setInterval(() => {
    if (document.hidden || modalOpen || !state || state.status !== 'playing') return;
    state.elapsedSeconds += 1;
    if (settings.showTimer) {
      const el = container.querySelector('[data-cw-time]');
      if (el) el.textContent = formatCrosswordTime(state.elapsedSeconds);
    }
  }, 1000);

  openPuzzle(dailyPuzzle.id);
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
