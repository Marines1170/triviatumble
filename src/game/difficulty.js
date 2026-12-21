export const DIFFICULTY_MODES = ["exponential", "hard", "expert"];

export const TIER_LABELS = {
  1: "Solid",
  2: "Challenging",
  3: "Hard",
  4: "Expert",
  5: "Master",
};

export function clampTier(value) {
  return Math.max(1, Math.min(5, value));
}

export function startingTier(mode) {
  if (mode === "expert") return 4;
  if (mode === "hard") return 3;
  return 1;
}

export function questionTier({
  difficultyMode = "exponential",
  level = 1,
  triviaStreak = 0,
  score = 0,
  questionsAnswered = 0,
} = {}) {
  const start = startingTier(difficultyMode);
  const streakRamp = Math.floor(Math.pow(Math.max(0, triviaStreak), 1.35) / 2.8);
  const levelRamp = Math.floor(Math.max(0, level - 1) / 9);
  const scoreRamp = Math.floor(Math.max(0, score) / 1400);
  const askedRamp = Math.floor(Math.max(0, questionsAnswered) / 5);
  const exponential = 1 + streakRamp + levelRamp + scoreRamp + askedRamp;
  return clampTier(Math.max(start, exponential));
}

export function speedBonus(elapsedMs) {
  if (elapsedMs <= 2000) return 100;
  if (elapsedMs <= 4000) return 50;
  return 0;
}
