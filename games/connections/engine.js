import { getDayIndex, isMumsBirthday, seededShuffle } from '../../shared/js/daily.js';

export const MAX_MISTAKES = 4;
export const CONNECTIONS_EPOCH = '2026-12-27';

export const TIER_NAMES = ['Yellow', 'Green', 'Blue', 'Purple'];
export const TIER_EMOJI = ['🟨', '🟩', '🟦', '🟪'];

export function getDailyConnectionsIndex(date = new Date(), totalPuzzles = 64) {
  const dayIndex = getDayIndex(CONNECTIONS_EPOCH, date);
  return dayIndex % Math.max(1, totalPuzzles);
}

export function getTodaysConnectionsPuzzle(puzzles, birthdayPuzzle, date = new Date()) {
  if (birthdayPuzzle && isMumsBirthday(date)) {
    return birthdayPuzzle;
  }
  const idx = getDailyConnectionsIndex(date, puzzles.length);
  return puzzles[idx];
}

function buildItemToGroupMap(puzzle) {
  const map = new Map();
  for (const group of puzzle.groups) {
    for (const item of group.items) {
      map.set(item, group);
    }
  }
  return map;
}

function initialShuffledTiles(puzzle) {
  const allItems = puzzle.groups.flatMap((g) => g.items);
  let shuffled = seededShuffle(allItems, puzzle.id * 7919 + 101);
  // Ensure the first row isn't accidentally an intact solved group
  const firstGroup = puzzle.groups.find((g) => g.items.includes(shuffled[0]));
  if (firstGroup && shuffled.slice(0, 4).every((w) => firstGroup.items.includes(w))) {
    const tmp = shuffled[3];
    shuffled[3] = shuffled[7];
    shuffled[7] = tmp;
  }
  return shuffled;
}

export function createConnectionsState(puzzle) {
  return {
    puzzleId: puzzle.id,
    groups: puzzle.groups.map((g) => ({
      title: g.title,
      tier: g.tier,
      items: g.items.slice(),
    })),
    remainingTiles: initialShuffledTiles(puzzle),
    selectedTiles: [],
    solvedGroups: [],
    revealedGroups: [],
    previousGuesses: [],
    guessHistory: [],
    mistakesRemaining: MAX_MISTAKES,
    status: 'playing', // 'playing' | 'won' | 'lost'
    hintGroupTier: null,
    hintItems: [],
  };
}

export function toggleTile(state, word) {
  if (!state || state.status !== 'playing') return { ok: false, reason: 'finished' };
  if (!state.remainingTiles.includes(word)) return { ok: false, reason: 'not-found' };

  const idx = state.selectedTiles.indexOf(word);
  if (idx !== -1) {
    state.selectedTiles.splice(idx, 1);
    return { ok: true, selected: false, count: state.selectedTiles.length };
  }

  if (state.selectedTiles.length >= 4) {
    return { ok: false, reason: 'max-selected', count: 4 };
  }

  state.selectedTiles.push(word);
  return { ok: true, selected: true, count: state.selectedTiles.length };
}

export function deselectAll(state) {
  if (!state) return;
  state.selectedTiles = [];
}

export function shuffleRemaining(state, rng = Math.random) {
  if (!state || state.remainingTiles.length <= 1) return;
  const out = state.remainingTiles.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  state.remainingTiles = out;
}

export function submitConnectionsGuess(state, { relaxedMode = false } = {}) {
  if (!state || state.status !== 'playing') {
    return { ok: false, reason: 'finished', message: 'This wall is already finished.' };
  }
  if (state.selectedTiles.length !== 4) {
    return { ok: false, reason: 'need-four', message: 'Select 4 words first.' };
  }

  const guess = state.selectedTiles.slice();
  const key = guess.slice().sort().join('|');
  if (state.previousGuesses.includes(key)) {
    return { ok: false, reason: 'duplicate', message: 'Already guessed that combination!' };
  }

  state.previousGuesses.push(key);
  const itemMap = buildItemToGroupMap(state);
  const guessTiers = guess.map((word) => itemMap.get(word)?.tier ?? 0);
  state.guessHistory.push(guessTiers);

  // Check exact match
  const solvedTitles = new Set(state.solvedGroups.map((g) => g.title));
  const unsolvedGroups = state.groups.filter((g) => !solvedTitles.has(g.title));

  const matched = unsolvedGroups.find((g) => guess.every((w) => g.items.includes(w)));
  if (matched) {
    state.solvedGroups.push({
      title: matched.title,
      tier: matched.tier,
      items: matched.items.slice(),
    });
    const matchedSet = new Set(matched.items);
    state.remainingTiles = state.remainingTiles.filter((w) => !matchedSet.has(w));
    state.selectedTiles = [];
    state.hintGroupTier = null;
    state.hintItems = [];

    const won = state.solvedGroups.length === 4;
    if (won) {
      state.status = 'won';
    }

    return {
      ok: true,
      matchedGroup: matched,
      oneAway: false,
      won,
      status: state.status,
      mistakesRemaining: state.mistakesRemaining,
    };
  }

  // Check "One away..." (3 of 4 belong to the same unsolved group)
  const oneAway = unsolvedGroups.some((g) => {
    const overlap = guess.filter((w) => g.items.includes(w)).length;
    return overlap === 3;
  });

  if (!relaxedMode) {
    state.mistakesRemaining = Math.max(0, state.mistakesRemaining - 1);
    if (state.mistakesRemaining === 0) {
      state.status = 'lost';
      state.selectedTiles = [];
      state.hintGroupTier = null;
      state.hintItems = [];
      state.revealedGroups = unsolvedGroups
        .slice()
        .sort((a, b) => a.tier - b.tier)
        .map((g) => ({ title: g.title, tier: g.tier, items: g.items.slice() }));
      state.remainingTiles = [];
    }
  }

  return {
    ok: true,
    matchedGroup: null,
    oneAway,
    won: false,
    status: state.status,
    mistakesRemaining: state.mistakesRemaining,
  };
}

export function getProgressiveHint(state) {
  if (!state || state.status !== 'playing') return null;
  const solvedTitles = new Set(state.solvedGroups.map((g) => g.title));
  const easiest = state.groups
    .filter((g) => !solvedTitles.has(g.title))
    .sort((a, b) => a.tier - b.tier)[0];

  if (!easiest) return null;

  const currentCount = state.hintGroupTier === easiest.tier ? state.hintItems.length : 0;
  const nextCount = currentCount < 2 ? 2 : 3;

  state.hintGroupTier = easiest.tier;
  state.hintItems = easiest.items.slice(0, nextCount);
  state.selectedTiles = state.hintItems.slice();

  return {
    tier: easiest.tier,
    count: nextCount,
    items: state.hintItems.slice(),
    message: nextCount === 2
      ? 'Hint: these 2 words belong in the same group'
      : 'Hint: these 3 words belong in the same group',
  };
}

export function buildConnectionsShareText(state) {
  const header = `Mum's Connections #${state.puzzleId}`;
  const rows = state.guessHistory.map((tierRow) =>
    tierRow.map((t) => TIER_EMOJI[t] || '⬜').join('')
  );
  return [header, ...rows].join('\n');
}

export function serializeConnectionsState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeConnectionsState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.puzzleId !== 'number') return null;
  if (!Array.isArray(raw.groups) || raw.groups.length !== 4) return null;
  if (!Array.isArray(raw.remainingTiles) || !Array.isArray(raw.solvedGroups)) return null;
  if (!['playing', 'won', 'lost'].includes(raw.status)) return null;
  return JSON.parse(JSON.stringify(raw));
}
