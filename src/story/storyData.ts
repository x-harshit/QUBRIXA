import { get as idbGet, set as idbSet } from "idb-keyval";
import { RETRO_ASSETS } from "../ui/retroAssets";

export type HeroId = "knight" | "hunter";

export interface StoryChapterDef {
  id: number;
  title: string;
  subtitle: string;
  biome: string;
  relicName: string;
  relicIcon: string;
  bossName?: string;
  bossKind?: "warden" | "overlord";
  introLines: string[];
  clearLine: string;
  skyTint: string;
  mountainTint: string;
  cliffTint: string;
  ambientGlow: string;
  lengthPx: number;
}

export const STORY_PROLOGUE: readonly {
  speaker: string;
  text: string;
  badge: string;
}[] = [
  {
    badge: "PROLOGUE · 01",
    speaker: "THE CHRONICLE",
    text: "Six ancient seals once kept the Kingdom of QUBRIXA bright and whole — until the Overlord Cyclops shattered the sky and buried the realm in dusk.",
  },
  {
    badge: "PROLOGUE · 02",
    speaker: "THE ARRIVAL",
    text: "From the ruins of the Forgotten Village to the storm towers of the Final Kingdom, strange slimes, sky-stalkers, and siege beasts now guard every shard.",
  },
  {
    badge: "PROLOGUE · 03",
    speaker: "YOUR OATH",
    text: "Reclaim all six seals, ignite each checkpoint shrine, defeat the Citadel Wardens, and restore dawn across the land.",
  },
] as const;

export const STORY_EPILOGUE: readonly {
  speaker: string;
  text: string;
}[] = [
  {
    speaker: "FINAL KINGDOM",
    text: "With a final echoing roar, the Overlord Cyclops crumbles into amber light. All six seals rise above the citadel and fuse into the Crown of Dawn.",
  },
  {
    speaker: "EPILOGUE",
    text: "The dark clouds part across the Forgotten Village, Magic Cliffs, and Ancient Dungeon. The retro realm of QUBRIXA shines once more.",
  },
  {
    speaker: "THANK YOU FOR PLAYING",
    text: "You may replay any chapter to chase faster times, try the alternate hero, or return to Arcade Mode for all six high-score cartridges.",
  },
] as const;

