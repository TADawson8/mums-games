import { NONOGRAM_PUZZLES } from '../games/picture-cross/puzzles.js';
import {
  buildNonogramShareText,
  checkNonogramSolved,
  computeLineClues,
  computePuzzleClues,
  createNonogramState,
  deserializeNonogramState,
  getNonogramHint,
  paintCell,
  serializeNonogramState,
  undoNonogram,
} from '../games/picture-cross/engine.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

export const PICTURE_CROSS_TESTS = [
  {
    name: 'PictureCross 1. All 24 puzzles have exact dimensions and non-empty rows/columns',
    fn() {
      assertEqual(NONOGRAM_PUZZLES.length, 24, 'Puzzle count');
      for (const p of NONOGRAM_PUZZLES) {
        assertEqual(p.rows.length, p.size, `Puzzle #${p.id} row count`);
        for (const row of p.rows) {
          assertEqual(row.length, p.size, `Puzzle #${p.id} row width`);
          assert(/^[#.]+$/.test(row), `Puzzle #${p.id} valid chars`);
        }
        const { rowClues, colClues } = computePuzzleClues(p);
        rowClues.forEach((rc, r) => assert(rc[0] > 0, `Puzzle #${p.id} row ${r} non-empty`));
        colClues.forEach((cc, c) => assert(cc[0] > 0, `Puzzle #${p.id} col ${c} non-empty`));
      }
    },
  },
  {
    name: 'PictureCross 2. Clue math, auto-cross, undo, hint, solve & serialization',
    fn() {
      assertEqual(computeLineClues([true, true, false, true]).join(','), '2,1', 'Clue runs');
      const heart = NONOGRAM_PUZZLES[0];
      const s = createNonogramState(heart);
      // Fill row 2 completely (clue is [5]) -> should auto-satisfy!
      for (let c = 0; c < 5; c += 1) paintCell(s, heart, 1, c, 1, { autoCrossLines: true });
      assertEqual(s.grid[1].every((v) => v === 1), true, 'Row 2 filled');
      assertEqual(undoNonogram(s), true, 'Undo works');

      // Wrong fill caught by hint
      paintCell(s, heart, 0, 0, 1, { autoCrossLines: false });
      assertEqual(getNonogramHint(s, heart).type, 'mistake', 'Flags misplaced fill first');
      paintCell(s, heart, 0, 0, 0, { autoCrossLines: false });

      // Solve full heart
      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          if (heart.rows[r][c] === '#') paintCell(s, heart, r, c, 1, { autoCrossLines: true });
        }
      }
      assertEqual(checkNonogramSolved(s, heart), true, 'Heart solved');
      assertEqual(s.status, 'won', 'Status is won');
      assert(buildNonogramShareText(s, heart).includes('Heart'), 'Share includes title');
      const rt = deserializeNonogramState(serializeNonogramState(s));
      assertEqual(rt.status, 'won', 'Round-trip preserves won status');
    },
  },
];
