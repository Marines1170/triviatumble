export const CONTINUE_LABEL = "Continue";
export const EXIT_LABEL = "Exit";

export function overlayActions({ status, mode, levelId, lastLevelId = 36 }) {
  if (status === "won") {
    const hasNext = mode === "levels" && Number(levelId) < lastLevelId;
    return {
      primary: CONTINUE_LABEL,
      primaryAction: hasNext ? "next-level" : "menu",
      secondary: [EXIT_LABEL],
      buttons: [CONTINUE_LABEL, EXIT_LABEL],
      showExit: true,
    };
  }
  if (status === "paused" || status === "resume") {
    return {
      primary: CONTINUE_LABEL,
      primaryAction: "resume",
      secondary: [EXIT_LABEL],
      buttons: [CONTINUE_LABEL, EXIT_LABEL],
      showExit: true,
    };
  }
  if (status === "over") {
    return {
      primary: CONTINUE_LABEL,
      primaryAction: "retry",
      secondary: [EXIT_LABEL],
      buttons: [CONTINUE_LABEL, EXIT_LABEL],
      showExit: true,
    };
  }
  return {
    primary: CONTINUE_LABEL,
    primaryAction: "resume",
    secondary: [EXIT_LABEL],
    buttons: [CONTINUE_LABEL, EXIT_LABEL],
    showExit: true,
  };
}

export function nextLevelId(levelId, lastLevelId = 36) {
  const next = Number(levelId) + 1;
  return next <= lastLevelId ? next : null;
}

export function homeContinueLabel(activeGame) {
  return activeGame ? CONTINUE_LABEL : "Play";
}
