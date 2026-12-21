import { describe, expect, it } from "vitest";
import { QUESTIONS, BANNED_GIMMES } from "../src/data/questions.js";
import { fisherYates } from "../src/game/rng.js";
import { shuffleQuestion } from "../src/game/trivia.js";

describe("question bank integrity", () => {
  it("has five difficulty tiers and unique ids", () => {
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const tier of [1, 2, 3, 4, 5]) {
      expect(QUESTIONS.some((q) => q.tier === tier)).toBe(true);
    }
  });

  it("gives every question four unique choices that include the answer", () => {
    for (const q of QUESTIONS) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(q.question.length).toBeGreaterThan(12);
      expect(q.fact.length).toBeGreaterThan(12);
    }
  });

  it("removes the trivial Grand Canyon gimme and similar softball questions", () => {
    const texts = QUESTIONS.map((q) => q.question);
    expect(texts).not.toContain("Which river carved the Grand Canyon?");
    for (const banned of BANNED_GIMMES) {
      expect(texts).not.toContain(banned);
    }
    expect(texts.some((text) => /grand canyon/i.test(text) && /which river carved/i.test(text))).toBe(false);
  });

  it("shuffles answers with Fisher-Yates without dropping the correct choice", () => {
    const dealt = shuffleQuestion(QUESTIONS[0], () => 0.3);
    expect(dealt.options).toHaveLength(4);
    expect(dealt.options).toContain(dealt.answer);
    const shuffled = fisherYates([1, 2, 3, 4], () => 0.1);
    expect(shuffled.sort()).toEqual([1, 2, 3, 4]);
  });
});
