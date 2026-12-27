import { getJSON, setJSON } from '../../shared/js/storage.js';
import { getLocalDateKey } from '../../shared/js/daily.js';
import { deserializeWordleState, serializeWordleState } from './engine.js';

const KEY_DAILY = 'wordle:daily';
const KEY_PRACTICE = 'wordle:practice';
const KEY_PRACTICE_USED = 'wordle:practice_used';
const KEY_STATS = 'wordle:stats';
const KEY_SETTINGS = 'wordle:settings';

export const DEFAULT_WORDLE_SETTINGS = {
  highContrast: false,
  largeText: false,
  hardMode: false,
  soundEnabled: true,
};

export const DEFAULT_WORDLE_STATS = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  maxStreak: 0,
  distribution: [0, 0, 0, 0, 0, 0],
  lastDailyDateKey: null,
};

export function loadWordleSettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return {
    ...DEFAULT_WORDLE_SETTINGS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveWordleSettings(settings) {
  setJSON(KEY_SETTINGS, { ...DEFAULT_WORDLE_SETTINGS, ...settings });
}

export function loadWordleStats() {
  const saved = getJSON(KEY_STATS, null);
  const dist = Array.isArray(saved?.distribution) && saved.distribution.length === 6
    ? saved.distribution.slice()
    : [0, 0, 0, 0, 0, 0];
  return {
    ...DEFAULT_WORDLE_STATS,
    ...(saved && typeof saved === 'object' ? saved : {}),
    distribution: dist,
  };
}

export function saveWordleStats(stats) {
  setJSON(KEY_STATS, { ...DEFAULT_WORDLE_STATS, ...stats });
}

export function resetWordleStats() {
  const fresh = {
    ...DEFAULT_WORDLE_STATS,
    distribution: [0, 0, 0, 0, 0, 0],
  };
  saveWordleStats(fresh);
  return fresh;
}

export function loadDailyState(todayKey = getLocalDateKey()) {
  const saved = getJSON(KEY_DAILY, null);
  if (!saved || saved.dateKey !== todayKey) return null;
  const state = deserializeWordleState(saved.state);
  if (!state) return null;
  return { state, counted: Boolean(saved.counted) };
}

export function saveDailyState(state, { counted = false } = {}) {
  setJSON(KEY_DAILY, {
    dateKey: state.dateKey,
    state: serializeWordleState(state),
    counted: Boolean(counted),
  });
}

export function loadPracticeState() {
  const saved = getJSON(KEY_PRACTICE, null);
  if (!saved) return null;
  const state = deserializeWordleState(saved.state);
  if (!state) return null;
  return { state, counted: Boolean(saved.counted) };
}

export function savePracticeState(state, { counted = false } = {}) {
  setJSON(KEY_PRACTICE, {
    state: serializeWordleState(state),
    counted: Boolean(counted),
  });
}

export function loadPracticeUsed() {
  const arr = getJSON(KEY_PRACTICE_USED, []);
  return Array.isArray(arr) ? arr : [];
}

export function recordPracticeUsed(word) {
  const list = loadPracticeUsed();
  const up = word.toUpperCase();
  if (!list.includes(up)) {
    list.push(up);
    setJSON(KEY_PRACTICE_USED, list.slice(-400));
  }
}

export function getWordleHubStatus() {
  const daily = loadDailyState();
  if (!daily) {
    return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
  }
  if (daily.state.status === 'won') {
    return { badgeText: 'Solved Today ✓', badgeTone: 'done', ctaText: 'Play Practice' };
  }
  if (daily.state.status === 'lost') {
    return { badgeText: 'Played Today', badgeTone: 'done', ctaText: 'Play Practice' };
  }
  if (daily.state.guesses.length > 0) {
    return { badgeText: 'In Progress', badgeTone: 'gold', ctaText: 'Continue' };
  }
  return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
}
