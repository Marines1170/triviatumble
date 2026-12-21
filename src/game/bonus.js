export function triviaBonus({ streak = 1, speed = 0 } = {}) {
  const trivia = 250;
  const streakBonus = Math.max(0, streak - 1) * 50;
  const speedBonus = Math.max(0, speed);
  return {
    trivia,
    speed: speedBonus,
    streak: streakBonus,
    total: trivia + speedBonus + streakBonus,
  };
}

export function clearBonus({ lines = 0, combo = 0 } = {}) {
  const multi = lines > 1 ? lines * 40 : 0;
  const comboBonus = combo > 1 ? combo * 35 : 0;
  return {
    multi,
    combo: comboBonus,
    total: multi + comboBonus,
  };
}

export function nextStarTarget(score, level) {
  if (!level) return null;
  if (score < level.star2) return { stars: 2, target: level.star2, label: `★★ at ${level.star2}` };
  if (score < level.star3) return { stars: 3, target: level.star3, label: `★★★ at ${level.star3}` };
  return { stars: 3, target: level.star3, label: "★★★ pace" };
}

export function liveStars(score, level) {
  if (!level) return 0;
  if (score >= level.star3) return 3;
  if (score >= level.star2) return 2;
  if (score > 0) return 1;
  return 0;
}
