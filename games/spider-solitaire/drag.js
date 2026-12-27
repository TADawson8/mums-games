import { NUM_COLUMNS, canDrop, getMovableStack } from './engine.js';

const TOUCH_THRESHOLD_PX = 5;
const MOUSE_THRESHOLD_PX = 4;
const TOUCH_LIFT_OFFSET_PX = 26;

export function attachDragController({
  tableauEl,
  dragLayerEl,
  getState,
  onDragStart,
  onMove,
  onDragEnd,
}) {
  let active = null;

  function clearTargetHighlight() {
    tableauEl.querySelectorAll('.drop-target-valid').forEach((el) => {
      el.classList.remove('drop-target-valid');
    });
  }

  function findBestDropColumn(dragRect) {
    if (!active) return null;
    const state = getState();
    const tableauRect = tableauEl.getBoundingClientRect();

    // Require dragged card to be roughly inside or near the tableau vertically
    if (dragRect.bottom < tableauRect.top - 48 || dragRect.top > tableauRect.bottom + 48) {
      return null;
    }

    const colEls = tableauEl.querySelectorAll('.spider-col');
    const dragCenterX = (dragRect.left + dragRect.right) / 2;
    let bestCol = null;
    let bestScore = -Infinity;

    for (let col = 0; col < NUM_COLUMNS; col += 1) {
      if (!canDrop(state, active.fromCol, active.cardIndex, col)) continue;
      const colEl = colEls[col];
      if (!colEl) continue;

      const cRect = colEl.getBoundingClientRect();
      const overlap = Math.min(dragRect.right, cRect.right) - Math.max(dragRect.left, cRect.left);
      const colCenterX = (cRect.left + cRect.right) / 2;
      const dist = Math.abs(dragCenterX - colCenterX);

      // Prefer greatest horizontal overlap; allow forgiving magnetic snap within 0.65 * column width
      if (overlap > 0) {
        const score = 1000 + overlap - dist * 0.2;
        if (score > bestScore) {
          bestScore = score;
          bestCol = col;
        }
      } else if (dist <= cRect.width * 0.65) {
        const score = 100 - dist;
        if (score > bestScore) {
          bestScore = score;
          bestCol = col;
        }
      }
    }

    return bestCol;
  }

  function liftStack(item) {
    item.started = true;
    onDragStart?.();

    const colEl = tableauEl.querySelector(`.spider-col[data-col="${item.fromCol}"]`);
    if (!colEl) return;

    const sourceCards = [];
    colEl.querySelectorAll('.sp-card').forEach((cardEl) => {
      const idx = Number(cardEl.dataset.index);
      if (idx >= item.cardIndex) {
        sourceCards.push(cardEl);
      }
    });
    if (sourceCards.length === 0) return;

    const firstRect = sourceCards[0].getBoundingClientRect();
    item.originLeft = firstRect.left;
    item.originTop = firstRect.top;
    item.cardWidth = firstRect.width;
    item.cardHeight = firstRect.height;

    const stackEl = document.createElement('div');
    stackEl.className = 'drag-stack';
    stackEl.style.width = `${firstRect.width}px`;

    sourceCards.forEach((srcEl, idx) => {
      const srcRect = srcEl.getBoundingClientRect();
      const clone = srcEl.cloneNode(true);
      clone.classList.remove('hint-source', 'is-deal-anim');
      clone.style.position = 'absolute';
      clone.style.left = '0px';
      clone.style.right = '0px';
      clone.style.top = `${srcRect.top - firstRect.top}px`;
      clone.style.zIndex = String(idx + 1);
      clone.style.margin = '0';
      stackEl.appendChild(clone);
      srcEl.classList.add('is-drag-source');
    });

    dragLayerEl.innerHTML = '';
    dragLayerEl.appendChild(stackEl);

    item.sourceCards = sourceCards;
    item.stackEl = stackEl;
  }

  function positionStack(item, clientX, clientY) {
    const lift = item.isTouch ? TOUCH_LIFT_OFFSET_PX : 0;
    const x = clientX - item.grabOffsetX;
    const y = clientY - item.grabOffsetY - lift;
    item.currentX = x;
    item.currentY = y;
    item.stackEl.style.transform = `translate3d(${x}px, ${y}px, 0)`;

    const dragRect = {
      left: x,
      right: x + item.cardWidth,
      top: y,
      bottom: y + item.cardHeight,
    };

    const targetCol = findBestDropColumn(dragRect);
    if (targetCol !== item.targetCol) {
      clearTargetHighlight();
      item.targetCol = targetCol;
      if (targetCol !== null) {
        const el = tableauEl.querySelector(`.spider-col[data-col="${targetCol}"]`);
        el?.classList.add('drop-target-valid');
      }
    }
  }

  function cleanup(item) {
    clearTargetHighlight();
    if (item?.sourceCards) {
      item.sourceCards.forEach((el) => el.classList.remove('is-drag-source'));
    }
    if (item?.stackEl) {
      item.stackEl.remove();
    }
    active = null;
  }

  function onPointerDown(event) {
    if (active) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const cardEl = event.target.closest?.('.sp-card');
    if (!cardEl || !tableauEl.contains(cardEl)) return;

    const col = Number(cardEl.dataset.col);
    const index = Number(cardEl.dataset.index);
    const state = getState();
    if (state.won) return;

    const movable = getMovableStack(state, col, index);
    if (!movable) return;

    const rect = cardEl.getBoundingClientRect();
    active = {
      pointerId: event.pointerId,
      isTouch: event.pointerType === 'touch',
      fromCol: col,
      cardIndex: index,
      startX: event.clientX,
      startY: event.clientY,
      grabOffsetX: event.clientX - rect.left,
      grabOffsetY: event.clientY - rect.top,
      originLeft: rect.left,
      originTop: rect.top,
      cardWidth: rect.width,
      cardHeight: rect.height,
      started: false,
      targetCol: null,
      sourceCards: null,
      stackEl: null,
    };

    try {
      tableauEl.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture unsupported
    }
  }

  function onPointerMove(event) {
    if (!active || event.pointerId !== active.pointerId) return;

    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;

    if (!active.started) {
      const threshold = active.isTouch ? TOUCH_THRESHOLD_PX : MOUSE_THRESHOLD_PX;
      if (Math.hypot(dx, dy) < threshold) return;
      liftStack(active);
      if (!active.stackEl) {
        cleanup(active);
        return;
      }
    }

    event.preventDefault();
    positionStack(active, event.clientX, event.clientY);
  }

  function finishPointer(event, cancelled = false) {
    if (!active || event.pointerId !== active.pointerId) return;

    const item = active;
    try {
      if (tableauEl.hasPointerCapture(event.pointerId)) {
        tableauEl.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }

    if (!item.started) {
      active = null;
      return;
    }

    clearTargetHighlight();

    if (!cancelled && item.targetCol !== null) {
      const fromCol = item.fromCol;
      const cardIndex = item.cardIndex;
      const toCol = item.targetCol;
      cleanup(item);
      onMove(fromCol, cardIndex, toCol);
      return;
    }

    // Smooth snap-back on invalid drop or cancel
    if (item.stackEl) {
      active = null;
      const stackEl = item.stackEl;
      const sourceCards = item.sourceCards || [];
      stackEl.classList.add('is-snapping');
      stackEl.style.transform = `translate3d(${item.originLeft}px, ${item.originTop}px, 0)`;
      let done = false;
      const finishSnap = () => {
        if (done) return;
        done = true;
        stackEl.remove();
        sourceCards.forEach((el) => el.classList.remove('is-drag-source'));
        onDragEnd?.();
      };
      stackEl.addEventListener('transitionend', finishSnap, { once: true });
      window.setTimeout(finishSnap, 230);
    } else {
      cleanup(item);
      onDragEnd?.();
    }
  }

  function onPointerUp(event) {
    finishPointer(event, false);
  }

  function onPointerCancel(event) {
    finishPointer(event, true);
  }

  tableauEl.addEventListener('pointerdown', onPointerDown);
  tableauEl.addEventListener('pointermove', onPointerMove);
  tableauEl.addEventListener('pointerup', onPointerUp);
  tableauEl.addEventListener('pointercancel', onPointerCancel);

  return {
    destroy() {
      if (active) cleanup(active);
      tableauEl.removeEventListener('pointerdown', onPointerDown);
      tableauEl.removeEventListener('pointermove', onPointerMove);
      tableauEl.removeEventListener('pointerup', onPointerUp);
      tableauEl.removeEventListener('pointercancel', onPointerCancel);
    },
  };
}
