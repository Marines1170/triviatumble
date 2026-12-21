import { describe, expect, it } from "vitest";
import { triviaBonus, clearBonus } from "../src/game/bonus.js";
import { liveStarProgress, getLevel } from "../src/game/levels.js";

describe("bonus points and star progress", () => {
  it("adds trivia streak and speed bonuses on top of the base trivia award", () => {
    const first = triviaBonus({ streak: 1, speed: 100 });
    const later = triviaBonus({ streak: 4, speed: 50 });
    expect(first.total).toBe(350);
    expect(later.streak).toBe(150);
    expect(later.total).toBe(450);
  });

  it("awards extra points for multi-line clears and combos", () => {
    expect(clearBonus({ lines: 1, combo: 1 }).total).toBe(0);
    expect(clearBonus({ lines: 2, combo: 1 }).multi).toBe(80);
    expect(clearBonus({ lines: 3, combo: 3 }).total).toBeGreaterThan(clearBonus({ lines: 2, combo: 2 }).total);
  });

  it("tracks live star progress toward the next milestone", () => {
    const level = getLevel(1);
    const early = liveStarProgress(10, level);
    const mid = liveStarProgress(level.star2, level);
    const top = liveStarProgress(level.star3, level);
    expect(early.nextLabel).toContain("★★");
    expect(mid.stars).toBe(2);
    expect(top.stars).toBe(3);
  });
});
