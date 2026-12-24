import { describe, expect, it } from "vitest";
import { QUESTIONS, BANNED_GIMMES } from "../src/data/questions.js";
import { fisherYates } from "../src/game/rng.js";
import { eligibleQuestions, pickQuestion, shuffleQuestion } from "../src/game/trivia.js";

describe("question bank integrity", () => {
  it("has at least 300 questions, 60+ per tier, and unique ids and prompts", () => {
    const ids = QUESTIONS.map((q) => q.id);
    const prompts = QUESTIONS.map((q) => q.question);
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(320);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(prompts).size).toBe(prompts.length);
    for (const tier of [1, 2, 3, 4, 5]) {
      expect(QUESTIONS.filter((q) => q.tier === tier).length).toBeGreaterThanOrEqual(60);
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
    expect(texts).not.toContain("Mount Kilimanjaro is in which country?");
    expect(texts).not.toContain("What gas do plants take in for photosynthesis?");
  });

  it("keeps Tier 1 approachable and makes the Venus spin question unambiguous", () => {
    const tier1 = QUESTIONS.filter((q) => q.tier === 1);
    const tier1Text = tier1.map((q) => q.question).join("\n");
    expect(tier1.length).toBeGreaterThanOrEqual(60);
    expect(tier1Text).not.toMatch(/Machu Picchu/i);
    expect(tier1Text).not.toMatch(/chemical symbol for potassium/i);
    expect(tier1Text).not.toMatch(/strait separates Spain from Morocco/i);
    expect(QUESTIONS.some((q) => /Machu Picchu/i.test(q.question) && q.tier >= 2)).toBe(true);
    expect(QUESTIONS.some((q) => /chemical symbol for potassium/i.test(q.question) && q.tier >= 2)).toBe(true);
    expect(QUESTIONS.some((q) => /strait separates Spain from Morocco/i.test(q.question) && q.tier >= 2)).toBe(true);

    const venus = QUESTIONS.find((q) => /spin once on its axis than to orbit the Sun/i.test(q.question));
    expect(venus).toBeTruthy();
    expect(venus.answer).toBe("Venus");
    expect(venus.options).toContain("Venus");
    expect(venus.options).not.toContain("Mercury");
    expect(QUESTIONS.map((q) => q.question)).not.toContain("Which planet has a day longer than its year?");
  });

  it("keeps Expert and Master draws on hard tiers instead of dropping to easy leftovers", () => {
    const expertPool = eligibleQuestions({ tier: 4 });
    expect(expertPool.every((q) => q.tier >= 4)).toBe(true);
    const picked = pickQuestion({
      difficultyMode: "exponential",
      level: 36,
      triviaStreak: 0,
      score: 700,
      questionsAnswered: 0,
      seenIds: [],
      topic: "all",
    }, () => 0.2);
    expect(picked.tier).toBeGreaterThanOrEqual(4);
    expect(picked.dealt.question).not.toBe("Mount Kilimanjaro is in which country?");
  });

  it("shuffles answers with Fisher-Yates without dropping the correct choice", () => {
    const dealt = shuffleQuestion(QUESTIONS[0], () => 0.3);
    expect(dealt.options).toHaveLength(4);
    expect(dealt.options).toContain(dealt.answer);
    const shuffled = fisherYates([1, 2, 3, 4], () => 0.1);
    expect(shuffled.sort()).toEqual([1, 2, 3, 4]);
  });
});
