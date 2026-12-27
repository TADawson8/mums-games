import { getJSON, setJSON } from '../../shared/js/storage.js';
import { deserializeNonogramState, getDailyNonogram, serializeNonogramState } from './engine.js';
import { NONOGRAM_PUZZLES } from './puzzles.js';

const KEY_PROGRESS = 'nonogram:progress';
const KEY_STATS = 'nonogram:stats';
const KEY_SETTINGS = 'nonogram:settings';

export const DEFAULT_NONOGRAM_SETTINGS = {
  autoCrossLines: true,
  largeText: false,
  soundEnabled: true,
};

export const DEFAULT_NONOGRAM_STATS = {
  solvedCount: 0,
};

export function loadNonogramSettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return { ...DEFAULT_NONOGRAM_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveNonogramSettings(settings) {
  setJSON(KEY_SETTINGS, { ...DEFAULT_NONOGRAM_SETTINGS, ...settings });
}

export function loadNonogramStats() {
  const saved = getJSON(KEY_STATS, null);
  return { ...DEFAULT_NONOGRAM_STATS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveNonogramStats(stats) {
  setJSON(KEY_STATS, { ...DEFAULT_NONOGRAM_STATS, ...stats });
}

export function resetNonogramStats() {
  const fresh = { ...DEFAULT_NONOGRAM_STATS };
  saveNonogramStats(fresh);
  return fresh;
}

export function loadAllNonogramProgress() {
  const raw = getJSON(KEY_PROGRESS, {});
  return raw && typeof raw === 'object' ? raw : {};
}

export function loadNonogramProgress(puzzleId) {
  const all = loadAllNonogramProgress();
  const entry = all[String(puzzleId)];
  if (!entry) return null;
  const state = deserializeNonogramState(entry.state);
  if (!state) return null;
  return { state, counted: Boolean(entry.counted) };
}

export function saveNonogramProgress(state, { counted = false } = {}) {
  const all = loadAllNonogramProgress();
  all[String(state.puzzleId)] = {
    state: serializeNonogramState(state),
    counted: Boolean(counted),
  };
  setJSON(KEY_PROGRESS, all);
}

export function getNonogramHubStatus() {
  const daily = getDailyNonogram().puzzle;
  const prog = loadNonogramProgress(daily.id);
  if (!prog) return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
  if (prog.state.status === 'won') return { badgeText: 'Solved Today ✓', badgeTone: 'done', ctaText: 'Open Gallery' };
  const touched = prog.state.grid.some((row) => row.some((v) => v !== 0));
  if (touched) return { badgeText: 'In Progress', badgeTone: 'gold', ctaText: 'Continue' };
  return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
}

export function getSolvedIds() {
  const all = loadAllNonogramProgress();
  return NONOGRAM_PUZZLES.filter((p) => all[String(p.id)]?.state?.status === 'won').map((p) => p.id);
}
