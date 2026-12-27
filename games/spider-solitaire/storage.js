import { getJSON, remove, setJSON } from '../../shared/js/storage.js';
import { deserializeState, serializeState } from './engine.js';

const KEY_SAVED = 'spider:saved_game';
const KEY_STATS = 'spider:stats';
const KEY_SETTINGS = 'spider:settings';

export const DEFAULT_SETTINGS = {
  largePrint: false,
  soundEnabled: true,
  showScoreTimer: true,
};

export const DEFAULT_STATS = {
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  bestScore: 0,
  fewestMoves: null,
};

export function loadSettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return {
    ...DEFAULT_SETTINGS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveSettings(settings) {
  setJSON(KEY_SETTINGS, {
    ...DEFAULT_SETTINGS,
    ...settings,
  });
}

export function loadStats() {
  const saved = getJSON(KEY_STATS, null);
  return {
    ...DEFAULT_STATS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveStats(stats) {
  setJSON(KEY_STATS, {
    ...DEFAULT_STATS,
    ...stats,
  });
}

export function resetStats() {
  const fresh = { ...DEFAULT_STATS };
  saveStats(fresh);
  return fresh;
}

export function loadSavedGame() {
  const raw = getJSON(KEY_SAVED, null);
  if (!raw || typeof raw !== 'object') return null;

  const state = deserializeState(raw.state);
  if (!state) return null;

  return {
    state,
    elapsedSeconds: typeof raw.elapsedSeconds === 'number' && raw.elapsedSeconds >= 0 ? raw.elapsedSeconds : 0,
    countedAsPlayed: Boolean(raw.countedAsPlayed),
    savedAt: typeof raw.savedAt === 'number' ? raw.savedAt : Date.now(),
  };
}

export function saveGame(state, { elapsedSeconds = 0, countedAsPlayed = false } = {}) {
  if (!state) return false;
  return setJSON(KEY_SAVED, {
    state: serializeState(state),
    elapsedSeconds: Math.max(0, Math.floor(elapsedSeconds)),
    countedAsPlayed: Boolean(countedAsPlayed),
    savedAt: Date.now(),
  });
}

export function clearSavedGame() {
  remove(KEY_SAVED);
}

export function hasActiveSpiderGame() {
  const saved = loadSavedGame();
  if (!saved) return false;
  return !saved.state.won && saved.state.moves > 0;
}
