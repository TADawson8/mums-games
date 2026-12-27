import { getJSON, setJSON } from '../../shared/js/storage.js';
import { deserializeConnectionsState, getTodaysConnectionsPuzzle, serializeConnectionsState } from './engine.js';
import { BIRTHDAY_PUZZLE, PUZZLES } from './puzzles.js';

const KEY_PROGRESS = 'connections:progress';
const KEY_LAST_WALL = 'connections:last_wall';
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

export function saveLastWallId(puzzleId) {
  if (typeof puzzleId === 'number' && Number.isFinite(puzzleId)) {
    setJSON(KEY_LAST_WALL, puzzleId);
  }
}

export function loadLastWallId() {
  const val = getJSON(KEY_LAST_WALL, null);
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

export function savePuzzleProgress(state, { counted = false } = {}) {
  const all = loadAllProgress();
  all[String(state.puzzleId)] = {
    state: serializeConnectionsState(state),
    counted: Boolean(counted),
    updatedAt: Date.now(),
  };
  setJSON(KEY_PROGRESS, all);
}

export function getResumeConnectionsPuzzleId(puzzles = PUZZLES, birthdayPuzzle = BIRTHDAY_PUZZLE, date = new Date()) {
  const todaysPuzzle = getTodaysConnectionsPuzzle(puzzles, birthdayPuzzle, date);
  if (todaysPuzzle?.isBirthday) {
    const bdayProgress = loadPuzzleProgress(birthdayPuzzle.id);
    if (!bdayProgress || bdayProgress.state.status === 'playing') {
      return birthdayPuzzle.id;
    }
  }

  const validIds = new Set(puzzles.map((p) => p.id));
  const lastId = loadLastWallId();
  if (lastId !== null && validIds.has(lastId)) {
    return lastId;
  }

  const all = loadAllProgress();
  let bestInProgress = null;
  let bestCompleted = null;

  for (const [key, entry] of Object.entries(all)) {
    const id = Number(key);
    if (!validIds.has(id) || !entry || typeof entry !== 'object') continue;
    const st = deserializeConnectionsState(entry.state);
    if (!st) continue;
    const updatedAt = typeof entry.updatedAt === 'number' ? entry.updatedAt : 0;

    if (st.status === 'playing' && (st.guessHistory?.length > 0 || st.solvedGroups?.length > 0)) {
      if (!bestInProgress || updatedAt > bestInProgress.updatedAt || (updatedAt === bestInProgress.updatedAt && id > bestInProgress.id)) {
        bestInProgress = { id, updatedAt };
      }
    } else if (st.status === 'won' || st.status === 'lost') {
      if (!bestCompleted || updatedAt > bestCompleted.updatedAt || (updatedAt === bestCompleted.updatedAt && id > bestCompleted.id)) {
        bestCompleted = { id, updatedAt };
      }
    }
  }

  if (bestInProgress) return bestInProgress.id;
  if (bestCompleted) return bestCompleted.id;
  return todaysPuzzle.id;
}

export function getConnectionsHubStatus() {
  const resumeId = getResumeConnectionsPuzzleId(PUZZLES, BIRTHDAY_PUZZLE);
  const isBday = resumeId === BIRTHDAY_PUZZLE.id;
  const progress = loadPuzzleProgress(resumeId);

  if (isBday) {
    if (progress?.state.status === 'playing' && (progress.state.guessHistory.length > 0 || progress.state.solvedGroups.length > 0)) {
      return { badgeText: 'Birthday Wall 🎂', badgeTone: 'gold', ctaText: 'Continue' };
    }
    return { badgeText: 'Birthday Wall 🎂', badgeTone: 'gold', ctaText: 'Open Birthday Wall' };
  }

  if (!progress) {
    return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
  }
  if (progress.state.status === 'won') {
    return { badgeText: `Wall #${resumeId} Solved ✓`, badgeTone: 'done', ctaText: 'Play Next' };
  }
  if (progress.state.status === 'lost') {
    return { badgeText: `Wall #${resumeId} Played`, badgeTone: 'done', ctaText: 'Play Next' };
  }
  if (progress.state.guessHistory.length > 0 || progress.state.solvedGroups.length > 0) {
    return { badgeText: `Wall #${resumeId} • In Progress`, badgeTone: 'gold', ctaText: 'Continue' };
  }
  return { badgeText: 'Daily Ready', badgeTone: 'gold', ctaText: 'Play Today' };
}
