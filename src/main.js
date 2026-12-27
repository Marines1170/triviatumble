import "./styles.css";
import { COLORS, colorStyle, shapeSize } from "./game/pieces.js";
import { SIZE, previewCells } from "./game/board.js";
import {
  POP_IN_MS,
  SNAP_BACK_MS,
  boardMetricsFromRect,
  pointerLift,
  resolveDropTarget,
  shouldStartDrag,
} from "./game/drag.js";
import { CHAPTERS, LEVELS, getLevel, isLevelPlayable, goalProgress, liveStarProgress } from "./game/levels.js";
import { CONTINUE_LABEL, EXIT_LABEL, overlayActions, nextLevelId } from "./game/flow.js";
import { loadSave, writeSave } from "./game/storage.js";
import {
  ROTATE_FIT_NUDGE,
  ROTATE_TOAST,
  ROTATE_TOOLTIP,
  isRotateHintSeen,
  markRotateHintSeen,
  pieceNeedsRotateToFit,
  readRotateHintSeen,
  shouldRetireRotateHint,
  shouldShowRotateHint,
} from "./game/rotateHint.js";
import { TOPICS } from "./game/trivia.js";
import { TIER_LABELS } from "./game/difficulty.js";
import { setAudio, sfx } from "./game/audio.js";
import { launchCelebration } from "./game/celebrate.js";
import { todayKey } from "./game/rng.js";
import { dailyStreakLabel, recordDailyCompletion, visibleDailyStreak } from "./game/dailyStreak.js";
import { shareScore } from "./game/share.js";
import {
  PRIVACY_URL,
  ROCKET_ROW_RALLY_URL,
  SIGNUP_HEADLINE,
  SIGNUP_HELPER,
  isValidEmail,
  shouldShowSignup,
  signupMailto,
} from "./game/signup.js";
import {
  createRun,
  rotateTrayPiece,
  placeOnBoard,
  startTrivia,
  answerTrivia,
  useFiftyFifty,
  closeTrivia,
  useBomb,
  useSwap,
  useRevive,
  serializeRun,
  starsForRun,
} from "./game/session.js";

const root = document.getElementById("root");
let save = loadSave();
if (readRotateHintSeen()) save.seenRotateHint = true;
let screen = save.resumePlay && save.activeGame ? "play" : "home";
let run = save.resumePlay && save.activeGame ? save.activeGame : null;
let selected = null;
let ghost = null;
let drag = null;
let paused = false;
let showSettings = false;
let showHelp = false;
let celebrateStop = null;
let burst = null;
let burstTimer = 0;
let boardMetrics = null;
let boardCells = [];
let dragRaf = 0;
let pendingPointer = null;
let lastGhostKey = "";
let snapBackTimer = 0;
let suppressCellClick = false;
let rotateHintToastVisible = false;
let rotateHintToastShown = false;
let rotateHintToastTimer = 0;
let rotateFitNudgeVisible = false;
let rotateFitNudgeTimer = 0;
let rotatedThisSession = false;
let shareCopied = false;
let shareCopiedTimer = 0;
let signupEmail = "";
let signupError = "";

function persist() {
  if (save.seenRotateHint) markRotateHintSeen(save);
  writeSave(save);
}

function retireRotateHint() {
  markRotateHintSeen(save);
  persist();
  rotateHintToastVisible = false;
  window.clearTimeout(rotateHintToastTimer);
}

function maybeRetireRotateHint() {
  if (
    shouldRetireRotateHint({
      seenRotateHint: isRotateHintSeen(save),
      rotated: rotatedThisSession,
      moves: run?.moves || 0,
    })
  ) {
    retireRotateHint();
  }
}

function showRotateToastIfNeeded() {
  if (!shouldShowRotateHint(save) || rotateHintToastShown || rotatedThisSession) return;
  rotateHintToastShown = true;
  rotateHintToastVisible = true;
  window.clearTimeout(rotateHintToastTimer);
  rotateHintToastTimer = window.setTimeout(() => {
    rotateHintToastVisible = false;
    root.querySelector("[data-testid=rotate-hint-toast]")?.remove();
  }, 4200);
}

function hideRotateFitNudge() {
  rotateFitNudgeVisible = false;
  window.clearTimeout(rotateFitNudgeTimer);
  root.querySelector("[data-testid=rotate-fit-nudge]")?.remove();
}

function selectedNeedsRotateToFit() {
  if (!run || selected == null) return false;
  return pieceNeedsRotateToFit(run.board, run.tray[selected]);
}

function showRotateFitNudge() {
  if (!selectedNeedsRotateToFit()) {
    hideRotateFitNudge();
    return;
  }
  rotateFitNudgeVisible = true;
  window.clearTimeout(rotateFitNudgeTimer);
  rotateFitNudgeTimer = window.setTimeout(() => {
    hideRotateFitNudge();
  }, 2800);
}

function hintTargetIndex() {
  if (selected != null && run?.tray[selected]) return selected;
  return run?.tray.findIndex(Boolean) ?? 0;
}

function ensureHintNode(testid, className, html) {
  let el = root.querySelector(`[data-testid="${testid}"]`);
  if (!el) {
    el = document.createElement("div");
    el.className = className;
    el.dataset.testid = testid;
    el.setAttribute("role", "status");
    el.innerHTML = html;
    (root.querySelector(".play-screen") || root).appendChild(el);
  }
  return el;
}

function placeCalloutAboveTray(el, anchor, minTop = null) {
  if (!el || !anchor) return;
  const pad = 8;
  const br = anchor.getBoundingClientRect();
  const tw = el.offsetWidth || 220;
  const th = el.offsetHeight || 40;
  let left = br.left + br.width / 2 - tw / 2;
  left = Math.max(pad, Math.min(left, window.innerWidth - tw - pad));
  const board = root.querySelector("[data-testid=board]");
  const power = root.querySelector(".power-row");
  const banner = root.querySelector("[data-testid=first-hint]");
  const boardBottom = board?.getBoundingClientRect().bottom ?? br.top - 80;
  const powerTop = power?.getBoundingClientRect().top ?? br.top - 48;
  let top = banner ? banner.getBoundingClientRect().top : (minTop ?? boardBottom) + 6;
  if (minTop != null) top = Math.max(top, minTop + 6);
  if (top + th > powerTop - 4) top = Math.max(boardBottom + 4, powerTop - th - 4);
  if (top < boardBottom + 4) top = boardBottom + 4;
  top = Math.max(pad, top);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  const arrowX = Math.round(Math.max(16, Math.min(br.left + br.width / 2 - left, tw - 16)));
  const stemH = Math.max(10, Math.round(br.top - (top + th) - 8));
  el.style.setProperty("--hint-arrow-x", `${arrowX}px`);
  el.style.setProperty("--hint-stem", `${stemH}px`);
  const arrow = el.querySelector(".rotate-hint-arrow");
  if (arrow) arrow.style.left = `${arrowX}px`;
  const stem = el.querySelector(".rotate-hint-stem");
  if (stem) {
    stem.style.left = `${arrowX}px`;
    stem.style.height = `${stemH}px`;
  }
}

