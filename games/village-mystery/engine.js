import { getDayIndex, getLocalDateKey, seededShuffle } from '../../shared/js/daily.js';
import { CAPERS, ITEMS, LOCATIONS, SUSPECTS } from './themes.js';

export const MYSTERY_EPOCH = '2026-12-27';

function permutations(n) {
  const result = [];
  const arr = Array.from({ length: n }, (_, i) => i);
  const permute = (k) => {
    if (k === n) {
      result.push(arr.slice());
      return;
    }
    for (let i = k; i < n; i += 1) {
      [arr[k], arr[i]] = [arr[i], arr[k]];
      permute(k + 1);
      [arr[k], arr[i]] = [arr[i], arr[k]];
    }
  };
  permute(0);
  return result;
}

const WORLD_CACHE = new Map();

export function enumerateWorlds(n) {
  if (WORLD_CACHE.has(n)) return WORLD_CACHE.get(n);
  const perms = permutations(n);
  const worlds = [];
  for (const locOf of perms) {
    for (const itemOf of perms) {
      worlds.push({ locOf, itemOf });
    }
  }
  WORLD_CACHE.set(n, worlds);
  return worlds;
}

export function clueMatchesWorld(clue, world) {
  const { locOf, itemOf } = world;
  switch (clue.type) {
    case 'SL_YES':
      return locOf[clue.s] === clue.l;
    case 'SL_NO':
      return locOf[clue.s] !== clue.l;
    case 'SI_YES':
      return itemOf[clue.s] === clue.i;
    case 'SI_NO':
      return itemOf[clue.s] !== clue.i;
    case 'IL_YES': {
      const owner = itemOf.indexOf(clue.i);
      return locOf[owner] === clue.l;
    }
    case 'IL_NO': {
      const owner = itemOf.indexOf(clue.i);
      return locOf[owner] !== clue.l;
    }
    case 'EITHER_SL':
      return locOf[clue.s] === clue.l1 || locOf[clue.s] === clue.l2;
    case 'NEITHER_SI':
      return itemOf[clue.s1] !== clue.i && itemOf[clue.s2] !== clue.i;
    default:
      return true;
  }
}

export function countMatchingWorlds(n, clues) {
  const worlds = enumerateWorlds(n);
  let count = 0;
  for (const w of worlds) {
    let ok = true;
    for (let k = 0; k < clues.length; k += 1) {
      if (!clueMatchesWorld(clues[k], w)) {
        ok = false;
        break;
      }
    }
    if (ok) count += 1;
  }
  return count;
}

function formatClue(clue, suspects, locations, items) {
  switch (clue.type) {
    case 'SL_YES':
      return `${suspects[clue.s].name} was spotted at the ${locations[clue.l].name}.`;
    case 'SL_NO':
      return `${suspects[clue.s].name} was definitely not at the ${locations[clue.l].name}.`;
    case 'SI_YES':
      return `${suspects[clue.s].name} was carrying the ${items[clue.i].name}.`;
    case 'SI_NO':
      return `${suspects[clue.s].name} did not have the ${items[clue.i].name}.`;
    case 'IL_YES':
      return `The person with the ${items[clue.i].name} was at the ${locations[clue.l].name}.`;
    case 'IL_NO':
      return `The ${items[clue.i].name} was nowhere near the ${locations[clue.l].name}.`;
    case 'EITHER_SL':
      return `${suspects[clue.s].name} was either at the ${locations[clue.l1].name} or the ${locations[clue.l2].name}.`;
    case 'NEITHER_SI':
      return `Neither ${suspects[clue.s1].name} nor ${suspects[clue.s2].name} brought the ${items[clue.i].name}.`;
    default:
      return '';
  }
}

