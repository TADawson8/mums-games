import { getDayIndex, getLocalDateKey } from '../../shared/js/daily.js';
import { MINI_CROSSWORDS } from './puzzles.js';

export const CROSSWORD_EPOCH = '2026-12-27';

export function parseCrossword(puzzle) {
  const rows = puzzle.grid;
  const h = rows.length;
  const w = rows[0].length;
  const numbers = Array.from({ length: h }, () => Array(w).fill(0));
  const acrossClues = [];
  const downClues = [];
  const cellToAcross = {};
  const cellToDown = {};

  let nextNum = 1;
  for (let r = 0; r < h; r += 1) {
    for (let c = 0; c < w; c += 1) {
      if (rows[r][c] === '#') continue;
      const startsAcross = (c === 0 || rows[r][c - 1] === '#') && c + 1 < w && rows[r][c + 1] !== '#';
      const startsDown = (r === 0 || rows[r - 1][c] === '#') && r + 1 < h && rows[r + 1][c] !== '#';

      if (startsAcross || startsDown) {
        numbers[r][c] = nextNum;
        if (startsAcross) {
          const cells = [];
          let answer = '';
          let cc = c;
          while (cc < w && rows[r][cc] !== '#') {
            cells.push({ r, c: cc });
            answer += rows[r][cc];
            cc += 1;
          }
          const clueObj = {
            num: nextNum,
            dir: 'across',
            r,
            c,
            length: cells.length,
            answer,
            clue: puzzle.across[nextNum] || '',
            cells,
          };
          acrossClues.push(clueObj);
          cells.forEach((pt) => {
            cellToAcross[`${pt.r},${pt.c}`] = clueObj;
          });
        }
        if (startsDown) {
          const cells = [];
          let answer = '';
          let rr = r;
          while (rr < h && rows[rr][c] !== '#') {
            cells.push({ r: rr, c });
            answer += rows[rr][c];
            rr += 1;
          }
          const clueObj = {
            num: nextNum,
            dir: 'down',
            r,
            c,
            length: cells.length,
            answer,
            clue: puzzle.down[nextNum] || '',
            cells,
          };
          downClues.push(clueObj);
          cells.forEach((pt) => {
            cellToDown[`${pt.r},${pt.c}`] = clueObj;
          });
        }
        nextNum += 1;
      }
    }
  }

  return { h, w, numbers, acrossClues, downClues, cellToAcross, cellToDown };
}

export function getDailyCrossword(date = new Date()) {
  const dayIndex = getDayIndex(CROSSWORD_EPOCH, date);
  const dateKey = getLocalDateKey(date);
  const puzzle = MINI_CROSSWORDS[dayIndex % MINI_CROSSWORDS.length];
  return {
    dayNumber: dayIndex + 1,
    dateKey,
    puzzle,
  };
}

export function createCrosswordState(puzzle) {
  const h = puzzle.grid.length;
  const w = puzzle.grid[0].length;
  return {
    puzzleId: puzzle.id,
    entries: Array.from({ length: h }, () => Array(w).fill('')),
    wrongCells: [],
    revealedCells: [],
    elapsedSeconds: 0,
    status: 'playing', // 'playing' | 'won'
  };
}

function cellKey(r, c) {
  return `${r},${c}`;
}

export function isCrosswordFull(state, puzzle) {
  for (let r = 0; r < puzzle.grid.length; r += 1) {
    for (let c = 0; c < puzzle.grid[0].length; c += 1) {
      if (puzzle.grid[r][c] === '#') continue;
      if (!state.entries[r][c]) return false;
    }
  }
  return true;
}

export function isCrosswordSolved(state, puzzle) {
  for (let r = 0; r < puzzle.grid.length; r += 1) {
    for (let c = 0; c < puzzle.grid[0].length; c += 1) {
      if (puzzle.grid[r][c] === '#') continue;
      if (state.entries[r][c] !== puzzle.grid[r][c]) return false;
    }
  }
  return true;
}

export function setCellLetter(state, puzzle, r, c, rawLetter) {
  if (!state || state.status !== 'playing') return false;
  if (puzzle.grid[r]?.[c] === '#' || puzzle.grid[r]?.[c] === undefined) return false;
  const letter = String(rawLetter || '').toUpperCase();
  if (!/^[A-Z]$/.test(letter)) return false;

  state.entries[r][c] = letter;
  const key = cellKey(r, c);
  state.wrongCells = state.wrongCells.filter((k) => k !== key);

  if (isCrosswordSolved(state, puzzle)) {
    state.status = 'won';
    state.wrongCells = [];
  }
  return true;
}

export function clearCell(state, puzzle, r, c) {
  if (!state || state.status !== 'playing') return false;
  if (puzzle.grid[r]?.[c] === '#' || puzzle.grid[r]?.[c] === undefined) return false;
  state.entries[r][c] = '';
  const key = cellKey(r, c);
  state.wrongCells = state.wrongCells.filter((k) => k !== key);
  return true;
}

export function checkWord(state, puzzle, clue) {
  if (!state || !clue) return { checked: 0, wrong: 0 };
  let checked = 0;
  let wrong = 0;
  const wrongSet = new Set(state.wrongCells);

  for (const pt of clue.cells) {
    const val = state.entries[pt.r][pt.c];
    const key = cellKey(pt.r, pt.c);
    if (!val) {
      wrongSet.delete(key);
      continue;
    }
    checked += 1;
    if (val !== puzzle.grid[pt.r][pt.c]) {
      wrongSet.add(key);
      wrong += 1;
    } else {
      wrongSet.delete(key);
    }
  }

  state.wrongCells = Array.from(wrongSet);
  return { checked, wrong };
}

export function checkPuzzle(state, puzzle) {
  if (!state || !puzzle) return { checked: 0, wrong: 0, empty: 0 };
  let checked = 0;
  let wrong = 0;
  let empty = 0;
  const wrongCells = [];

  for (let r = 0; r < puzzle.grid.length; r += 1) {
    for (let c = 0; c < puzzle.grid[0].length; c += 1) {
      if (puzzle.grid[r][c] === '#') continue;
      const val = state.entries[r][c];
      if (!val) {
        empty += 1;
        continue;
      }
      checked += 1;
      if (val !== puzzle.grid[r][c]) {
        wrongCells.push(cellKey(r, c));
        wrong += 1;
      }
    }
  }

  state.wrongCells = wrongCells;
  return { checked, wrong, empty };
}

export function revealCell(state, puzzle, r, c) {
  if (!state || state.status !== 'playing') return false;
  if (puzzle.grid[r]?.[c] === '#' || puzzle.grid[r]?.[c] === undefined) return false;
  state.entries[r][c] = puzzle.grid[r][c];
  const key = cellKey(r, c);
  state.wrongCells = state.wrongCells.filter((k) => k !== key);
  if (!state.revealedCells.includes(key)) {
    state.revealedCells.push(key);
  }
  if (isCrosswordSolved(state, puzzle)) {
    state.status = 'won';
    state.wrongCells = [];
  }
  return true;
}

export function formatCrosswordTime(secs) {
  const s = Math.max(0, Math.floor(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function buildCrosswordShareText(state, puzzle) {
  return `Mum's Mini Crossword #${puzzle.id}\n✅ Solved in ${formatCrosswordTime(state.elapsedSeconds)}!`;
}

export function serializeCrosswordState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeCrosswordState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.puzzleId !== 'number' || !Array.isArray(raw.entries)) return null;
  if (!['playing', 'won'].includes(raw.status)) return null;
  return JSON.parse(JSON.stringify(raw));
}
