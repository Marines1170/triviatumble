import { defaultDailyStreak, normalizeDailyStreak } from "./dailyStreak.js";

export const SAVE_KEY = "trivia-tumble-v1";

export const DEFAULT_SETTINGS = {
  muted: false,
  volume: 0.9,
  sound: true,
  difficultyMode: "exponential",
  unlockAll: true,
  topicFilter: "all",
};

export function defaultSave() {
  return {
    bestClassic: 0,
    bestDaily: {},
    bestLevels: 0,
    settings: { ...DEFAULT_SETTINGS },
    levels: { stars: {}, unlockedLevel: 1 },
    seenQuestionIds: [],
    activeGame: null,
    resumePlay: false,
    seenHint: false,
    seenRotateHint: false,
    dailyStreak: defaultDailyStreak(),
  };
}

export function loadSave(storage = globalThis.localStorage) {
  const fallback = defaultSave();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      ...fallback,
      ...parsed,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      levels: {
        stars: parsed.levels?.stars || parsed.adventure?.stars || {},
        unlockedLevel: parsed.levels?.unlockedLevel || parsed.adventure?.unlockedLevel || 1,
      },
      bestClassic: parsed.bestClassic ?? parsed.bestScore ?? 0,
      seenQuestionIds: Array.isArray(parsed.seenQuestionIds) ? parsed.seenQuestionIds : [],
      activeGame: parsed.activeGame || null,
      resumePlay: Boolean(parsed.resumePlay && parsed.activeGame),
      seenRotateHint: Boolean(parsed.seenRotateHint),
      dailyStreak: normalizeDailyStreak(parsed.dailyStreak),
    };
  } catch {
    return fallback;
  }
}

export function writeSave(save, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(SAVE_KEY, JSON.stringify(save));
}
