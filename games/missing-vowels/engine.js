import { createSeededRng, getDayIndex, getLocalDateKey, seededShuffle } from '../../shared/js/daily.js';
import { CATEGORIES } from './categories.js';

export const MV_EPOCH = '2026-12-27';

export function normalizeAnswer(input) {
  return String(input || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function toMissingVowels(answer, seed = 101) {
  const letters = String(answer || '')
    .toUpperCase()
    .replace(/[AEIOU]/g, '')
    .replace(/[^A-Z0-9]/g, '');

  if (letters.length <= 3) return letters;

  const rng = createSeededRng(seed);
  const chunks = [];
  let i = 0;
  while (i < letters.length) {
    const remaining = letters.length - i;
    if (remaining <= 4) {
      chunks.push(letters.slice(i));
      break;
    }
    const size = 2 + Math.floor(rng() * 2); // 2 or 3 letters (shifted *Only Connect* style)
    chunks.push(letters.slice(i, i + size));
    i += size;
  }
  return chunks.join(' ');
}

export function isCorrectGuess(rawInput, clue) {
  const norm = normalizeAnswer(rawInput);
  if (!norm) return false;
  if (norm === normalizeAnswer(clue.answer)) return true;
  if (Array.isArray(clue.aliases)) {
    return clue.aliases.some((alias) => norm === normalizeAnswer(alias));
  }
  return false;
}

export function getHintDisplay(answer, level = 1) {
  const words = String(answer || '').toUpperCase().split(/\s+/);
  return words
    .map((word) =>
      word
        .split('')
        .map((ch, idx) => {
          if (!/[A-Z0-9]/.test(ch)) return ch;
          if (level <= 1) return idx === 0 ? ch : '_';
          return /[AEIOU]/.test(ch) ? '_' : ch;
        })
        .join(' ')
    )
    .join('   ');
}

export function getDailyMatch(date = new Date()) {
  const dayIndex = getDayIndex(MV_EPOCH, date);
  const dateKey = getLocalDateKey(date);
  const shuffled = seededShuffle(CATEGORIES, 20261227 + Math.floor((dayIndex * 4) / CATEGORIES.length));
  const start = (dayIndex * 4) % CATEGORIES.length;
  const chosen = [];
  for (let i = 0; i < 4; i += 1) {
    chosen.push(shuffled[(start + i) % shuffled.length]);
  }
  return {
    matchNumber: dayIndex + 1,
    dateKey,
    categories: chosen,
  };
}

export function createMatchState({ mode = 'daily', matchNumber = 1, dateKey = null, categories }) {
  const rounds = [];
  categories.forEach((cat, cIdx) => {
    cat.clues.forEach((clue, qIdx) => {
      const seed = cat.id * 97 + qIdx * 31 + 17;
      rounds.push({
        categoryId: cat.id,
        categoryTitle: cat.title,
        answer: clue.answer,
        aliases: clue.aliases || [],
        prompt: toMissingVowels(clue.answer, seed),
        order: cIdx * 4 + qIdx,
      });
    });
  });

  return {
    mode,
    matchNumber,
    dateKey: dateKey || getLocalDateKey(),
    categoryIds: categories.map((c) => c.id),
    rounds,
    index: 0,
    results: [], // 'solved' | 'revealed'
    hintLevel: 0,
    elapsedSeconds: 0,
    status: 'playing', // 'playing' | 'won'
  };
}

export function submitMissingVowelsGuess(state, rawInput) {
  if (!state || state.status !== 'playing') return { ok: false, reason: 'finished' };
  const clue = state.rounds[state.index];
  if (!clue) return { ok: false, reason: 'finished' };

  if (!String(rawInput || '').trim()) {
    return { ok: false, reason: 'empty', message: 'Type your answer first!' };
  }

  if (isCorrectGuess(rawInput, clue)) {
    state.results[state.index] = 'solved';
    return { ok: true, correct: true, answer: clue.answer };
  }

  return { ok: true, correct: false, message: 'Not quite — try sounding out the vowels!' };
}

export function revealCurrentClue(state) {
  if (!state || state.status !== 'playing') return null;
  const clue = state.rounds[state.index];
  if (!clue) return null;
  state.results[state.index] = 'revealed';
  return clue.answer;
}

export function advanceClue(state) {
  if (!state || state.status !== 'playing') return false;
  state.hintLevel = 0;
  if (state.index + 1 >= state.rounds.length) {
    state.status = 'won';
    return true;
  }
  state.index += 1;
  return false;
}

export function buildMissingVowelsShareText(state) {
  const solved = state.results.filter((r) => r === 'solved').length;
  const total = state.rounds.length;
  const header = state.mode === 'daily'
    ? `Mum's Missing Vowels #${state.matchNumber} — ${solved}/${total}`
    : `Mum's Missing Vowels — ${solved}/${total}`;
  const dots = state.results.map((r) => (r === 'solved' ? '🟦' : '⬜')).join('');
  return `${header}\n${dots}`;
}

export function serializeMatchState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeMatchState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Array.isArray(raw.rounds) || !Array.isArray(raw.results)) return null;
  if (!['playing', 'won'].includes(raw.status)) return null;
  return JSON.parse(JSON.stringify(raw));
}