function paintRotateHints() {
  if (screen !== "play" || !run) return;
  const hintOn = shouldShowRotateHint(save);
  const target = hintTargetIndex();
  const needsRotate = selectedNeedsRotateToFit();
  for (let i = 0; i < 3; i += 1) {
    const btn = root.querySelector(`[data-testid=rotate-piece-${i}]`);
    if (!btn) continue;
    const attention = (hintOn && i === target) || (needsRotate && selected === i);
    btn.classList.toggle("attention", attention);
    btn.classList.toggle("nudge", needsRotate && selected === i);
  }

  let stackBottom = null;
  if (hintOn && rotateHintToastVisible) {
    const toast = ensureHintNode("rotate-hint-toast", "rotate-hint-toast", ROTATE_TOAST);
    const board = root.querySelector("[data-testid=board]");
    const pad = 8;
    const tw = toast.offsetWidth || Math.min(320, window.innerWidth - pad * 2);
    const th = toast.offsetHeight || 40;
    let left = (window.innerWidth - tw) / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - tw - pad));
    const banner = root.querySelector("[data-testid=first-hint]");
    const power = root.querySelector(".power-row");
    const boardBottom = board?.getBoundingClientRect().bottom ?? 120;
    let top = banner ? banner.getBoundingClientRect().top : boardBottom + 6;
    const powerTop = power?.getBoundingClientRect().top;
    if (powerTop != null && top + th > powerTop - 4) top = Math.max(boardBottom + 4, powerTop - th - 4);
    top = Math.max(pad, top);
    toast.style.transform = "none";
    toast.style.left = `${Math.round(left)}px`;
    toast.style.top = `${Math.round(top)}px`;
    toast.style.bottom = "auto";
    stackBottom = top + th;
  } else {
    root.querySelector("[data-testid=rotate-hint-toast]")?.remove();
  }

  const tooltip = root.querySelector("[data-testid=rotate-hint-tooltip]");
  if (!hintOn) tooltip?.remove();
  else if (tooltip) {
    if (rotateHintToastVisible) {
      tooltip.style.visibility = "hidden";
    } else {
      tooltip.style.visibility = "";
      const anchor = root.querySelector(`[data-testid=rotate-piece-${target}]`);
      placeCalloutAboveTray(tooltip, anchor, stackBottom);
    }
  }

  if (needsRotate && rotateFitNudgeVisible) {
    const nudge = ensureHintNode(
      "rotate-fit-nudge",
      "rotate-fit-nudge",
      `${ROTATE_FIT_NUDGE}<i class="rotate-hint-stem" aria-hidden="true"></i><i class="rotate-hint-arrow" aria-hidden="true"></i>`,
    );
    const anchor = root.querySelector(`[data-testid=rotate-piece-${selected}]`);
    placeCalloutAboveTray(nudge, anchor);
  } else {
    root.querySelector("[data-testid=rotate-fit-nudge]")?.remove();
  }
}

function applyAudio() {
  setAudio({
    muted: save.settings.muted,
    volume: save.settings.volume,
    sound: save.settings.sound,
  });
}

function saveRun() {
  if (!run) return;
  save.activeGame = serializeRun(run);
  save.resumePlay = true;
  persist();
}

function clearRun() {
  save.activeGame = null;
  save.resumePlay = false;
  persist();
}

function startMode(mode, levelId) {
  sfx.unlock();
  run = createRun({ mode, levelId, settings: save.settings, save });
  selected = null;
  paused = false;
  screen = "play";
  shareCopied = false;
  signupError = "";
  rotatedThisSession = false;
  rotateHintToastShown = false;
  rotateHintToastVisible = false;
  hideRotateFitNudge();
  saveRun();
  render();
}

function resumeRun() {
  if (!save.activeGame) return;
  run = save.activeGame;
  screen = "play";
  paused = false;
  save.resumePlay = true;
  persist();
  render();
}

function exitToMenu() {
  if (run && run.status === "play") saveRun();
  else if (run && (run.status === "won" || run.status === "over")) clearRun();
  paused = false;
  screen = run?.mode === "levels" ? "levels" : "home";
  if (!save.activeGame) run = null;
  render();
}

function bestFor(mode) {
  if (mode === "classic") return save.bestClassic;
  if (mode === "daily") return save.bestDaily[run?.dailyKey] || 0;
  return save.bestLevels;
}

function recordBests() {
  if (!run) return;
  if (run.mode === "classic") save.bestClassic = Math.max(save.bestClassic, run.score);
  if (run.mode === "daily") {
    save.bestDaily[run.dailyKey] = Math.max(save.bestDaily[run.dailyKey] || 0, run.score);
    if (run.status === "over" || run.status === "won") {
      save.dailyStreak = recordDailyCompletion(save.dailyStreak, todayKey());
    }
  }
  if (run.mode === "levels") {
    save.bestLevels = Math.max(save.bestLevels, run.score);
    if (run.status === "won") {
      const stars = starsForRun(run);
      const prev = save.levels.stars[String(run.levelId)] || 0;
      save.levels.stars[String(run.levelId)] = Math.max(prev, stars);
      save.levels.unlockedLevel = Math.max(save.levels.unlockedLevel, run.levelId + 1);
    }
  }
  save.seenQuestionIds = run.seenIds;
  persist();
}

function queueBurst(amount) {
  burst = { amount };
  window.clearTimeout(burstTimer);
  burstTimer = window.setTimeout(() => {
    burst = null;
    if (screen === "play") render();
  }, 1100);
}

function celebrate(spectacular, { win = false } = {}) {
  const canvas = document.getElementById("celebrate-canvas");
  if (celebrateStop) celebrateStop();
  celebrateStop = launchCelebration(canvas, { spectacular });
  if (win) sfx.win();
  else sfx.celebrate(spectacular);
}

