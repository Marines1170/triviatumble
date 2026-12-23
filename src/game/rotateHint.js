import { SIZE, canPlace } from "./board.js";
import { rotateCells } from "./pieces.js";

export const ROTATE_HINT_KEY = "trivia-tumble-rotate-hint";
export const ROTATE_HINT_MOVES = 3;
export const ROTATE_TOOLTIP = "Tap ↻ Rotate to spin pieces!";
export const ROTATE_TOAST = "Tip: Tap ↻ Rotate to turn a block so it fits!";
export const ROTATE_FIT_NUDGE = "↻ Rotate to fit!";

export function hasValidPlacement(board, cells) {
  if (!board || !cells?.length) return false;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (canPlace(board, cells, r, c)) return true;
    }
  }
  return false;
}

export function pieceNeedsRotateToFit(board, piece) {
  if (!piece?.cells?.length) return false;
  if (hasValidPlacement(board, piece.cells)) return false;
  let cells = piece.cells;
  for (let turn = 0; turn < 3; turn += 1) {
    cells = rotateCells(cells);
    if (hasValidPlacement(board, cells)) return true;
  }
  return false;
}

export function readRotateHintSeen(storage = globalThis.localStorage) {
  if (!storage) return false;
  try {
    return storage.getItem(ROTATE_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeRotateHintSeen(storage = globalThis.localStorage) {
  if (!storage) return;
  try {
    storage.setItem(ROTATE_HINT_KEY, "1");
  } catch {
    /* private mode can block storage writes */
  }
}

export function isRotateHintSeen(save, storage = globalThis.localStorage) {
  return Boolean(save?.seenRotateHint) || readRotateHintSeen(storage);
}

export function markRotateHintSeen(save, storage = globalThis.localStorage) {
  if (save) save.seenRotateHint = true;
  writeRotateHintSeen(storage);
  return save;
}

export function shouldShowRotateHint(save, storage = globalThis.localStorage) {
  return !isRotateHintSeen(save, storage);
}

export function shouldRetireRotateHint({ seenRotateHint = false, rotated = false, moves = 0 } = {}) {
  return Boolean(seenRotateHint || rotated || moves >= ROTATE_HINT_MOVES);
}
