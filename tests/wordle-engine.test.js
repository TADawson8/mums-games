import {
  buildWordleShareText,
  computeKeyboardState,
  createWordleState,
  deserializeWordleState,
  evaluateGuess,
  getDailyWord,
  serializeWordleState,
  submitWordleGuess,
  validateHardMode,
} from '../games/wordle/engine.js';
import { UK_SOLUTIONS, VALID_GUESSES } from '../games/wordle/words.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

export const WORDLE_TESTS = [
  {
    name: 'Wordle 1. UK_SOLUTIONS has 500+ unique 5-letter words with no US-only spellings',
    fn() {
      assert(UK_SOLUTIONS.length >= 500, `Expected >=500 solutions, got ${UK_SOLUTIONS.length}`);
      const seen = new Set();
      for (const w of UK_SOLUTIONS) {
        assert(/^[A-Z]{5}$/.test(w), `Invalid solution word: ${w}`);
        assert(!seen.has(w), `Duplicate solution word: ${w}`);
        seen.add(w);
      }
      for (const us of ['COLOR', 'FAVOR', 'HUMOR', 'FIBER', 'LITER', 'DONUT', 'MOMMY']) {
        assert(!seen.has(us), `US-only spelling ${us} should not be a solution`);
        assert(VALID_GUESSES.has(us), `US spelling ${us} should be accepted as a valid guess`);
      }
      for (const uk of ['SCONE', 'LORRY', 'METRE', 'LITRE', 'FIBRE', 'CUPPA', 'TORCH']) {
        assert(seen.has(uk), `Expected UK word ${uk} in solutions`);
      }
    },
  },
  {
    name: 'Wordle 2. evaluateGuess handles duplicate letters accurately',
    fn() {
      assertEqual(
        evaluateGuess('SPEED', 'ABIDE').join(','),
        'absent,absent,present,absent,present',
        'SPEED vs ABIDE'
      );
      assertEqual(
        evaluateGuess('EERIE', 'CREEP').join(','),
        'present,present,present,absent,absent',
        'EERIE vs CREEP'
      );
      assertEqual(
        evaluateGuess('LLAMA', 'ALARM').join(','),
        'absent,correct,correct,present,present',
        'LLAMA vs ALARM'
      );
      assertEqual(
        evaluateGuess('ROBOT', 'FLOOR').join(','),
        'present,present,absent,correct,absent',
        'ROBOT vs FLOOR'
      );
      assertEqual(
        evaluateGuess('SCONE', 'SCONE').join(','),
        'correct,correct,correct,correct,correct',
        'Exact match'
      );
    },
  },
  {
    name: 'Wordle 3. computeKeyboardState obeys correct > present > absent precedence',
    fn() {
      const kb = computeKeyboardState(['CRANE', 'SCONE'], 'SCONE');
      assertEqual(kb.C, 'correct', 'C upgraded from present to correct');
      assertEqual(kb.S, 'correct', 'S correct');
      assertEqual(kb.R, 'absent', 'R absent');
      assertEqual(kb.E, 'correct', 'E stays correct');
    },
  },
  {
    name: 'Wordle 4. Hard mode enforces revealed green and yellow letters',
    fn() {
      const bad1 = validateHardMode('TRAMP', ['SCONE'], 'STONE');
      assertEqual(bad1.ok, false, 'Must use green S/O/N/E');
      const ok = validateHardMode('SHONE', ['SCONE'], 'STONE');
      assertEqual(ok.ok, true, 'SHONE satisfies hard mode');
    },
  },
  {
    name: 'Wordle 5. submitWordleGuess rejects short/invalid words and detects win/loss',
    fn() {
      const s = createWordleState({ mode: 'practice', solution: 'SCONE' });
      assertEqual(submitWordleGuess(s, 'SCO').ok, false, 'Rejects too short');
      assertEqual(submitWordleGuess(s, 'ZZZZZ').ok, false, 'Rejects invalid word');
      const win = submitWordleGuess(s, 'SCONE');
      assertEqual(win.ok, true, 'Valid win guess');
      assertEqual(s.status, 'won', 'Status is won');

      const s2 = createWordleState({ mode: 'practice', solution: 'SCONE' });
      for (const g of ['ALARM', 'BRICK', 'FLINT', 'PLUMP', 'TRUCK', 'GRAVY']) {
        submitWordleGuess(s2, g);
      }
      assertEqual(s2.status, 'lost', 'Status is lost after 6 wrong guesses');
    },
  },
  {
    name: 'Wordle 6. Daily word determinism, share text, and serialization round-trip',
    fn() {
      const d1 = getDailyWord(new Date(2026, 11, 27));
      const d2 = getDailyWord(new Date(2026, 11, 27));
      const d3 = getDailyWord(new Date(2026, 11, 28));
      const bday = getDailyWord(new Date(2027, 2, 1));
      assertEqual(d1.solution, d2.solution, 'Same day returns same word');
      assertEqual(d1.puzzleNumber, 1, 'Epoch day is #1');
      assertEqual(d3.puzzleNumber, 2, 'Next day is #2');
      assertEqual(bday.solution, 'MARCH', '1st March uses birthday word MARCH');

      const s = createWordleState({ mode: 'daily', puzzleNumber: 1, dateKey: d1.dateKey, solution: 'SCONE' });
      submitWordleGuess(s, 'SCALE');
      submitWordleGuess(s, 'SCONE');
      const share = buildWordleShareText(s);
      assert(share.includes("Mum's Wordle #1 2/6"), 'Share header present');
      assert(share.includes('🟩🟩🟩🟩🟩'), 'Win row emojis present');

      const hcShare = buildWordleShareText(s, { highContrast: true });
      assert(hcShare.includes('🟧🟧🟧🟧🟧'), 'High-contrast emojis present');

      const rt = deserializeWordleState(serializeWordleState(s));
      assertEqual(JSON.stringify(rt), JSON.stringify(s), 'Round-trip exact');
    },
  },
];
