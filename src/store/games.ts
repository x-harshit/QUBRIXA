import { get as idbGet, set as idbSet } from "idb-keyval";
import type { GameDesignCard } from "../card/schema";
import { buildPresetCard } from "../card/designCard";
import type { GenreName } from "../card/presets";
import type { VibeName } from "../card/vibes";
import {
  HOUSE_GAME_SPECS,
  getMockGameSkin,
  type HouseGameKey,
} from "../skin/houseSkins";
import { RETRO_ASSETS } from "../ui/retroAssets";
import runnerSource from "../../engine/games/runner.js?raw";
import shooterSource from "../../engine/games/shooter.js?raw";
import mazeSource from "../../engine/games/maze.js?raw";
import breakoutSource from "../../engine/games/breakout.js?raw";
import platformerSource from "../../engine/games/platformer.js?raw";
import dodgerSource from "../../engine/games/dodger.js?raw";

const IDB_BEST_SCORES_KEY = "qubrixa:best-scores";
const IDB_CART_SAVES_KEY = "qubrixa:cart-saves";
const IDB_PROGRESSION_KEY = "qubrixa:progression";
const LS_BEST_SCORES_KEY = "qubrixa:best-scores";
const LS_PROGRESSION_KEY = "qubrixa:progression";

export type CollectibleKey =
  | "coins"
  | "rubies"
  | "diamonds"
  | "crystals"
  | "stars"
  | "crowns";

export interface LevelSpec {
  level: number;
  houseKey: HouseGameKey;
  gameId: string;
  collectibleKey: CollectibleKey;
  collectibleName: string;
  collectiblePlural: string;
  collectibleIcon: string;
  required: number;
  unlocksLevel: number | null;
}

export const LEVEL_SPECS: readonly LevelSpec[] = [
  {
    level: 1,
    houseKey: "fox",
    gameId: "house_fox",
    collectibleKey: "coins",
    collectibleName: "Gold Coin",
    collectiblePlural: "Gold Coins",
    collectibleIcon: RETRO_ASSETS.collectibleCoin,
    required: 15,
    unlocksLevel: 2,
  },
  {
    level: 2,
    houseKey: "comet",
    gameId: "house_comet",
    collectibleKey: "rubies",
    collectibleName: "Ruby",
    collectiblePlural: "Rubies",
    collectibleIcon: RETRO_ASSETS.collectibleRuby,
    required: 12,
    unlocksLevel: 3,
  },
  {
    level: 3,
    houseKey: "moth",
    gameId: "house_moth",
    collectibleKey: "diamonds",
    collectibleName: "Diamond",
    collectiblePlural: "Diamonds",
    collectibleIcon: RETRO_ASSETS.collectibleDiamond,
    required: 12,
    unlocksLevel: 4,
  },
  {
    level: 4,
    houseKey: "cake",
    gameId: "house_cake",
    collectibleKey: "crystals",
    collectibleName: "Magic Crystal",
    collectiblePlural: "Magic Crystals",
    collectibleIcon: RETRO_ASSETS.collectibleCrystal,
    required: 15,
    unlocksLevel: 5,
  },
  {
    level: 5,
    houseKey: "slime",
    gameId: "house_slime",
    collectibleKey: "stars",
    collectibleName: "Golden Star",
    collectiblePlural: "Golden Stars",
    collectibleIcon: RETRO_ASSETS.collectibleStar,
    required: 15,
    unlocksLevel: 6,
  },
  {
    level: 6,
    houseKey: "dodger",
    gameId: "house_dodger",
    collectibleKey: "crowns",
    collectibleName: "Prism Crown",
    collectiblePlural: "Prism Crowns",
    collectibleIcon: RETRO_ASSETS.collectibleCrown,
    required: 18,
    unlocksLevel: null,
  },
] as const;

export interface ArcadeProgressionState {
  coins: number;
  rubies: number;
  diamonds: number;
  crystals: number;
  stars: number;
  crowns: number;
  unlockedIds: string[];
  unlockedLevels: number[];
  completedLevels: number[];
}

export interface CollectPickupResult {
  state: ArcadeProgressionState;
  added: number;
  newlyCompletedLevel: LevelSpec | null;
  newlyUnlockedLevel: LevelSpec | null;
  isFinalVictory: boolean;
}

const HOUSE_SOURCE_FOR_GENRE: Record<GenreName, string> = {
  runner: runnerSource,
  shooter: shooterSource,
  maze: mazeSource,
  breakout: breakoutSource,
  platformer: platformerSource,
  dodger: dodgerSource,
};

export interface StoredSkinArt {
  marqueeUrl?: string;
  sideUrl?: string;
  attractUrl?: string;
  trimColor?: string;
  bodyColor?: string;
}

