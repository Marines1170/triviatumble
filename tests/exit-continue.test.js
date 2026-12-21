import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONTINUE_LABEL, EXIT_LABEL, overlayActions } from "../src/game/flow.js";

const main = readFileSync(new URL("../src/main.js", import.meta.url), "utf8");

describe("every Exit and Continue control is wired", () => {
  it("renders Continue and Exit on pause, game over, and level complete", () => {
    for (const status of ["paused", "won", "over"]) {
      const actions = overlayActions({ status, mode: "levels", levelId: 4, lastLevelId: 36 });
      expect(actions.buttons).toEqual([CONTINUE_LABEL, EXIT_LABEL]);
    }
    expect(main).toContain('data-testid="continue-btn">${CONTINUE_LABEL}');
    expect(main).toContain('data-testid="exit-btn">${EXIT_LABEL}');
    expect(main).toContain('data-testid="keep-playing">${CONTINUE_LABEL}');
  });

  it("renders Continue and Exit for a saved run and Exit on the Levels screen", () => {
    expect(main).toContain('data-testid="continue-game"');
    expect(main).toContain('data-testid="exit-saved"');
    expect(main).toContain('data-testid="levels-exit">${EXIT_LABEL}');
    expect(main).toContain("${CONTINUE_LABEL}");
    expect(main).toContain("${EXIT_LABEL}");
  });

  it("binds every Continue and Exit control to a real handler", () => {
    expect(main).toContain('querySelector("[data-testid=continue-game]")?.addEventListener("click", resumeRun)');
    expect(main).toContain('querySelector("[data-testid=exit-saved]")');
    expect(main).toContain('querySelector("[data-testid=levels-exit]")');
    expect(main).toContain('querySelectorAll("[data-testid=continue-btn]")');
    expect(main).toContain('querySelectorAll("[data-testid=exit-btn]")');
    expect(main).toContain('querySelector("[data-testid=keep-playing]")');
    expect(main).toContain("btn.addEventListener(\"click\", exitToMenu)");
    expect(main).not.toMatch(/>Home</);
    expect(main).not.toMatch(/Play Again/);
  });
});
