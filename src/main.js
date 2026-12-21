import "./styles.css";
import { COLORS, colorStyle, shapeSize } from "./game/pieces.js";
import { SIZE, canPlace, previewCells } from "./game/board.js";
import { CHAPTERS, LEVELS, getLevel, isLevelPlayable, goalProgress, liveStarProgress } from "./game/levels.js";
import { CONTINUE_LABEL, EXIT_LABEL, overlayActions, nextLevelId } from "./game/flow.js";
import { loadSave, writeSave } from "./game/storage.js";
import { TOPICS } from "./game/trivia.js";
import { TIER_LABELS } from "./game/difficulty.js";
import { setAudio, sfx } from "./game/audio.js";
import { launchCelebration } from "./game/celebrate.js";
import { todayKey } from "./game/rng.js";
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

function persist() {
  writeSave(save);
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

function celebrate(spectacular) {
  const canvas = document.getElementById("celebrate-canvas");
  if (celebrateStop) celebrateStop();
  celebrateStop = launchCelebration(canvas, { spectacular });
  sfx.celebrate(spectacular);
}

function pieceHtml(piece, cell = 18) {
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
  return `<div class="piece" style="grid-template-columns:repeat(${size.cols}, ${cell}px)">${cells.join("")}</div>`;
}

function renderHome() {
  const stars = Object.values(save.levels.stars).reduce((a, b) => a + b, 0);
  return `
    <main class="home" data-testid="home-screen">
      <div class="home-tools">
        <button class="icon-btn" data-testid="mute-toggle" aria-label="${save.settings.muted ? "Unmute" : "Mute"}">${save.settings.muted ? "🔇" : "🔊"}</button>
        <button class="icon-btn" data-testid="settings-open" aria-label="Options">⚙️</button>
      </div>
      <div class="brand" style="align-items:center;margin:8px 0 12px">
        <strong style="font-size:2rem">Trivia Tumble</strong>
        <span>Clear the blocks. Learn the facts.</span>
      </div>
      ${
        save.activeGame
          ? `<button class="arcade-btn continue-btn" data-testid="continue-game"><strong>${CONTINUE_LABEL}</strong><span>${labelMode(save.activeGame)} · Score ${save.activeGame.score}</span></button>
             <button class="ghost-btn" data-testid="exit-saved" style="width:100%;margin-bottom:8px">${EXIT_LABEL}</button>`
          : `<button class="arcade-btn play-now" data-testid="play-now"><strong>PLAY NOW</strong><span>Classic · chase your best score</span></button>`
      }
      <div class="mode-grid">
        <button class="mode-btn mode-classic" data-testid="start-classic"><strong>Classic</strong><span>Endless puzzle · Best ${save.bestClassic}</span></button>
        <button class="mode-btn mode-daily" data-testid="start-daily"><strong>Daily Challenge</strong><span>Same board for everyone today · Best ${save.bestDaily[todayKey()] || 0}</span></button>
        <button class="mode-btn mode-levels" data-testid="start-levels"><strong>Levels</strong><span>${LEVELS.length}-level campaign · ${stars} stars earned</span></button>
        <button class="mode-btn mode-rules" data-testid="how-to-play-open"><strong>How to Play</strong><span>Place, spin, clear, and win trivia</span></button>
        <a class="mode-btn mode-labs" data-testid="delavido-labs-link" href="https://delavidolabs.com" target="_blank" rel="noopener noreferrer"><strong>More from Delavido Labs</strong><span>Visit delavidolabs.com</span></a>
      </div>
      <p class="footer-note">Trivia Tumble by Delavido Labs · Clear the blocks. Learn the facts.</p>
    </main>
  `;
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
        <button class="chip-btn" data-testid="levels-home">Home</button>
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
        <div class="brand play-brand"><strong>Trivia Tumble</strong><span>${labelMode(run)}</span></div>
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
      ${save.seenHint ? "" : `<div class="hint-banner" data-testid="first-hint">Drag a block, or tap a piece then a square. Tap ↻ or press R to rotate.</div>`}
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
            ${piece ? `<button class="rotate-btn" data-testid="rotate-piece-${i}" aria-label="Rotate piece">↻</button>` : ""}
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
    html += `<div class="overlay" data-testid="game-over"><div class="modal-card">
      <h2>${run.status === "won" ? "Level Complete!" : "Board locked"}</h2>
      <p>Score ${run.score} · Lines ${run.lines} · Best combo ${run.bestCombo}x</p>
      ${run.status === "won" ? `<p class="stars">${"★".repeat(stars)}${"☆".repeat(3 - stars)}</p>` : ""}
      <div class="banner-actions">
        <button class="primary-btn" data-testid="continue-btn">${CONTINUE_LABEL}</button>
        <button class="ghost-btn" data-testid="exit-btn">${EXIT_LABEL}</button>
      </div>
    </div></div>`;
  }
  return html;
}

function render() {
  applyAudio();
  root.innerHTML = `
    <div class="app-shell">
      <div class="sparkles" aria-hidden="true">${Array.from({ length: 16 }, (_, i) => `<i style="left:${6 + ((i * 17) % 88)}%;top:${4 + ((i * 23) % 90)}%;animation-delay:${(i % 7) * 0.35}s"></i>`).join("")}</div>
      ${screen === "home" ? renderHome() : ""}
      ${screen === "levels" ? renderLevels() : ""}
      ${screen === "play" && run ? renderPlay() : ""}
      ${renderOverlays()}
      <canvas id="celebrate-canvas" class="celebration"></canvas>
      <div id="drag-ghost" class="drag-ghost" data-testid="drag-ghost"></div>
    </div>
  `;
  bind();
}