export interface LibraryGameItem {
  id: string;
  level: number;
  title: string;
  by: string;
  genre: GenreName;
  vibe: VibeName;
  card: GameDesignCard;
  source: string;
  skin: StoredSkinArt;
  bestScore: number;
  isHouse: boolean;
  houseKey: HouseGameKey;
  collectibleKey: CollectibleKey;
  collectibleName: string;
  collectiblePlural: string;
  collectibleIcon: string;
  requiredCollectibles: number;
  createdAt: number;
}

const LEVEL_BY_GAME_ID = new Map<string, LevelSpec>(
  LEVEL_SPECS.map((spec) => [spec.gameId, spec])
);
const LEVEL_BY_NUM = new Map<number, LevelSpec>(
  LEVEL_SPECS.map((spec) => [spec.level, spec])
);

let memoryBestScores: Record<string, number> = {};
let memoryCartSaves: Record<string, Record<string, number>> = {};
let memoryProgression: ArcadeProgressionState | null = null;
let houseGamesCache: LibraryGameItem[] | null = null;
const houseSourceCache = new Map<GenreName, string>();

export function getLevelSpecForGame(gameId: string): LevelSpec | undefined {
  return LEVEL_BY_GAME_ID.get(gameId);
}

export function getLevelSpec(levelNum: number): LevelSpec | undefined {
  return LEVEL_BY_NUM.get(levelNum);
}

export function getCollectibleCount(
  state: ArcadeProgressionState,
  key: CollectibleKey
): number {
  return Math.max(0, state[key] || 0);
}

/**
 * Returns the bundled classic house cartridge module source for the given genre.
 * Bundled via `?raw` imports to avoid transient network/iframe fetch failures.
 */
export async function loadHouseGameSource(genre: GenreName): Promise<string> {
  const cached = houseSourceCache.get(genre);
  if (cached) return cached;

  const source = HOUSE_SOURCE_FOR_GENRE[genre] || runnerSource;
  houseSourceCache.set(genre, source);
  return source;
}

async function safeIdbGet<T>(key: string, fallback: T): Promise<T> {
  if (typeof indexedDB === "undefined") return fallback;
  try {
    const val = await idbGet<T>(key);
    return val !== undefined ? val : fallback;
  } catch {
    return fallback;
  }
}

async function safeIdbSet<T>(key: string, val: T): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  try {
    await idbSet(key, val);
  } catch {
    // ignore storage quota / private mode errors
  }
}

function readLocalBestScores(): Record<string, number> {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LS_BEST_SCORES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {};
}

function writeLocalBestScores(scores: Record<string, number>): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LS_BEST_SCORES_KEY, JSON.stringify(scores));
    }
  } catch {
    // ignore
  }
}

/**
 * Builds the 6 classic arcade games (`FOXFIRE RUN`, `COMET POP`, `MOTH MAZE`,
 * `BRICK BAKERY`, `SLIME HOP`, `SKY DODGER`) mapped to Levels 1-6.
 */
export async function getHouseGames(): Promise<LibraryGameItem[]> {
  if (houseGamesCache) {
    const scores = { ...readLocalBestScores(), ...memoryBestScores };
    return houseGamesCache.map((g) => ({
      ...g,
      bestScore: Math.max(g.bestScore, scores[g.id] || 0),
    }));
  }

  const scores = { ...readLocalBestScores(), ...memoryBestScores };
  const items: LibraryGameItem[] = await Promise.all(
    LEVEL_SPECS.map(async (levelSpec, idx) => {
      const spec = HOUSE_GAME_SPECS[levelSpec.houseKey];
      const skinBundle = getMockGameSkin(levelSpec.houseKey);
      const source = await loadHouseGameSource(spec.genre);
      const baseCard = buildPresetCard({
        name: spec.by.toLowerCase(),
        genre: spec.genre,
        hero: "",
        vibe: spec.vibe,
      });
      const id = levelSpec.gameId;
      const card: GameDesignCard = {
        ...baseCard,
        id,
        title: spec.title,
        player_name: spec.by.toLowerCase(),
        genre: spec.genre,
        vibe: spec.vibe,
        collectible: levelSpec.collectiblePlural.toUpperCase(),
      };
      return {
        id,
        level: levelSpec.level,
        title: spec.title,
        by: spec.by,
        genre: spec.genre,
        vibe: spec.vibe,
        card,
        source,
        skin: {
          marqueeUrl: skinBundle.marqueeDataUrl,
          sideUrl: skinBundle.sideDataUrl,
          attractUrl: skinBundle.attractDataUrl,
          trimColor: skinBundle.trim,
          bodyColor: skinBundle.body,
        },
        bestScore: scores[id] || 0,
        isHouse: true,
        houseKey: levelSpec.houseKey,
        collectibleKey: levelSpec.collectibleKey,
        collectibleName: levelSpec.collectibleName,
        collectiblePlural: levelSpec.collectiblePlural,
        collectibleIcon: levelSpec.collectibleIcon,
        requiredCollectibles: levelSpec.required,
        createdAt: 1700000000000 - idx * 1000,
      };
    })
  );

  houseGamesCache = items;
  return items;
}