function buildCandidateClues(n, world, culpritIdx, sceneType, seed) {
  const clues = [];
  const { locOf, itemOf } = world;
  const culpritLoc = locOf[culpritIdx];
  const culpritItem = itemOf[culpritIdx];

  // Cross-links between Item and Location (most fun for logic grids!)
  for (let i = 0; i < n; i += 1) {
    const owner = itemOf.indexOf(i);
    const trueLoc = locOf[owner];
    for (let l = 0; l < n; l += 1) {
      if (l === trueLoc) {
        clues.push({ type: 'IL_YES', i, l, weight: 95 });
      } else {
        clues.push({ type: 'IL_NO', i, l, weight: 78 });
      }
    }
  }

  // Suspect <-> Location clues (ban trivial culprit giveaway when sceneClue names culpritLoc!)
  for (let s = 0; s < n; s += 1) {
    for (let l = 0; l < n; l += 1) {
      if (l === locOf[s]) {
        if (sceneType === 'loc' && s === culpritIdx && l === culpritLoc) continue;
        clues.push({ type: 'SL_YES', s, l, weight: 58 });
      } else {
        clues.push({ type: 'SL_NO', s, l, weight: 82 });
      }
    }
  }

  // Suspect <-> Item clues (ban trivial culprit giveaway when sceneClue names culpritItem!)
  for (let s = 0; s < n; s += 1) {
    for (let i = 0; i < n; i += 1) {
      if (i === itemOf[s]) {
        if (sceneType === 'item' && s === culpritIdx && i === culpritItem) continue;
        clues.push({ type: 'SI_YES', s, i, weight: 60 });
      } else {
        clues.push({ type: 'SI_NO', s, i, weight: 84 });
      }
    }
  }

  // Either/Or location clues (fun deduction!)
  for (let s = 0; s < n; s += 1) {
    const trueL = locOf[s];
    const others = [];
    for (let l = 0; l < n; l += 1) {
      if (l !== trueL) others.push(l);
    }
    const falseL = others[(seed + s) % others.length];
    const pair = [trueL, falseL].sort((a, b) => a - b);
    clues.push({ type: 'EITHER_SL', s, l1: pair[0], l2: pair[1], weight: 88 });
  }

  // Neither-had-item clues
  for (let i = 0; i < n; i += 1) {
    const owner = itemOf.indexOf(i);
    const notOwners = [];
    for (let s = 0; s < n; s += 1) {
      if (s !== owner) notOwners.push(s);
    }
    if (notOwners.length >= 2) {
      const s1 = notOwners[0];
      const s2 = notOwners[(seed + i) % (notOwners.length - 1) + 1];
      clues.push({ type: 'NEITHER_SI', s1, s2, i, weight: 86 });
    }
  }

  return seededShuffle(clues, seed + 4099).sort((a, b) => b.weight - a.weight);
}

export function generateMystery({
  size = 3,
  seed = 1001,
  puzzleNumber = 1,
  mode = 'daily',
  dateKey = null,
} = {}) {
  const n = size === 4 ? 4 : 3;
  const suspects = seededShuffle(SUSPECTS, seed * 31 + 7).slice(0, n);
  const locations = seededShuffle(LOCATIONS, seed * 53 + 13).slice(0, n);
  const items = seededShuffle(ITEMS, seed * 97 + 29).slice(0, n);
  const caper = CAPERS[Math.abs(seed) % CAPERS.length];

  const locOf = seededShuffle(Array.from({ length: n }, (_, i) => i), seed * 19 + 3);
  const itemOf = seededShuffle(Array.from({ length: n }, (_, i) => i), seed * 41 + 11);
  const world = { locOf, itemOf };

  const culpritIdx = Math.abs(seed * 17 + 5) % n;
  const culpritLoc = locOf[culpritIdx];
  const culpritItem = itemOf[culpritIdx];
  const sceneType = Math.abs(seed) % 2 === 0 ? 'loc' : 'item';
  const sceneTargetIdx = sceneType === 'loc' ? culpritLoc : culpritItem;
  const sceneClue = sceneType === 'loc'
    ? caper.sceneLoc(locations[culpritLoc].name)
    : caper.sceneItem(items[culpritItem].name);

  // Greedy selection to reach exactly 1 matching world
  const candidates = buildCandidateClues(n, world, culpritIdx, sceneType, seed);
  let remaining = enumerateWorlds(n).slice();
  const chosen = [];

  for (const clue of candidates) {
    if (remaining.length <= 1) break;
    const filtered = remaining.filter((w) => clueMatchesWorld(clue, w));
    if (filtered.length < remaining.length && filtered.length >= 1) {
      chosen.push(clue);
      remaining = filtered;
    }
  }

  // Minimality prune: remove any clue not needed for uniqueness
  for (let i = chosen.length - 1; i >= 0; i -= 1) {
    const trial = chosen.filter((_, idx) => idx !== i);
    if (countMatchingWorlds(n, trial) === 1) {
      chosen.splice(i, 1);
    }
  }

  // Attach crisp British English text
  const clues = chosen.map((c, idx) => ({
    ...c,
    id: idx,
    text: formatClue(c, suspects, locations, items),
  }));

  return {
    puzzleNumber,
    mode,
    size: n,
    seed,
    dateKey: dateKey || getLocalDateKey(),
    caperTitle: caper.title,
    intro: caper.intro,
    sceneClue,
    sceneType,
    sceneTargetIdx,
    wrapUp: caper.wrapUp(
      suspects[culpritIdx].name,
      locations[culpritLoc].name,
      items[culpritItem].name
    ),
    suspects,
    locations,
    items,
    clues,
    solution: {
      locOf,
      itemOf,
      culpritIdx,
      culpritLoc,
      culpritItem,
    },
  };
}

