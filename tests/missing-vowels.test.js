import { CATEGORIES } from '../games/missing-vowels/categories.js';
import {
  advanceClue,
  buildMissingVowelsShareText,
  createMatchState,
  deserializeMatchState,
  getDailyMatch,
  getHintDisplay,
  isCorrectGuess,
  revealCurrentClue,
  serializeMatchState,
  submitMissingVowelsGuess,
  toMissingVowels,
} from '../games/missing-vowels/engine.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

export const MISSING_VOWELS_TESTS = [
  {
    name: 'MissingVowels 1. All 40 categories have 4 unique clues (160 total)',
    fn() {
      assertEqual(CATEGORIES.length, 40, 'Category count');
      const ids = new Set();
      let total = 0;
      for (const cat of CATEGORIES) {
        assert(!ids.has(cat.id), `Duplicate category id ${cat.id}`);
        ids.add(cat.id);
        assertEqual(cat.clues.length, 4, `Category ${cat.title} clue count`);
        const seen = new Set();
        for (const clue of cat.clues) {
          assert(clue.answer && clue.answer.trim().length > 0, 'Non-empty answer');
          assert(!seen.has(clue.answer), `Duplicate answer ${clue.answer} in ${cat.title}`);
          seen.add(clue.answer);
          const mv = toMissingVowels(clue.answer, cat.id);
          assert(!/[AEIOU]/.test(mv), `Missing vowels prompt "${mv}" should contain no A/E/I/O/U`);
          total += 1;
        }
      }
      assertEqual(total, 160, 'Total clue count');
    },
  },
  {
    name: 'MissingVowels 2. Forgiving normalization, hints, round flow, share & serialization',
    fn() {
      assertEqual(isCorrectGuess('fox glove!', { answer: 'FOXGLOVE' }), true, 'Ignores spaces & punctuation');
      assertEqual(isCorrectGuess('hadrian wall', { answer: 'HADRIANS WALL', aliases: ['HADRIAN WALL'] }), true, 'Accepts alias');
      assert(getHintDisplay('FOXGLOVE', 1).startsWith('F _'), 'Hint 1 shows first letter');
      assert(getHintDisplay('FOXGLOVE', 2).includes('X'), 'Hint 2 shows consonants');

      const daily = getDailyMatch(new Date(2026, 11, 27));
      const state = createMatchState({ mode: 'daily', matchNumber: 1, dateKey: daily.dateKey, categories: [CATEGORIES[0]] });
      assertEqual(submitMissingVowelsGuess(state, 'FOXGLOVE').correct, true, 'Correct answer accepted');
      advanceClue(state);
      revealCurrentClue(state);
      assertEqual(state.results[1], 'revealed', 'Reveal marks revealed');
      const share = buildMissingVowelsShareText(state);
      assert(share.includes("Mum's Missing Vowels #1"), 'Share header present');

      const rt = deserializeMatchState(serializeMatchState(state));
      assertEqual(JSON.stringify(rt), JSON.stringify(state), 'Round-trip exact');
    },
  },
];
