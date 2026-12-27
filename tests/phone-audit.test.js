/**
 * @vitest-environment jsdom
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUESTIONS } from "../src/data/questions.js";
import {
  dailyStreakLabel,
  previousDateKey,
  recordDailyCompletion,
  visibleDailyStreak,
} from "../src/game/dailyStreak.js";
import { shareScore, shareScoreText } from "../src/game/share.js";
import { GOOD_SCORE, isValidEmail, shouldShowSignup, signupMailto } from "../src/game/signup.js";
import { SAVE_KEY, defaultSave, writeSave } from "../src/game/storage.js";
import { todayKey } from "../src/game/rng.js";

const main = readFileSync("src/main.js", "utf8");

describe("phone audit question and menu rules", () => {
  it("keeps at least 320 questions and unique prompts", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(320);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    expect(new Set(QUESTIONS.map((q) => q.question)).size).toBe(QUESTIONS.length);
  });

  it("uses one Classic starter on a fresh home menu", () => {
    expect(main).toContain('data-testid="play-now"');
    expect(main).toContain("<strong>Classic</strong>");
    expect(main).toContain('save.activeGame\n            ? `<button class="mode-btn mode-classic"');
    expect(main).not.toContain("PLAY NOW");
  });
});

describe("daily streak", () => {
  it("increments on consecutive local dates and resets after a gap", () => {
    const day1 = "2026-12-21";
    const day2 = "2026-12-22";
    const day4 = "2026-12-24";
    let state = recordDailyCompletion(null, day1);
    expect(state.streak).toBe(1);
    expect(state.dates[day1]).toBe(true);
    state = recordDailyCompletion(state, day1);
    expect(state.streak).toBe(1);
    state = recordDailyCompletion(state, day2);
    expect(state.streak).toBe(2);
    expect(visibleDailyStreak(state, day2)).toBe(2);
    expect(visibleDailyStreak(state, "2026-12-23")).toBe(2);
    expect(visibleDailyStreak(state, day4)).toBe(0);
    state = recordDailyCompletion(state, day4);
    expect(state.streak).toBe(1);
    expect(previousDateKey("2026-03-01")).toBe("2026-02-28");
    expect(dailyStreakLabel(3)).toBe("🔥 3-day streak");
  });
});

describe("share and adult signup helpers", () => {
  it("builds share text with mode, score, and the public URL", () => {
    expect(shareScoreText({ modeLabel: "Classic", score: 240 })).toBe(
      "I scored 240 in Classic on Trivia Tumble! https://triviatumble.com",
    );
  });

  it("falls back to the clipboard when navigator.share is missing", async () => {
    const writeText = vi.fn(async () => {});
    const result = await shareScore({
      modeLabel: "Daily Challenge",
      score: 180,
      navigatorLike: { clipboard: { writeText } },
    });
    expect(result).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(
      "I scored 180 in Daily Challenge on Trivia Tumble! https://triviatumble.com",
    );
  });

  it("validates email and builds a mailto without faking a backend", () => {
    expect(isValidEmail("parent@example.com")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(signupMailto("parent@example.com")).toBe(
      "mailto:support@delavidolabs.com?subject=Get%20new%20levels%20first%20(Trivia%20Tumble)&body=Please%20add%20parent%40example.com%20to%20the%20Delavido%20Labs%20new%20levels%20list.",
    );
    expect(shouldShowSignup({ score: GOOD_SCORE, mode: "classic", status: "over" })).toBe(true);
    expect(shouldShowSignup({ score: 80, mode: "classic", status: "over" })).toBe(false);
    expect(shouldShowSignup({ score: 20, mode: "daily", status: "over" })).toBe(true);
    expect(main).toContain("SIGNUP_HEADLINE");
    expect(main).toContain("Share Score");
    expect(main).toContain("Try Rocket Row Rally");
    expect(main).toContain("ROCKET_ROW_RALLY_URL");
    expect(main).toContain("PRIVACY_URL");
    expect(readFileSync("src/game/signup.js", "utf8")).toContain("Get new levels first.");
    expect(readFileSync("src/game/signup.js", "utf8")).toContain("https://rocketrowrally.com/");
    expect(readFileSync("src/game/signup.js", "utf8")).toContain("https://delavidolabs.com/privacy/");
    expect(main).not.toMatch(/grok|cursor\.com|oasis/i);
  });
});

describe("phone audit UI", () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
    document.body.innerHTML = `
      <div id="root"></div>
      <canvas id="celebrate-canvas" class="celebration"></canvas>
      <div id="drag-ghost" class="drag-ghost" data-testid="drag-ghost"></div>
    `;
  });

  afterEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
  });

  it("shows one Classic button and the daily streak badge on the home menu", async () => {
    const save = defaultSave();
    save.seenRotateHint = true;
    const today = todayKey();
    save.dailyStreak = { streak: 3, lastDate: today, dates: { [today]: true } };
    writeSave(save);
    await import("../src/main.js");
    const classicButtons = [...document.querySelectorAll("button")].filter((btn) =>
      /^classic$/i.test(btn.querySelector("strong")?.textContent || btn.textContent.trim()),
    );
    expect(document.querySelector("[data-testid=play-now]")?.textContent).toContain("Classic");
    expect(document.querySelector("[data-testid=start-classic]")).toBeNull();
    expect(classicButtons).toHaveLength(1);
    expect(document.querySelector("[data-testid=daily-streak]")?.textContent).toBe("🔥 3-day streak");
    expect(document.querySelector("[data-testid=start-daily]")).toBeTruthy();
    expect(document.querySelector("[data-testid=home-logo]")?.getAttribute("src")).toBe("./logo.svg");
    expect(document.querySelector("[data-testid=home-logo]")?.getAttribute("alt")).toBe("Trivia Tumble");
  });

  it("shows Share Score, signup, and Rocket Row Rally after a good game-over score", async () => {
    const save = defaultSave();
    save.seenRotateHint = true;
    save.resumePlay = true;
    save.activeGame = {
      mode: "classic",
      levelId: null,
      dailyKey: null,
      board: Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => ({ color: "#fff", gem: false }))),
      tray: [null, null, null],
      score: 240,
      lines: 6,
      combo: 0,
      bestCombo: 2,
      triviaMeter: 0,
      triviaStreak: 0,
      bestTriviaStreak: 0,
      questionsAnswered: 0,
      gems: 0,
      moves: 12,
      bombs: 0,
      swaps: 0,
      lifelines: 0,
      revives: 0,
      bombArmed: false,
      seenIds: [],
      status: "over",
      trivia: null,
      fact: null,
      startedAt: Date.now(),
      settingsSnapshot: { ...save.settings },
    };
    writeSave(save);
    await import("../src/main.js");
    expect(document.querySelector("[data-testid=game-over]")).toBeTruthy();
    expect(document.querySelector("[data-testid=share-score]")?.textContent).toBe("Share Score");
    expect(document.querySelector("[data-testid=signup-card]")?.textContent).toContain("Get new levels first.");
    expect(document.querySelector("[data-testid=rocket-row-rally]")?.getAttribute("href")).toBe(
      "https://rocketrowrally.com/",
    );
    expect(JSON.parse(localStorage.getItem(SAVE_KEY)).bestClassic).toBe(0);
  });
});