export const STORY_CHAPTERS: readonly StoryChapterDef[] = [
  {
    id: 1,
    title: "Forgotten Village",
    subtitle: "The landing beacon flickers awake beneath crimson hills.",
    biome: "Dawn Outskirts",
    relicName: "Dawn Coin",
    relicIcon: RETRO_ASSETS.collectibleCoin,
    introLines: [
      "Follow the village path east. Activate the checkpoint beacon and seize the Dawn Coin.",
    ],
    clearLine: "The beacon hums softly — the road to the Magic Cliffs is open.",
    skyTint: "rgba(255, 198, 120, 0.14)",
    mountainTint: "rgba(255, 130, 90, 0.18)",
    cliffTint: "rgba(62, 26, 48, 0.25)",
    ambientGlow: "#ffb066",
    lengthPx: 1920,
  },
  {
    id: 2,
    title: "Magic Cliffs",
    subtitle: "Floating ridges hover over windswept rose canyons.",
    biome: "Highland Canyons",
    relicName: "Cliff Ruby",
    relicIcon: RETRO_ASSETS.collectibleRuby,
    introLines: [
      "Sky-stalkers patrol the ledges. Shatter the blue crystal blocks for bonus upgrades.",
    ],
    clearLine: "The Cliff Ruby blazes warm. Ahead waits the canopy of the Dark Forest.",
    skyTint: "rgba(255, 110, 150, 0.18)",
    mountainTint: "rgba(180, 60, 120, 0.22)",
    cliffTint: "rgba(44, 18, 60, 0.28)",
    ambientGlow: "#ff6699",
    lengthPx: 2160,
  },
  {
    id: 3,
    title: "Dark Forest",
    subtitle: "Bioluminescent spores drift through ancient stone arches.",
    biome: "Twilight Canopy",
    relicName: "Forest Diamond",
    relicIcon: RETRO_ASSETS.collectibleDiamond,
    introLines: [
      "Leaping bipeds guard the moss-grown ravine. Watch for spikes between platforms.",
    ],
    clearLine: "The spore mist clears, revealing the iron steps of the Ancient Dungeon.",
    skyTint: "rgba(40, 180, 145, 0.22)",
    mountainTint: "rgba(20, 95, 95, 0.32)",
    cliffTint: "rgba(14, 42, 42, 0.42)",
    ambientGlow: "#38e8b5",
    lengthPx: 2320,
  },
  {
    id: 4,
    title: "Ancient Dungeon",
    subtitle: "Crumbling vaults echo with rolling blast-creatures.",
    biome: "Sunken Vaults",
    relicName: "Vault Crystal",
    relicIcon: RETRO_ASSETS.collectibleCrystal,
    introLines: [
      "Dodge the pink plasma grenades and climb past the upper spike trap.",
    ],
    clearLine: "The vault gates unseal — the red towers of the Fallen Fortress loom ahead.",
    skyTint: "rgba(90, 95, 220, 0.28)",
    mountainTint: "rgba(45, 40, 115, 0.4)",
    cliffTint: "rgba(18, 16, 48, 0.52)",
    ambientGlow: "#8c8eff",
    lengthPx: 2480,
  },
  {
    id: 5,
    title: "Fallen Fortress",
    subtitle: "Embers fall upon the shattered battlements.",
    biome: "Citadel Ramparts",
    relicName: "Fortress Star",
    relicIcon: RETRO_ASSETS.collectibleStar,
    bossName: "SIEGE WARDEN",
    bossKind: "warden",
    introLines: [
      "Fight across the burning bridge. The Siege Warden blocks the royal gate.",
    ],
    clearLine: "The Siege Warden falls! Only the Final Kingdom stands between you and dawn.",
    skyTint: "rgba(235, 65, 55, 0.26)",
    mountainTint: "rgba(130, 24, 34, 0.42)",
    cliffTint: "rgba(48, 10, 18, 0.5)",
    ambientGlow: "#ff5a4a",
    lengthPx: 2180,
  },
  {
    id: 6,
    title: "Final Kingdom",
    subtitle: "The storm crown crackles above the last throne.",
    biome: "Overlord Sanctum",
    relicName: "Crown of Dawn",
    relicIcon: RETRO_ASSETS.collectibleCrown,
    bossName: "OVERLORD CYCLOPS",
    bossKind: "overlord",
    introLines: [
      "Ascend the Sanctum stairs and face the Overlord Cyclops in its final trial!",
    ],
    clearLine: "The Crown of Dawn is restored! Peace returns to QUBRIXA.",
    skyTint: "rgba(165, 65, 255, 0.28)",
    mountainTint: "rgba(75, 20, 120, 0.44)",
    cliffTint: "rgba(26, 8, 42, 0.55)",
    ambientGlow: "#d98cff",
    lengthPx: 1960,
  },
] as const;

export interface StorySaveData {
  hero: HeroId;
  unlockedChapter: number;
  completedChapters: number[];
  relics: number[];
  totalKills: number;
  bestTimesSec: Record<number, number>;
  seenPrologue: boolean;
  storyFinished: boolean;
  lastCheckpoint: {
    chapterId: number;
    checkpointIdx: number;
    maxHp: number;
    attackBonus: number;
  } | null;
}

const LS_STORY_SAVE = "qubrixa:story-save";
const IDB_STORY_SAVE = "qubrixa:story-save";

const DEFAULT_SAVE: StorySaveData = {
  hero: "knight",
  unlockedChapter: 1,
  completedChapters: [],
  relics: [],
  totalKills: 0,
  bestTimesSec: {},
  seenPrologue: false,
  storyFinished: false,
  lastCheckpoint: null,
};

