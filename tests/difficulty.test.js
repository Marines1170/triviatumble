import { describe, expect, it } from "vitest";
import { questionTier } from "../src/game/difficulty.js";

describe("exponential difficulty scaling", () => {
  it("starts at tier 1 on the default exponential curve", () => {
    expect(questionTier({ difficultyMode: "exponential", level: 1, triviaStreak: 0, score: 0, questionsAnswered: 0 })).toBe(1);
  });

  it("ramps steeply as streak, level, and score rise", () => {
    const early = questionTier({ difficultyMode: "exponential", level: 1, triviaStreak: 1, score: 200, questionsAnswered: 1 });
    const mid = questionTier({ difficultyMode: "exponential", level: 10, triviaStreak: 3, score: 900, questionsAnswered: 4 });
    const late = questionTier({ difficultyMode: "exponential", level: 24, triviaStreak: 8, score: 3200, questionsAnswered: 14 });
    expect(mid).toBeGreaterThan(early);
    expect(late).toBeGreaterThan(mid);
    expect(late).toBe(5);
    expect(questionTier({ difficultyMode: "exponential", level: 36, triviaStreak: 0, score: 700, questionsAnswered: 0 })).toBeGreaterThanOrEqual(4);
  });

  it("lets Hard and Expert start tougher than question one on Exponential", () => {
    const exp = questionTier({ difficultyMode: "exponential", level: 1, triviaStreak: 0, score: 0, questionsAnswered: 0 });
    const hard = questionTier({ difficultyMode: "hard", level: 1, triviaStreak: 0, score: 0, questionsAnswered: 0 });
    const expert = questionTier({ difficultyMode: "expert", level: 1, triviaStreak: 0, score: 0, questionsAnswered: 0 });
    expect(hard).toBeGreaterThan(exp);
    expect(expert).toBeGreaterThan(hard);
  });
});
