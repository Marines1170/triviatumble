import { emptyBoard, canPlace, placePiece, findClears, applyClears, anyMove, bombArea, seedGems } from "./board.js";
import { dealTray, makePiece, rotateCells } from "./pieces.js";
import { getLevel, goalProgress, starsForScore, LEVELS } from "./levels.js";
import { pickQuestion, applyFiftyFifty } from "./trivia.js";
import { speedBonus } from "./difficulty.js";
import { triviaBonus, clearBonus } from "./bonus.js";
import { hashString, mulberry32, todayKey } from "./rng.js";

export function createRun({ mode, levelId, settings, save, resume }) {
  if (resume) return structuredClone(resume);
  const dailyKey = todayKey();
  const rand = mode === "daily" ? mulberry32(hashString(`daily-${dailyKey}`)) : Math.random;
  const level = mode === "levels" ? getLevel(levelId) : null;
  let board = emptyBoard();
  if (level?.gemSeeds) board = seedGems(board, level.gemSeeds, rand);
  return {
    mode,
    levelId: level?.id ?? null,
    dailyKey: mode === "daily" ? dailyKey : null,
    board,
    tray: dealTray(rand),
    score: 0,
    lines: 0,
    combo: 0,
    bestCombo: 0,
    triviaMeter: 0,
    triviaStreak: 0,
    bestTriviaStreak: 0,
    questionsAnswered: 0,
    gems: 0,
    moves: 0,
    bombs: 1,
    swaps: 1,
    lifelines: 1,
    revives: 1,
    bombArmed: false,
    seenIds: [...(save.seenQuestionIds || [])],
    dailyIds: mode === "daily" ? null : null,
    status: "play",
    trivia: null,
    fact: null,
    startedAt: Date.now(),
    settingsSnapshot: { ...settings },
  };
}

export function lineScore(lines, combo) {
  if (lines <= 0) return 0;
  return (lines * 100 + (lines > 1 ? (lines - 1) * 50 : 0)) * Math.max(1, combo);
}

export function rotateTrayPiece(run, index) {
  const piece = run.tray[index];
  if (!piece) return run;
  const tray = run.tray.slice();
  tray[index] = { ...piece, cells: rotateCells(piece.cells) };
  return { ...run, tray };
}

export function refillTray(run, rand = Math.random) {
  if (run.tray.every((p) => !p)) return { ...run, tray: dealTray(rand) };
  return run;
}

export function placeOnBoard(run, index, row, col, rand = Math.random) {
  const piece = run.tray[index];
  if (!piece || !canPlace(run.board, piece.cells, row, col)) return { run, ok: false };
  let board = placePiece(run.board, piece, row, col);
  const tray = run.tray.slice();
  tray[index] = null;
  let score = run.score + piece.cells.length * 10;
  const clears = findClears(board);
  let lines = run.lines;
  let combo = 0;
  let triviaMeter = run.triviaMeter;
  let gems = run.gems;
  let cleared = [];
  let bonus = { total: 0, multi: 0, combo: 0 };
  if (clears.lines > 0) {
    combo = run.combo + 1;
    const applied = applyClears(board, clears);
    board = applied.board;
    cleared = applied.cleared;
    gems += cleared.filter((c) => c.gem).length;
    lines += clears.lines;
    score += lineScore(clears.lines, combo);
    bonus = clearBonus({ lines: clears.lines, combo });
    score += bonus.total;
    triviaMeter += clears.lines;
  }
  let next = {
    ...run,
    board,
    tray,
    score,
    lines,
    combo,
    bestCombo: Math.max(run.bestCombo, combo),
    triviaMeter,
    gems,
    moves: run.moves + 1,
    bombs: combo >= 3 ? run.bombs + 1 : run.bombs,
  };
  next = refillTray(next, rand);
  next = evaluateStatus(next);
  return { run: next, ok: true, clears, cleared, bonus, triggerTrivia: triviaMeter >= 3 };
}

