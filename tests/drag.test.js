import { describe, expect, it } from "vitest";
import { emptyBoard } from "../src/game/board.js";
import { placeOnBoard } from "../src/game/session.js";
import {
  DRAG_DEADZONE_PX,
  SNAP_TOLERANCE_CELLS,
  TOUCH_LIFT_PX,
  boardMetricsFromRect,
  hoveredOrigin,
  nearestValidPlacement,
  originCenter,
  pointerLift,
  resolveDropTarget,
  shouldStartDrag,
} from "../src/game/drag.js";

const metrics = boardMetricsFromRect(
  { left: 20, top: 80, right: 380, bottom: 440, width: 360, height: 360 },
  { pad: 8, gap: 4, border: 2, size: 8 },
);

function occupy(board, row, col) {
  board[row][col] = { color: "#fff", gem: false };
}

describe("magnetic snap and drag helpers", () => {
  it("starts dragging after a tiny deadzone and lifts touch pointers", () => {
    expect(DRAG_DEADZONE_PX).toBeGreaterThanOrEqual(3);
    expect(DRAG_DEADZONE_PX).toBeLessThanOrEqual(4);
    expect(shouldStartDrag(2, 1)).toBe(false);
    expect(shouldStartDrag(3, 2)).toBe(true);
    expect(pointerLift("touch")).toBe(TOUCH_LIFT_PX);
    expect(pointerLift("mouse")).toBe(0);
    expect(TOUCH_LIFT_PX).toBeGreaterThanOrEqual(56);
    expect(TOUCH_LIFT_PX).toBeLessThanOrEqual(70);
  });

  it("prefers the exact hovered cell when that placement is valid", () => {
    const board = emptyBoard();
    const cells = [{ r: 0, c: 0 }];
    const snap = nearestValidPlacement(board, cells, { row: 3, col: 4 });
    expect(snap).toMatchObject({ row: 3, col: 4, valid: true, snapped: false });
  });

  it("snaps to the nearest valid neighbor within the forgiving tolerance", () => {
    const board = emptyBoard();
    occupy(board, 3, 4);
    const cells = [{ r: 0, c: 0 }];
    const snap = nearestValidPlacement(board, cells, { row: 3, col: 4 }, SNAP_TOLERANCE_CELLS);
    expect(snap.valid).toBe(true);
    expect(snap.snapped).toBe(true);
    expect(Math.hypot(snap.row - 3, snap.col - 4)).toBeLessThanOrEqual(SNAP_TOLERANCE_CELLS);
    expect(board[snap.row][snap.col]).toBeNull();
  });

  it("chooses the closest valid neighbor by Euclidean distance", () => {
    const board = emptyBoard();
    occupy(board, 2, 2);
    occupy(board, 2, 1);
    occupy(board, 1, 2);
    occupy(board, 2, 3);
    occupy(board, 3, 2);
    occupy(board, 1, 1);
    occupy(board, 1, 3);
    occupy(board, 3, 1);
    const cells = [{ r: 0, c: 0 }];
    const snap = nearestValidPlacement(board, cells, { row: 2, col: 2 }, 1.5);
    expect(snap.valid).toBe(true);
    expect(snap.row).toBe(3);
    expect(snap.col).toBe(3);
  });

  it("does not snap beyond the magnetic tolerance", () => {
    const board = emptyBoard();
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) occupy(board, r, c);
    }
    board[7][7] = null;
    const cells = [{ r: 0, c: 0 }];
    const snap = nearestValidPlacement(board, cells, { row: 0, col: 0 }, SNAP_TOLERANCE_CELLS);
    expect(snap.valid).toBe(false);
    expect(snap.row).toBe(0);
    expect(snap.col).toBe(0);
  });

  it("maps a lifted piece center onto the board origin and commits a fast drop", () => {
    const board = emptyBoard();
    const cells = [
      { r: 0, c: 0 },
      { r: 0, c: 1 },
    ];
    const center = originCenter(4, 2, cells, metrics);
    const hovered = hoveredOrigin(center.x, center.y, cells, metrics);
    expect(hovered).toEqual({ row: 4, col: 2 });

    const drop = resolveDropTarget(board, cells, center.x, center.y - 6, metrics);
    expect(drop.valid).toBe(true);
    expect(drop.row).toBe(4);
    expect(drop.col).toBe(2);

    const run = {
      board,
      tray: [{ uid: "p1", color: "#B8FF2C", gem: false, cells }],
      score: 0,
      lines: 0,
      combo: 0,
      bestCombo: 0,
      triviaMeter: 0,
      gems: 0,
      moves: 0,
      bombs: 1,
      mode: "classic",
      levelId: null,
    };
    const placed = placeOnBoard(run, 0, drop.row, drop.col, () => 0.2);
    expect(placed.ok).toBe(true);
    expect(placed.run.board[4][2]).toBeTruthy();
    expect(placed.run.board[4][3]).toBeTruthy();
  });

  it("magnetically places a near-miss drop that would otherwise miss the box", () => {
    const board = emptyBoard();
    occupy(board, 1, 1);
    const cells = [{ r: 0, c: 0 }];
    const blocked = originCenter(1, 1, cells, metrics);
    const drop = resolveDropTarget(board, cells, blocked.x + metrics.cell * 0.2, blocked.y, metrics);
    expect(drop.valid).toBe(true);
    expect(drop.snapped).toBe(true);
    expect(`${drop.row}:${drop.col}`).not.toBe("1:1");
  });
});
