export const SHARE_URL = "https://triviatumble.com";

export function shareScoreText({ modeLabel, score }) {
  return `I scored ${score} in ${modeLabel} on Trivia Tumble! ${SHARE_URL}`;
}

export async function shareScore({ modeLabel, score, navigatorLike = globalThis.navigator } = {}) {
  const text = shareScoreText({ modeLabel, score });
  if (typeof navigatorLike?.share === "function") {
    try {
      await navigatorLike.share({
        title: "Trivia Tumble",
        text,
        url: SHARE_URL,
      });
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }
  if (typeof navigatorLike?.clipboard?.writeText === "function") {
    await navigatorLike.clipboard.writeText(text);
    return "copied";
  }
  return "failed";
}
