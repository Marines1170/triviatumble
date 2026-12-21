import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUDIO_PROFILE, sfx } from "../src/game/audio.js";
import { CELEBRATION_PROFILE } from "../src/game/celebrate.js";
import { TOUCH_LIFT_PX, pointerLift } from "../src/game/drag.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("Rocket Rally matched audio, fanfare, and drag feel", () => {
  it("uses the loud compressed mobile audio graph", () => {
    expect(AUDIO_PROFILE.masterGain).toBe(2.55);
    expect(AUDIO_PROFILE.compressor).toEqual({
      threshold: -16,
      knee: 12,
      ratio: 6,
      attack: 0.003,
      release: 0.18,
    });
    expect(AUDIO_PROFILE.applauseSeconds.min).toBeGreaterThanOrEqual(2.5);
    expect(AUDIO_PROFILE.applauseSeconds.max).toBeLessThanOrEqual(3.55);
    const audio = read("src/game/audio.js");
    expect(audio).toContain("createDynamicsCompressor");
    expect(audio).toContain("audioSession");
    expect(audio).toContain("playback");
    expect(typeof sfx.pickup).toBe("function");
    expect(typeof sfx.snap).toBe("function");
    expect(typeof sfx.place).toBe("function");
    expect(typeof sfx.clear).toBe("function");
    expect(typeof sfx.win).toBe("function");
  });

  it("launches dual-corner confetti for 3.4 to 5.2 seconds", () => {
    expect(CELEBRATION_PROFILE.confettiLifeSeconds).toEqual({ min: 3.4, max: 5.2 });
    expect(CELEBRATION_PROFILE.spectacularDurationMs).toBeGreaterThanOrEqual(5200);
    const celebrate = read("src/game/celebrate.js");
    expect(celebrate).toContain("window.innerWidth * 0.08");
    expect(celebrate).toContain("window.innerWidth * 0.92");
    expect(celebrate).toContain("3.4 + Math.random() * 1.8");
  });

  it("lifts dragged blocks 78px on touch like Rocket Row Rally", () => {
    expect(TOUCH_LIFT_PX).toBe(78);
    expect(pointerLift("touch")).toBe(78);
    expect(pointerLift("pen")).toBe(78);
  });

  it("plays pickup, snap, drop, clear, and win fanfare from the game loop", () => {
    const main = read("src/main.js");
    expect(main).toContain("sfx.pickup()");
    expect(main).toContain("sfx.snap()");
    expect(main).toContain("sfx.place()");
    expect(main).toContain("sfx.clear(");
    expect(main).toContain("sfx.win()");
    expect(main).toContain("celebrate(true)");
    const html = read("index.html");
    expect(html).toContain('id="celebrate-canvas"');
    expect(main).not.toContain('id="celebrate-canvas"');
  });
});
