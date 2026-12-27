import {
  TUTORIAL_STEPS,
  buildMysteryShareText,
  countMatchingWorlds,
  createMysteryState,
  createTutorialMystery,
  deserializeMysteryState,
  generateMystery,
  getDailyMystery,
  getLogicHint,
  getTutorialStepIndex,
  serializeMysteryState,
  submitAccusation,
  toggleGridCell,
  undoGridStep,
} from '../games/village-mystery/engine.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

export const MYSTERY_TESTS = [
  {
    name: 'Mystery 1. 15 Gentle 3x3 puzzles all have a mathematically unique solution',
    fn() {
      for (let i = 1; i <= 15; i += 1) {
        const p = generateMystery({ size: 3, seed: 500 + i * 37, puzzleNumber: i });
        const matches = countMatchingWorlds(3, p.clues);
        assertEqual(matches, 1, `3x3 puzzle #${i} should have exactly 1 solution`);
        assert(p.clues.length >= 2, `3x3 puzzle #${i} should have >=2 clues`);
        // Confirm no trivial direct culprit-scene giveaway clue exists
        const trivialGiveaway = p.clues.some((c) =>
          (p.sceneType === 'loc' && c.type === 'SL_YES' && c.s === p.solution.culpritIdx && c.l === p.solution.culpritLoc) ||
          (p.sceneType === 'item' && c.type === 'SI_YES' && c.s === p.solution.culpritIdx && c.i === p.solution.culpritItem)
        );
        assert(!trivialGiveaway, `3x3 puzzle #${i} should not contain a direct scene giveaway clue`);
      }
    },
  },
  {
    name: 'Mystery 2. 10 Sleuth 4x4 puzzles all have a mathematically unique solution',
    fn() {
      for (let i = 1; i <= 10; i += 1) {
        const p = generateMystery({ size: 4, seed: 9000 + i * 53, puzzleNumber: i });
        const matches = countMatchingWorlds(4, p.clues);
        assertEqual(matches, 1, `4x4 puzzle #${i} should have exactly 1 solution`);
        assert(p.clues.length >= 3, `4x4 puzzle #${i} should have >=3 clues`);
      }
    },
  },
  {
    name: 'Mystery 3. toggleGridCell cycles 0 -> -1 -> 1 -> 0, auto-crosses row/col, and undo reverses',
    fn() {
      const p = generateMystery({ size: 3, seed: 1234 });
      const s = createMysteryState(p);
      assertEqual(toggleGridCell(s, 'sl', 0, 1, { autoCross: true }), -1, 'Blank -> X');
      assertEqual(toggleGridCell(s, 'sl', 0, 1, { autoCross: true }), 1, 'X -> check');
      assertEqual(s.grid.sl[0][0], -1, 'Auto-crossed same row');
      assertEqual(s.grid.sl[0][2], -1, 'Auto-crossed same row col 2');
      assertEqual(s.grid.sl[1][1], -1, 'Auto-crossed same col row 1');
      assertEqual(s.grid.sl[2][1], -1, 'Auto-crossed same col row 2');

      const undone = undoGridStep(s);
      assertEqual(undone, true, 'Undo ok');
      assertEqual(s.grid.sl[0][1], -1, 'Undo restores X');
      assertEqual(s.grid.sl[0][0], 0, 'Undo clears auto-cross');
    },
  },
  {
    name: 'Mystery 4. getLogicHint flags mistakes first, then gives a valid deduction',
    fn() {
      const p = generateMystery({ size: 3, seed: 4242 });
      const s = createMysteryState(p);
      const wrongLoc = (p.solution.locOf[0] + 1) % 3;
      s.grid.sl[0][wrongLoc] = 1; // intentional wrong check

      const h1 = getLogicHint(s);
      assertEqual(h1.type, 'mistake', 'Detects wrong mark first');

      s.grid.sl[0][wrongLoc] = 0;
      const h2 = getLogicHint(s);
      assertEqual(h2.type, 'deduce', 'Reveals a valid deduction once clean');
    },
  },
  {
    name: 'Mystery 5. submitAccusation, share text, daily determinism, and serialization work',
    fn() {
      const d1 = getDailyMystery(3, new Date(2026, 11, 27));
      const d2 = getDailyMystery(3, new Date(2026, 11, 27));
      assertEqual(d1.seed, d2.seed, 'Daily seed deterministic');

      const s = createMysteryState(d1);
      const badLoc = (d1.solution.culpritLoc + 1) % 3;
      const wrong = submitAccusation(s, {
        suspect: d1.solution.culpritIdx,
        location: badLoc,
        item: d1.solution.culpritItem,
      });
      assertEqual(wrong.ok, true, 'Wrong accusation submitted');
      assertEqual(wrong.won, false, 'Not won yet');
      assertEqual(wrong.correctCount, 2, '2 of 3 right');

      const right = submitAccusation(s, {
        suspect: d1.solution.culpritIdx,
        location: d1.solution.culpritLoc,
        item: d1.solution.culpritItem,
      });
      assertEqual(right.won, true, 'Exact match wins');
      assertEqual(s.status, 'won', 'Status is won');

      const share = buildMysteryShareText(s);
      assert(share.includes("Mum's Village Mystery #1"), 'Share header present');

      const rt = deserializeMysteryState(serializeMysteryState(s));
      assertEqual(rt.status, 'won', 'Serialization preserves won status');
      assertEqual(rt.puzzle.caperTitle, s.puzzle.caperTitle, 'Serialization preserves caperTitle');
    },
  },
  {
    name: 'Mystery 6. Lower-left grid is Items x Locations and Guided Tutorial is uniquely solvable',
    fn() {
      const tut = createTutorialMystery();
      assertEqual(countMatchingWorlds(3, tut.clues), 1, 'Tutorial has exactly 1 unique solution');

      const s = createMysteryState(tut);
      // Verify step 0..3 advance as marks are placed and match Items x Locations orientation
      assertEqual(getTutorialStepIndex(s), 0, 'Starts at step 0');
      toggleGridCell(s, 'il', 1, 2, { autoCross: true }); // X
      toggleGridCell(s, 'il', 1, 2, { autoCross: true }); // Check (Teapot x Conservatory)
      assertEqual(getTutorialStepIndex(s), 1, 'Advances to step 1');
      toggleGridCell(s, 'si', 0, 1, { autoCross: true }); // X
      toggleGridCell(s, 'si', 0, 1, { autoCross: true }); // Check (Finch x Teapot)
      assertEqual(getTutorialStepIndex(s), 2, 'Advances to step 2');
      toggleGridCell(s, 'sl', 0, 2, { autoCross: true }); // X
      toggleGridCell(s, 'sl', 0, 2, { autoCross: true }); // Check (Finch x Conservatory)
      assertEqual(getTutorialStepIndex(s), 3, 'Advances to step 3');
      toggleGridCell(s, 'sl', 1, 0, { autoCross: true }); // X (Plum x Shed)
      assertEqual(getTutorialStepIndex(s), 4, 'Advances to accuse step 4');

      // Ensure Hint confirms il grid matches Item (row) x Location (col)
      const h = getLogicHint(s);
      if (h.subgrid === 'il') {
        assert(h.message.includes(tut.items[h.r].name) && h.message.includes(tut.locations[h.c].name), 'Hint uses Item row x Location col');
      }

      // Ensure legacy saved state without gridVersion resets stale il grid cleanly
      const legacy = serializeMysteryState(s);
      delete legacy.gridVersion;
      legacy.grid.il[0][0] = 1;
      const repaired = deserializeMysteryState(legacy);
      assertEqual(repaired.gridVersion, 2, 'Upgraded gridVersion to 2');
      assertEqual(repaired.grid.il[0][0], 0, 'Cleared legacy il grid marks');
    },
  },
];