export function getDailyMystery(size = 3, date = new Date()) {
  const n = size === 4 ? 4 : 3;
  const dayIndex = getDayIndex(MYSTERY_EPOCH, date);
  const dateKey = getLocalDateKey(date);
  const seed = (dayIndex + 1) * 997 + (n === 4 ? 50000 : 10000);
  return generateMystery({
    size: n,
    seed,
    puzzleNumber: dayIndex + 1,
    mode: 'daily',
    dateKey,
  });
}

function makeEmptyMatrix(n) {
  return Array.from({ length: n }, () => Array(n).fill(0));
}

export const TUTORIAL_STEPS = [
  {
    subgrid: 'il',
    r: 1,
    c: 2,
    target: 1,
    text: 'Start with Clue 1 in the bottom <strong>Items × Locations</strong> grid: tap <strong>Teapot × Conservatory</strong> twice to place a <strong>✓</strong>. (The <strong>✕</strong> marks fill in automatically!)',
  },
  {
    subgrid: 'si',
    r: 0,
    c: 1,
    target: 1,
    text: 'Clue 3 says neither Chef Plum nor Lady Bramble brought the Silver Teapot — so <strong>Rev. Finch</strong> must have it! Tap <strong>Finch × Teapot</strong> twice to place <strong>✓</strong>.',
  },
  {
    subgrid: 'sl',
    r: 0,
    c: 2,
    target: 1,
    text: 'Now connect the grids! Finch has the Teapot, and the Teapot is in the Conservatory — tap <strong>Finch × Conservatory</strong> twice to mark <strong>✓</strong>.',
  },
  {
    subgrid: 'sl',
    r: 1,
    c: 0,
    target: -1,
    text: 'Clue 2 says Chef Plum was not at the Potting Shed. Tap <strong>Plum × Shed</strong> once for <strong>✕</strong> — that leaves Plum in the Tearoom and Lady Bramble in the Shed!',
  },
  {
    subgrid: null,
    r: -1,
    c: -1,
    target: null,
    text: 'Now check the gold <strong>Scene Clue</strong> (jam smudges on the Silver Teapot): pick <strong>Rev. Finch • Conservatory • Silver Teapot</strong> below and tap <strong>Accuse!</strong>',
  },
];

export function createTutorialMystery() {
  const suspects = [
    { id: 'finch', name: 'Rev. Finch', short: 'Finch', icon: '⛪', role: 'Village vicar & bell-ringer' },
    { id: 'plum', name: 'Chef Plum', short: 'Plum', icon: '🧁', role: 'Star baker at the village fête' },
    { id: 'bramble', name: 'Lady Bramble', short: 'Lady B', icon: '👒', role: 'Head of the Flower Show' },
  ];
  const locations = [
    { id: 'potting_shed', name: 'Potting Shed', short: 'Shed', icon: '🪴' },
    { id: 'tearoom', name: 'Village Tearoom', short: 'Tearoom', icon: '☕' },
    { id: 'conservatory', name: 'Conservatory', short: 'Conserv.', icon: '🌿' },
  ];
  const items = [
    { id: 'trowel', name: 'Brass Trowel', short: 'Trowel', icon: '⛏️' },
    { id: 'teapot', name: 'Silver Teapot', short: 'Teapot', icon: '🫖' },
    { id: 'secateurs', name: 'Secateurs', short: 'Shears', icon: '✂️' },
  ];
  const clues = [
    { id: 0, type: 'IL_YES', i: 1, l: 2, text: 'The person with the Silver Teapot was at the Conservatory.' },
    { id: 1, type: 'SL_NO', s: 1, l: 0, text: 'Chef Plum was definitely not at the Potting Shed.' },
    { id: 2, type: 'NEITHER_SI', s1: 1, s2: 2, i: 1, text: 'Neither Chef Plum nor Lady Bramble brought the Silver Teapot.' },
    { id: 3, type: 'IL_YES', i: 0, l: 1, text: 'The person with the Brass Trowel was at the Village Tearoom.' },
  ];
  return {
    puzzleNumber: 0,
    mode: 'tutorial',
    size: 3,
    seed: 0,
    dateKey: getLocalDateKey(),
    caperTitle: 'Tutorial: The Missing Jam Tart',
    intro: 'A quick 1-minute practice case to show how the three tick-and-cross grids connect together!',
    sceneClue: 'Raspberry jam smudges were found on the Silver Teapot.',
    sceneType: 'item',
    sceneTargetIdx: 1,
    wrapUp: 'Rev. Finch was sneaking the jam tart in the Conservatory beside the Silver Teapot! You’re ready to solve today’s real mystery.',
    suspects,
    locations,
    items,
    clues,
    solution: {
      locOf: [2, 1, 0],
      itemOf: [1, 0, 2],
      culpritIdx: 0,
      culpritLoc: 2,
      culpritItem: 1,
    },
  };
}