function pieceHtml(piece, cell = 18, gap = 3) {
  if (!piece) return "";
  const size = shapeSize(piece.cells);
  const cells = [];
  for (let r = 0; r < size.rows; r += 1) {
    for (let c = 0; c < size.cols; c += 1) {
      const on = piece.cells.some((p) => p.r === r && p.c === c);
      const style = on ? Object.entries(colorStyle(piece.color)).map(([k, v]) => `${k}:${v}`).join(";") : "";
      cells.push(`<div class="piece-cell${on ? " filled" : ""}${on && piece.gem ? " gem" : ""}" style="width:${cell}px;height:${cell}px;${on ? style : "opacity:0"}"></div>`);
    }
  }
  return `<div class="piece" style="grid-template-columns:repeat(${size.cols}, ${cell}px);gap:${gap}px">${cells.join("")}</div>`;
}

function currentDailyStreak() {
  return visibleDailyStreak(save.dailyStreak, todayKey());
}

function dailyStreakBadge() {
  return `<span class="streak-badge" data-testid="daily-streak">${dailyStreakLabel(currentDailyStreak())}</span>`;
}

function renderHome() {
  const stars = Object.values(save.levels.stars).reduce((a, b) => a + b, 0);
  return `
    <main class="home" data-testid="home-screen">
      <div class="home-tools">
        <button class="icon-btn" data-testid="mute-toggle" aria-label="${save.settings.muted ? "Unmute" : "Mute"}">${save.settings.muted ? "🔇" : "🔊"}</button>
        <button class="icon-btn" data-testid="settings-open" aria-label="Options">⚙️</button>
      </div>
      <div class="brand home-brand">
        <img class="home-logo" data-testid="home-logo" src="./logo.svg" alt="Trivia Tumble" width="320" height="105" />
        <span>Clear the blocks. Learn the facts.</span>
      </div>
      ${
        save.activeGame
          ? `<button class="arcade-btn continue-btn" data-testid="continue-game"><strong>${CONTINUE_LABEL}</strong><span>${labelMode(save.activeGame)} · Score ${save.activeGame.score}</span></button>
             <button class="ghost-btn" data-testid="exit-saved" style="width:100%;margin-bottom:8px">${EXIT_LABEL}</button>`
          : `<button class="arcade-btn play-now" data-testid="play-now"><strong>Classic</strong><span>Play now · chase your best score · Best ${save.bestClassic}</span></button>`
      }
      <div class="mode-grid">
        ${
          save.activeGame
            ? `<button class="mode-btn mode-classic" data-testid="start-classic"><strong>Classic</strong><span>Endless puzzle · Best ${save.bestClassic}</span></button>`
            : ""
        }
        <button class="mode-btn mode-daily" data-testid="start-daily"><strong>Daily Challenge</strong><span>Same board for everyone today · Best ${save.bestDaily[todayKey()] || 0}</span>${dailyStreakBadge()}</button>
        <button class="mode-btn mode-levels" data-testid="start-levels"><strong>Levels</strong><span>${LEVELS.length}-level campaign · ${stars} stars earned</span></button>
        <button class="mode-btn mode-rules" data-testid="how-to-play-open"><strong>How to Play</strong><span>Place, spin, clear, and win trivia</span></button>
        <a class="mode-btn mode-labs" data-testid="delavido-labs-link" href="https://delavidolabs.com" target="_blank" rel="noopener noreferrer"><strong>More from Delavido Labs</strong><span>Visit delavidolabs.com</span></a>
      </div>
      <p class="footer-note">Trivia Tumble by Delavido Labs · Clear the blocks. Learn the facts.</p>
      ${legalLinks()}
    </main>
  `;
}

function signupCard() {
  return `<form class="signup-card" data-testid="signup-card" novalidate>
    <strong>${SIGNUP_HEADLINE}</strong>
    <div class="signup-row">
      <input type="email" data-testid="signup-email" name="email" autocomplete="email" placeholder="Adult email" value="${escapeAttr(signupEmail)}" />
      <button class="primary-btn" type="submit" data-testid="signup-join">Join</button>
    </div>
    ${signupError ? `<p class="signup-error" data-testid="signup-error">${signupError}</p>` : ""}
    <p class="signup-helper">${SIGNUP_HELPER.replace("Privacy Policy", `<a data-testid="signup-privacy" href="${PRIVACY_URL}" target="_blank" rel="noopener noreferrer">Privacy Policy</a>`)}</p>
  </form>`;
}

function legalLinks(compact = false) {
  return `<nav class="legal-links${compact ? " compact" : ""}" aria-label="Privacy and support">
    <a data-testid="privacy-link" href="https://delavidolabs.com/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
    <a data-testid="support-link" href="https://delavidolabs.com/support" target="_blank" rel="noopener noreferrer">Support</a>
  </nav>`;
}

function labelMode(game) {
  if (game.mode === "levels") return `Level ${game.levelId}`;
  if (game.mode === "daily") return "Daily Challenge";
  return "Classic";
}

function renderLevels() {
  return `
    <main class="levels-page" data-testid="levels-map">
      <div class="topbar" style="padding-left:0;padding-right:0">
        <div class="brand"><strong>Levels</strong><span>${save.settings.unlockAll ? "All levels open" : "Sequential unlock"}</span></div>
        <button class="chip-btn" data-testid="levels-exit">${EXIT_LABEL}</button>
      </div>
      <div class="world-list">
        ${CHAPTERS.map((chapter, idx) => `
          <section class="world-card">
            <header><strong>${chapter.emoji} ${chapter.name}</strong><span>${chapter.blurb}</span></header>
            <div class="level-grid">
              ${LEVELS.filter((l) => l.chapterIndex === idx)
                .map((level) => {
                  const open = isLevelPlayable(level.id, save.settings.unlockAll ? { unlockAll: true } : { unlockAll: false, unlockedLevel: save.levels.unlockedLevel });
                  const stars = save.levels.stars[String(level.id)] || 0;
                  return `<button class="level-card" data-testid="level-${level.id}" ${open ? "" : "disabled"} style="opacity:${open ? 1 : 0.5}">
                    <span>${level.id}. ${level.title}<small style="display:block">${level.goal.label}</small></span>
                    <span class="stars">${open ? "★".repeat(stars) + "☆".repeat(3 - stars) : "🔒"}</span>
                  </button>`;
                })
                .join("")}
            </div>
          </section>
        `).join("")}
      </div>
    </main>
  `;
}

