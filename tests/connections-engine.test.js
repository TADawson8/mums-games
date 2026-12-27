import { BIRTHDAY_PUZZLE, PUZZLES } from '../games/connections/puzzles.js';
import { isMumsBirthday } from '../shared/js/daily.js';
import { getJSON, remove, setJSON } from '../shared/js/storage.js';
import {
  getResumeConnectionsPuzzleId,
  saveLastWallId,
  savePuzzleProgress,
} from '../games/connections/storage.js';
import {
  buildConnectionsShareText,
  createConnectionsState,
  deserializeConnectionsState,
  getProgressiveHint,
  serializeConnectionsState,
  submitConnectionsGuess,
  toggleTile,
} from '../games/connections/engine.js';

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function assertEqual(actual, expected, msg) {
  if (actual !== expected) {
    throw new Error(`${msg} (expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)})`);
  }
}

export const CONNECTIONS_TESTS = [
  {
    name: 'Connections 1. All 65 UK puzzles + hidden Birthday Wall are valid with 16 unique tiles and tiers 0..3',
    fn() {
      assert(PUZZLES.length >= 65, `Expected >=65 puzzles, got ${PUZZLES.length}`);
      const ids = new Set();
      const allTitles = new Set();
      const allItems = new Set();
      let blankTitleCount = 0;
      const forbiddenSoaps = ['CORONATION', 'EASTENDERS', 'EMMERDALE', 'ROVERS RETURN', 'QUEEN VIC'];

      for (const puzzle of [...PUZZLES, BIRTHDAY_PUZZLE]) {
        assert(!ids.has(puzzle.id), `Duplicate puzzle id ${puzzle.id}`);
        ids.add(puzzle.id);
        assertEqual(puzzle.groups.length, 4, `Puzzle #${puzzle.id} group count`);

        const tiers = puzzle.groups.map((g) => g.tier).sort().join(',');
        assertEqual(tiers, '0,1,2,3', `Puzzle #${puzzle.id} tiers`);

        const titles = new Set();
        const items = new Set();
        for (const g of puzzle.groups) {
          assert(g.title && g.title.trim().length > 0, `Puzzle #${puzzle.id} empty group title`);
          assert(!titles.has(g.title), `Puzzle #${puzzle.id} duplicate group title ${g.title}`);
          titles.add(g.title);
          if (!puzzle.isBirthday) {
            assert(!allTitles.has(g.title), `Global duplicate group title "${g.title}" in puzzle #${puzzle.id}`);
            allTitles.add(g.title);
            if (g.title.includes('___')) blankTitleCount += 1;
          }
          assertEqual(g.items.length, 4, `Puzzle #${puzzle.id} group "${g.title}" item count`);
          for (const item of g.items) {
            assert(typeof item === 'string' && item.trim().length > 0, `Puzzle #${puzzle.id} empty item`);
            assertEqual(item, item.toUpperCase(), `Puzzle #${puzzle.id} item "${item}" must be uppercase`);
            assert(item.length <= 18, `Puzzle #${puzzle.id} item "${item}" exceeds 18 chars`);
            assert(!items.has(item), `Puzzle #${puzzle.id} duplicate item "${item}"`);
            if (!puzzle.isBirthday) {
              assert(!allItems.has(item), `Global duplicate item "${item}" in puzzle #${puzzle.id}`);
              allItems.add(item);
            }
            for (const soap of forbiddenSoaps) {
              assert(!item.includes(soap) && !g.title.includes(soap), `Soap reference ${soap} found`);
            }
            items.add(item);
          }
        }
        assertEqual(items.size, 16, `Puzzle #${puzzle.id} total unique items`);
      }
      assertEqual(allTitles.size, PUZZLES.length * 4, 'All group titles globally unique');
      assertEqual(allItems.size, PUZZLES.length * 16, 'All tile items globally unique');
      assert(blankTitleCount <= 22, `Too many fill-in-the-blank groups: ${blankTitleCount}`);
    },
  },
  {
    name: 'Connections 2. Exact match, One Away nudge, and duplicate-guess protection',
    fn() {
      const state = createConnectionsState(PUZZLES[0]);
      const g0 = state.groups[0].items;
      const g1 = state.groups[1].items;

      // 3 from group 0 + 1 from group 1 => "One away..."
      for (const w of [g0[0], g0[1], g0[2], g1[0]]) toggleTile(state, w);
      const r1 = submitConnectionsGuess(state);
      assertEqual(r1.ok, true, 'Guess submitted');
      assertEqual(r1.matchedGroup, null, 'Not a full match');
      assertEqual(r1.oneAway, true, 'Detects One away');
      assertEqual(state.mistakesRemaining, 3, 'Costs 1 mistake');

      // Duplicate submission does NOT cost another mistake
      const dup = submitConnectionsGuess(state);
      assertEqual(dup.ok, false, 'Duplicate rejected');
      assertEqual(dup.reason, 'duplicate', 'Duplicate reason');
      assertEqual(state.mistakesRemaining, 3, 'Mistakes unchanged on duplicate');

      // Exact group 0 match
      state.selectedTiles = [];
      for (const w of g0) toggleTile(state, w);
      const hit = submitConnectionsGuess(state);
      assertEqual(hit.ok, true, 'Match ok');
      assert(hit.matchedGroup !== null, 'Matched group returned');
      assertEqual(state.solvedGroups.length, 1, '1 solved group');
      assertEqual(state.remainingTiles.length, 12, '12 tiles remain');
    },
  },
  {
    name: 'Connections 3. Relaxed Mode allows unlimited wrong tries without losing',
    fn() {
      const state = createConnectionsState(PUZZLES[0]);
      const [g0, g1, g2, g3] = state.groups;
      const wrongSets = [
        [g0.items[0], g1.items[0], g2.items[0], g3.items[0]],
        [g0.items[1], g1.items[1], g2.items[1], g3.items[1]],
        [g0.items[2], g1.items[2], g2.items[2], g3.items[2]],
        [g0.items[3], g1.items[3], g2.items[3], g3.items[3]],
        [g0.items[0], g0.items[1], g1.items[2], g2.items[3]],
      ];

      for (const set of wrongSets) {
        state.selectedTiles = set.slice();
        const res = submitConnectionsGuess(state, { relaxedMode: true });
        assertEqual(res.ok, true, 'Relaxed wrong guess accepted');
        assertEqual(state.status, 'playing', 'Still playing in Relaxed Mode');
      }
      assertEqual(state.mistakesRemaining, 4, 'Mistakes unchanged in Relaxed Mode');
    },
  },
  {
    name: 'Connections 4. Standard mode reveals remaining groups on 4th mistake',
    fn() {
      const state = createConnectionsState(PUZZLES[1]);
      const [g0, g1, g2, g3] = state.groups;
      const wrongSets = [
        [g0.items[0], g1.items[0], g2.items[0], g3.items[0]],
        [g0.items[1], g1.items[1], g2.items[1], g3.items[1]],
        [g0.items[2], g1.items[2], g2.items[2], g3.items[2]],
        [g0.items[3], g1.items[3], g2.items[3], g3.items[3]],
      ];
      for (const set of wrongSets) {
        state.selectedTiles = set.slice();
        submitConnectionsGuess(state, { relaxedMode: false });
      }
      assertEqual(state.status, 'lost', 'Status lost after 4 mistakes');
      assertEqual(state.revealedGroups.length, 4, 'All 4 unsolved groups revealed');
      assertEqual(state.remainingTiles.length, 0, 'Remaining tiles cleared');
    },
  },
  {
    name: 'Connections 5. Progressive hint highlights 2 then 3 tiles of easiest group',
    fn() {
      const state = createConnectionsState(PUZZLES[2]);
      const h1 = getProgressiveHint(state);
      assertEqual(h1.count, 2, 'First hint selects 2');
      assertEqual(h1.tier, 0, 'Targets easiest tier');
      assertEqual(state.selectedTiles.length, 2, 'Selected 2 tiles');

      const h2 = getProgressiveHint(state);
      assertEqual(h2.count, 3, 'Second hint selects 3');
      assertEqual(state.selectedTiles.length, 3, 'Selected 3 tiles');
    },
  },
  {
    name: 'Connections 6. Share text and serialization round-trip accurately',
    fn() {
      const state = createConnectionsState(PUZZLES[0]);
      for (const g of state.groups) {
        state.selectedTiles = g.items.slice();
        submitConnectionsGuess(state);
      }
      assertEqual(state.status, 'won', 'Won after solving all 4');
      const share = buildConnectionsShareText(state);
      assert(share.includes("Mum's Connections #1"), 'Share header present');
      assert(share.includes('🟨🟨🟨🟨') && share.includes('🟪🟪🟪🟪'), 'Emoji rows present');

      const rt = deserializeConnectionsState(serializeConnectionsState(state));
      assertEqual(JSON.stringify(rt), JSON.stringify(state), 'Round-trip exact');
      assertEqual(isMumsBirthday(new Date(2027, 2, 1)), true, 'March 1st detected as birthday');
      assertEqual(isMumsBirthday(new Date(2027, 2, 2)), false, 'March 2nd not birthday');
    },
  },
  {
    name: 'Connections 7. Resumes last played or completed wall instead of resetting to Wall #1',
    fn() {
      const prevProgress = getJSON('connections:progress', null);
      const prevLastWall = getJSON('connections:last_wall', null);
      const nonBirthdayDate = new Date(2027, 5, 10);
      try {
        remove('connections:progress');
        remove('connections:last_wall');

        // Mark Walls #1, #2, #3 as completed without setting last_wall
        for (const id of [1, 2, 3]) {
          const st = createConnectionsState(PUZZLES.find((p) => p.id === id));
          st.status = 'won';
          st.solvedGroups = st.groups.slice();
          st.remainingTiles = [];
          savePuzzleProgress(st, { counted: true });
        }
        assertEqual(
          getResumeConnectionsPuzzleId(PUZZLES, BIRTHDAY_PUZZLE, nonBirthdayDate),
          3,
          'Falls back to latest/highest completed wall when last_wall is missing'
        );

        // Explicitly remember Wall #4
        saveLastWallId(4);
        assertEqual(
          getResumeConnectionsPuzzleId(PUZZLES, BIRTHDAY_PUZZLE, nonBirthdayDate),
          4,
          'Resumes saved last_wall id'
        );
      } finally {
        if (prevProgress === null) remove('connections:progress');
        else setJSON('connections:progress', prevProgress);
        if (prevLastWall === null) remove('connections:last_wall');
        else setJSON('connections:last_wall', prevLastWall);
      }
    },
  },
];
