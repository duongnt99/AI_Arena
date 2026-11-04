const PROTECTED_PHRASES = [
  "Swinburne Vietnam",
  "Asia University Vietnam",
  "Vietnam National University",
] as const;

/**
 * Normalizes public-facing country spelling for AI Arena branding.
 * Does not alter protected third-party institution names.
 */
export function normalizeArenaCountrySpelling(text: string): string {
  if (!text) return text;

  const placeholders = new Map<string, string>();
  let working = text;
  for (const phrase of PROTECTED_PHRASES) {
    if (!working.includes(phrase)) continue;
    const token = `__ARENA_PROTECTED_${placeholders.size}__`;
    placeholders.set(token, phrase);
    working = working.replaceAll(phrase, token);
  }

  working = working
    .replaceAll("AI ARENA VIETNAM", "AI ARENA VIET NAM")
    .replaceAll("AI Arena Vietnam", "AI Arena Viet Nam")
    .replaceAll("AI Arena: Vietnam", "AI Arena: Viet Nam")
    .replaceAll("VietNam", "Viet Nam")
    .replaceAll("VIETNAM", "VIET NAM")
    .replaceAll("Vietnam", "Viet Nam");

  for (const [token, phrase] of placeholders) {
    working = working.replaceAll(token, phrase);
  }

  return working;
}