function hudGoal() {
  const best = Math.max(bestFor(run.mode), run.score);
  if (run.mode === "levels") {
    const level = getLevel(run.levelId);
    const progress = goalProgress(run, level);
    const stars = liveStarProgress(run.score, level);
    return {
      title: `${level.title}: ${level.goal.label}`,
      detail: `${progress.current}/${progress.target}${level.moveLimit ? ` · Moves ${run.moves}/${level.moveLimit}` : ""}`,
      stars,
      ratio: Math.min(1, progress.current / Math.max(1, progress.target)),
    };
  }
  if (run.mode === "daily") {
    const target = Math.max(best, 800);
    return {
      title: run.score >= best && best > 0 ? "Beat today's best" : "Daily goal",
      detail: `${run.score}/${target}`,
      stars: { stars: 0, nextLabel: `Best ${best}`, ratio: Math.min(1, run.score / target) },
      ratio: Math.min(1, run.score / target),
    };
  }
  const target = Math.max(best, 500);
  return {
    title: run.score >= best && best > 0 ? "New best pace" : "Beat best score",
    detail: `${run.score}/${target}`,
    stars: { stars: 0, nextLabel: `Best ${best}`, ratio: Math.min(1, run.score / target) },
    ratio: Math.min(1, run.score / target),
  };
}

function renderPlay() {
  const best = Math.max(bestFor(run.mode), run.score);
  const goal = hudGoal();
  const starText = run.mode === "levels" ? `${"★".repeat(goal.stars.stars)}${"☆".repeat(3 - goal.stars.stars)}` : goal.stars.nextLabel;
  return `
    <section class="play-screen" data-testid="play-screen">
      <div class="topbar game-hud">
        <button class="chip-btn" data-testid="pause-open">Menu</button>
        <div class="brand play-brand">
          <img class="play-icon" data-testid="play-icon" src="./icon-192.png" alt="" width="28" height="28" />
          <div class="play-brand-copy"><strong>Trivia Tumble</strong><span>${labelMode(run)}${run.mode === "daily" ? ` · ${dailyStreakLabel(currentDailyStreak())}` : ""}</span></div>
        </div>
        <div class="hud-actions">
          <button class="icon-btn" data-testid="mute-toggle">${save.settings.muted ? "🔇" : "🔊"}</button>
          <button class="icon-btn" data-testid="settings-open">⚙️</button>
        </div>
      </div>
      <div class="scoreboard" data-testid="scoreboard">
        <div class="score-hero${burst ? " burst" : ""}" data-testid="score-hero">
          <small>SCORE</small>
          <b data-testid="score">${run.score}</b>
          ${burst ? `<span class="gold-coin" data-testid="gold-coin" aria-hidden="true"></span><span class="points-burst" data-testid="points-burst">+${burst.amount}</span>` : ""}
        </div>
        <div class="score-hero best">
          <small>BEST</small>
          <b data-testid="best-score">${best}</b>
        </div>
        <div class="score-hero combo">
          <small>COMBO</small>
          <b data-testid="combo">${run.combo > 1 ? `${run.combo}x` : "—"}</b>
        </div>
      </div>
      <div class="goal-track" data-testid="level-goal">
        <div class="goal-track-top">
          <span>${goal.title}</span>
          <b data-testid="star-progress">${starText}</b>
        </div>
        <div class="meter-track"><i style="width:${Math.round(goal.ratio * 100)}%"></i></div>
        <div class="goal-track-sub">
          <span>${goal.detail}</span>
          <span data-testid="next-star">${run.mode === "levels" ? goal.stars.nextLabel : `Lines ${run.lines}`}</span>
        </div>
      </div>
      <div class="trivia-meter" data-testid="trivia-meter">
        <span>TRIVIA METER</span>
        <div class="meter-track"><i style="width:${Math.min(100, (run.triviaMeter / 3) * 100)}%"></i></div>
        <b>${Math.min(3, run.triviaMeter)}/3</b>
      </div>
      <div class="board-stage">
        <div class="board" data-testid="board">
          ${run.board
            .map((row, r) =>
              row
                .map((cell, c) => {
                  const key = `${r}:${c}`;
                  const ghostOn = ghost?.cells?.some((p) => p.r === r && p.c === c);
                  const style = cell ? Object.entries(colorStyle(cell.color)).map(([k, v]) => `${k}:${v}`).join(";") : "";
                  return `<button class="cell${cell ? " filled" : ""}${cell?.gem ? " gem" : ""}${ghostOn ? (ghost.valid ? " ghost-ok" : " ghost-bad") : ""}" data-testid="cell-${r}-${c}" style="${style}"></button>`;
                })
                .join(""),
            )
            .join("")}
        </div>
      </div>
      ${save.seenHint ? "" : `<div class="hint-banner${shouldShowRotateHint(save) ? " is-spacer" : ""}" data-testid="first-hint">Drag a block, or tap a piece then a square. Tap ↻ Rotate or press R to spin.</div>`}
      ${
        shouldShowRotateHint(save)
          ? `<div class="rotate-hint-tooltip" data-testid="rotate-hint-tooltip" role="status">
              <span>${ROTATE_TOOLTIP}</span>
              <button type="button" class="rotate-hint-dismiss" data-testid="rotate-hint-dismiss" aria-label="Dismiss rotate tip">×</button>
              <i class="rotate-hint-stem" aria-hidden="true"></i>
              <i class="rotate-hint-arrow" aria-hidden="true"></i>
            </div>`
          : ""
      }
      ${rotateHintToastVisible && shouldShowRotateHint(save) ? `<div class="rotate-hint-toast" data-testid="rotate-hint-toast" role="status">${ROTATE_TOAST}</div>` : ""}
      ${rotateFitNudgeVisible && selectedNeedsRotateToFit() ? `<div class="rotate-fit-nudge" data-testid="rotate-fit-nudge" role="status">${ROTATE_FIT_NUDGE}<i class="rotate-hint-stem" aria-hidden="true"></i><i class="rotate-hint-arrow" aria-hidden="true"></i></div>` : ""}
      <div class="power-row">
        <button class="power-btn" data-testid="bomb-btn" ${run.bombs ? "" : "disabled"}>Bomb ×${run.bombs}</button>
        <button class="power-btn" data-testid="swap-btn" ${run.swaps ? "" : "disabled"}>Swap ×${run.swaps}</button>
        <button class="power-btn" data-testid="lifeline-count">50/50 ×${run.lifelines}</button>
        <button class="power-btn" data-testid="revive-count">Revive ×${run.revives}</button>
      </div>
      <div class="tray" data-testid="tray">
        ${run.tray
          .map(
            (piece, i) => `
          <div class="tray-slot${selected === i ? " selected" : ""}" data-testid="tray-piece-${i}">
            ${pieceHtml(piece)}
            ${
              piece
                ? `<button class="rotate-btn${
                    (shouldShowRotateHint(save) && i === hintTargetIndex()) ||
                    (selected === i && pieceNeedsRotateToFit(run.board, piece))
                      ? " attention"
                      : ""
                  }${selected === i && pieceNeedsRotateToFit(run.board, piece) ? " nudge" : ""}" data-testid="rotate-piece-${i}" aria-label="Rotate">↻</button>`
                : ""
            }
          </div>`,
          )
          .join("")}
      </div>
    </section>
  `;
}

