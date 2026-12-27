import {
  NUM_COLUMNS,
  RANK_LABELS,
  WIN_RUNS,
  getDealsRemaining,
  getMovableStack,
} from './engine.js';

export const SPADE_SVG = `<svg viewBox="0 0 64 64" fill="currentColor" aria-hidden="true"><path d="M32 5 C32 5 7 27 7 40 C7 49 14 55 22 55 C27 55 30.2 52.2 32 48.6 C33.8 52.2 37 55 42 55 C50 55 57 49 57 40 C57 27 32 5 32 5 Z"/><path d="M29 45 C29 52 25.5 57.5 19.5 60 L44.5 60 C38.5 57.5 35 52 35 45 Z"/></svg>`;

function computeLayoutMetrics(colWidth, availableHeight, largePrint) {
  const cardWidth = Math.max(24, colWidth);
  const cardHeight = Math.round(Math.min(cardWidth * 1.44, Math.max(46, availableHeight * 0.4)));

  // Typography scales cleanly from 32px portrait columns up to 108px desktop columns
  const baseRankPx = largePrint
    ? Math.max(15, Math.min(28, cardWidth * 0.43))
    : Math.max(10.5, Math.min(20, cardWidth * 0.29));

  const miniSuitPx = largePrint
    ? Math.max(10.5, Math.min(22, cardWidth * 0.31))
    : Math.max(8, Math.min(16, cardWidth * 0.23));

  const courtTagPx = Math.max(12, Math.min(28, cardWidth * 0.36));
  const showCourtWatermark = cardWidth >= 54;

  const idealDown = Math.max(6, Math.min(12, Math.round(cardHeight * 0.115)));
  const idealUp = Math.max(
    largePrint ? 23 : 18,
    Math.min(largePrint ? 40 : 32, Math.round(cardHeight * (largePrint ? 0.36 : 0.28)))
  );

  return {
    cardWidth,
    cardHeight,
    rankPx: Math.round(baseRankPx * 10) / 10,
    rankTenPx: Math.round(baseRankPx * (largePrint ? 0.78 : 0.88) * 10) / 10,
    miniSuitPx: Math.round(miniSuitPx * 10) / 10,
    courtTagPx: Math.round(courtTagPx),
    showCourtWatermark,
    idealDown,
    idealUp,
  };
}

function computeColumnOffsets(col, availableHeight, metrics) {
  const n = col.length;
  if (n === 0) return { positions: [], cardHeight: metrics.cardHeight };

  let downCount = 0;
  let upCount = 0;
  for (let i = 0; i < n - 1; i += 1) {
    if (col[i].faceUp) upCount += 1;
    else downCount += 1;
  }

  let downStep = metrics.idealDown;
  let upStep = metrics.idealUp;
  const maxTopSpace = Math.max(18, availableHeight - metrics.cardHeight - 6);
  const rawTotal = downCount * downStep + upCount * upStep;

  if (rawTotal > maxTopSpace && rawTotal > 0) {
    const scale = maxTopSpace / rawTotal;
    // Compress face-down cards slightly more aggressively so face-up ranks stay legible
    const minDown = 4;
    const targetDown = Math.max(minDown, downStep * scale * 0.82);
    const remainingForUp = maxTopSpace - downCount * targetDown;
    if (upCount > 0) {
      upStep = Math.max(11, remainingForUp / upCount);
      downStep = targetDown;
      const checkTotal = downCount * downStep + upCount * upStep;
      if (checkTotal > maxTopSpace) {
        const finalScale = maxTopSpace / checkTotal;
        downStep *= finalScale;
        upStep *= finalScale;
      }
    } else {
      downStep = downCount > 0 ? maxTopSpace / downCount : downStep;
    }
  }

  const positions = [];
  let y = 0;
  for (let i = 0; i < n; i += 1) {
    positions.push(Math.round(y));
    y += col[i].faceUp ? upStep : downStep;
  }

  return { positions, cardHeight: metrics.cardHeight };
}

export function createCardElement(card, { movable = true, metrics, dealDelayMs = null } = {}) {
  const el = document.createElement('div');
  el.className = 'sp-card';
  el.dataset.cardId = card.id;
  el.style.height = `${metrics.cardHeight}px`;

  if (!card.faceUp) {
    el.classList.add('sp-card-back');
    el.setAttribute('aria-hidden', 'true');
  } else {
    el.classList.add('sp-card-face');
    if (!movable) el.classList.add('is-locked');
    const isCourt = card.rank >= 11;
    if (isCourt) el.classList.add('is-court');

    const label = RANK_LABELS[card.rank] || String(card.rank);
    const rankSize = card.rank === 10 ? metrics.rankTenPx : metrics.rankPx;

    el.innerHTML = `
      <div class="sp-card-head">
        <span class="sp-rank" style="font-size:${rankSize}px">${label}</span>
        <span class="sp-suit-mini" style="width:${metrics.miniSuitPx}px;height:${metrics.miniSuitPx}px">${SPADE_SVG}</span>
      </div>
      <div class="sp-card-body">
        ${isCourt && metrics.showCourtWatermark ? `<span class="sp-court-tag" style="font-size:${metrics.courtTagPx}px">${label}</span>` : ''}
        <span class="sp-suit-center">${SPADE_SVG}</span>
      </div>
    `;
    el.setAttribute('aria-label', `${label} of Spades${movable ? '' : ' (blocked)'}`);
  }

  if (dealDelayMs !== null) {
    el.classList.add('is-deal-anim');
    el.style.animationDelay = `${dealDelayMs}ms`;
  }

  return el;
}

