import { getJSON, setJSON } from '../../shared/js/storage.js';
import { deserializeConnectionsState, getTodaysConnectionsPuzzle, serializeConnectionsState } from './engine.js';
import { BIRTHDAY_PUZZLE, PUZZLES } from './puzzles.js';

const KEY_PROGRESS = 'connections:progress';
const KEY_STATS = 'connections:stats';
const KEY_SETTINGS = 'connections:settings';

export const DEFAULT_CONNECTIONS_SETTINGS = {
  relaxedMode: false,
  largeText: false,
  soundEnabled: true,
};

export const DEFAULT_CONNECTIONS_STATS = {
  wallsPlayed: 0,
  wallsWon: 0,
  currentStreak: 0,
  maxStreak: 0,
  perfectWalls: 0,
};

export function loadConnectionsSettings() {
  const saved = getJSON(KEY_SETTINGS, null);
  return {
    ...DEFAULT_CONNECTIONS_SETTINGS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveConnectionsSettings(settings) {
  setJSON(KEY_SETTINGS, { ...DEFAULT_CONNECTIONS_SETTINGS, ...settings });
}

export function loadConnectionsStats() {
  const saved = getJSON(KEY_STATS, null);
  return {
    ...DEFAULT_CONNECTIONS_STATS,
    ...(saved && typeof saved === 'object' ? saved : {}),
  };
}

export function saveConnectionsStats(stats) {
  setJSON(KEY_STATS, { ...DEFAULT_CONNECTIONS_STATS, ...stats });
}

export function resetConnectionsStats() {
  const fresh = { ...DEFAULT_CONNECTIONS_STATS };
  saveConnectionsStats(fresh);
  return fresh;
}

export function loadAllProgress() {
  const raw = getJSON(KEY_PROGRESS, {});
  return raw && typeof raw === 'object' ? raw : {};
}

export function loadPuzzleProgress(puzzleId) {
  const all = loadAllProgress();
  const entry = all[String(puzzleId)];
  if (!entry || typeof entry !== 'object') return null;
  const state = deserializeConnectionsState(entry.state);
  if (!state) return null;
  return {
    state,
    counted: Boolean(entry.counted),
  };
}

export function savePuzzleProgress(state, { counted = false } = {}) {
  const all = loadAllProgress();
  all[String(state.puzzleId)] = {
    state: serializeConnectionsState(state),
    counted: Boolean(counted),
  };
  setJSON(KEY_PROGRESS, all);
}

export function getConnectionsHubStatus() {
  const dailyPuzzle = getTodaysConnectionsPuzzle(PUZZLES, BIRTHDAY_PUZZLE);
  const isBday = Boolean(dailyPuzzle.isBirthday);
  const progress = loadPuzzleProgress(dailyPuzzle.id);

  if (!progress) {
    return {
      badgeText: isBday ? 'Birthday Wall 🎂' : 'Daily Ready',
      badgeTone: 'gold',
      ctaText: isBday ? 'Open Birthday Wall' : 'Play Today',
    };
  }
  if (progress.state.status === 'won') {
    return { badgeText: 'Solved Today ✓', badgeTone: 'done', ctaText: 'Play Archive' };
  }
  if (progress.state.status === 'lost') {
    return { badgeText: 'Played Today', badgeTone: 'done', ctaText: 'Play Archive' };
  }
  if (progress.state.guessHistory.length > 0 || progress.state.solvedGroups.length > 0) {
    return {
      badgeText: isBday ? 'Birthday Wall 🎂' : 'In Progress',
      badgeTone: 'gold',
      ctaText: 'Continue',
    };
  }
  return {
    badgeText: isBday ? 'Birthday Wall 🎂' : 'Daily Ready',
    badgeTone: 'gold',
    ctaText: isBday ? 'Open Birthday Wall' : 'Play Today',
  };
}