function renderOverlays() {
  let html = "";
  if (showHelp) {
    html += `<div class="overlay" data-testid="how-to-play-modal"><div class="modal-card">
      <h2>How to Play</h2>
      <p>Drag a piece onto the board, or tap a piece and then tap a square. Fill a row or column to clear it.</p>
      <p>Fill the Trivia Meter to answer a question. Correct answers raise the streak and the difficulty.</p>
      <p>Use Bomb, Swap, Revive, and the 50/50 lifeline when you earn them. Rotate with ↻ or the R key.</p>
      <button class="primary-btn" data-testid="close-help" style="width:100%">Done</button>
    </div></div>`;
  }
  if (showSettings) {
    html += `<div class="overlay" data-testid="settings-modal"><div class="modal-card">
      <h2>Options</h2>
      <div class="setting-row"><span>Sound effects</span><button class="toggle${save.settings.sound && !save.settings.muted ? " on" : ""}" data-testid="sound-toggle"><i></i></button></div>
      <div class="setting-row"><span>Unlock all levels</span><button class="toggle${save.settings.unlockAll ? " on" : ""}" data-testid="unlock-all-toggle"><i></i></button></div>
      <label class="setting-row"><span>Difficulty</span>
        <select data-testid="difficulty-select">
          <option value="exponential" ${save.settings.difficultyMode === "exponential" ? "selected" : ""}>Exponential (Default)</option>
          <option value="hard" ${save.settings.difficultyMode === "hard" ? "selected" : ""}>Hard</option>
          <option value="expert" ${save.settings.difficultyMode === "expert" ? "selected" : ""}>Expert</option>
        </select>
      </label>
      <label class="setting-row"><span>Topic</span>
        <select data-testid="topic-filter">${TOPICS.map((t) => `<option value="${t.id}" ${save.settings.topicFilter === t.id ? "selected" : ""}>${t.label}</option>`).join("")}</select>
      </label>
      ${legalLinks(true)}
      <button class="primary-btn" data-testid="close-settings" style="width:100%;margin-top:12px">Done</button>
    </div></div>`;
  }
  if (paused && run) {
    html += `<div class="overlay" data-testid="pause-modal"><div class="modal-card">
      <h2>Paused</h2>
      <p>${labelMode(run)} · Score ${run.score}</p>
      <div class="banner-actions">
        <button class="primary-btn" data-testid="continue-btn">${CONTINUE_LABEL}</button>
        <button class="ghost-btn" data-testid="exit-btn">${EXIT_LABEL}</button>
      </div>
      ${legalLinks(true)}
    </div></div>`;
  }
  if (run?.trivia && run.status === "trivia") {
    const t = run.trivia;
    html += `<div class="overlay" data-testid="trivia-modal"><div class="modal-card">
      <div class="badge-row">
        <span class="badge genre">${t.topic}</span>
        <span class="badge real">TRIVIA · +250</span>
        <span class="badge genre">${TIER_LABELS[t.tier] || "Solid"}</span>
      </div>
      <div class="speed-bar" data-testid="speed-bar"><span>Speed bonus · answer fast</span></div>
      ${t.speed ? `<p class="speed-badge" data-testid="speed-bonus">SPEED BONUS +${t.speed} ⚡</p>` : ""}
      <h2>${t.question}</h2>
      <div class="trivia-options">
        ${t.options
          .map((opt, i) => {
            const cls = t.chosen ? (opt === t.answer ? "correct" : t.chosen === opt ? "wrong" : "") : "";
            return `<button data-testid="trivia-option-${i}" class="${cls}">${opt}</button>`;
          })
          .join("")}
      </div>
      <div class="banner-actions">
        <button class="ghost-btn" data-testid="fifty-btn" ${run.lifelines && !t.lifelineUsed && !t.chosen ? "" : "disabled"}>50/50</button>
        ${t.chosen ? `<button class="primary-btn" data-testid="keep-playing">${CONTINUE_LABEL}</button>` : ""}
      </div>
      ${t.chosen ? `<p>${t.fact}</p>` : ""}
    </div></div>`;
  }
  if (run && (run.status === "won" || run.status === "over") && !run.trivia) {
    const actions = overlayActions({ status: run.status, mode: run.mode, levelId: run.levelId, lastLevelId: LEVELS.length });
    const stars = run.status === "won" ? starsForRun(run) : 0;
    const dailyDone = run.mode === "daily";
    const title = run.status === "won" ? "Level Complete!" : dailyDone ? "Daily Challenge complete" : "Board locked";
    html += `<div class="overlay" data-testid="game-over"><div class="modal-card end-card">
      <h2>${title}</h2>
      <p>Score ${run.score} · Lines ${run.lines} · Best combo ${run.bestCombo}x</p>
      ${dailyDone ? `<p class="streak-line" data-testid="daily-complete-streak">${dailyStreakLabel(currentDailyStreak())}</p>` : ""}
      ${run.status === "won" ? `<p class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</p>` : ""}
      <div class="banner-actions">
        <button class="primary-btn" data-testid="continue-btn">${CONTINUE_LABEL}</button>
        <button class="ghost-btn" data-testid="exit-btn">${EXIT_LABEL}</button>
      </div>
      <button class="ghost-btn share-btn" data-testid="share-score">${shareCopied ? "Copied!" : "Share Score"}</button>
      ${shouldShowSignup({ score: run.score, mode: run.mode, status: run.status }) ? signupCard() : ""}
      ${run.status === "over" ? `<a class="ghost-btn rally-link" data-testid="rocket-row-rally" href="${ROCKET_ROW_RALLY_URL}" target="_blank" rel="noopener noreferrer">Try Rocket Row Rally</a>` : ""}
    </div></div>`;
  }
  return html;
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;");
}