export function evaluateStatus(run) {
  if (run.mode === "levels") {
    const level = getLevel(run.levelId);
    const progress = goalProgress(run, level);
    if (progress.done) return { ...run, status: "won" };
    if (progress.failed) return { ...run, status: "over" };
  }
  if (!anyMove(run.board, run.tray)) return { ...run, status: "over" };
  return { ...run, status: "play" };
}

export function startTrivia(run, settings, rand = Math.random) {
  const picked = pickQuestion(
    {
      difficultyMode: settings.difficultyMode,
      level: run.levelId || 1 + Math.floor(run.score / 400),
      triviaStreak: run.triviaStreak,
      score: run.score,
      questionsAnswered: run.questionsAnswered,
      seenIds: run.seenIds,
      topic: settings.topicFilter,
    },
    rand,
  );
  return {
    ...run,
    triviaMeter: 0,
    status: "trivia",
    trivia: {
      ...picked.dealt,
      tier: picked.tier,
      askedAt: Date.now(),
      chosen: null,
      speed: 0,
    },
  };
}

export function answerTrivia(run, choice) {
  if (!run.trivia || run.trivia.chosen) return run;
  const correct = choice === run.trivia.answer;
  const elapsed = Date.now() - run.trivia.askedAt;
  const speed = correct ? speedBonus(elapsed) : 0;
  const triviaStreak = correct ? run.triviaStreak + 1 : 0;
  const bonus = correct ? triviaBonus({ streak: triviaStreak, speed }) : { total: 0, trivia: 0, speed: 0, streak: 0 };
  return {
    ...run,
    score: run.score + bonus.total,
    triviaStreak,
    bestTriviaStreak: Math.max(run.bestTriviaStreak, triviaStreak),
    questionsAnswered: run.questionsAnswered + 1,
    seenIds: [...run.seenIds, run.trivia.id],
    bombs: correct && triviaStreak % 2 === 0 ? run.bombs + 1 : run.bombs,
    lifelines: correct && triviaStreak % 3 === 0 ? run.lifelines + 1 : run.lifelines,
    trivia: { ...run.trivia, chosen: choice, speed, correct, bonus },
    fact: {
      title: run.trivia.question,
      text: run.trivia.fact,
      correct,
    },
  };
}

export function useFiftyFifty(run, rand = Math.random) {
  if (!run.trivia || run.lifelines <= 0 || run.trivia.lifelineUsed) return run;
  return {
    ...run,
    lifelines: run.lifelines - 1,
    trivia: applyFiftyFifty(run.trivia, rand),
  };
}

export function closeTrivia(run) {
  const next = { ...run, trivia: null, fact: null, status: "play" };
  return evaluateStatus(next);
}

export function useBomb(run, row, col) {
  if (run.bombs <= 0) return run;
  const blasted = bombArea(run.board, row, col, 1);
  const gems = run.gems + blasted.cleared.filter((c) => c.gem).length;
  return evaluateStatus({
    ...run,
    board: blasted.board,
    bombs: run.bombs - 1,
    bombArmed: false,
    gems,
    score: run.score + blasted.cleared.length * 8,
  });
}

export function useSwap(run, rand = Math.random) {
  if (run.swaps <= 0) return run;
  return evaluateStatus({
    ...run,
    tray: [makePiece(rand), makePiece(rand), makePiece(rand)],
    swaps: run.swaps - 1,
  });
}

export function useRevive(run) {
  if (run.revives <= 0 || run.status !== "over") return run;
  const board = run.board.map((row) => row.map((cell, i) => (i < 2 ? null : cell)));
  return {
    ...run,
    board,
    tray: dealTray(),
    revives: run.revives - 1,
    status: "play",
  };
}

export function serializeRun(run) {
  return structuredClone(run);
}

export function starsForRun(run) {
  if (run.mode !== "levels" || run.status !== "won") return 0;
  return starsForScore(run.score, getLevel(run.levelId), true);
}

export { LEVELS };