export function getTutorialStepIndex(state) {
  if (!state || state.puzzle?.mode !== 'tutorial') return -1;
  for (let i = 0; i < TUTORIAL_STEPS.length; i += 1) {
    const step = TUTORIAL_STEPS[i];
    if (!step.subgrid) return i;
    const val = state.grid[step.subgrid]?.[step.r]?.[step.c];
    if (val !== step.target) return i;
  }
  return TUTORIAL_STEPS.length - 1;
}

export function createMysteryState(puzzle) {
  const n = puzzle.size;
  return {
    gridVersion: 2,
    puzzle,
    grid: {
      sl: makeEmptyMatrix(n),
      si: makeEmptyMatrix(n),
      il: makeEmptyMatrix(n),
    },
    crossedClues: [],
    accusation: { suspect: null, location: null, item: null },
    attempts: 0,
    hintsUsed: 0,
    history: [],
    status: 'playing', // 'playing' | 'won'
    lastFeedback: null,
  };
}

function cloneGrid(grid) {
  return {
    sl: grid.sl.map((row) => row.slice()),
    si: grid.si.map((row) => row.slice()),
    il: grid.il.map((row) => row.slice()),
  };
}

function setCellWithAutoCross(matrix, r, c, value, autoCross) {
  matrix[r][c] = value;
  if (value === 1 && autoCross) {
    const n = matrix.length;
    for (let k = 0; k < n; k += 1) {
      if (k !== c && matrix[r][k] === 0) matrix[r][k] = -1;
      if (k !== r && matrix[k][c] === 0) matrix[k][c] = -1;
    }
  }
}

export function toggleGridCell(state, subgrid, r, c, { autoCross = true } = {}) {
  if (!state || state.status !== 'playing') return null;
  const matrix = state.grid[subgrid];
  if (!matrix || !matrix[r] || matrix[r][c] === undefined) return null;

  state.history.push(cloneGrid(state.grid));
  if (state.history.length > 80) state.history.shift();

  const curr = matrix[r][c];
  // Cycle: blank (0) -> cross (-1) -> tick (1) -> blank (0)
  const next = curr === 0 ? -1 : curr === -1 ? 1 : 0;
  setCellWithAutoCross(matrix, r, c, next, autoCross);
  return next;
}

export function undoGridStep(state) {
  if (!state || state.history.length === 0) return false;
  state.grid = state.history.pop();
  return true;
}

export function clearGrid(state) {
  if (!state || state.status !== 'playing') return;
  state.history.push(cloneGrid(state.grid));
  const n = state.puzzle.size;
  state.grid = {
    sl: makeEmptyMatrix(n),
    si: makeEmptyMatrix(n),
    il: makeEmptyMatrix(n),
  };
}

export function toggleClueCrossed(state, clueIndex) {
  if (!state) return;
  const pos = state.crossedClues.indexOf(clueIndex);
  if (pos === -1) state.crossedClues.push(clueIndex);
  else state.crossedClues.splice(pos, 1);
}

function isCellTrueInSolution(solution, subgrid, r, c) {
  if (subgrid === 'sl') return solution.locOf[r] === c;
  if (subgrid === 'si') return solution.itemOf[r] === c;
  if (subgrid === 'il') {
    const owner = solution.itemOf.indexOf(r);
    return solution.locOf[owner] === c;
  }
  return false;
}

