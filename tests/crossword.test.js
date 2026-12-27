import { MINI_CROSSWORDS } from '../games/mini-crossword/puzzles.js';
import {
  buildCrosswordShareText,
  checkPuzzle,
  checkWord,
  createCrosswordState,
  deserializeCrosswordState,
  isCrosswordFull,
  parseCrossword,
  revealCell,
  serializeCrosswordState,
  setCellLetter,
} from '../games/mini-crossword/engine.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

export const CROSSWORD_TESTS = [
  {
    name: 'Crossword 1. All 24 5x5 Mini Crosswords have valid clues for every Across and Down slot',
    fn() {
      assertEqual(MINI_CROSSWORDS.length, 24, 'Mini crossword count');
      for (const p of MINI_CROSSWORDS) {
        assertEqual(p.grid.length, 5, `Mini #${p.id} height`);
        p.grid.forEach((row) => assertEqual(row.length, 5, `Mini #${p.id} width`));
        const parsed = parseCrossword(p);
        assertEqual(parsed.acrossClues.length, 5, `Mini #${p.id} 5 Across clues`);
        assertEqual(parsed.downClues.length, 5, `Mini #${p.id} 5 Down clues`);
        parsed.acrossClues.forEach((c) => assert(c.clue.length > 0, `Mini #${p.id} ${c.num}A clue present`));
        parsed.downClues.forEach((c) => assert(c.clue.length > 0, `Mini #${p.id} ${c.num}D clue present`));
      }
    },
  },
  {
    name: 'Crossword 2. Letter entry, Check, Reveal, Win detection, Share & serialization',
    fn() {
      const p = MINI_CROSSWORDS[0];
      const parsed = parseCrossword(p);
      const s = createCrosswordState(p);
      const wrongLetter = p.grid[0][0] === 'A' ? 'B' : 'A';
      setCellLetter(s, p, 0, 0, wrongLetter);
      const chk = checkWord(s, p, parsed.acrossClues[0]);
      assertEqual(chk.wrong, 1, 'Detects 1 wrong letter');

      revealCell(s, p, 0, 0);
      assertEqual(s.entries[0][0], p.grid[0][0], 'Reveals right letter');

      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          setCellLetter(s, p, r, c, p.grid[r][c]);
        }
      }
      assertEqual(s.status, 'won', 'Solved when grid matches');
      assert(buildCrosswordShareText(s, p).includes("Mum's Mini Crossword #1"), 'Share header present');
      const rt = deserializeCrosswordState(serializeCrosswordState(s));
      assertEqual(rt.status, 'won', 'Round-trip preserves won status');
    },
  },
  {
    name: 'Crossword 3. checkPuzzle flags mistakes across the whole grid and detects full grid',
    fn() {
      const p = MINI_CROSSWORDS[0];
      const s = createCrosswordState(p);
      const wrong1 = p.grid[0][0] === 'A' ? 'B' : 'A';
      const wrong2 = p.grid[2][0] === 'A' ? 'B' : 'A';
      setCellLetter(s, p, 0, 0, wrong1);
      setCellLetter(s, p, 2, 0, wrong2);

      const res = checkPuzzle(s, p);
      assertEqual(res.checked, 2, 'Counts 2 filled cells');
      assertEqual(res.wrong, 2, 'Detects 2 wrong cells across separate rows');
      assert(res.empty > 0, 'Reports remaining empty cells');
      assert(s.wrongCells.includes('0,0') && s.wrongCells.includes('2,0'), 'Marks both wrong cells');

      for (let r = 0; r < 5; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          if (p.grid[r][c] === '#') continue;
          const letter = (r === 0 && c === 0) ? wrong1 : p.grid[r][c];
          setCellLetter(s, p, r, c, letter);
        }
      }
      assertEqual(isCrosswordFull(s, p), true, 'Full grid detected');
      assertEqual(s.status, 'playing', 'Not won when one letter is wrong');
    },
  },
];
