import {
  INITIAL_SCORE,
  NUM_COLUMNS,
  canDealFromStock,
  canDrop,
  createDeck,
  createNewGame,
  createSeededRng,
  dealFromStock,
  deserializeState,
  getMovableStack,
  moveStack,
  serializeState,
  undo,
} from '../games/spider-solitaire/engine.js';
import { findHints } from '../games/spider-solitaire/hints.js';
import { getJSON, remove, setJSON } from '../shared/js/storage.js';
import { hasActiveSpiderGame, saveGame } from '../games/spider-solitaire/storage.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`${message} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

function card(id, rank, faceUp = true, suit = 'spades') {
  return { id, suit, rank, faceUp };
}

function makeEmptyState() {
  return {
    suitCount: 1,
    tableau: Array.from({ length: NUM_COLUMNS }, () => []),
    stock: [],
    completedSets: [],
    score: INITIAL_SCORE,
    moves: 0,
    won: false,
    history: [],
  };
}

function makeRun(prefix, fromRank, toRank, faceUp = true, suit = 'spades') {
  const out = [];
  for (let r = fromRank; r >= toRank; r -= 1) {
    out.push(card(`${prefix}_${r}`, r, faceUp, suit));
  }
  return out;
}

export const TESTS = [
  {
    name: '1. Deck has 104 Spade cards (8 copies of each rank 1..13)',
    fn() {
      const deck = createDeck(1);
      assertEqual(deck.length, 104, 'Deck length');
      const counts = new Map();
      const ids = new Set();
      for (const c of deck) {
        assertEqual(c.suit, 'spades', 'Card suit');
        assert(!ids.has(c.id), `Duplicate card id ${c.id}`);
        ids.add(c.id);
        counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
      }
      for (let r = 1; r <= 13; r += 1) {
        assertEqual(counts.get(r), 8, `Rank ${r} count`);
      }
    },
  },
  {
    name: '2. Initial deal creates 10 columns (4x6 + 6x5 = 54) and 50 stock cards',
    fn() {
      const state = createNewGame({ rng: createSeededRng(42) });
      assertEqual(state.tableau.length, 10, 'Tableau column count');
      assertEqual(state.stock.length, 50, 'Stock length');
      assertEqual(state.score, 500, 'Initial score');
      assertEqual(state.moves, 0, 'Initial moves');
      assertEqual(state.won, false, 'Initial won flag');

      let totalTableau = 0;
      let faceUpCount = 0;
      for (let col = 0; col < 10; col += 1) {
        const expectedLen = col < 4 ? 6 : 5;
        assertEqual(state.tableau[col].length, expectedLen, `Column ${col} length`);
        totalTableau += state.tableau[col].length;
        state.tableau[col].forEach((c, idx) => {
          const isTop = idx === state.tableau[col].length - 1;
          assertEqual(c.faceUp, isTop, `Column ${col} card ${idx} faceUp`);
          if (c.faceUp) faceUpCount += 1;
        });
      }
      assertEqual(totalTableau, 54, 'Total tableau cards');
      assertEqual(faceUpCount, 10, 'Initial face-up cards');
    },
  },
  {
    name: '3. getMovableStack validates face-up consecutive descending same-suit stacks',
    fn() {
      const state = makeEmptyState();
      state.tableau[0] = [
        card('a', 9, false),
        card('b', 8, true),
        card('c', 7, true),
        card('d', 6, true),
      ];
      state.tableau[1] = [card('e', 9, true), card('f', 7, true)];

      assertEqual(getMovableStack(state, 0, 0), null, 'Face-down card not movable');
      const fullStack = getMovableStack(state, 0, 1);
      assert(fullStack && fullStack.length === 3, '8-7-6 stack movable');
      const partial = getMovableStack(state, 0, 2);
      assert(partial && partial.length === 2, '7-6 sub-stack movable');
      assertEqual(getMovableStack(state, 1, 0), null, 'Broken 9-7 sequence not movable');
      assert(getMovableStack(state, 1, 1)?.length === 1, 'Top card of broken column movable');
    },
  },
  {
    name: '4. canDrop checks rank - 1, empty columns, and rejects same column',
    fn() {
      const state = makeEmptyState();
      state.tableau[0] = [card('a', 7, true), card('b', 6, true)];
      state.tableau[1] = [card('c', 8, true)];
      state.tableau[2] = [card('d', 9, true)];
      // col 3 is empty

      assertEqual(canDrop(state, 0, 0, 0), false, 'Cannot drop on same column');
      assertEqual(canDrop(state, 0, 0, 1), true, '7-6 drops onto 8');
      assertEqual(canDrop(state, 0, 0, 2), false, '7-6 cannot drop onto 9');
      assertEqual(canDrop(state, 0, 0, 3), true, '7-6 drops onto empty column');
      assertEqual(canDrop(state, 0, 1, 1), false, '6 cannot drop onto 8');
    },
  },
  {
    name: '5. moveStack flips newly exposed face-down card and undo restores exactly',
    fn() {
      const state = makeEmptyState();
      state.tableau[0] = [card('down', 12, false), card('m7', 7, true), card('m6', 6, true)];
      state.tableau[1] = [card('t8', 8, true)];

      const before = serializeState(state);
      const res = moveStack(state, 0, 1, 1);
      assertEqual(res.ok, true, 'Move ok');
      assertEqual(res.flippedSource, true, 'Source flipped');
      assertEqual(state.tableau[0].length, 1, 'Source length');
      assertEqual(state.tableau[0][0].faceUp, true, 'Exposed card now face-up');
      assertEqual(state.tableau[1].length, 3, 'Target length');
      assertEqual(state.moves, 1, 'Moves incremented');
      assertEqual(state.score, 499, 'Score decremented');

      const u = undo(state);
      assertEqual(u.ok, true, 'Undo ok');
      assertEqual(JSON.stringify(state), JSON.stringify(before), 'State restored identically');
    },
  },
  {
    name: '6. Completing K->A extracts 13 cards, adds +100, flips underneath, and undo reverses',
    fn() {
      const state = makeEmptyState();
      state.tableau[0] = [card('hidden', 4, false), ...makeRun('run', 13, 3, true)];
      state.tableau[1] = makeRun('tail', 2, 1, true);

      const before = serializeState(state);
      const res = moveStack(state, 1, 0, 0);
      assertEqual(res.ok, true, 'Completing move ok');
      assert(res.completedRun !== null, 'Completed run detected');
      assertEqual(state.completedSets.length, 1, 'Completed set stored');
      assertEqual(state.tableau[0].length, 1, 'Only hidden card left');
      assertEqual(state.tableau[0][0].faceUp, true, 'Card underneath flipped');
      assertEqual(state.score, 599, 'Score -1 + 100 = 599');
      assertEqual(state.won, false, 'Not won with 1 run');

      undo(state);
      assertEqual(JSON.stringify(state), JSON.stringify(before), 'Undo restored completed run exactly');
    },
  },
  {
    name: '7. Completing 8th run sets won=true and undo sets won=false',
    fn() {
      const state = makeEmptyState();
      for (let i = 0; i < 7; i += 1) {
        state.completedSets.push({ suit: 'spades', cards: makeRun(`w${i}`, 13, 1, true) });
      }
      state.tableau[0] = makeRun('lastA', 13, 2, true);
      state.tableau[1] = [card('lastAce', 1, true)];

      const res = moveStack(state, 1, 0, 0);
      assertEqual(res.won, true, 'Won on 8th run');
      assertEqual(state.won, true, 'state.won true');
      assertEqual(state.completedSets.length, 8, '8 completed runs');

      undo(state);
      assertEqual(state.won, false, 'Undo reverts won to false');
      assertEqual(state.completedSets.length, 7, 'Undo restores 7 completed runs');
    },
  },
  {
    name: '8. dealFromStock blocks on empty column, completes runs on deal, and undo restores stock order',
    fn() {
      const state = makeEmptyState();
      for (let c = 0; c < NUM_COLUMNS; c += 1) {
        if (c !== 4) {
          state.tableau[c] = [card(`b${c}`, 5, true)];
        }
      }
      state.stock = makeRun('st', 10, 1, false);

      const blocked = canDealFromStock(state);
      assertEqual(blocked.ok, false, 'Deal blocked when column 4 empty');
      assertEqual(blocked.reason, 'empty-column', 'Blocked reason');

      // Fill col 0 with K..2 so dealing Ace to col 0 completes a run!
      state.tableau[0] = [card('under', 9, false), ...makeRun('pre', 13, 2, true)];
      state.tableau[4] = [card('b4', 5, true)];
      // Stock is popped from end, so last element (index 9) goes to col 0
      state.stock = [
        card('s9', 10, false),
        card('s8', 9, false),
        card('s7', 8, false),
        card('s6', 7, false),
        card('s5', 6, false),
        card('s4', 5, false),
        card('s3', 4, false),
        card('s2', 3, false),
        card('s1', 2, false),
        card('s0_ace', 1, false),
      ];

      const before = serializeState(state);
      const dealt = dealFromStock(state);
      assertEqual(dealt.ok, true, 'Deal ok');
      assertEqual(state.stock.length, 0, 'Stock emptied');
      assertEqual(dealt.completedRuns.length, 1, 'Completed run triggered by deal');
      assertEqual(state.completedSets.length, 1, '1 completed run stored');
      assertEqual(state.tableau[0].length, 1, 'Only under card left in col 0');
      assertEqual(state.tableau[0][0].faceUp, true, 'Under card flipped after deal completion');

      undo(state);
      assertEqual(JSON.stringify(state), JSON.stringify(before), 'Undo restores stock and tableau identically');
    },
  },
  {
    name: '9. findHints prioritizes completions & uncovering face-down cards, skips pointless shuffles, falls back to deal',
    fn() {
      // Pointless empty column shuffle should be skipped and fall back to deal
      const s1 = makeEmptyState();
      s1.tableau[0] = [card('k0', 13, true)];
      s1.tableau[1] = [card('q1', 12, true)];
      s1.tableau[2] = [card('j2', 11, true)];
      for (let c = 3; c < 9; c += 1) {
        s1.tableau[c] = [card(`d${c}`, 2, true)];
      }
      // All 10 filled -> no empty col; make col 9 empty and put stock
      s1.stock = makeRun('st', 10, 1, false);
      const s1Hints = findHints(s1);
      assert(s1Hints.length > 0, 'Hint produced');
      assertEqual(s1Hints[0].fromCol, 1, 'Suggests merging Q onto K (col 1 -> col 0)');
      assertEqual(s1Hints[0].toCol, 0, 'Target col 0');

      // Prefer uncovering face-down card over simple merge
      const s2 = makeEmptyState();
      s2.tableau[0] = [card('t8', 8, true)];
      s2.tableau[1] = [card('f7', 7, true)];
      s2.tableau[2] = [card('down', 12, false), card('f7b', 7, true)];
      const s2Hints = findHints(s2);
      assertEqual(s2Hints[0].fromCol, 2, 'Prefers move that uncovers face-down card');
      assertEqual(s2Hints[0].toCol, 0, 'Moves onto matching 8');

      // Fallback to deal when no productive tableau moves exist
      const s3 = makeEmptyState();
      for (let c = 0; c < NUM_COLUMNS; c += 1) {
        s3.tableau[c] = [card(`x${c}`, 5, true)];
      }
      s3.stock = makeRun('st', 10, 1, false);
      const s3Hints = findHints(s3);
      assertEqual(s3Hints[0].type, 'deal', 'Suggests dealing when stuck');
    },
  },
  {
    name: '10. serializeState / deserializeState round-trips full game state including undo history',
    fn() {
      const state = createNewGame({ rng: createSeededRng(99) });
      // Make a deal so history is populated
      dealFromStock(state);
      const roundTripped = deserializeState(serializeState(state));
      assert(roundTripped !== null, 'Deserialize succeeded');
      assertEqual(JSON.stringify(roundTripped), JSON.stringify(state), 'Exact round-trip match');
      assertEqual(deserializeState({ broken: true }), null, 'Rejects invalid saved state');
    },
  },
  {
    name: '11. hasActiveSpiderGame returns false for a won game and true for an in-progress game',
    fn() {
      const prevSaved = getJSON('spider:saved_game', null);
      try {
        const wonState = createNewGame({ rng: createSeededRng(7) });
        wonState.moves = 42;
        wonState.won = true;
        saveGame(wonState, { elapsedSeconds: 120, countedAsPlayed: true });
        assertEqual(hasActiveSpiderGame(), false, 'Won game is not active');

        const activeState = createNewGame({ rng: createSeededRng(8) });
        activeState.moves = 3;
        activeState.won = false;
        saveGame(activeState, { elapsedSeconds: 15, countedAsPlayed: true });
        assertEqual(hasActiveSpiderGame(), true, 'In-progress game with moves > 0 is active');
      } finally {
        if (prevSaved === null) remove('spider:saved_game');
        else setJSON('spider:saved_game', prevSaved);
      }
    },
  },
];
