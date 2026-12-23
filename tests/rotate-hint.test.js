/**
 * @vitest-environment jsdom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyBoard } from "../src/game/board.js";
import { rotateCells } from "../src/game/pieces.js";
import { SAVE_KEY, defaultSave, loadSave, writeSave } from "../src/game/storage.js";
import {
  ROTATE_FIT_NUDGE,
  ROTATE_HINT_KEY,
  ROTATE_HINT_MOVES,
  ROTATE_TOAST,
  ROTATE_TOOLTIP,
  hasValidPlacement,
  isRotateHintSeen,
  markRotateHintSeen,
  pieceNeedsRotateToFit,
  shouldRetireRotateHint,
  shouldShowRotateHint,
} from "../src/game/rotateHint.js";

function occupy(board, row, col) {
  board[row][col] = { color: "#fff", gem: false };
}

function fillBoard(board) {
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) occupy(board, r, c);
  }
}

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
    },
    setItem(key, value) {
      data[key] = String(value);
    },
    removeItem(key) {
      delete data[key];
    },
    clear() {
      for (const key of Object.keys(data)) delete data[key];
    },
  };
}

describe("rotate-to-fit detection", () => {
  it("does not nudge when the current orientation already fits", () => {
    const board = emptyBoard();
    const piece = { cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 3, c: 0 }] };
    expect(hasValidPlacement(board, piece.cells)).toBe(true);
    expect(pieceNeedsRotateToFit(board, piece)).toBe(false);
  });

  it("nudges when a vertical bar cannot fit but a rotation can", () => {
    const board = emptyBoard();
    fillBoard(board);
    for (let c = 0; c < 4; c += 1) board[7][c] = null;
    const vertical = { cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 3, c: 0 }] };
    expect(hasValidPlacement(board, vertical.cells)).toBe(false);
    expect(hasValidPlacement(board, rotateCells(vertical.cells))).toBe(true);
    expect(pieceNeedsRotateToFit(board, vertical)).toBe(true);
  });

  it("detects a fit that only appears after 180° or 270°", () => {
    const board = emptyBoard();
    fillBoard(board);
    board[6][0] = null;
    board[7][0] = null;
    board[7][1] = null;
    board[7][2] = null;
    const start = {
      cells: [
        { r: 0, c: 0 },
        { r: 0, c: 1 },
        { r: 0, c: 2 },
        { r: 1, c: 2 },
      ],
    };
    expect(hasValidPlacement(board, start.cells)).toBe(false);
    const once = rotateCells(start.cells);
    const twice = rotateCells(once);
    const thrice = rotateCells(twice);
    const fitsLater = [once, twice, thrice].some((cells) => hasValidPlacement(board, cells));
    expect(fitsLater).toBe(true);
    expect(pieceNeedsRotateToFit(board, start)).toBe(true);
  });

  it("stays quiet when no rotation can place the piece", () => {
    const board = emptyBoard();
    fillBoard(board);
    board[7][7] = null;
    const bar = { cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 2 }] };
    expect(pieceNeedsRotateToFit(board, bar)).toBe(false);
    expect(pieceNeedsRotateToFit(board, { cells: [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 0 }, { r: 1, c: 1 }] })).toBe(false);
  });
});

describe("rotate hint persistence", () => {
  it("treats a fresh save as unseen and persists the seen flag cleanly", () => {
    const storage = memoryStorage();
    const save = defaultSave();
    expect(shouldShowRotateHint(save, storage)).toBe(true);
    markRotateHintSeen(save, storage);
    expect(save.seenRotateHint).toBe(true);
    expect(storage.getItem(ROTATE_HINT_KEY)).toBe("1");
    expect(isRotateHintSeen(save, storage)).toBe(true);
    expect(shouldShowRotateHint(save, storage)).toBe(false);
    writeSave(save, storage);
    expect(loadSave(storage).seenRotateHint).toBe(true);
  });

  it("retires the first-time hint after rotate, dismiss, or the first few moves", () => {
    expect(shouldRetireRotateHint({ seenRotateHint: false, rotated: false, moves: 0 })).toBe(false);
    expect(shouldRetireRotateHint({ rotated: true })).toBe(true);
    expect(shouldRetireRotateHint({ seenRotateHint: true })).toBe(true);
    expect(shouldRetireRotateHint({ moves: ROTATE_HINT_MOVES })).toBe(true);
    expect(shouldRetireRotateHint({ moves: ROTATE_HINT_MOVES - 1 })).toBe(false);
  });
});

describe("rotate hint UI", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    document.body.innerHTML = `
      <div id="root"></div>
      <canvas id="celebrate-canvas" class="celebration"></canvas>
      <div id="drag-ghost" class="drag-ghost" data-testid="drag-ghost"></div>
    `;
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
  });

  async function boot() {
    await import("../src/main.js");
  }

  it("renders the rotate tooltip on a fresh localStorage session", async () => {
    await boot();
    document.querySelector("[data-testid=play-now]")?.click();
    const tooltip = document.querySelector("[data-testid=rotate-hint-tooltip]");
    expect(tooltip).toBeTruthy();
    expect(tooltip.textContent).toContain(ROTATE_TOOLTIP);
    expect(document.querySelector("[data-testid=rotate-hint-dismiss]")).toBeTruthy();
    expect(document.querySelector("[data-testid=rotate-piece-0]")?.classList.contains("attention")).toBe(true);
  });

  it("shows the first-selection toast, then dismisses and persists once the player rotates", async () => {
    await boot();
    document.querySelector("[data-testid=play-now]")?.click();
    document.querySelector("[data-testid=tray-piece-0]")?.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, pointerType: "touch", clientX: 20, clientY: 20 }),
    );
    document.querySelector("[data-testid=tray-piece-0]")?.dispatchEvent(
      new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "touch", clientX: 20, clientY: 20 }),
    );
    const toast = document.querySelector("[data-testid=rotate-hint-toast]");
    expect(toast?.textContent).toContain(ROTATE_TOAST);

    document.querySelector("[data-testid=rotate-piece-0]")?.click();
    expect(document.querySelector("[data-testid=rotate-hint-tooltip]")).toBeNull();
    expect(document.querySelector("[data-testid=rotate-hint-toast]")).toBeNull();
    expect(localStorage.getItem(ROTATE_HINT_KEY)).toBe("1");
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)).seenRotateHint).toBe(true);

    document.querySelector("[data-testid=pause-open]")?.click();
    document.querySelector("[data-testid=exit-btn]")?.click();
    document.querySelector("[data-testid=continue-game]")?.click();
    expect(document.querySelector("[data-testid=rotate-hint-tooltip]")).toBeNull();
  });

  it("hides the first-time tooltip for returning players who already saw rotate", async () => {
    localStorage.setItem(ROTATE_HINT_KEY, "1");
    const save = defaultSave();
    save.seenRotateHint = true;
    writeSave(save);
    await boot();
    document.querySelector("[data-testid=play-now]")?.click();
    expect(document.querySelector("[data-testid=rotate-hint-tooltip]")).toBeNull();
  });

  it("shows the rotate-to-fit nudge when the selected piece only fits after spinning", async () => {
    const save = defaultSave();
    save.seenRotateHint = true;
    save.resumePlay = true;
    const board = emptyBoard();
    fillBoard(board);
    for (let c = 0; c < 4; c += 1) board[7][c] = null;
    save.activeGame = {
      mode: "classic",
      levelId: null,
      dailyKey: null,
      board,
      tray: [
        { uid: "p-fit", color: "#B8FF2C", gem: false, cells: [{ r: 0, c: 0 }, { r: 1, c: 0 }, { r: 2, c: 0 }, { r: 3, c: 0 }] },
        { uid: "p-dot", color: "#FF3ED6", gem: false, cells: [{ r: 0, c: 0 }] },
        null,
      ],
      score: 40,
      lines: 0,
      combo: 0,
      bestCombo: 0,
      triviaMeter: 0,
      triviaStreak: 0,
      bestTriviaStreak: 0,
      questionsAnswered: 0,
      gems: 0,
      moves: 4,
      bombs: 1,
      swaps: 1,
      lifelines: 1,
      revives: 1,
      bombArmed: false,
      seenIds: [],
      status: "play",
      trivia: null,
      fact: null,
      startedAt: Date.now(),
      settingsSnapshot: { ...save.settings },
    };
    writeSave(save);
    localStorage.setItem(ROTATE_HINT_KEY, "1");
    await boot();
    expect(document.querySelector("[data-testid=play-screen]")).toBeTruthy();
    document.querySelector("[data-testid=tray-piece-0]")?.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: 24, clientY: 24 }),
    );
    window.dispatchEvent(
      new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "mouse", button: 0, clientX: 24, clientY: 24 }),
    );
    expect(document.querySelector("[data-testid=rotate-fit-nudge]")?.textContent).toContain(ROTATE_FIT_NUDGE);
    expect(document.querySelector("[data-testid=rotate-piece-0]")?.classList.contains("nudge")).toBe(true);
    expect(pieceNeedsRotateToFit(board, save.activeGame.tray[0])).toBe(true);
  });
});
