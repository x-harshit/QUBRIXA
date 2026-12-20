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