function maybeRecordDailyRun() {
  if (run?.mode === "daily" && (run.status === "over" || run.status === "won")) {
    const next = recordDailyCompletion(save.dailyStreak, todayKey());
    if (next.streak !== save.dailyStreak?.streak || next.lastDate !== save.dailyStreak?.lastDate) {
      save.dailyStreak = next;
      persist();
    }
  }
}

function render() {
  applyAudio();
  maybeRecordDailyRun();
  root.innerHTML = `
    <div class="app-shell">
      <div class="sparkles" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="left:${6 + ((i * 17) % 88)}%;top:${4 + ((i * 23) % 90)}%;animation-delay:${(i % 7) * 0.35}s"></i>`).join("")}</div>
      ${screen === "home" ? renderHome() : ""}
      ${screen === "levels" ? renderLevels() : ""}
      ${screen === "play" && run ? renderPlay() : ""}
      ${renderOverlays()}
    </div>
  `;
  bind();
  paintRotateHints();
}

function bind() {
  root.querySelector("[data-testid=play-now]")?.addEventListener("click", () => startMode("classic"));
  root.querySelector("[data-testid=start-classic]")?.addEventListener("click", () => startMode("classic"));
  root.querySelector("[data-testid=share-score]")?.addEventListener("click", async () => {
    if (!run) return;
    const result = await shareScore({ modeLabel: labelMode(run), score: run.score });
    if (result === "copied") {
      shareCopied = true;
      window.clearTimeout(shareCopiedTimer);
      shareCopiedTimer = window.setTimeout(() => {
        shareCopied = false;
        if (screen === "play") render();
      }, 1600);
      render();
    }
  });
  root.querySelector("[data-testid=signup-email]")?.addEventListener("input", (e) => {
    signupEmail = e.target.value;
    signupError = "";
  });
  root.querySelector("[data-testid=signup-card]")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const email = String(root.querySelector("[data-testid=signup-email]")?.value || "").trim();
    signupEmail = email;
    if (!isValidEmail(email)) {
      signupError = "Enter a valid email address.";
      render();
      return;
    }
    signupError = "";
    window.location.href = signupMailto(email);
  });
  root.querySelector("[data-testid=start-daily]")?.addEventListener("click", () => startMode("daily"));
  root.querySelector("[data-testid=start-levels]")?.addEventListener("click", () => {
    screen = "levels";
    render();
  });
  root.querySelector("[data-testid=continue-game]")?.addEventListener("click", resumeRun);
  root.querySelector("[data-testid=exit-saved]")?.addEventListener("click", () => {
    clearRun();
    run = null;
    render();
  });
  root.querySelector("[data-testid=levels-exit]")?.addEventListener("click", () => {
    screen = "home";
    render();
  });
  root.querySelector("[data-testid=how-to-play-open]")?.addEventListener("click", () => {
    showHelp = true;
    render();
  });
  root.querySelector("[data-testid=close-help]")?.addEventListener("click", () => {
    showHelp = false;
    render();
  });
  root.querySelectorAll("[data-testid=settings-open]").forEach((btn) =>
    btn.addEventListener("click", () => {
      showSettings = true;
      render();
    }),
  );
  root.querySelector("[data-testid=close-settings]")?.addEventListener("click", () => {
    showSettings = false;
    render();
  });
  root.querySelectorAll("[data-testid=mute-toggle]").forEach((btn) =>
    btn.addEventListener("click", () => {
      save.settings.muted = !save.settings.muted;
      persist();
      render();
    }),
  );
  root.querySelector("[data-testid=sound-toggle]")?.addEventListener("click", () => {
    save.settings.sound = !save.settings.sound;
    save.settings.muted = !save.settings.sound;
    persist();
    render();
  });
  root.querySelector("[data-testid=unlock-all-toggle]")?.addEventListener("click", () => {
    save.settings.unlockAll = !save.settings.unlockAll;
    persist();
    render();
  });
  root.querySelector("[data-testid=difficulty-select]")?.addEventListener("change", (e) => {
    save.settings.difficultyMode = e.target.value;
    persist();
  });
  root.querySelector("[data-testid=topic-filter]")?.addEventListener("change", (e) => {
    save.settings.topicFilter = e.target.value;
    persist();
  });
  LEVELS.forEach((level) => {
    root.querySelector(`[data-testid=level-${level.id}]`)?.addEventListener("click", () => {
      if (!isLevelPlayable(level.id, { unlockAll: save.settings.unlockAll, unlockedLevel: save.levels.unlockedLevel })) return;
      startMode("levels", level.id);
    });
  });
  root.querySelector("[data-testid=pause-open]")?.addEventListener("click", () => {
    paused = true;
    saveRun();
    render();
  });
  root.querySelectorAll("[data-testid=continue-btn]").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (paused) {
        paused = false;
        render();
        return;
      }
      if (run?.status === "won") {
        recordBests();
        const next = run.mode === "levels" ? nextLevelId(run.levelId, LEVELS.length) : null;
        if (next) startMode("levels", next);
        else {
          clearRun();
          screen = run.mode === "levels" ? "levels" : "home";
          run = null;
          render();
        }
        return;
      }
      if (run?.status === "over") {
        const mode = run.mode;
        const levelId = run.levelId;
        startMode(mode, levelId);
      }
    }),
  );
  root.querySelectorAll("[data-testid=exit-btn]").forEach((btn) => btn.addEventListener("click", exitToMenu));
  root.querySelector("[data-testid=replay-btn]")?.addEventListener("click", () => {
    const mode = run.mode;
    const levelId = run.levelId;
    startMode(mode, levelId);
  });
  root.querySelector("[data-testid=revive-btn]")?.addEventListener("click", () => {
    run = useRevive(run);
    saveRun();
    render();
  });
  root.querySelector("[data-testid=bomb-btn]")?.addEventListener("click", () => {
    run.bombArmed = !run.bombArmed;
    render();
  });
  root.querySelector("[data-testid=swap-btn]")?.addEventListener("click", () => {
    run = useSwap(run);
    saveRun();
    render();
  });
  root.querySelector("[data-testid=rotate-hint-dismiss]")?.addEventListener("click", (e) => {
    e.stopPropagation();
    retireRotateHint();
    render();
  });
  root.querySelector("[data-testid=fifty-btn]")?.addEventListener("click", () => {
    run = useFiftyFifty(run);
    render();
  });
  root.querySelector("[data-testid=keep-playing]")?.addEventListener("click", () => {
    const wonTrivia = run.trivia?.correct;
    run = closeTrivia(run);
    if (wonTrivia) celebrate(true);
    if (run.status === "won" || run.status === "over") {
      recordBests();
      if (run.status === "won") celebrate(true, { win: true });
    }
    saveRun();
    render();
  });
  run?.trivia?.options.forEach((opt, i) => {
    root.querySelector(`[data-testid=trivia-option-${i}]`)?.addEventListener("click", () => {
      if (run.trivia.chosen) return;
      run = answerTrivia(run, opt);
      if (run.trivia.correct) {
        celebrate(true);
        queueBurst(run.trivia.bonus?.total || 250, "trivia");
      } else sfx.wrong();
      recordBests();
      render();
    });
  });
  bindBoard();
}

function bindBoard() {
  if (!run || screen !== "play") return;
  for (let i = 0; i < 3; i += 1) {
    const slot = root.querySelector(`[data-testid=tray-piece-${i}]`);
    const rot = root.querySelector(`[data-testid=rotate-piece-${i}]`);
    rot?.addEventListener("pointerdown", (e) => e.stopPropagation());
    rot?.addEventListener("click", (e) => {
      e.stopPropagation();
      run = rotateTrayPiece(run, i);
      selected = i;
      rotatedThisSession = true;
      retireRotateHint();
      sfx.rotate();
      saveRun();
      showRotateFitNudge();
      render();
    });
    slot?.addEventListener("pointerdown", (e) => onDragStart(e, i));
  }
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      root.querySelector(`[data-testid=cell-${r}-${c}]`)?.addEventListener("click", () => onCell(r, c));
    }
  }
}

function onCell(r, c) {
  if (suppressCellClick) return;
  if (!run || run.status !== "play" || paused) return;
  if (run.bombArmed) {
    run = useBomb(run, r, c);
    sfx.clear(1, run.combo || 1);
    celebrate(false);
    afterMove();
    return;
  }
  if (selected == null || !run.tray[selected]) return;
  tryPlace(selected, r, c);
}

function tryPlace(index, row, col) {
  const piece = run.tray[index];
  const placedCells = piece ? previewCells(piece.cells, row, col) : [];
  const result = placeOnBoard(run, index, row, col);
  if (!result.ok) {
    sfx.miss();
    showRotateToastIfNeeded();
    showRotateFitNudge();
    paintRotateHints();
    return false;
  }
  run = result.run;
  selected = null;
  ghost = null;
  save.seenHint = true;
  showRotateToastIfNeeded();
  maybeRetireRotateHint();
  hideRotateFitNudge();
  sfx.place();
  haptic(12);
  if (result.clears?.lines) {
    sfx.clear(result.clears.lines, run.combo || 1);
    celebrate(result.clears.lines > 1 || (run.combo || 1) >= 3);
  }
  if (result.bonus?.total) queueBurst(result.bonus.total, "combo");
  afterMove(result.triggerTrivia);
  popInCells(placedCells, result.clears);
  return true;
}

function haptic(ms) {
  try {
    if (navigator.userActivation && navigator.userActivation.isActive === false) return;
    navigator.vibrate?.(ms);
  } catch {
    /* ignore unsupported haptics */
  }
}

function popInCells(cells, clears) {
  const cleared = new Set();
  for (const r of clears?.rows || []) {
    for (let c = 0; c < SIZE; c += 1) cleared.add(`${r}:${c}`);
  }
  for (const c of clears?.cols || []) {
    for (let r = 0; r < SIZE; r += 1) cleared.add(`${r}:${c}`);
  }
  for (const cell of cells) {
    if (cleared.has(`${cell.r}:${cell.c}`)) continue;
    const el = root.querySelector(`[data-testid=cell-${cell.r}-${cell.c}]`);
    if (!el) continue;
    el.classList.add("placed");
    window.setTimeout(() => el.classList.remove("placed"), POP_IN_MS + 20);
  }
}

function afterMove(triggerTrivia) {
  recordBests();
  if (triggerTrivia) {
    run = startTrivia(run, save.settings);
  } else if (run.status === "won") {
    recordBests();
    celebrate(true, { win: true });
  }
  saveRun();
  render();
}

function onDragStart(e, index) {
  if (!run?.tray[index] || run.status !== "play" || paused) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  e.preventDefault();
  window.clearTimeout(snapBackTimer);
  selected = index;
  showRotateToastIfNeeded();
  showRotateFitNudge();
  drag = {
    index,
    pointerId: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    moved: false,
    touch: e.pointerType === "touch" || e.pointerType === "pen",
    pointerType: e.pointerType,
    snap: null,
    slot: e.currentTarget,
  };
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    /* capture is best-effort on older browsers */
  }
  cacheBoardMetrics();
  cacheBoardCells();
  slotSelect();
  paintRotateHints();
  sfx.pickup();
}

function slotSelect() {
  root.querySelectorAll(".tray-slot").forEach((el, i) => el.classList.toggle("selected", selected === i));
  paintRotateHints();
}

function cacheBoardMetrics() {
  const board = root.querySelector("[data-testid=board]");
  if (!board) {
    boardMetrics = null;
    return;
  }
  const rect = board.getBoundingClientRect();
  const style = getComputedStyle(board);
  boardMetrics = boardMetricsFromRect(rect, {
    pad: parseFloat(style.paddingLeft) || 8,
    gap: parseFloat(style.gap || style.rowGap) || 4,
    border: parseFloat(style.borderLeftWidth) || 2,
  });
}

function cacheBoardCells() {
  boardCells = [];
  for (let r = 0; r < SIZE; r += 1) {
    const row = [];
    for (let c = 0; c < SIZE; c += 1) {
      row.push(root.querySelector(`[data-testid=cell-${r}-${c}]`));
    }
    boardCells.push(row);
  }
}

function dragCenter(clientX, clientY, pointerType) {
  return { x: clientX, y: clientY - pointerLift(pointerType) };
}

function showDragGhost(piece) {
  const ghostEl = document.getElementById("drag-ghost");
  if (!ghostEl || !piece) return;
  const cell = Math.max(16, Math.round(boardMetrics?.cell || 22));
  const gap = Math.max(2, Math.round(boardMetrics?.gap || 4));
  ghostEl.innerHTML = pieceHtml(piece, cell, gap);
  ghostEl.classList.add("is-dragging");
  ghostEl.classList.remove("snap-back");
  const slot = drag?.slot;
  slot?.classList.add("drag-source");
}

function moveDragGhost(clientX, clientY, pointerType) {
  const ghostEl = document.getElementById("drag-ghost");
  if (!ghostEl) return;
  const center = dragCenter(clientX, clientY, pointerType);
  ghostEl.style.transform = `translate3d(${center.x}px, ${center.y}px, 0) translate(-50%, -50%)`;
}

function hideDragGhost() {
  const ghostEl = document.getElementById("drag-ghost");
  if (!ghostEl) return;
  ghostEl.classList.remove("is-dragging", "snap-back");
  ghostEl.style.transform = "translate3d(-999px, -999px, 0)";
  ghostEl.innerHTML = "";
  root.querySelectorAll(".tray-slot.drag-source").forEach((el) => el.classList.remove("drag-source"));
}

function onDragMove(e) {
  if (!drag || !run) return;
  if (drag.pointerId != null && e.pointerId !== drag.pointerId) return;
  e.preventDefault();
  pendingPointer = { x: e.clientX, y: e.clientY, pointerType: e.pointerType || drag.pointerType };
  if (!dragRaf) dragRaf = requestAnimationFrame(flushDragFrame);
}

function flushDragFrame() {
  dragRaf = 0;
  if (!drag || !run || !pendingPointer) return;
  const { x, y, pointerType } = pendingPointer;
  if (!drag.moved && shouldStartDrag(x - drag.x, y - drag.y)) {
    drag.moved = true;
    showDragGhost(run.tray[drag.index]);
  }
  if (!drag.moved) return;
  moveDragGhost(x, y, pointerType);
  updateSnapPreview(x, y, pointerType);
}

function updateSnapPreview(clientX, clientY, pointerType) {
  const piece = run.tray[drag.index];
  if (!piece || !boardMetrics) return;
  const center = dragCenter(clientX, clientY, pointerType);
  const next = resolveDropTarget(run.board, piece.cells, center.x, center.y, boardMetrics);
  drag.snap = next;
  const key = next ? `${next.row}:${next.col}:${next.valid ? 1 : 0}` : "";
  if (key === lastGhostKey) return;
  if (next?.valid && lastGhostKey) sfx.snap();
  lastGhostKey = key;
  if (!next) {
    ghost = null;
    paintGhost();
    return;
  }
  ghost = { cells: next.preview, valid: next.valid, clears: next.clears };
  paintGhost();
}

function onDragEnd(e) {
  if (!drag || !run) return;
  if (drag.pointerId != null && e.pointerId !== drag.pointerId) return;
  if (dragRaf) {
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
  }
  pendingPointer = { x: e.clientX, y: e.clientY, pointerType: e.pointerType || drag.pointerType };
  if (drag.moved) flushDragFrame();

  const snap = drag.snap;
  const moved = drag.moved;
  const index = drag.index;
  const slot = drag.slot;

  if (moved) {
    suppressCellClick = true;
    window.setTimeout(() => {
      suppressCellClick = false;
    }, 0);
  }

  if (moved && snap?.valid) {
    hideDragGhost();
    clearGhostPaint();
    drag = null;
    ghost = null;
    lastGhostKey = "";
    tryPlace(index, snap.row, snap.col);
    return;
  }

  if (moved) {
    snapBackGhost(slot);
    sfx.miss();
    haptic(8);
    selected = index;
    drag = null;
    ghost = null;
    lastGhostKey = "";
    clearGhostPaint();
    slotSelect();
    showRotateFitNudge();
    paintRotateHints();
    return;
  }

  hideDragGhost();
  selected = index;
  drag = null;
  ghost = null;
  lastGhostKey = "";
  showRotateToastIfNeeded();
  showRotateFitNudge();
  render();
}

function onDragCancel(e) {
  if (!drag) return;
  if (e && drag.pointerId != null && e.pointerId !== drag.pointerId) return;
  if (dragRaf) {
    cancelAnimationFrame(dragRaf);
    dragRaf = 0;
  }
  hideDragGhost();
  clearGhostPaint();
  drag = null;
  ghost = null;
  lastGhostKey = "";
  pendingPointer = null;
}

function snapBackGhost(slot) {
  const ghostEl = document.getElementById("drag-ghost");
  if (!ghostEl || !slot) {
    hideDragGhost();
    return;
  }
  const rect = slot.getBoundingClientRect();
  ghostEl.classList.remove("is-dragging");
  ghostEl.classList.add("snap-back");
  ghostEl.style.transform = `translate3d(${rect.left + rect.width / 2}px, ${rect.top + rect.height / 2}px, 0) translate(-50%, -50%)`;
  window.clearTimeout(snapBackTimer);
  snapBackTimer = window.setTimeout(() => {
    hideDragGhost();
  }, SNAP_BACK_MS);
}

window.addEventListener("pointermove", onDragMove, { passive: false });
window.addEventListener("pointerup", onDragEnd);
window.addEventListener("pointercancel", onDragCancel);
window.addEventListener("resize", () => {
  if (drag) cacheBoardMetrics();
  paintRotateHints();
});
window.addEventListener("scroll", () => {
  if (drag) cacheBoardMetrics();
}, { passive: true });

window.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "r" && selected != null && run) {
    run = rotateTrayPiece(run, selected);
    rotatedThisSession = true;
    retireRotateHint();
    sfx.rotate();
    saveRun();
    showRotateFitNudge();
    render();
  }
});

function clearGhostPaint() {
  paintGhost(true);
}

function paintGhost(clearOnly = false) {
  const rows = ghost?.clears?.rows || [];
  const cols = ghost?.clears?.cols || [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const el = boardCells[r]?.[c] || root.querySelector(`[data-testid=cell-${r}-${c}]`);
      if (!el) continue;
      const on = !clearOnly && ghost?.cells?.some((p) => p.r === r && p.c === c);
      el.classList.toggle("ghost-ok", Boolean(on && ghost.valid));
      el.classList.toggle("ghost-bad", Boolean(on && !ghost.valid));
      el.classList.toggle("clear-hint", Boolean(!clearOnly && ghost?.valid && (rows.includes(r) || cols.includes(c))));
    }
  }
}

applyAudio();
window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });
render();
void COLORS;
