export const GOOD_SCORE = 150;
export const SIGNUP_HEADLINE = "Get new levels first.";
export const SIGNUP_HELPER = "Opens your email app to confirm — see Privacy Policy";
export const PRIVACY_URL = "https://delavidolabs.com/privacy/";
export const ROCKET_ROW_RALLY_URL = "https://rocketrowrally.com/";

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

export function signupMailto(email) {
  const trimmed = String(email || "").trim();
  const subject = encodeURIComponent("Get new levels first (Trivia Tumble)");
  const body = encodeURIComponent(`Please add ${trimmed} to the Delavido Labs new levels list.`);
  return `mailto:support@delavidolabs.com?subject=${subject}&body=${body}`;
}

export function shouldShowSignup({ score = 0, mode, status } = {}) {
  if (status !== "over" && status !== "won") return false;
  if (mode === "daily") return true;
  return Number(score) >= GOOD_SCORE;
}
