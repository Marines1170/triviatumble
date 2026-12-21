import { QUESTIONS } from "../data/questions.js";
import { fisherYates } from "./rng.js";
import { questionTier } from "./difficulty.js";

export const TOPICS = [
  { id: "all", label: "All topics" },
  { id: "history", label: "History" },
  { id: "science", label: "Science" },
  { id: "geography", label: "Geography" },
  { id: "arts", label: "Arts" },
  { id: "nature", label: "Nature" },
  { id: "inventions", label: "Inventions" },
  { id: "culture", label: "Culture" },
];

export function shuffleQuestion(question, rand = Math.random) {
  const options = fisherYates(question.options, rand);
  return {
    ...question,
    options,
    answer: question.answer,
  };
}

export function eligibleQuestions({
  seenIds = [],
  topic = "all",
  tier = 1,
} = {}) {
  const seen = new Set(seenIds);
  const pool = QUESTIONS.filter((q) => (topic === "all" || q.topic === topic) && !seen.has(q.id));
  const exact = pool.filter((q) => q.tier === tier);
  if (exact.length) return exact;
  const harder = pool.filter((q) => q.tier > tier).sort((a, b) => a.tier - b.tier);
  if (harder.length) return harder.filter((q) => q.tier === harder[0].tier);
  if (pool.length) {
    const highest = Math.max(...pool.map((q) => q.tier));
    return pool.filter((q) => q.tier === highest);
  }
  const fallback = QUESTIONS.filter((q) => topic === "all" || q.topic === topic);
  const highest = Math.max(...fallback.map((q) => q.tier));
  return fallback.filter((q) => q.tier === Math.max(tier, highest) || q.tier === highest);
}

export function pickQuestion(state, rand = Math.random) {
  const requested = questionTier(state);
  const pool = eligibleQuestions({
    seenIds: state.seenIds,
    topic: state.topic,
    tier: requested,
  });
  const question = pool[Math.floor(rand() * pool.length)];
  return { tier: question.tier, dealt: shuffleQuestion(question, rand) };
}

export function applyFiftyFifty(dealt, rand = Math.random) {
  const wrong = dealt.options.filter((opt) => opt !== dealt.answer);
  const keepWrong = fisherYates(wrong, rand)[0];
  const remaining = fisherYates([dealt.answer, keepWrong], rand);
  return { ...dealt, options: remaining, lifelineUsed: true };
}

export function dailyQuestionSet(dateKey, rand) {
  const order = fisherYates(QUESTIONS, rand);
  return order.slice(0, 24).map((q) => q.id);
}
