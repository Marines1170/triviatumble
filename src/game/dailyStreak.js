import { todayKey } from "./rng.js";

export function defaultDailyStreak() {
  return { streak: 0, lastDate: null, dates: {} };
}

export function previousDateKey(dateKey) {
  const [year, month, day] = String(dateKey).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() - 1);
  return todayKey(date);
}

export function normalizeDailyStreak(value) {
  const fallback = defaultDailyStreak();
  if (!value || typeof value !== "object") return fallback;
  const dates = value.dates && typeof value.dates === "object" ? { ...value.dates } : {};
  return {
    streak: Math.max(0, Number(value.streak) || 0),
    lastDate: typeof value.lastDate === "string" ? value.lastDate : null,
    dates,
  };
}

export function visibleDailyStreak(state, today = todayKey()) {
  const current = normalizeDailyStreak(state);
  if (!current.lastDate || current.streak <= 0) return 0;
  if (current.lastDate === today || current.lastDate === previousDateKey(today)) return current.streak;
  return 0;
}

export function recordDailyCompletion(state, today = todayKey()) {
  const current = normalizeDailyStreak(state);
  if (current.lastDate === today) {
    return { ...current, dates: { ...current.dates, [today]: true } };
  }
  const continued = current.lastDate === previousDateKey(today);
  return {
    streak: continued ? current.streak + 1 : 1,
    lastDate: today,
    dates: { ...current.dates, [today]: true },
  };
}

export function dailyStreakLabel(count) {
  const n = Math.max(0, Number(count) || 0);
  if (n <= 0) return "🔥 Start a streak";
  return `🔥 ${n}-day streak`;
}
