import { getDayIndex, getLocalDateKey } from '../../shared/js/daily.js';
import { NONOGRAM_PUZZLES } from './puzzles.js';

export const NONOGRAM_EPOCH = '2026-12-27';

export function computeLineClues(bits) {
  const runs = [];
  let count = 0;
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i]) {
      count += 1;
    } else if (count > 0) {
      runs.push(count);
      count = 0;
    }
  }
  if (count > 0) runs.push(count);
  return runs.length > 0 ? runs : [0];
}

export function computePuzzleClues(puzzle) {
  const n = puzzle.size;
  const rowClues = puzzle.rows.map((row) =>
    computeLineClues(row.split('').map((ch) => ch === '#'))
  );
  const colClues = [];
  for (let c = 0; c < n; c += 1) {
    const col = [];
    for (let r = 0; r < n; r += 1) {
      col.push(puzzle.rows[r][c] === '#');
    }
    colClues.push(computeLineClues(col));
  }
  return { rowClues, colClues };
}

export function isLineSatisfied(userLine, targetClues) {
  const clues = computeLineClues(userLine.map((v) => v === 1));
  if (clues.length !== targetClues.length) return false;
  return clues.every((val, i) => val === targetClues[i]);
}

export function getDailyNonogram(date = new Date()) {
  const dayIndex = getDayIndex(NONOGRAM_EPOCH, date);
  const dateKey = getLocalDateKey(date);
  // Start after tutorial puzzle #1
  const playable = NONOGRAM_PUZZLES.filter((p) => !p.isTutorial);
  const puzzle = playable[dayIndex % playable.length];
  return {
    dayNumber: dayIndex + 1,
    dateKey,
    puzzle,
  };
}

export function createNonogramState(puzzle) {
  const n = puzzle.size;
  return {
    puzzleId: puzzle.id,
    size: n,
    grid: Array.from({ length: n }, () => Array(n).fill(0)), // 0 blank, 1 fill, -1 cross
    history: [],
    hintsUsed: 0,
    status: 'playing', // 'playing' | 'won'
  };
}

function cloneGrid(grid) {
  return grid.map((row) => row.slice());
}

export function pushUndoSnapshot(state) {
  state.history.push(cloneGrid(state.grid));
  if (state.history.length > 60) state.history.shift();
}

export function checkNonogramSolved(state, puzzle) {
  const { rowClues, colClues } = computePuzzleClues(puzzle);
  const n = puzzle.size;

  for (let r = 0; r < n; r += 1) {
    if (!isLineSatisfied(state.grid[r], rowClues[r])) return false;
  }
  for (let c = 0; c < n; c += 1) {
    const col = [];
    for (let r = 0; r < n; r += 1) col.push(state.grid[r][c]);
    if (!isLineSatisfied(col, colClues[c])) return false;
  }
  return true;
}

export function autoCrossSatisfiedLines(state, puzzle, r, c) {
  const { rowClues, colClues } = computePuzzleClues(puzzle);
  const n = puzzle.size;

  if (isLineSatisfied(state.grid[r], rowClues[r])) {
    for (let k = 0; k < n; k += 1) {
      if (state.grid[r][k] === 0) state.grid[r][k] = -1;
    }
  }

  const col = [];
  for (let i = 0; i < n; i += 1) col.push(state.grid[i][c]);
  if (isLineSatisfied(col, colClues[c])) {
    for (let i = 0; i < n; i += 1) {
      if (state.grid[i][c] === 0) state.grid[i][c] = -1;
    }
  }
}

export function paintCell(state, puzzle, r, c, value, { autoCrossLines = true, recordUndo = true } = {}) {
  if (!state || state.status !== 'playing') return false;
  if (state.grid[r]?.[c] === undefined) return false;
  if (state.grid[r][c] === value) return false;

  if (recordUndo) pushUndoSnapshot(state);
  state.grid[r][c] = value;

  if (value === 1 && autoCrossLines) {
    autoCrossSatisfiedLines(state, puzzle, r, c);
  }

  if (checkNonogramSolved(state, puzzle)) {
    state.status = 'won';
    // Fill remaining blanks with cross cleanly
    for (let rr = 0; rr < puzzle.size; rr += 1) {
      for (let cc = 0; cc < puzzle.size; cc += 1) {
        if (state.grid[rr][cc] === 0) state.grid[rr][cc] = -1;
      }
    }
  }
  return true;
}

export function undoNonogram(state) {
  if (!state || state.history.length === 0) return false;
  state.grid = state.history.pop();
  state.status = 'playing';
  return true;
}

export function clearNonogram(state) {
  if (!state) return;
  pushUndoSnapshot(state);
  const n = state.size;
  state.grid = Array.from({ length: n }, () => Array(n).fill(0));
  state.status = 'playing';
}

export function getNonogramHint(state, puzzle, { autoCrossLines = true } = {}) {
  if (!state || state.status !== 'playing') return null;
  const n = puzzle.size;

  // 1. Flag any wrongly filled cell first
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      const shouldFill = puzzle.rows[r][c] === '#';
      if (state.grid[r][c] === 1 && !shouldFill) {
        return { type: 'mistake', r, c, message: 'One filled square looks misplaced — highlighted in red!' };
      }
    }
  }

  // 2. Otherwise reveal one missing filled cell
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      const shouldFill = puzzle.rows[r][c] === '#';
      if (shouldFill && state.grid[r][c] !== 1) {
        paintCell(state, puzzle, r, c, 1, { autoCrossLines, recordUndo: true });
        state.hintsUsed += 1;
        return {
          type: 'reveal',
          r,
          c,
          won: state.status === 'won',
          message: state.status === 'won' ? `You revealed: ${puzzle.title}!` : 'Hint: filled in one square for you!',
        };
      }
    }
  }

  return null;
}

export const NONOGRAM_TUTORIAL_STEPS = [
  {
    check: (s) => s.grid[1].every((v) => v === 1),
    text: 'Just like a knitting chart! Row 2 says <strong>5</strong> — drag across or tap all 5 squares in row 2 to fill them.',
  },
  {
    check: (s) => s.grid[2].every((v) => v === 1),
    text: 'Lovely! Row 3 also says <strong>5</strong> — fill all 5 squares in row 3.',
  },
  {
    check: (s) => s.grid[3][1] === 1 && s.grid[3][2] === 1 && s.grid[3][3] === 1,
    text: 'Columns 2, 3 &amp; 4 need at least 3 in a row — fill the middle <strong>3</strong> squares in row 4!',
  },
  {
    check: (s) => s.status === 'won',
    text: 'Finish the heart! Fill the two top peaks in row 1 (<strong>1 1</strong>) and the bottom point in row 5 (<strong>1</strong>).',
  },
];

export function getNonogramTutorialStep(state) {
  for (let i = 0; i < NONOGRAM_TUTORIAL_STEPS.length; i += 1) {
    if (!NONOGRAM_TUTORIAL_STEPS[i].check(state)) return i;
  }
  return NONOGRAM_TUTORIAL_STEPS.length - 1;
}

export function buildNonogramShareText(state, puzzle) {
  const header = `Mum's Picture Cross: ${puzzle.title} (${puzzle.size}×${puzzle.size})`;
  const rows = puzzle.rows.map((r) =>
    r.split('').map((ch) => (ch === '#' ? '🟩' : '⬜')).join('')
  );
  return [header, ...rows].join('\n');
}

export function serializeNonogramState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeNonogramState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.puzzleId !== 'number' || !Array.isArray(raw.grid)) return null;
  if (!['playing', 'won'].includes(raw.status)) return null;
  return JSON.parse(JSON.stringify(raw));
}
