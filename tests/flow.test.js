import { describe, expect, it } from "vitest";
import { CONTINUE_LABEL, EXIT_LABEL, overlayActions, nextLevelId, homeContinueLabel } from "../src/game/flow.js";

describe("Continue and Exit flow", () => {
  it("uses Continue after a level win and offers Exit", () => {
    const actions = overlayActions({ status: "won", mode: "levels", levelId: 3, lastLevelId: 36 });
    expect(actions.primary).toBe("Continue");
    expect(actions.primary).toBe(CONTINUE_LABEL);
    expect(actions.primaryAction).toBe("next-level");
    expect(actions.showExit).toBe(true);
    expect(actions.secondary).toEqual([EXIT_LABEL]);
    expect(actions.buttons).toEqual(["Continue", "Exit"]);
    expect(actions.primary).not.toBe("Play Again");
    expect(actions.primary).not.toBe("Next Level");
    expect(actions.buttons).not.toContain("Home");
    expect(actions.buttons).not.toContain("Play Again");
  });

  it("uses Continue when resuming a paused or saved run", () => {
    const paused = overlayActions({ status: "paused", mode: "classic" });
    const resume = overlayActions({ status: "resume", mode: "daily" });
    expect(paused.primary).toBe("Continue");
    expect(resume.primary).toBe("Continue");
    expect(paused.buttons).toEqual(["Continue", "Exit"]);
    expect(resume.buttons).toEqual(["Continue", "Exit"]);
    expect(homeContinueLabel({ mode: "classic" })).toBe("Continue");
    expect(CONTINUE_LABEL).toBe("Continue");
    expect(EXIT_LABEL).toBe("Exit");
  });

  it("advances to the next level id from Continue", () => {
    expect(nextLevelId(4, 36)).toBe(5);
    expect(nextLevelId(36, 36)).toBe(null);
  });
});
