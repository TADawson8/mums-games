import { getJSON, setJSON } from '../../shared/js/storage.js';
import { deserializeCrosswordState, getDailyCrossword, serializeCrosswordState } from './engine.js';
import { MINI_CROSSWORDS } from './puzzles.js';

const KEY_PROGRESS = 'crossword:progress';
const KEY_STATS = 'crossword:stats';
const KEY_SETTINGS = 'crossword:settings';

export const DEFAULT_CW_SETTINGS = {
  showTimer: true,
  largeText: false,
  soundEnabled: true,
};

export const DEFAULT_CW_STATS = {
  solvedCount: 0,
  bestSeconds: null,
};

export function loadCwSettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return { ...DEFAULT_CW_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveCwSettings(settings) {
  setJSON(KEY_SETTINGS, { ...DEFAULT_CW_SETTINGS, ...settings });
}

export function loadCwStats() {
  const saved = getJSON(KEY_STATS, null);
  return { ...DEFAULT_CW_STATS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveCwStats(stats) {
  setJSON(KEY_STATS, { ...DEFAULT_CW_STATS, ...stats });
}

export function resetCwStats() {
  const fresh = { ...DEFAULT_CW_STATS };
  saveCwStats(fresh);
  return fresh;
}

export function loadAllCwProgress() {
  const raw = getJSON(KEY_PROGRESS, {});
  return raw && typeof raw === 'object' ? raw : {};
}

export function loadCwProgress(puzzleId) {
  const all = loadAllCwProgress();
  const entry = all[String(puzzleId)];
  if (!entry) return null;
  const state = deserializeCrosswordState(entry.state);
  if (!state) return null;
  return { state, counted: Boolean(entry.counted) };
}

export function saveCwProgress(state, { counted = false } = {}) {
  const all = loadAllCwProgress();
  all[String(state.puzzleId)] = {
    state: serializeCrosswordState(state),
    counted: Boolean(counted),
  };
  setJSON(KEY_PROGRESS, all);
}

export function getSolvedCwIds() {
  const all = loadAllCwProgress();
  return MINI_CROSSWORDS.filter((p) => all[String(p.id)]?.state?.status === 'won').map((p) => p.id);
}

export function getCrosswordHubStatus() {
  const daily = getDailyCrossword().puzzle;
  const prog = loadCwProgress(daily.id);
  if (!prog) return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
  if (prog.state.status === 'won') return { badgeText: 'Solved Today ✓', badgeTone: 'done', ctaText: 'Archive' };
  const touched = prog.state.entries.some((row) => row.some((ch) => ch !== ''));
  if (touched) return { badgeText: 'In Progress', badgeTone: 'gold', ctaText: 'Continue' };
  return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
}