/**
 * Loads the 6 classic arcade cartridges merged with saved IndexedDB / localStorage best scores.
 */
export async function loadGameLibrary(): Promise<LibraryGameItem[]> {
  const [storedScores, house] = await Promise.all([
    safeIdbGet<Record<string, number>>(IDB_BEST_SCORES_KEY, readLocalBestScores()),
    getHouseGames(),
  ]);

  memoryBestScores = { ...readLocalBestScores(), ...(storedScores || {}) };

  return house.map((g) => ({
    ...g,
    bestScore: Math.max(g.bestScore || 0, memoryBestScores[g.id] || 0),
  }));
}

/**
 * Updates and persists the best score for a game ID in IndexedDB and localStorage.
 */
export async function updateBestScore(
  gameId: string,
  score: number
): Promise<number> {
  const cleanScore = Math.max(0, Math.floor(score || 0));
  const current = memoryBestScores[gameId] ?? readLocalBestScores()[gameId] ?? 0;
  const best = Math.max(current, cleanScore);
  memoryBestScores[gameId] = best;
  writeLocalBestScores(memoryBestScores);
  await safeIdbSet(IDB_BEST_SCORES_KEY, memoryBestScores);
  return best;
}

export function getBestScoreSync(gameId: string): number {
  return memoryBestScores[gameId] ?? readLocalBestScores()[gameId] ?? 0;
}

/**
 * Persists a cartridge `engine.save.set(key, val)` slot in IndexedDB.
 */
export async function saveCartSlot(
  gameId: string,
  key: string,
  value: number
): Promise<void> {
  const all = await safeIdbGet<Record<string, Record<string, number>>>(
    IDB_CART_SAVES_KEY,
    memoryCartSaves
  );
  const gameMap = { ...(all[gameId] || {}), [key]: value };
  memoryCartSaves = { ...all, [gameId]: gameMap };
  await safeIdbSet(IDB_CART_SAVES_KEY, memoryCartSaves);
}

export async function getCartSlots(
  gameId: string
): Promise<Record<string, number>> {
  const all = await safeIdbGet<Record<string, Record<string, number>>>(
    IDB_CART_SAVES_KEY,
    memoryCartSaves
  );
  memoryCartSaves = all || {};
  return memoryCartSaves[gameId] || {};
}

function cleanCount(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function reconcileProgression(state: ArcadeProgressionState): ArcadeProgressionState {
  const unlockedLevels = new Set<number>([1]);
  const completedLevels = new Set<number>();

  for (const lvl of state.unlockedLevels) {
    if (LEVEL_BY_NUM.has(lvl)) unlockedLevels.add(lvl);
  }
  for (const id of state.unlockedIds) {
    const spec = LEVEL_BY_GAME_ID.get(id);
    if (spec) unlockedLevels.add(spec.level);
  }
  for (const lvl of state.completedLevels) {
    if (LEVEL_BY_NUM.has(lvl)) completedLevels.add(lvl);
  }

  for (const spec of LEVEL_SPECS) {
    const count = state[spec.collectibleKey] || 0;
    if (unlockedLevels.has(spec.level) && count >= spec.required) {
      completedLevels.add(spec.level);
      if (spec.unlocksLevel) {
        unlockedLevels.add(spec.unlocksLevel);
      }
    }
  }

  const sortedUnlocked = Array.from(unlockedLevels).sort((a, b) => a - b);
  const sortedCompleted = Array.from(completedLevels).sort((a, b) => a - b);
  const unlockedIds = sortedUnlocked
    .map((lvl) => LEVEL_BY_NUM.get(lvl)?.gameId)
    .filter((id): id is string => Boolean(id));

  return {
    coins: state.coins,
    rubies: state.rubies,
    diamonds: state.diamonds,
    crystals: state.crystals,
    stars: state.stars,
    crowns: state.crowns,
    unlockedIds,
    unlockedLevels: sortedUnlocked,
    completedLevels: sortedCompleted,
  };
}

function normalizeProgression(raw: unknown): ArcadeProgressionState {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const unlockedIds = Array.isArray(obj.unlockedIds)
    ? obj.unlockedIds.filter((x): x is string => typeof x === "string")
    : [];
  const unlockedLevels = Array.isArray(obj.unlockedLevels)
    ? obj.unlockedLevels.map(Number).filter((n) => Number.isInteger(n))
    : [];
  const completedLevels = Array.isArray(obj.completedLevels)
    ? obj.completedLevels.map(Number).filter((n) => Number.isInteger(n))
    : [];

  return reconcileProgression({
    coins: cleanCount(obj.coins),
    rubies: cleanCount(obj.rubies),
    diamonds: cleanCount(obj.diamonds),
    crystals: cleanCount(obj.crystals),
    stars: cleanCount(obj.stars),
    crowns: cleanCount(obj.crowns),
    unlockedIds,
    unlockedLevels,
    completedLevels,
  });
}

function cloneProgression(state: ArcadeProgressionState): ArcadeProgressionState {
  return {
    ...state,
    unlockedIds: [...state.unlockedIds],
    unlockedLevels: [...state.unlockedLevels],
    completedLevels: [...state.completedLevels],
  };
}

function readLocalProgression(): ArcadeProgressionState {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LS_PROGRESSION_KEY);
      if (raw) {
        return normalizeProgression(JSON.parse(raw));
      }
    }
  } catch {
    // ignore corrupted JSON
  }
  return normalizeProgression(null);
}

