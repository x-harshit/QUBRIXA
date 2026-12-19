import { CARD_JSON_SCHEMA, type GameDesignCard, type RawGameDesignCard } from "./schema";
import { GENRE_PRESETS, GENRE_LIST, type GenreName } from "./presets";
import { VIBES, VIBE_LIST, type VibeName } from "./vibes";

export interface CreateAnswers {
  name: string;
  genre: GenreName;
  hero: string;
  vibe: VibeName;
}

const TRAILING_STOPWORDS = new Set([
  "A",
  "AN",
  "THE",
  "MY",
  "YOUR",
  "OUR",
  "IN",
  "ON",
  "WITH",
  "OF",
  "AND",
  "OR",
  "BY",
  "FOR",
  "TO",
  "AT",
  "FROM",
  "INTO",
  "AS",
  "BUT",
  "IS",
  "WEARING",
  "HOLDING",
  "RIDING",
  "CHASING",
  "FIGHTING",
  "CARRYING",
  "UNDER",
  "OVER",
  "NEAR",
  "WITHOUT",
  "THROUGH",
  "AROUND",
  "BEHIND",
  "INSIDE",
  "LIKE",
  "WHO",
  "THAT",
  "HIS",
  "HER",
  "ITS",
  "THEIR",
]);

/**
 * Remove dangling trailing prepositions/articles/conjunctions left behind after word-boundary truncation
 * (e.g. so "KIWI IN GUMBOOTS" never truncates to "KIWI IN").
 */
export function stripTrailingStopwords(str: string): string {
  const words = str.trim().split(/\s+/).filter(Boolean);
  while (words.length > 1 && TRAILING_STOPWORDS.has(words[words.length - 1].toUpperCase())) {
    words.pop();
  }
  return words.join(" ");
}

/**
 * Truncate string to maxLen on a word boundary where possible (per 03-design-card-and-art.md).
 */
export function truncateStr(str: unknown, maxLen: number): string {
  if (typeof str !== "string") return "";
  const s = str.trim();
  if (s.length <= maxLen) return s;
  const sub = s.slice(0, maxLen);
  const lastSpace = sub.lastIndexOf(" ");
  if (lastSpace >= Math.floor(maxLen * 0.5)) {
    return sub.slice(0, lastSpace).trim();
  }
  return sub.trim();
}

export function deriveTitleFromHero(rawHero: string, defaultTitle: string): string {
  const heroWords = (rawHero || "")
    .trim()
    .replace(/^(a|an|the|my|your|our)\s+/i, "")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  if (heroWords.length === 0) return defaultTitle;

  const suffix = defaultTitle.split(/\s+/).pop() || "RUN";
  if (heroWords.length === 1) {
    return truncateStr(`${heroWords[0].toUpperCase()} ${suffix}`, 18) || defaultTitle;
  }

  const fullUpper = heroWords.join(" ").toUpperCase();
  if (fullUpper.length <= 18) {
    return fullUpper;
  }

  const fitted = stripTrailingStopwords(truncateStr(fullUpper, 18));
  const fittedWords = fitted.split(/\s+/).filter(Boolean);
  const hasBrokenPrepositionalClause = fittedWords
    .slice(1)
    .some((w) => TRAILING_STOPWORDS.has(w.toUpperCase()));

  if (fittedWords.length >= 2 && !hasBrokenPrepositionalClause) {
    return fitted;
  }

  const first = heroWords[0].toUpperCase();
  const last = heroWords[heroWords.length - 1].toUpperCase();
  if (first !== last && `${first} ${last}`.length <= 18 && !TRAILING_STOPWORDS.has(last)) {
    return `${first} ${last}`;
  }

  return truncateStr(`${first} ${suffix}`, 18) || defaultTitle;
}

export function deriveShortHero(rawHero: string, defaultShort = "fox", maxLen = 14): string {
  const heroWords = (rawHero || "")
    .trim()
    .replace(/^(a|an|the|my|your|our)\s+/i, "")
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  if (heroWords.length === 0) return defaultShort;

  const fullLower = heroWords.join(" ").toLowerCase();
  if (fullLower.length <= maxLen) {
    return fullLower;
  }

  const fitted = stripTrailingStopwords(truncateStr(fullLower, maxLen));
  const fittedWords = fitted.split(/\s+/).filter(Boolean);
  const hasBrokenPrepositionalClause = fittedWords
    .slice(1)
    .some((w) => TRAILING_STOPWORDS.has(w.toUpperCase()));

  if (fitted && fitted.length <= maxLen && !hasBrokenPrepositionalClause) {
    return fitted;
  }

