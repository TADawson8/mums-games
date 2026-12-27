export const NUM_COLUMNS = 10;
export const INITIAL_SCORE = 500;
export const WIN_RUNS = 8;
export const RUN_LENGTH = 13;
export const SUIT_LIST = ['spades', 'hearts', 'clubs', 'diamonds'];

export const RANK_LABELS = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
};

export function createSeededRng(seed = 123456789) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDeck(suitCount = 1) {
  const validSuits =
    suitCount === 4
      ? SUIT_LIST
      : suitCount === 2
        ? ['spades', 'hearts']
        : ['spades'];

  const decksPerSuit = 8 / validSuits.length;
  const deck = [];
  let idCounter = 1;

  for (const suit of validSuits) {
    for (let copy = 0; copy < decksPerSuit; copy += 1) {
      for (let rank = 1; rank <= 13; rank += 1) {
        deck.push({
          id: `c${idCounter}`,
          suit,
          rank,
          faceUp: false,
        });
        idCounter += 1;
      }
    }
  }

  return deck;
}

export function shuffle(cards, rng = Math.random) {
  const out = cards.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function createNewGame({ suitCount = 1, rng = Math.random } = {}) {
  const deck = shuffle(createDeck(suitCount), rng);
  const tableau = Array.from({ length: NUM_COLUMNS }, () => []);

  let cursor = 0;
  for (let col = 0; col < NUM_COLUMNS; col += 1) {
    const count = col < 4 ? 6 : 5;
    for (let row = 0; row < count; row += 1) {
      const card = { ...deck[cursor], faceUp: row === count - 1 };
      tableau[col].push(card);
      cursor += 1;
    }
  }

  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }));

  return {
    suitCount,
    tableau,
    stock,
    completedSets: [],
    score: INITIAL_SCORE,
    moves: 0,
    won: false,
    history: [],
  };
}

export function getMovableStack(state, colIndex, cardIndex) {
  if (
    !state ||
    colIndex < 0 ||
    colIndex >= NUM_COLUMNS ||
    !Array.isArray(state.tableau[colIndex])
  ) {
    return null;
  }

  const col = state.tableau[colIndex];
  if (cardIndex < 0 || cardIndex >= col.length) return null;
  if (!col[cardIndex].faceUp) return null;

  for (let i = cardIndex; i < col.length - 1; i += 1) {
    const curr = col[i];
    const next = col[i + 1];
    if (!curr.faceUp || !next.faceUp) return null;
    if (curr.suit !== next.suit) return null;
    if (curr.rank !== next.rank + 1) return null;
  }

  return col.slice(cardIndex);
}

export function canDrop(state, fromCol, cardIndex, toCol) {
  if (fromCol === toCol) return false;
  if (toCol < 0 || toCol >= NUM_COLUMNS) return false;

  const moving = getMovableStack(state, fromCol, cardIndex);
  if (!moving || moving.length === 0) return false;

  const targetCol = state.tableau[toCol];
  if (targetCol.length === 0) return true;

  const topTarget = targetCol[targetCol.length - 1];
  return topTarget.faceUp && topTarget.rank === moving[0].rank + 1;
}

function checkAndExtractCompletedRun(state, colIndex) {
  const col = state.tableau[colIndex];
  if (col.length < RUN_LENGTH) return null;

  const startIndex = col.length - RUN_LENGTH;
  const suit = col[startIndex].suit;
  if (!col[startIndex].faceUp || col[startIndex].rank !== 13) return null;

  for (let offset = 0; offset < RUN_LENGTH; offset += 1) {
    const card = col[startIndex + offset];
    if (!card.faceUp || card.suit !== suit || card.rank !== 13 - offset) {
      return null;
    }
  }

  const cards = col.splice(startIndex, RUN_LENGTH);
  state.completedSets.push({ suit, cards });
  state.score += 100;

  let flippedUnderneath = false;
  if (col.length > 0 && !col[col.length - 1].faceUp) {
    col[col.length - 1].faceUp = true;
    flippedUnderneath = true;
  }

  return { col: colIndex, suit, cards, flippedUnderneath };
}

export function moveStack(state, fromCol, cardIndex, toCol) {
  if (!canDrop(state, fromCol, cardIndex, toCol)) {
    return { ok: false, reason: 'invalid-move' };
  }

  const prevScore = state.score;
  const prevMoves = state.moves;
  const prevWon = state.won;

  const sourceCol = state.tableau[fromCol];
  const targetCol = state.tableau[toCol];
  const movedCards = sourceCol.splice(cardIndex);
  targetCol.push(...movedCards);

  let flippedSource = false;
  if (sourceCol.length > 0 && !sourceCol[sourceCol.length - 1].faceUp) {
    sourceCol[sourceCol.length - 1].faceUp = true;
    flippedSource = true;
  }

  state.moves += 1;
  state.score = Math.max(0, state.score - 1);

  const completedRun = checkAndExtractCompletedRun(state, toCol);
  state.won = state.completedSets.length === WIN_RUNS;

  state.history.push({
    type: 'move',
    fromCol,
    toCol,
    count: movedCards.length,
    flippedSource,
    completedRun: completedRun
      ? {
          col: completedRun.col,
          suit: completedRun.suit,
          flippedUnderneath: completedRun.flippedUnderneath,
        }
      : null,
    prevScore,
    prevMoves,
    prevWon,
  });

  return {
    ok: true,
    movedCards,
    flippedSource,
    completedRun,
    won: state.won,
  };
}

