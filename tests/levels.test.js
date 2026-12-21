import { describe, expect, it } from "vitest";
import { LEVELS, isLevelPlayable, getLevel, goalProgress } from "../src/game/levels.js";
import { DEFAULT_SETTINGS } from "../src/game/storage.js";

describe("unlocked levels", () => {
  it("unlocks every campaign level by default", () => {
    expect(DEFAULT_SETTINGS.unlockAll).toBe(true);
    expect(LEVELS.length).toBeGreaterThanOrEqual(30);
    for (const level of LEVELS) {
      expect(isLevelPlayable(level.id, DEFAULT_SETTINGS)).toBe(true);
    }
  });

  it("can still lock later levels when unlock-all is off", () => {
    expect(isLevelPlayable(1, { unlockAll: false, unlockedLevel: 1 })).toBe(true);
    expect(isLevelPlayable(8, { unlockAll: false, unlockedLevel: 1 })).toBe(false);
  });

  it("includes varied win goals and star thresholds", () => {
    const types = new Set(LEVELS.map((level) => level.goal.type));
    expect(types.has("score")).toBe(true);
    expect(types.has("rows")).toBe(true);
    expect(types.has("trivia")).toBe(true);
    expect(types.has("gems")).toBe(true);
    expect(types.has("moves")).toBe(true);
    const sample = getLevel(12);
    expect(sample.star2).toBeGreaterThan(0);
    expect(sample.star3).toBeGreaterThan(sample.star2);
  });

  it("gives every level a real goal target instead of a 0/1 fallback", () => {
    for (const level of LEVELS) {
      const progress = goalProgress(
        { score: 0, lines: 0, bestTriviaStreak: 0, gems: 0, moves: 0 },
        level,
      );
      expect(progress.target).toBeGreaterThan(1);
    }
    expect(getLevel(36).goal.target).toBe(10);
  });
});