function normalizeStorySave(raw: unknown): StorySaveData {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const hero: HeroId = o.hero === "hunter" ? "hunter" : "knight";
  const completedSet = new Set<number>();
  if (Array.isArray(o.completedChapters)) {
    for (const c of o.completedChapters) {
      const n = Number(c);
      if (Number.isInteger(n) && n >= 1 && n <= 6) completedSet.add(n);
    }
  }
  const relicSet = new Set<number>();
  if (Array.isArray(o.relics)) {
    for (const r of o.relics) {
      const n = Number(r);
      if (Number.isInteger(n) && n >= 1 && n <= 6) relicSet.add(n);
    }
  }
  const unlockedRaw = Number(o.unlockedChapter);
  const highestCompleted = completedSet.size > 0 ? Math.max(...completedSet) : 0;
  const unlockedChapter = Math.min(
    6,
    Math.max(1, Number.isInteger(unlockedRaw) ? unlockedRaw : 1, highestCompleted + 1)
  );
  const bestTimesSec: Record<number, number> = {};
  if (o.bestTimesSec && typeof o.bestTimesSec === "object") {
    for (const [k, v] of Object.entries(o.bestTimesSec as Record<string, unknown>)) {
      const ki = Number(k);
      const vn = Number(v);
      if (ki >= 1 && ki <= 6 && Number.isFinite(vn) && vn > 0) {
        bestTimesSec[ki] = Math.round(vn * 10) / 10;
      }
    }
  }
  let lastCheckpoint: StorySaveData["lastCheckpoint"] = null;
  if (o.lastCheckpoint && typeof o.lastCheckpoint === "object") {
    const cp = o.lastCheckpoint as Record<string, unknown>;
    const ch = Number(cp.chapterId);
    const idx = Number(cp.checkpointIdx);
    if (ch >= 1 && ch <= 6 && idx >= 0) {
      lastCheckpoint = {
        chapterId: ch,
        checkpointIdx: idx,
        maxHp: Math.max(5, Math.min(10, Number(cp.maxHp) || 6)),
        attackBonus: Math.max(0, Math.min(3, Number(cp.attackBonus) || 0)),
      };
    }
  }
  return {
    hero,
    unlockedChapter,
    completedChapters: Array.from(completedSet).sort((a, b) => a - b),
    relics: Array.from(relicSet).sort((a, b) => a - b),
    totalKills: Math.max(0, Math.floor(Number(o.totalKills) || 0)),
    bestTimesSec,
    seenPrologue: Boolean(o.seenPrologue),
    storyFinished: Boolean(o.storyFinished) || completedSet.has(6),
    lastCheckpoint,
  };
}

export function loadStorySaveSync(): StorySaveData {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(LS_STORY_SAVE);
      if (raw) return normalizeStorySave(JSON.parse(raw));
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_SAVE, completedChapters: [], relics: [], bestTimesSec: {} };
}

export async function loadStorySave(): Promise<StorySaveData> {
  const local = loadStorySaveSync();
  try {
    if (typeof indexedDB !== "undefined") {
      const remote = await idbGet<unknown>(IDB_STORY_SAVE);
      if (remote) {
        const mergedRemote = normalizeStorySave(remote);
        const completed = Array.from(
          new Set([...local.completedChapters, ...mergedRemote.completedChapters])
        ).sort((a, b) => a - b);
        const relics = Array.from(
          new Set([...local.relics, ...mergedRemote.relics])
        ).sort((a, b) => a - b);
        const bestTimesSec = { ...mergedRemote.bestTimesSec };
        for (const [k, v] of Object.entries(local.bestTimesSec)) {
          const ki = Number(k);
          bestTimesSec[ki] = bestTimesSec[ki] ? Math.min(bestTimesSec[ki], v) : v;
        }
        const merged = normalizeStorySave({
          hero: local.hero,
          unlockedChapter: Math.max(local.unlockedChapter, mergedRemote.unlockedChapter),
          completedChapters: completed,
          relics,
          totalKills: Math.max(local.totalKills, mergedRemote.totalKills),
          bestTimesSec,
          seenPrologue: local.seenPrologue || mergedRemote.seenPrologue,
          storyFinished: local.storyFinished || mergedRemote.storyFinished,
          lastCheckpoint: local.lastCheckpoint || mergedRemote.lastCheckpoint,
        });
        saveStorySave(merged);
        return merged;
      }
    }
  } catch {
    // ignore IDB errors
  }
  return local;
}

export function saveStorySave(data: StorySaveData): void {
  const normalized = normalizeStorySave(data);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LS_STORY_SAVE, JSON.stringify(normalized));
    }
  } catch {
    // ignore
  }
  if (typeof indexedDB !== "undefined") {
    idbSet(IDB_STORY_SAVE, normalized).catch(() => {});
  }
}

export function resetStorySave(): StorySaveData {
  const fresh: StorySaveData = {
    hero: "knight",
    unlockedChapter: 1,
    completedChapters: [],
    relics: [],
    totalKills: 0,
    bestTimesSec: {},
    seenPrologue: false,
    storyFinished: false,
    lastCheckpoint: null,
  };
  saveStorySave(fresh);
  return fresh;
}
