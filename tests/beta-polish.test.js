import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { QUESTIONS } from "../src/data/questions.js";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("beta polish standards", () => {
  it("uses Exit on the Levels screen and never Home or Play Again as button labels", () => {
    const main = read("src/main.js");
    expect(main).toContain("${EXIT_LABEL}");
    expect(main).toContain('data-testid="levels-exit"');
    expect(main).not.toMatch(/>Home</);
    expect(main).not.toMatch(/Play Again/);
    expect(main).not.toContain('data-testid="levels-home"');
  });

  it("bundles fonts locally and makes no Google Fonts requests", () => {
    const html = read("index.html");
    const css = read("src/styles.css");
    expect(html).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(css).not.toMatch(/fonts\.googleapis\.com|fonts\.gstatic\.com/);
    expect(css).toContain('font-family: "Fredoka"');
    expect(css).toContain('font-family: "Nunito"');
    for (const file of [
      "src/fonts/fredoka-latin.woff2",
      "src/fonts/fredoka-latin-ext.woff2",
      "src/fonts/nunito-latin.woff2",
      "src/fonts/nunito-latin-ext.woff2",
    ]) {
      expect(existsSync(new URL(`../${file}`, import.meta.url))).toBe(true);
    }
  });

  it("ships PNG icons, an Apple touch icon, and an accurate manifest count", () => {
    const html = read("index.html");
    const manifest = JSON.parse(read("public/manifest.webmanifest"));
    expect(html).toContain("/apple-touch-icon.png");
    expect(existsSync(new URL("../public/apple-touch-icon.png", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../public/icon-192.png", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../public/icon-512.png", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../public/icon-1024.png", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../public/favicon.ico", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../branding/icons/icon-1024.png", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../public/logo.svg", import.meta.url))).toBe(true);
    expect(existsSync(new URL("../public/logo-transparent.png", import.meta.url))).toBe(true);
    expect(read("public/favicon.svg")).toContain('id="bgTT"');
    expect(read("public/favicon.svg")).not.toContain(">TT</text>");
    expect(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.type === "image/png")).toBe(true);
    expect(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.type === "image/png")).toBe(true);
    expect(manifest.description).toContain(String(QUESTIONS.length));
    expect(manifest.description).not.toContain("500+");
  });

  it("wires the approved logo into the home header", () => {
    const main = read("src/main.js");
    expect(main).toContain('data-testid="home-logo"');
    expect(main).toContain('src="./logo.svg"');
    expect(main).toContain('alt="Trivia Tumble"');
  });

  it("keeps rotate and other controls at a 44px touch target", () => {
    const css = read("src/styles.css");
    expect(css).toMatch(/\.rotate-btn \{[\s\S]*?width: 44px;/);
    expect(css).toMatch(/\.rotate-btn \{[\s\S]*?height: 44px;/);
    expect(css).toMatch(/\.power-btn \{[\s\S]*?min-height: 44px;/);
    expect(css).toMatch(/\.toggle \{[\s\S]*?height: 44px;/);
  });

  it("links Privacy Policy and Support from the app", () => {
    const main = read("src/main.js");
    expect(main).toContain("https://delavidolabs.com/privacy");
    expect(main).toContain("https://delavidolabs.com/support");
    expect(main).toContain("Privacy Policy");
    expect(main).toContain("Support");
  });
});
