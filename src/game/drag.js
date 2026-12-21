import { SIZE, canPlace, findClears, placePiece, previewCells } from "./board.js";
import { shapeSize } from "./pieces.js";

export const DRAG_DEADZONE_PX = 3.5;
export const TOUCH_LIFT_PX = 78;
export const SNAP_TOLERANCE_CELLS = 1.25;
export const POP_IN_MS = 110;
export const SNAP_BACK_MS = 120;
export const BOARD_PAD_PX = 8;
export const BOARD_GAP_PX = 4;
export const BOARD_BORDER_PX = 2;

export function pointerLift(pointerType) {
  return pointerType === "touch" || pointerType === "pen" ? TOUCH_LIFT_PX : 0;
}

export function boardMetricsFromRect(
  rect,
  { pad = BOARD_PAD_PX, gap = BOARD_GAP_PX, border = BOARD_BORDER_PX, size = SIZE } = {},
) {
  const contentLeft = rect.left + border + pad;
  const contentTop = rect.top + border + pad;
  const innerW = Math.max(0, rect.width - border * 2 - pad * 2);
  const innerH = Math.max(0, rect.height - border * 2 - pad * 2);
  const cellW = (innerW - gap * (size - 1)) / size;
  const cellH = (innerH - gap * (size - 1)) / size;
  const cell = Math.max(1, Math.min(cellW, cellH));
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
    width: rect.width,
    height: rect.height,
    contentLeft,
    contentTop,
    pad,
    gap,
    border,
    cell,
    step: cell + gap,
    size,
  };
}

export function piecePixelSize(cells, metrics) {
  const size = shapeSize(cells);
  return {
    rows: size.rows,
    cols: size.cols,
    width: size.cols * metrics.cell + Math.max(0, size.cols - 1) * metrics.gap,
    height: size.rows * metrics.cell + Math.max(0, size.rows - 1) * metrics.gap,
  };
}

export function hoveredOrigin(centerX, centerY, cells, metrics) {
  const piece = piecePixelSize(cells, metrics);
  const left = centerX - piece.width / 2;
  const top = centerY - piece.height / 2;
  return {
    row: Math.round((top - metrics.contentTop) / metrics.step),
    col: Math.round((left - metrics.contentLeft) / metrics.step),
  };
}

export function originCenter(row, col, cells, metrics) {
  const piece = piecePixelSize(cells, metrics);
  return {
    x: metrics.contentLeft + col * metrics.step + piece.width / 2,
    y: metrics.contentTop + row * metrics.step + piece.height / 2,
  };
}

export function isNearBoard(x, y, metrics, slackPx = metrics.cell * SNAP_TOLERANCE_CELLS) {
  return (
    x >= metrics.left - slackPx &&
    x <= metrics.right + slackPx &&
    y >= metrics.top - slackPx &&
    y <= metrics.bottom + slackPx
  );
}

export function nearestValidPlacement(board, cells, hovered, tolerance = SNAP_TOLERANCE_CELLS) {
  if (canPlace(board, cells, hovered.row, hovered.col)) {
    return { row: hovered.row, col: hovered.col, valid: true, snapped: false, distance: 0 };
  }

  let best = null;
  let bestDist = Infinity;
  const reach = Math.ceil(tolerance);
  for (let dr = -reach; dr <= reach; dr += 1) {
    for (let dc = -reach; dc <= reach; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const distance = Math.hypot(dr, dc);
      if (distance > tolerance + 1e-9) continue;
      const row = hovered.row + dr;
      const col = hovered.col + dc;
      if (!canPlace(board, cells, row, col)) continue;
      if (
        distance < bestDist - 1e-9 ||
        (Math.abs(distance - bestDist) < 1e-9 &&
          (best == null || row < best.row || (row === best.row && col < best.col)))
      ) {
        bestDist = distance;
        best = { row, col };
      }
    }
  }

  if (best) {
    return { row: best.row, col: best.col, valid: true, snapped: true, distance: bestDist };
  }
  return { row: hovered.row, col: hovered.col, valid: false, snapped: false, distance: 0 };
}

export function resolveDropTarget(board, cells, centerX, centerY, metrics, tolerance = SNAP_TOLERANCE_CELLS) {
  if (!isNearBoard(centerX, centerY, metrics, metrics.cell * (tolerance + 0.35))) {
    return null;
  }
  const hovered = hoveredOrigin(centerX, centerY, cells, metrics);
  const snap = nearestValidPlacement(board, cells, hovered, tolerance);
  const preview = previewCells(cells, snap.row, snap.col);
  const clears =
    snap.valid && canPlace(board, cells, snap.row, snap.col)
      ? findClears(placePiece(board, { cells, color: "#fff" }, snap.row, snap.col))
      : { rows: [], cols: [], lines: 0 };
  return { ...snap, hovered, preview, clears };
}

export function shouldStartDrag(dx, dy, deadzone = DRAG_DEADZONE_PX) {
  return Math.hypot(dx, dy) >= deadzone;
}
