import { getJSON, setJSON } from '../../shared/js/storage.js';
import { getLocalDateKey } from '../../shared/js/daily.js';
import { deserializeMatchState, serializeMatchState } from './engine.js';

const KEY_DAILY = 'mv:daily';
const KEY_STATS = 'mv:stats';
const KEY_SETTINGS = 'mv:settings';
const KEY_COMPLETED_CATS = 'mv:completed_cats';

export const DEFAULT_MV_SETTINGS = {
  showTimer: false,
  largeText: false,
  soundEnabled: true,
};

export const DEFAULT_MV_STATS = {
  matchesPlayed: 0,
  cluesSolved: 0,
  bestScore: 0,
};

export function loadMvSettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return { ...DEFAULT_MV_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveMvSettings(settings) {
  setJSON(KEY_SETTINGS, { ...DEFAULT_MV_SETTINGS, ...settings });
}

export function loadMvStats() {
  const saved = getJSON(KEY_STATS, null);
  return { ...DEFAULT_MV_STATS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveMvStats(stats) {
  setJSON(KEY_STATS, { ...DEFAULT_MV_STATS, ...stats });
}

export function resetMvStats() {
  const fresh = { ...DEFAULT_MV_STATS };
  saveMvStats(fresh);
  return fresh;
}

export function loadDailyMvState(todayKey = getLocalDateKey()) {
  const saved = getJSON(KEY_DAILY, null);
  if (!saved || saved.dateKey !== todayKey) return null;
  const state = deserializeMatchState(saved.state);
  if (!state) return null;
  return { state, counted: Boolean(saved.counted) };
}

export function saveDailyMvState(state, { counted = false } = {}) {
  setJSON(KEY_DAILY, {
    dateKey: state.dateKey,
    state: serializeMatchState(state),
    counted: Boolean(counted),
  });
}

export function loadCompletedCats() {
  const arr = getJSON(KEY_COMPLETED_CATS, []);
  return Array.isArray(arr) ? arr : [];
}

export function markCategoryCompleted(catId) {
  const set = new Set(loadCompletedCats());
  set.add(catId);
  setJSON(KEY_COMPLETED_CATS, Array.from(set));
}

export function getMissingVowelsHubStatus() {
  const daily = loadDailyMvState();
  if (!daily) return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
  if (daily.state.status === 'won') return { badgeText: 'Played Today ✓', badgeTone: 'done', ctaText: 'Browse Packs' };
  if (daily.state.results.length > 0) return { badgeText: 'In Progress', badgeTone: 'gold', ctaText: 'Continue' };
  return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
}
