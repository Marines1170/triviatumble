export const CHAPTERS = [
  { id: "wonders", name: "World Wonders", emoji: "🌎", blurb: "Landmarks, rivers, and far places" },
  { id: "science", name: "Science Lab", emoji: "🔬", blurb: "Space, matter, and discovery" },
  { id: "history", name: "History Hall", emoji: "📜", blurb: "Turning points and lost archives" },
  { id: "arts", name: "Arts & Letters", emoji: "🎭", blurb: "Books, music, stage, and film" },
  { id: "nature", name: "Wild Earth", emoji: "🌿", blurb: "Animals, oceans, and living systems" },
  { id: "culture", name: "World Culture", emoji: "🗺️", blurb: "Languages, inventions, and traditions" },
];

const GOALS = [
  { type: "rows", target: 4, label: "Clear 4 lines" },
  { type: "score", target: 420, label: "Score 420" },
  { type: "trivia", target: 2, label: "Trivia streak 2" },
  { type: "gems", target: 3, label: "Collect 3 gems" },
  { type: "moves", target: 18, score: 500, label: "Score 500 in 18 moves" },
  { type: "rows", target: 8, label: "Clear 8 lines" },
];

const TITLES = [
  ["Trailhead", "River Gate", "High Pass", "Cliff Watch", "Summit Mark", "Wonder Crown"],
  ["Spark Lab", "Orbit Desk", "Atom Bench", "Signal Room", "Quantum Loft", "Nova Rank"],
  ["Archive", "Forum Steps", "Harbor Log", "Cipher Desk", "Empire Map", "Laureate"],
  ["Overture", "Stage Left", "Canon Shelf", "Reel Room", "Finale Hall", "Laurels"],
  ["Tide Pool", "Canopy", "Migration", "Deep Current", "Night Watch", "Guardian"],
  ["Market Gate", "Silk Road", "Workshop", "Festival", "Crossroads", "Polyglot"],
];

export const LEVELS = CHAPTERS.flatMap((chapter, chapterIndex) =>
  TITLES[chapterIndex].map((title, i) => {
    const id = chapterIndex * 6 + i + 1;
    const goal = { ...GOALS[i] };
    if (goal.type === "score") goal.target += chapterIndex * 80;
    if (goal.type === "rows") goal.target += Math.floor(chapterIndex / 2);
    if (goal.type === "trivia") goal.target += chapterIndex >= 3 ? 1 : 0;
    if (goal.type === "gems") goal.target += chapterIndex >= 4 ? 1 : 0;
    if (goal.type === "moves") {
      goal.score += chapterIndex * 70;
      goal.target = Math.max(12, goal.target - chapterIndex);
      goal.label = `Score ${goal.score} in ${goal.target} moves`;
    } else if (goal.type === "score") {
      goal.label = `Score ${goal.target}`;
    } else if (goal.type === "rows") {
      goal.label = `Clear ${goal.target} lines`;
    } else if (goal.type === "trivia") {
      goal.label = `Trivia streak ${goal.target}`;
    } else if (goal.type === "gems") {
      goal.label = `Collect ${goal.target} gems`;
    }
    const star2 = 520 + id * 28;
    const star3 = 820 + id * 36;
    return {
      id,
      chapterId: chapter.id,
      chapterIndex,
      chapterName: chapter.name,
      title,
      goal,
      star2,
      star3,
      gemSeeds: goal.type === "gems" ? goal.target + 2 : chapterIndex >= 2 ? 2 : 0,
      moveLimit: goal.type === "moves" ? goal.target : null,
    };
  }),
);

export function getLevel(id) {
  return LEVELS.find((level) => level.id === Number(id)) || LEVELS[0];
}

export function isLevelPlayable(levelId, { unlockAll = true, unlockedLevel = 1 } = {}) {
  if (unlockAll) return true;
  return Number(levelId) <= Number(unlockedLevel);
}

export function starsForScore(score, level, won) {
  if (!won) return 0;
  if (score >= level.star3) return 3;
  if (score >= level.star2) return 2;
  return 1;
}

export function liveStarProgress(score, level) {
  if (!level) return { stars: 0, nextLabel: "", nextTarget: 0, ratio: 0 };
  const stars = score >= level.star3 ? 3 : score >= level.star2 ? 2 : score > 0 ? 1 : 0;
  if (score < level.star2) {
    return { stars, nextLabel: `Next ★★ ${level.star2}`, nextTarget: level.star2, ratio: Math.min(1, score / level.star2) };
  }
  if (score < level.star3) {
    return { stars, nextLabel: `Next ★★★ ${level.star3}`, nextTarget: level.star3, ratio: Math.min(1, score / level.star3) };
  }
  return { stars: 3, nextLabel: "★★★ pace", nextTarget: level.star3, ratio: 1 };
}

export function goalProgress(state, level) {
  const goal = level.goal;
  if (goal.type === "score") return { current: state.score, target: goal.target, done: state.score >= goal.target };
  if (goal.type === "rows") return { current: state.lines, target: goal.target, done: state.lines >= goal.target };
  if (goal.type === "trivia") return { current: state.bestTriviaStreak, target: goal.target, done: state.bestTriviaStreak >= goal.target };
  if (goal.type === "gems") return { current: state.gems, target: goal.target, done: state.gems >= goal.target };
  if (goal.type === "moves") {
    return {
      current: state.score,
      target: goal.score,
      done: state.score >= goal.score,
      failed: state.moves >= goal.target && state.score < goal.score,
    };
  }
  return { current: 0, target: 1, done: false };
}
