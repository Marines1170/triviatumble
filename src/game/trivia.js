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
  const nearby = pool.filter((q) => Math.abs(q.tier - tier) === 1);
  if (nearby.length) return nearby;
  if (pool.length) return pool;
  return QUESTIONS.filter((q) => topic === "all" || q.topic === topic);
}

export function pickQuestion(state, rand = Math.random) {
  const tier = questionTier(state);
  const pool = eligibleQuestions({
    seenIds: state.seenIds,
    topic: state.topic,
    tier,
  });
  const question = pool[Math.floor(rand() * pool.length)];
  return { tier, dealt: shuffleQuestion(question, rand) };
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