export function renderBoard({
  tableauEl,
  foundationEls,
  foundationCounterEl,
  stockBtnEl,
  stockCardsEl,
  stockCountEl,
  state,
  settings,
  hint = null,
  dealAnimate = false,
  justCompletedIndex = -1,
  emptyPulseCols = [],
}) {
  const rect = tableauEl.getBoundingClientRect();
  const styles = window.getComputedStyle(tableauEl);
  const gap = parseFloat(styles.columnGap) || 3;
  const padX = (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
  const padY = (parseFloat(styles.paddingTop) || 0) + (parseFloat(styles.paddingBottom) || 0);

  const colWidth = (rect.width - padX - gap * (NUM_COLUMNS - 1)) / NUM_COLUMNS;
  const availableHeight = Math.max(120, rect.height - padY);
  const metrics = computeLayoutMetrics(colWidth, availableHeight, settings.largePrint);

  // Render tableau columns
  const fragment = document.createDocumentFragment();

  for (let colIndex = 0; colIndex < NUM_COLUMNS; colIndex += 1) {
    const col = state.tableau[colIndex];
    const colEl = document.createElement('div');
    colEl.className = 'spider-col';
    colEl.dataset.col = String(colIndex);

    if (emptyPulseCols.includes(colIndex)) {
      colEl.classList.add('empty-col-pulse');
    }
    if (hint && hint.type === 'move' && hint.toCol === colIndex) {
      colEl.classList.add('hint-target');
    }

    const base = document.createElement('div');
    base.className = 'spider-col-base';
    base.style.height = `${metrics.cardHeight}px`;
    colEl.appendChild(base);

    const { positions } = computeColumnOffsets(col, availableHeight, metrics);

    for (let cardIndex = 0; cardIndex < col.length; cardIndex += 1) {
      const card = col[cardIndex];
      const movable = card.faceUp ? Boolean(getMovableStack(state, colIndex, cardIndex)) : false;
      const isNewDealCard = dealAnimate && cardIndex === col.length - 1;
      const el = createCardElement(card, {
        movable,
        metrics,
        dealDelayMs: isNewDealCard ? colIndex * 22 : null,
      });

      el.style.top = `${positions[cardIndex]}px`;
      el.style.zIndex = String(cardIndex + 1);
      el.dataset.col = String(colIndex);
      el.dataset.index = String(cardIndex);

      if (
        hint &&
        hint.type === 'move' &&
        hint.fromCol === colIndex &&
        cardIndex >= hint.cardIndex
      ) {
        el.classList.add('hint-source');
      }

      colEl.appendChild(el);
    }

    fragment.appendChild(colEl);
  }

  tableauEl.innerHTML = '';
  tableauEl.appendChild(fragment);

  // Render foundation slots (8)
  const completedCount = state.completedSets.length;
  foundationEls.forEach((slotEl, idx) => {
    const filled = idx < completedCount;
    slotEl.classList.toggle('is-filled', filled);
    slotEl.classList.toggle('is-just-completed', idx === justCompletedIndex);
    slotEl.innerHTML = SPADE_SVG;
    slotEl.setAttribute(
      'aria-label',
      filled ? `Completed run ${idx + 1}` : `Empty foundation slot ${idx + 1}`
    );
  });

  if (foundationCounterEl) {
    foundationCounterEl.innerHTML = `${SPADE_SVG}<span>${completedCount}/${WIN_RUNS}</span>`;
  }

  // Render stock pile
  const dealsLeft = getDealsRemaining(state);
  if (stockBtnEl) {
    stockBtnEl.disabled = dealsLeft === 0 || state.won;
    stockBtnEl.classList.toggle('hint-stock', Boolean(hint && hint.type === 'deal'));
    stockBtnEl.setAttribute(
      'aria-label',
      dealsLeft > 0 ? `Deal next row (${dealsLeft} deals left)` : 'No deals left'
    );
  }
  if (stockCountEl) {
    stockCountEl.textContent = String(dealsLeft);
  }
  if (stockCardsEl) {
    stockCardsEl.innerHTML = '';
    const stackShow = Math.min(dealsLeft, 5);
    for (let i = 0; i < stackShow; i += 1) {
      const mini = document.createElement('span');
      mini.className = 'stock-mini-card';
      mini.style.left = `${i * 4}px`;
      stockCardsEl.appendChild(mini);
    }
  }

  return metrics;
}

export function spawnConfetti(hostEl) {
  const layer = document.createElement('div');
  layer.className = 'confetti-layer';
  const colors = ['#f5c542', '#fffdf8', '#34c785', '#ffe588', '#52b788', '#f4a261'];

  for (let i = 0; i < 42; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[i % colors.length];
    piece.style.animationDuration = `${2.2 + Math.random() * 1.6}s`;
    piece.style.animationDelay = `${Math.random() * 0.65}s`;
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 140}px`);
    piece.style.setProperty('--spin', `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 360)}deg`);
    layer.appendChild(piece);
  }

  hostEl.appendChild(layer);
  window.setTimeout(() => {
    layer.remove();
  }, 4600);
}
