import { getJSON, setJSON } from '../../shared/js/storage.js';
import { getLocalDateKey } from '../../shared/js/daily.js';
import { deserializeMysteryState, serializeMysteryState } from './engine.js';

const KEY_DAILY_PREFIX = 'mystery:daily:';
const KEY_PRACTICE_PREFIX = 'mystery:practice:';
const KEY_STATS = 'mystery:stats';
const KEY_SETTINGS = 'mystery:settings';

export const DEFAULT_MYSTERY_SETTINGS = {
  autoCross: true,
  largeText: false,
  soundEnabled: true,
};

export const DEFAULT_MYSTERY_STATS = {
  casesSolved: 0,
  firstTrySolves: 0,
  currentStreak: 0,
  maxStreak: 0,
};

export function loadMysterySettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return {
    ...DEFAULT_MYSTERY_SETTINGS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveMysterySettings(settings) {
  setJSON(KEY_SETTINGS, { ...DEFAULT_MYSTERY_SETTINGS, ...settings });
}

export function loadMysteryStats() {
  const saved = getJSON(KEY_STATS, null);
  return {
    ...DEFAULT_MYSTERY_STATS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveMysteryStats(stats) {
  setJSON(KEY_STATS, { ...DEFAULT_MYSTERY_STATS, ...stats });
}

export function resetMysteryStats() {
  const fresh = { ...DEFAULT_MYSTERY_STATS };
  saveMysteryStats(fresh);
  return fresh;
}

export function loadDailyMysteryState(size = 3, todayKey = getLocalDateKey()) {
  const saved = getJSON(`${KEY_DAILY_PREFIX}${size}`, null);
  if (!saved || saved.dateKey !== todayKey) return null;
  const state = deserializeMysteryState(saved.state);
  if (!state) return null;
  return { state, counted: Boolean(saved.counted) };
}

export function saveDailyMysteryState(state, { counted = false } = {}) {
  setJSON(`${KEY_DAILY_PREFIX}${state.puzzle.size}`, {
    dateKey: state.puzzle.dateKey,
    state: serializeMysteryState(state),
    counted: Boolean(counted),
  });
}

export function loadPracticeMysteryState(size = 3) {
  const saved = getJSON(`${KEY_PRACTICE_PREFIX}${size}`, null);
  if (!saved) return null;
  const state = deserializeMysteryState(saved.state);
  if (!state) return null;
  return { state, counted: Boolean(saved.counted) };
}

export function savePracticeMysteryState(state, { counted = false } = {}) {
  setJSON(`${KEY_PRACTICE_PREFIX}${state.puzzle.size}`, {
    state: serializeMysteryState(state),
    counted: Boolean(counted),
  });
}

export function getMysteryHubStatus() {
  const daily = loadDailyMysteryState(3);
  if (!daily) {
    return { badgeText: 'Daily Case Ready', badgeTone: 'gold', ctaText: 'Play Today' };
  }
  if (daily.state.status === 'won') {
    return { badgeText: 'Solved Today ✓', badgeTone: 'done', ctaText: 'New Case' };
  }
  const hasProgress =
    daily.state.history.length > 0 ||
    daily.state.attempts > 0 ||
    daily.state.crossedClues.length > 0;
  if (hasProgress) {
    return { badgeText: 'In Progress', badgeTone: 'gold', ctaText: 'Continue' };
  }
  return { badgeText: 'Daily Case Ready', badgeTone: 'gold', ctaText: 'Play Today' };
}
