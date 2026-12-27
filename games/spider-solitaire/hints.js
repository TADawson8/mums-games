import {
  NUM_COLUMNS,
  RUN_LENGTH,
  canDealFromStock,
  canDrop,
  getMovableStack,
  getTrailingRunLength,
} from './engine.js';

function wouldCompleteRun(targetCol, movingCards) {
  if (!movingCards.length) return false;
  if (targetCol.length === 0) return movingCards.length >= RUN_LENGTH;

  const movingSuit = movingCards[0].suit;
  if (targetCol[targetCol.length - 1].suit !== movingSuit) return false;

  const targetRun = getTrailingRunLength(targetCol);
  return targetRun + movingCards.length >= RUN_LENGTH && movingCards[movingCards.length - 1].rank === 1;
}

export function findHints(state) {
  if (!state || state.won) return [];

  const candidates = [];

  for (let fromCol = 0; fromCol < NUM_COLUMNS; fromCol += 1) {
    const col = state.tableau[fromCol];
    if (col.length === 0) continue;

    // Find the earliest face-up card index that starts a valid movable stack
    let earliestMovable = col.length - 1;
    while (earliestMovable > 0 && getMovableStack(state, fromCol, earliestMovable - 1)) {
      earliestMovable -= 1;
    }

    // Check only the maximal movable stack first, plus individual splits when useful
    const moving = getMovableStack(state, fromCol, earliestMovable);
    if (!moving) continue;

    const cardAbove = earliestMovable > 0 ? col[earliestMovable - 1] : null;
    const exposesFaceDown = Boolean(cardAbove && !cardAbove.faceUp);
    const clearsColumn = earliestMovable === 0;
    const connectedAboveSameSuit = Boolean(
      cardAbove &&
        cardAbove.faceUp &&
        cardAbove.suit === moving[0].suit &&
        cardAbove.rank === moving[0].rank + 1
    );

    for (let toCol = 0; toCol < NUM_COLUMNS; toCol += 1) {
      if (!canDrop(state, fromCol, earliestMovable, toCol)) continue;

      const targetCol = state.tableau[toCol];
      const targetEmpty = targetCol.length === 0;
      const completes = wouldCompleteRun(targetCol, moving);

      // Avoid pointless shuffle: moving an entire face-up column with no hidden cards to another empty column
      if (targetEmpty && clearsColumn) continue;

      if (!targetEmpty) {
        const targetTop = targetCol[targetCol.length - 1];
        const sameSuitMatch = targetTop.suit === moving[0].suit;

        // Avoid moving from one same-rank card to another same-rank card without improving run length or uncovering anything
        if (
          cardAbove &&
          cardAbove.faceUp &&
          cardAbove.rank === targetTop.rank &&
          cardAbove.suit === moving[0].suit &&
          sameSuitMatch
        ) {
          const targetRun = getTrailingRunLength(targetCol);
          const sourceRunBefore = getTrailingRunLength(col);
          if (targetRun + moving.length <= sourceRunBefore) {
            continue;
          }
        }

        // In 2/4-suit avoid breaking a same-suit link onto a non-matching suit unless completing/uncovering
        if (connectedAboveSameSuit && !sameSuitMatch && !completes) continue;

        let priority = 0;
        if (completes) {
          priority += 1000;
        }
        if (exposesFaceDown) {
          priority += 300;
        }
        if (clearsColumn) {
          priority += 210;
        }
        if (sameSuitMatch) {
          const targetRun = getTrailingRunLength(targetCol);
          priority += 120 + Math.min(targetRun + moving.length, 13) * 10;
        } else {
          priority += 45;
        }

        candidates.push({
          type: 'move',
          fromCol,
          cardIndex: earliestMovable,
          toCol,
          priority,
        });
      } else {
        // Target is empty and source has cards left behind
        let priority = 0;
        if (exposesFaceDown) {
          priority = 220;
        } else if (cardAbove && cardAbove.faceUp) {
          // Only mildly recommend if moving a stack exposes a card underneath that could be freed
          priority = 40;
        }
        if (priority > 0) {
          candidates.push({
            type: 'move',
            fromCol,
            cardIndex: earliestMovable,
            toCol,
            priority,
          });
        }
      }
    }
  }

  candidates.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.fromCol !== b.fromCol) return a.fromCol - b.fromCol;
    return a.toCol - b.toCol;
  });

  if (candidates.length > 0) {
    return candidates;
  }

  const dealCheck = canDealFromStock(state);
  if (dealCheck.ok) {
    return [{ type: 'deal', priority: 10 }];
  }

  // If stock has cards but an empty column blocks dealing, suggest moving any movable stack into an empty column
  if (dealCheck.reason === 'empty-column') {
    const emptyCol = dealCheck.emptyCols[0];
    for (let fromCol = 0; fromCol < NUM_COLUMNS; fromCol += 1) {
      const col = state.tableau[fromCol];
      if (col.length <= 1) continue;
      const topIdx = col.length - 1;
      if (canDrop(state, fromCol, topIdx, emptyCol)) {
        return [
          {
            type: 'move',
            fromCol,
            cardIndex: topIdx,
            toCol: emptyCol,
            priority: 15,
            forDeal: true,
          },
        ];
      }
    }
  }

  return [];
}

export function getNextHint(state, cycleIndex = 0) {
  const hints = findHints(state);
  if (hints.length === 0) return null;
  return hints[cycleIndex % hints.length];
}