export function getLogicHint(state, { autoCross = true } = {}) {
  if (!state || state.status !== 'playing') return null;
  const { size, solution, suspects, locations, items } = state.puzzle;
  const subgrids = ['sl', 'si', 'il'];

  // 1. Check for any incorrect user mark first
  for (const sg of subgrids) {
    const m = state.grid[sg];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const val = m[r][c];
        if (val === 0) continue;
        const shouldBeTrue = isCellTrueInSolution(solution, sg, r, c);
        if ((val === 1 && !shouldBeTrue) || (val === -1 && shouldBeTrue)) {
          return {
            type: 'mistake',
            subgrid: sg,
            r,
            c,
            message: 'Hmm — check the highlighted square against the clues!',
          };
        }
      }
    }
  }

  // 2. Otherwise reveal one true unmarked square
  for (const sg of subgrids) {
    const m = state.grid[sg];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (m[r][c] === 0 && isCellTrueInSolution(solution, sg, r, c)) {
          state.history.push(cloneGrid(state.grid));
          setCellWithAutoCross(m, r, c, 1, autoCross);
          state.hintsUsed += 1;

          const message =
            sg === 'sl'
              ? `Hint: ${suspects[r].name} was at the ${locations[c].name}.`
              : sg === 'si'
                ? `Hint: ${suspects[r].name} had the ${items[c].name}.`
                : `Hint: The ${items[r].name} was at the ${locations[c].name}.`;

          return { type: 'deduce', subgrid: sg, r, c, message };
        }
      }
    }
  }

  return {
    type: 'ready',
    subgrid: null,
    r: -1,
    c: -1,
    message: 'Your grid is complete! Pick Who, Where, and With What below.',
  };
}

export function fillSolvedGrid(state) {
  const { size, solution } = state.puzzle;
  for (const sg of ['sl', 'si', 'il']) {
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        state.grid[sg][r][c] = isCellTrueInSolution(solution, sg, r, c) ? 1 : -1;
      }
    }
  }
}

export function submitAccusation(state, { suspect, location, item }) {
  if (!state || state.status !== 'playing') return { ok: false, reason: 'finished' };
  if (suspect === null || location === null || item === null) {
    return { ok: false, reason: 'incomplete', message: 'Choose a suspect, location, and item first.' };
  }

  const { solution } = state.puzzle;
  state.attempts += 1;
  state.accusation = { suspect, location, item };

  let correctCount = 0;
  if (suspect === solution.culpritIdx) correctCount += 1;
  if (location === solution.culpritLoc) correctCount += 1;
  if (item === solution.culpritItem) correctCount += 1;

  if (correctCount === 3) {
    state.status = 'won';
    fillSolvedGrid(state);
    state.lastFeedback = 'Case closed!';
    return { ok: true, won: true, correctCount: 3, attempts: state.attempts };
  }

  const msg =
    correctCount === 2
      ? 'So close! 2 of 3 are right — double-check your grid.'
      : correctCount === 1
        ? '1 of 3 is right — keep deducing from the clues!'
        : 'None of those match — try checking the scene clue again.';
  state.lastFeedback = msg;
  return { ok: true, won: false, correctCount, attempts: state.attempts, message: msg };
}

export function buildMysteryShareText(state) {
  const { mode, puzzleNumber, size, caperTitle } = state.puzzle;
  const label = size === 4 ? 'Sleuth 4×4' : 'Gentle 3×3';
  const title = mode === 'daily'
    ? `Mum's Village Mystery #${puzzleNumber} (${label})`
    : `Mum's Village Mystery (${label})`;
  const tries = state.attempts === 1 ? '1 accusation' : `${state.attempts} accusations`;
  return `${title}\n🔍 ${caperTitle}\n✅ Solved in ${tries}!`;
}

export function serializeMysteryState(state) {
  return JSON.parse(JSON.stringify(state));
}

export function deserializeMysteryState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!raw.puzzle || !raw.grid || !raw.puzzle.solution) return null;
  if (!['playing', 'won'].includes(raw.status)) return null;
  const copy = JSON.parse(JSON.stringify(raw));
  // Repair any older saved game created before the Items x Locations row fix
  if (copy.gridVersion !== 2) {
    const n = copy.puzzle.size || 3;
    copy.grid.il = makeEmptyMatrix(n);
    copy.history = [];
    copy.gridVersion = 2;
  }
  return copy;
}
