import { MINI_CROSSWORDS } from '../games/mini-crossword/puzzles.js';
import {
  buildCrosswordShareText,
  checkWord,
  createCrosswordState,
  deserializeCrosswordState,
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
];