function writeLocalProgression(state: ArcadeProgressionState): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LS_PROGRESSION_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage quota / private mode
  }
}

export function getArcadeProgressionSync(): ArcadeProgressionState {
  if (!memoryProgression) {
    memoryProgression = readLocalProgression();
  }
  return cloneProgression(memoryProgression);
}

export async function loadArcadeProgression(): Promise<ArcadeProgressionState> {
  const local = readLocalProgression();
  const idbVal = await safeIdbGet<ArcadeProgressionState | null>(
    IDB_PROGRESSION_KEY,
    null
  );
  const remote = idbVal ? normalizeProgression(idbVal) : local;

  const merged = reconcileProgression({
    coins: Math.max(local.coins, remote.coins),
    rubies: Math.max(local.rubies, remote.rubies),
    diamonds: Math.max(local.diamonds, remote.diamonds),
    crystals: Math.max(local.crystals, remote.crystals),
    stars: Math.max(local.stars, remote.stars),
    crowns: Math.max(local.crowns, remote.crowns),
    unlockedIds: [...local.unlockedIds, ...remote.unlockedIds],
    unlockedLevels: [...local.unlockedLevels, ...remote.unlockedLevels],
    completedLevels: [...local.completedLevels, ...remote.completedLevels],
  });

  memoryProgression = merged;
  writeLocalProgression(merged);
  return cloneProgression(merged);
}

/**
 * Records a physical collectible pickup inside an unlocked level, automatically
 * completing the level and unlocking the next level once its requirement is met.
 */
export async function recordCollectiblePickup(
  gameId: string,
  amount = 1
): Promise<CollectPickupResult> {
  const cur = getArcadeProgressionSync();
  const spec = LEVEL_BY_GAME_ID.get(gameId);
  const add = Math.max(0, Math.min(5, Math.floor(Number(amount) || 0)));

  if (!spec || add <= 0 || !cur.unlockedIds.includes(spec.gameId)) {
    return {
      state: cur,
      added: 0,
      newlyCompletedLevel: null,
      newlyUnlockedLevel: null,
      isFinalVictory: false,
    };
  }

  const wasCompleted = cur.completedLevels.includes(spec.level);
  const nextUnlockSpec = spec.unlocksLevel
    ? LEVEL_BY_NUM.get(spec.unlocksLevel) || null
    : null;
  const nextWasUnlocked = nextUnlockSpec
    ? cur.unlockedIds.includes(nextUnlockSpec.gameId)
    : false;

  const updated = reconcileProgression({
    ...cur,
    [spec.collectibleKey]: cur[spec.collectibleKey] + add,
  });

  memoryProgression = updated;
  writeLocalProgression(updated);
  await safeIdbSet(IDB_PROGRESSION_KEY, updated);

  const nowCompleted = updated.completedLevels.includes(spec.level);
  const newlyCompletedLevel = !wasCompleted && nowCompleted ? spec : null;
  const newlyUnlockedLevel =
    nextUnlockSpec && !nextWasUnlocked && updated.unlockedIds.includes(nextUnlockSpec.gameId)
      ? nextUnlockSpec
      : null;
  const isFinalVictory = Boolean(newlyCompletedLevel && spec.level === 6);

  return {
    state: cloneProgression(updated),
    added: add,
    newlyCompletedLevel,
    newlyUnlockedLevel,
    isFinalVictory,
  };
}

export function resetArcadeProgressionForTest(): void {
  memoryProgression = null;
  memoryBestScores = {};
}