export function canDealFromStock(state) {
  if (!state || state.stock.length < NUM_COLUMNS) {
    return { ok: false, reason: 'empty-stock', emptyCols: [] };
  }

  const emptyCols = [];
  for (let col = 0; col < NUM_COLUMNS; col += 1) {
    if (state.tableau[col].length === 0) {
      emptyCols.push(col);
    }
  }

  if (emptyCols.length > 0) {
    return { ok: false, reason: 'empty-column', emptyCols };
  }

  return { ok: true, emptyCols: [] };
}

export function dealFromStock(state) {
  const check = canDealFromStock(state);
  if (!check.ok) return check;

  const prevScore = state.score;
  const prevMoves = state.moves;
  const prevWon = state.won;

  const dealtCards = [];
  for (let col = 0; col < NUM_COLUMNS; col += 1) {
    const card = state.stock.pop();
    card.faceUp = true;
    state.tableau[col].push(card);
    dealtCards.push({ col, card });
  }

  state.moves += 1;

  const completedRuns = [];
  for (let col = 0; col < NUM_COLUMNS; col += 1) {
    const run = checkAndExtractCompletedRun(state, col);
    if (run) {
      completedRuns.push(run);
    }
  }

  state.won = state.completedSets.length === WIN_RUNS;

  state.history.push({
    type: 'deal',
    completedRuns: completedRuns.map((run) => ({
      col: run.col,
      suit: run.suit,
      flippedUnderneath: run.flippedUnderneath,
    })),
    prevScore,
    prevMoves,
    prevWon,
  });

  return {
    ok: true,
    dealtCards,
    completedRuns,
    won: state.won,
  };
}

function restoreCompletedRun(state, runMeta) {
  const completed = state.completedSets.pop();
  if (!completed) return;
  const col = state.tableau[runMeta.col];
  if (runMeta.flippedUnderneath && col.length > 0) {
    col[col.length - 1].faceUp = false;
  }
  col.push(...completed.cards);
}

export function undo(state) {
  if (!state || state.history.length === 0) {
    return { ok: false, reason: 'empty-history' };
  }

  const entry = state.history.pop();

  if (entry.type === 'move') {
    if (entry.completedRun) {
      restoreCompletedRun(state, entry.completedRun);
    }

    const targetCol = state.tableau[entry.toCol];
    const sourceCol = state.tableau[entry.fromCol];
    const movedBack = targetCol.splice(targetCol.length - entry.count, entry.count);

    if (entry.flippedSource && sourceCol.length > 0) {
      sourceCol[sourceCol.length - 1].faceUp = false;
    }

    sourceCol.push(...movedBack);
  } else if (entry.type === 'deal') {
    for (let i = entry.completedRuns.length - 1; i >= 0; i -= 1) {
      restoreCompletedRun(state, entry.completedRuns[i]);
    }

    for (let col = NUM_COLUMNS - 1; col >= 0; col -= 1) {
      const card = state.tableau[col].pop();
      if (card) {
        card.faceUp = false;
        state.stock.push(card);
      }
    }
  }

  state.score = entry.prevScore;
  state.moves = entry.prevMoves;
  state.won = entry.prevWon;

  return { ok: true, entry };
}

export function getTrailingRunLength(col) {
  if (!Array.isArray(col) || col.length === 0) return 0;
  let len = 1;
  for (let i = col.length - 1; i > 0; i -= 1) {
    const curr = col[i];
    const prev = col[i - 1];
    if (!curr.faceUp || !prev.faceUp) break;
    if (prev.suit !== curr.suit || prev.rank !== curr.rank + 1) break;
    len += 1;
  }
  return len;
}

export function getDealsRemaining(state) {
  if (!state || !Array.isArray(state.stock)) return 0;
  return Math.floor(state.stock.length / NUM_COLUMNS);
}

export function serializeState(state) {
  return JSON.parse(JSON.stringify(state));
}

function isValidCard(card) {
  return (
    card &&
    typeof card.id === 'string' &&
    typeof card.suit === 'string' &&
    typeof card.rank === 'number' &&
    card.rank >= 1 &&
    card.rank <= 13 &&
    typeof card.faceUp === 'boolean'
  );
}

export function deserializeState(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Array.isArray(raw.tableau) || raw.tableau.length !== NUM_COLUMNS) return null;
  if (!Array.isArray(raw.stock) || !Array.isArray(raw.completedSets)) return null;
  if (!Array.isArray(raw.history)) return null;

  for (const col of raw.tableau) {
    if (!Array.isArray(col) || !col.every(isValidCard)) return null;
  }
  if (!raw.stock.every(isValidCard)) return null;

  return JSON.parse(JSON.stringify(raw));
}
