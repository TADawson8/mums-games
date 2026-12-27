import { getDayIndex, getLocalDateKey, isMumsBirthday, seededShuffle } from '../../shared/js/daily.js';
import { UK_SOLUTIONS, VALID_GUESSES } from './words.js';

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
export const WORDLE_EPOCH = '2026-12-27';

const DAILY_ORDER = seededShuffle(UK_SOLUTIONS, 20261227);
const STATUS_PRIORITY = { absent: 1, present: 2, correct: 3 };

export function evaluateGuess(rawGuess, rawSolution) {
  const guess = rawGuess.toUpperCase();
  const solution = rawSolution.toUpperCase();
  const result = Array(WORD_LENGTH).fill('absent');
  const remaining = new Map();

  // Pass 1: exact matches
  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (guess[i] === solution[i]) {
      result[i] = 'correct';
    } else {
      const ch = solution[i];
      remaining.set(ch, (remaining.get(ch) || 0) + 1);
    }
  }

  // Pass 2: present-in-wrong-position matches honoring duplicate counts
  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (result[i] === 'correct') continue;
    const ch = guess[i];
    const count = remaining.get(ch) || 0;
    if (count > 0) {
      result[i] = 'present';
      remaining.set(ch, count - 1);
    }
  }

  return result;
}

export function computeKeyboardState(guesses, solution) {
  const keyMap = {};
  for (const guess of guesses) {
    const evalRow = evaluateGuess(guess, solution);
    for (let i = 0; i < WORD_LENGTH; i += 1) {
      const ch = guess[i].toUpperCase();
      const status = evalRow[i];
      const prev = keyMap[ch];
      if (!prev || STATUS_PRIORITY[status] > STATUS_PRIORITY[prev]) {
        keyMap[ch] = status;
      }
    }
  }
  return keyMap;
}

function ordinal(n) {
  const labels = ['1st', '2nd', '3rd', '4th', '5th'];
  return labels[n] || `${n + 1}th`;
}

export function validateHardMode(rawGuess, previousGuesses, rawSolution) {
  if (!previousGuesses || previousGuesses.length === 0) return { ok: true };
  const guess = rawGuess.toUpperCase();
  const solution = rawSolution.toUpperCase();
  const lastGuess = previousGuesses[previousGuesses.length - 1].toUpperCase();
  const lastEval = evaluateGuess(lastGuess, solution);

  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (lastEval[i] === 'correct' && guess[i] !== lastGuess[i]) {
      return {
        ok: false,
        reason: 'hard-mode',
        message: `${ordinal(i)} letter must be ${lastGuess[i]}`,
      };
    }
  }

  const requiredCounts = new Map();
  for (let i = 0; i < WORD_LENGTH; i += 1) {
    if (lastEval[i] === 'present' || lastEval[i] === 'correct') {
      const ch = lastGuess[i];
      requiredCounts.set(ch, (requiredCounts.get(ch) || 0) + 1);
    }
  }

  const guessCounts = new Map();
  for (const ch of guess) {
    guessCounts.set(ch, (guessCounts.get(ch) || 0) + 1);
  }

  for (const [ch, needed] of requiredCounts.entries()) {
    if ((guessCounts.get(ch) || 0) < needed) {
      return {
        ok: false,
        reason: 'hard-mode',
        message: `Guess must contain ${ch}`,
      };
    }
  }

  return { ok: true };
}

export function getDailyWord(date = new Date()) {
  const dayIndex = getDayIndex(WORDLE_EPOCH, date);
  const dateKey = getLocalDateKey(date);
  const solution = isMumsBirthday(date)
    ? 'MARCH'
    : DAILY_ORDER[dayIndex % DAILY_ORDER.length];
  return {
    puzzleNumber: dayIndex + 1,
    dateKey,
    solution,
  };
}

export function getPracticeWord(excludeList = [], rng = Math.random) {
  const exclude = new Set(excludeList.map((w) => w.toUpperCase()));
  let pool = UK_SOLUTIONS.filter((w) => !exclude.has(w));
  if (pool.length === 0) {
    pool = UK_SOLUTIONS;
  }
  const idx = Math.floor(rng() * pool.length);
  return pool[idx];
}

export function createWordleState({ mode = 'daily', puzzleNumber = 1, dateKey = null, solution }) {
  return {
    mode,
    puzzleNumber,
    dateKey: dateKey || getLocalDateKey(),
    solution: solution.toUpperCase(),
    guesses: [],
    evaluations: [],
    status: 'playing',
  };
}

export function submitWordleGuess(state, rawGuess, { validWords = VALID_GUESSES, hardMode = false } = {}) {
  if (!state || state.status !== 'playing') {
    return { ok: false, reason: 'finished', message: 'This game is already finished.' };
  }

  const guess = String(rawGuess || '').trim().toUpperCase();
  if (guess.length < WORD_LENGTH) {
    return { ok: false, reason: 'too-short', message: 'Not enough letters' };
  }
  if (!/^[A-Z]{5}$/.test(guess)) {
    return { ok: false, reason: 'invalid-chars', message: 'Letters only please' };
  }
  if (validWords && !validWords.has(guess)) {
    return { ok: false, reason: 'not-in-list', message: 'Not in word list' };
  }

  if (hardMode) {
    const hm = validateHardMode(guess, state.guesses, state.solution);
    if (!hm.ok) return hm;
  }

  const evaluation = evaluateGuess(guess, state.solution);
  state.guesses.push(guess);
  state.evaluations.push(evaluation);

  if (evaluation.every((s) => s === 'correct')) {
    state.status = 'won';
  } else if (state.guesses.length >= MAX_GUESSES) {
    state.status = 'lost';
  }

  return {
    ok: true,
    guess,
    evaluation,
    status: state.status,
  };
}

export function buildWordleShareText(state, { highContrast = false } = {}) {
  const score = state.status === 'won' ? `${state.guesses.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const header =
    state.mode === 'daily'
      ? `Mum's Wordle #${state.puzzleNumber} ${score}`
      : `Mum's Wordle (Practice) ${score}`;

  const glyph = {
    correct: highContrast ? '🟧' : '🟩',
    present: highContrast ? '🟦' : '🟨',
    absent: '⬜',
  };

  const rows = state.evaluations.map((row) => row.map((s) => glyph[s]).join(''));
  return [header, '', ...rows].join('\n');
}

export function serializeWordleState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeWordleState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.solution !== 'string' || !/^[A-Z]{5}$/.test(raw.solution)) return null;
  if (!Array.isArray(raw.guesses) || !Array.isArray(raw.evaluations)) return null;
  if (!['playing', 'won', 'lost'].includes(raw.status)) return null;
  return JSON.parse(JSON.stringify(raw));
}