function bind() {
  root.querySelector("[data-testid=play-now]")?.addEventListener("click", () => startMode("classic"));
  root.querySelector("[data-testid=start-classic]")?.addEventListener("click", () => startMode("classic"));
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
  root.querySelector("[data-testid=levels-home]")?.addEventListener("click", () => {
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
  root.querySelector("[data-testid=fifty-btn]")?.addEventListener("click", () => {
    run = useFiftyFifty(run);
    render();
  });
  root.querySelector("[data-testid=keep-playing]")?.addEventListener("click", () => {
    const wonTrivia = run.trivia?.correct;
    run = closeTrivia(run);
    if (wonTrivia) celebrate(true);
    if (run.status === "won") {
      recordBests();
      celebrate(true);
    }
    saveRun();
    render();
  });
  run?.trivia?.options.forEach((opt, i) => {
    root.querySelector(`[data-testid=trivia-option-${i}]`)?.addEventListener("click", () => {
      if (run.trivia.chosen) return;
      run = answerTrivia(run, opt);
      if (run.trivia.correct) {
        sfx.trivia();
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
      saveRun();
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
  if (!run || run.status !== "play" || paused) return;
  if (run.bombArmed) {
    run = useBomb(run, r, c);
    sfx.clear();
    afterMove();
    return;
  }
  if (selected == null || !run.tray[selected]) return;
  tryPlace(selected, r, c);
}

function tryPlace(index, row, col) {
  const result = placeOnBoard(run, index, row, col);
  if (!result.ok) {
    sfx.miss();
    return;
  }
  run = result.run;
  selected = null;
  ghost = null;
  save.seenHint = true;
  sfx.place();
  if (result.clears?.lines) sfx.clear();
  if (result.bonus?.total) queueBurst(result.bonus.total, "combo");
  afterMove(result.triggerTrivia);
}

function afterMove(triggerTrivia) {
  recordBests();
  if (triggerTrivia) {
    run = startTrivia(run, save.settings);
  } else if (run.status === "won") {
    recordBests();
    celebrate(true);
  }
  saveRun();
  render();
}

function onDragStart(e, index) {
  if (!run?.tray[index] || run.status !== "play") return;
  selected = index;
  drag = { index, x: e.clientX, y: e.clientY, moved: false };
  const ghostEl = document.getElementById("drag-ghost");
  if (ghostEl) ghostEl.innerHTML = pieceHtml(run.tray[index], 22);
  slotSelect();
}

function slotSelect() {
  root.querySelectorAll(".tray-slot").forEach((el, i) => el.classList.toggle("selected", selected === i));
}

window.addEventListener("pointermove", (e) => {
  if (!drag || !run) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
  const ghostEl = document.getElementById("drag-ghost");
  if (ghostEl) ghostEl.style.transform = `translate(${e.clientX - 24}px, ${e.clientY - 24}px)`;
  const cell = cellFromPoint(e.clientX, e.clientY);
  const piece = run.tray[drag.index];
  if (cell && piece) {
    const valid = canPlace(run.board, piece.cells, cell.r, cell.c);
    ghost = { cells: previewCells(piece.cells, cell.r, cell.c), valid };
    paintGhost();
  }
});

window.addEventListener("pointerup", (e) => {
  if (!drag || !run) return;
  const cell = cellFromPoint(e.clientX, e.clientY);
  const ghostEl = document.getElementById("drag-ghost");
  if (ghostEl) {
    ghostEl.style.transform = "translate(-999px,-999px)";
    ghostEl.innerHTML = "";
  }
  if (drag.moved && cell) tryPlace(drag.index, cell.r, cell.c);
  else {
    selected = drag.index;
    render();
  }
  drag = null;
  ghost = null;
});

window.addEventListener("keydown", (e) => {
  if (e.key.toLowerCase() === "r" && selected != null && run) {
    run = rotateTrayPiece(run, selected);
    saveRun();
    render();
  }
});

function cellFromPoint(x, y) {
  const board = root.querySelector("[data-testid=board]");
  if (!board) return null;
  const rect = board.getBoundingClientRect();
  if (x < rect.left || y < rect.top || x > rect.right || y > rect.bottom) return null;
  const c = Math.min(SIZE - 1, Math.max(0, Math.floor(((x - rect.left) / rect.width) * SIZE)));
  const r = Math.min(SIZE - 1, Math.max(0, Math.floor(((y - rect.top) / rect.height) * SIZE)));
  return { r, c };
}

function paintGhost() {
  if (!ghost) return;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const el = root.querySelector(`[data-testid=cell-${r}-${c}]`);
      if (!el) continue;
      const on = ghost.cells.some((p) => p.r === r && p.c === c);
      el.classList.toggle("ghost-ok", on && ghost.valid);
      el.classList.toggle("ghost-bad", on && !ghost.valid);
    }
  }
}

applyAudio();
window.addEventListener("pointerdown", () => sfx.unlock(), { once: true });
render();
void COLORS;
