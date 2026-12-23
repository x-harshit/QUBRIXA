import {
  STORY_CHAPTERS,
  type HeroId,
  type StoryChapterDef,
} from "./storyData";
import {
  drawGridFrame,
  drawStripFrameCenter,
  type StoryAssetKey,
  type StorySpriteBank,
} from "./storySprites";

export const VIEW_W = 480;
export const VIEW_H = 270;
const GROUND_Y = 232;
const GRAVITY = 760;
const MAX_FALL = 360;

export interface StoryInputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  attack: boolean;
  dash: boolean;
  special: boolean;
}

export interface StoryHudSnapshot {
  chapterId: number;
  chapterTitle: string;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  kills: number;
  orbs: number;
  elapsedSec: number;
  checkpointReached: boolean;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  bossPhase: number;
  statusBanner: string | null;
  relicCollected: boolean;
  weaponMode: "common" | "blue";
  attackBonus: number;
  playerDead: boolean;
}

export interface StoryEngineCallbacks {
  onHudUpdate: (hud: StoryHudSnapshot) => void;
  onSfx: (kind: "jump" | "attack" | "hit" | "pickup" | "checkpoint" | "hurt" | "boss" | "explosion" | "win" | "die") => void;
  onCheckpoint: (checkpointIdx: number, maxHp: number, attackBonus: number) => void;
  onChapterClear: (stats: {
    chapterId: number;
    kills: number;
    elapsedSec: number;
    maxHp: number;
    attackBonus: number;
  }) => void;
  onEnemyKilled: () => void;
}

interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  style: "ground" | "float" | "crimson";
}

interface DestructBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "common" | "blue";
  hp: number;
  broken: boolean;
  drop: "none" | "health" | "mana" | "hp_up" | "atk_up";
}

interface SpikeStrip {
  x: number;
  y: number;
  count: number;
}

interface FloraProp {
  x: number;
  y: number;
  kind: "plant1" | "plant3" | "fungus1" | "fungus2";
  hitTimer: number;
}

interface Checkpoint {
  idx: number;
  x: number;
  y: number;
  active: boolean;
  animTime: number;
}

interface Pickup {
  x: number;
  y: number;
  vy: number;
  kind: "health" | "mana" | "hp_up" | "atk_up" | "relic";
  collected: boolean;
  bobOffset: number;
}

type EnemyKind = "slime" | "flyer" | "biped" | "grenade";

interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  minX: number;
  maxX: number;
  baseY: number;
  facing: 1 | -1;
  state: "patrol" | "attack" | "hurt" | "dead";
  stateTimer: number;
  attackCd: number;
  animTime: number;
  deadTimer: number;
}

interface BossEntity {
  name: string;
  kind: "warden" | "overlord";
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  arenaMinX: number;
  arenaMaxX: number;
  active: boolean;
  defeated: boolean;
  defeatTimer: number;
  state: "idle" | "roar" | "move" | "attack" | "dash";
  stateTimer: number;
  hitFlash: number;
  animTime: number;
  facing: 1 | -1;
  attackCycle: number;
}

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fromPlayer: boolean;
  kind: "common" | "blue" | "boss" | "grenade";
  dmg: number;
  gravity: number;
  life: number;
  pierce: boolean;
  hitIds: Set<object>;
}

interface VfxBurst {
  kind:
    | "hit"
    | "explosion"
    | "rose"
    | "sparks"
    | "item"
    | "imp_common"
    | "imp_blue"
    | "imp_boss"
    | "dust_run"
    | "dust_jump"
    | "dust_fall";
  x: number;
  y: number;
  life: number;
  maxLife: number;
  scale: number;
  flipX: boolean;
}

interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  spriteKey: StoryAssetKey | null;
  color: string;
  size: number;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
}

interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  jumpsLeft: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  attackBonus: number;
  attackTimer: number;
  attackDuration: number;
  attackCd: number;
  comboStep: number;
  comboResetTimer: number;
  attackHitSet: Set<object>;
  dashTimer: number;
  dashCd: number;
  invulnTimer: number;
  hurtTimer: number;
  prayTimer: number;
  dead: boolean;
  deadTimer: number;
  animTime: number;
  dustTimer: number;
}

const RELIC_KEY_FOR_CHAPTER: Record<number, StoryAssetKey> = {
  1: "relicCoin",
  2: "relicRuby",
  3: "relicDiamond",
  4: "relicCrystal",
  5: "relicStar",
  6: "relicCrown",
};

interface LevelBuild {
  platforms: Platform[];
  blocks: DestructBlock[];
  spikes: SpikeStrip[];
  flora: FloraProp[];
  checkpoints: Checkpoint[];
  pickups: Pickup[];
  enemies: Enemy[];
  boss: BossEntity | null;
  relicX: number;
  relicY: number;
  spawnX: number;
  spawnY: number;
  hasShip: boolean;
}

function makeEnemy(
  kind: EnemyKind,
  x: number,
  y: number,
  patrolSpan = 96,
  chapterScale = 1
): Enemy {
  const baseHp =
    kind === "slime" ? 2 : kind === "flyer" ? 2 : kind === "biped" ? 3 : 3;
  const maxHp = Math.round(baseHp + (chapterScale > 4 ? 1 : 0));
  return {
    kind,
    x,
    y,
    vx: kind === "slime" ? 28 : kind === "biped" ? 42 : 0,
    vy: 0,
    w: kind === "flyer" ? 22 : 20,
    h: kind === "slime" ? 14 : 20,
    hp: maxHp,
    maxHp,
    minX: x - patrolSpan / 2,
    maxX: x + patrolSpan / 2,
    baseY: y,
    facing: -1,
    state: "patrol",
    stateTimer: 0,
    attackCd: 1.3 + Math.random() * 1.1,
    animTime: Math.random() * 5,
    deadTimer: 0,
  };
}

function buildChapterLevel(chapter: StoryChapterDef): LevelBuild {
  const ch = chapter.id;
  const len = chapter.lengthPx;
  const platforms: Platform[] = [];
  const blocks: DestructBlock[] = [];
  const spikes: SpikeStrip[] = [];
  const flora: FloraProp[] = [];
  const checkpoints: Checkpoint[] = [];
  const pickups: Pickup[] = [];
  const enemies: Enemy[] = [];
  let boss: BossEntity | null = null;
  let relicX = len - 120;
  let relicY = GROUND_Y - 26;

  // Helper to place safe ground chunks with optional gaps
  const addGround = (x: number, w: number, style: "ground" | "crimson" = "ground") => {
    platforms.push({ x, y: GROUND_Y, w, h: 64, style });
  };
  const addLedge = (x: number, y: number, w: number, style: "float" | "crimson" = "float") => {
    platforms.push({ x, y, w, h: 16, style });
  };

  const addPickup = (x: number, y: number, kind: Pickup["kind"]) => {
    pickups.push({ x, y, vy: 0, kind, collected: false, bobOffset: Math.random() * 6 });
  };

  if (ch === 1) {
    // Chapter 1: Forgotten Village (welcoming intro, safe gaps, dropship, slimes, checkpoint, Dawn Coin)
    addGround(0, 560);
    addGround(612, 460);
    addGround(1124, 800);

    addLedge(240, 186, 80);
    addLedge(390, 152, 80);
    addLedge(710, 184, 96);
    addLedge(860, 146, 80);
    addLedge(1260, 184, 96);
    addLedge(1420, 148, 80);
    addLedge(1610, 184, 112);

    blocks.push(
      { x: 310, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "mana" },
      { x: 430, y: 152 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "hp_up" },
      { x: 760, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "health" },
      { x: 1320, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "mana" }
    );

    spikes.push({ x: 492, y: GROUND_Y - 14, count: 2 });
    spikes.push({ x: 1200, y: GROUND_Y - 14, count: 2 });

    flora.push(
      { x: 180, y: GROUND_Y, kind: "plant1", hitTimer: 0 },
      { x: 270, y: 186, kind: "plant3", hitTimer: 0 },
      { x: 660, y: GROUND_Y, kind: "fungus1", hitTimer: 0 },
      { x: 960, y: GROUND_Y, kind: "plant1", hitTimer: 0 },
      { x: 1455, y: 148, kind: "fungus2", hitTimer: 0 },
      { x: 1700, y: GROUND_Y, kind: "plant3", hitTimer: 0 }
    );

    checkpoints.push({ idx: 0, x: 1020, y: GROUND_Y, active: false, animTime: 0 });

    enemies.push(
      makeEnemy("slime", 370, GROUND_Y, 110, 1),
      makeEnemy("slime", 740, GROUND_Y, 120, 1),
      makeEnemy("flyer", 900, 120, 120, 1),
      makeEnemy("slime", 1360, GROUND_Y, 130, 1),
      makeEnemy("slime", 1560, GROUND_Y, 110, 1)
    );

    addPickup(278, 166, "mana");
    addPickup(898, 126, "health");
    addPickup(1456, 128, "mana");
    relicX = 1800;
    relicY = GROUND_Y - 30;
  } else if (ch === 2) {
    // Chapter 2: Magic Cliffs
    addGround(0, 420);
    addGround(478, 320);
    addGround(856, 360);
    addGround(1272, 340);
    addGround(1668, 500);

    addLedge(230, 186, 96);
    addLedge(520, 178, 96);
    addLedge(680, 136, 96);
    addLedge(940, 180, 96);
    addLedge(1110, 144, 80);
    addLedge(1340, 180, 112);
    addLedge(1520, 138, 80);
    addLedge(1800, 174, 112);

    blocks.push(
      { x: 560, y: 178 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "atk_up" },
      { x: 960, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "health" },
      { x: 1410, y: 180 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "hp_up" }
    );

    spikes.push({ x: 350, y: GROUND_Y - 14, count: 2 });
    spikes.push({ x: 1050, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 1730, y: GROUND_Y - 14, count: 2 });

    flora.push(
      { x: 140, y: GROUND_Y, kind: "plant3", hitTimer: 0 },
      { x: 720, y: 136, kind: "plant1", hitTimer: 0 },
      { x: 1140, y: 144, kind: "fungus2", hitTimer: 0 },
      { x: 1920, y: GROUND_Y, kind: "plant3", hitTimer: 0 }
    );

    checkpoints.push({ idx: 0, x: 1160, y: GROUND_Y, active: false, animTime: 0 });

    enemies.push(
      makeEnemy("slime", 260, GROUND_Y, 100, 2),
      makeEnemy("flyer", 580, 112, 140, 2),
      makeEnemy("biped", 930, GROUND_Y, 120, 2),
      makeEnemy("flyer", 1220, 110, 140, 2),
      makeEnemy("slime", 1420, GROUND_Y, 120, 2),
      makeEnemy("flyer", 1680, 114, 150, 2),
      makeEnemy("biped", 1850, GROUND_Y, 110, 2)
    );

    addPickup(725, 116, "mana");
    addPickup(1555, 118, "health");
    relicX = 2030;
    relicY = GROUND_Y - 30;
  } else if (ch === 3) {
    // Chapter 3: Dark Forest
    addGround(0, 440, "crimson");
    addGround(502, 420, "crimson");
    addGround(986, 380, "crimson");
    addGround(1432, 420, "crimson");
    addGround(1916, 420, "crimson");

    addLedge(250, 184, 96, "crimson");
    addLedge(410, 146, 96, "crimson");
    addLedge(630, 182, 112, "crimson");
    addLedge(840, 148, 80, "crimson");
    addLedge(1090, 184, 96, "crimson");
    addLedge(1240, 144, 96, "crimson");
    addLedge(1540, 184, 112, "crimson");
    addLedge(1760, 150, 96, "crimson");

    blocks.push(
      { x: 446, y: 146 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "hp_up" },
      { x: 690, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "health" },
      { x: 1280, y: 144 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "atk_up" },
      { x: 1600, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "mana" }
    );

    spikes.push({ x: 356, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 786, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 1174, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 1690, y: GROUND_Y - 14, count: 3 });

    flora.push(
      { x: 160, y: GROUND_Y, kind: "fungus1", hitTimer: 0 },
      { x: 560, y: GROUND_Y, kind: "fungus2", hitTimer: 0 },
      { x: 670, y: 182, kind: "plant1", hitTimer: 0 },
      { x: 1030, y: GROUND_Y, kind: "fungus1", hitTimer: 0 },
      { x: 1480, y: GROUND_Y, kind: "fungus2", hitTimer: 0 },
      { x: 1960, y: GROUND_Y, kind: "plant3", hitTimer: 0 }
    );

    checkpoints.push({ idx: 0, x: 1040, y: GROUND_Y, active: false, animTime: 0 });

    enemies.push(
      makeEnemy("biped", 280, GROUND_Y, 120, 3),
      makeEnemy("slime", 580, GROUND_Y, 120, 3),
      makeEnemy("flyer", 720, 118, 150, 3),
      makeEnemy("grenade", 1120, GROUND_Y, 90, 3),
      makeEnemy("biped", 1500, GROUND_Y, 130, 3),
      makeEnemy("flyer", 1660, 110, 160, 3),
      makeEnemy("grenade", 1980, GROUND_Y, 100, 3)
    );

    addPickup(294, 164, "mana");
    addPickup(876, 128, "health");
    addPickup(1796, 130, "mana");
    relicX = 2210;
    relicY = GROUND_Y - 30;
  } else if (ch === 4) {
    // Chapter 4: Ancient Dungeon
    addGround(0, 480, "crimson");
    addGround(544, 460, "crimson");
    addGround(1068, 480, "crimson");
    addGround(1612, 420, "crimson");
    addGround(2096, 400, "crimson");

    addLedge(240, 184, 96, "crimson");
    addLedge(400, 146, 80, "crimson");
    addLedge(630, 180, 112, "crimson");
    addLedge(820, 142, 96, "crimson");
    addLedge(1160, 184, 112, "crimson");
    addLedge(1340, 142, 96, "crimson");
    addLedge(1710, 180, 112, "crimson");
    addLedge(1900, 144, 80, "crimson");
    addLedge(2200, 178, 96, "crimson");

    blocks.push(
      { x: 340, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "mana" },
      { x: 856, y: 142 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "hp_up" },
      { x: 1380, y: 142 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "atk_up" },
      { x: 1756, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "health" }
    );

    spikes.push({ x: 400, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 760, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 1290, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 1850, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 2150, y: GROUND_Y - 14, count: 2 });

    flora.push(
      { x: 150, y: GROUND_Y, kind: "fungus2", hitTimer: 0 },
      { x: 590, y: GROUND_Y, kind: "fungus1", hitTimer: 0 },
      { x: 1120, y: GROUND_Y, kind: "fungus2", hitTimer: 0 },
      { x: 1660, y: GROUND_Y, kind: "fungus1", hitTimer: 0 }
    );

    checkpoints.push({ idx: 0, x: 1110, y: GROUND_Y, active: false, animTime: 0 });

    enemies.push(
      makeEnemy("grenade", 290, GROUND_Y, 100, 4),
      makeEnemy("biped", 640, GROUND_Y, 130, 4),
      makeEnemy("flyer", 890, 108, 160, 4),
      makeEnemy("grenade", 1220, GROUND_Y, 110, 4),
      makeEnemy("slime", 1420, GROUND_Y, 120, 4),
      makeEnemy("biped", 1720, GROUND_Y, 130, 4),
      makeEnemy("flyer", 1920, 112, 160, 4),
      makeEnemy("grenade", 2240, GROUND_Y, 100, 4)
    );

    addPickup(436, 126, "health");
    addPickup(1210, 164, "mana");
    addPickup(1936, 124, "health");
    relicX = 2370;
    relicY = GROUND_Y - 30;
  } else if (ch === 5) {
    // Chapter 5: Fallen Fortress (Gauntlet + Mid-Boss: SIEGE WARDEN)
    addGround(0, 520, "crimson");
    addGround(584, 520, "crimson");
    addGround(1168, 1020, "crimson"); // Boss arena at 1600..2100

    addLedge(250, 184, 96, "crimson");
    addLedge(680, 180, 112, "crimson");
    addLedge(890, 144, 96, "crimson");
    addLedge(1260, 184, 96, "crimson");
    // Boss arena side platforms for dodging
    addLedge(1690, 174, 80, "float");
    addLedge(1920, 174, 80, "float");

    blocks.push(
      { x: 380, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "health" },
      { x: 924, y: 144 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "atk_up" },
      { x: 1300, y: GROUND_Y - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "hp_up" }
    );

    spikes.push({ x: 432, y: GROUND_Y - 14, count: 3 });
    spikes.push({ x: 830, y: GROUND_Y - 14, count: 3 });

    flora.push(
      { x: 140, y: GROUND_Y, kind: "fungus1", hitTimer: 0 },
      { x: 640, y: GROUND_Y, kind: "plant1", hitTimer: 0 },
      { x: 1450, y: GROUND_Y, kind: "fungus2", hitTimer: 0 }
    );

    checkpoints.push({ idx: 0, x: 1510, y: GROUND_Y, active: false, animTime: 0 });

    enemies.push(
      makeEnemy("biped", 320, GROUND_Y, 120, 5),
      makeEnemy("flyer", 660, 114, 150, 5),
      makeEnemy("grenade", 960, GROUND_Y, 110, 5),
      makeEnemy("biped", 1360, GROUND_Y, 130, 5)
    );

    addPickup(1560, GROUND_Y - 20, "health");
    addPickup(1590, GROUND_Y - 20, "mana");

    boss = {
      name: "SIEGE WARDEN",
      kind: "warden",
      x: 1960,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      hp: 26,
      maxHp: 26,
      phase: 1,
      arenaMinX: 1620,
      arenaMaxX: 2110,
      active: false,
      defeated: false,
      defeatTimer: 0,
      state: "idle",
      stateTimer: 1.0,
      hitFlash: 0,
      animTime: 0,
      facing: -1,
      attackCycle: 0,
    };

    relicX = 1860;
    relicY = GROUND_Y - 30;
  } else {
    // Chapter 6: Final Kingdom (Final Ascent + OVERLORD CYCLOPS)
    addGround(0, 480, "crimson");
    addGround(544, 480, "crimson");
    addGround(1088, 920, "crimson"); // Final boss arena 1360..1900

    addLedge(240, 184, 96, "float");
    addLedge(630, 182, 112, "float");
    addLedge(840, 142, 96, "float");
    // Final Arena platforms
    addLedge(1440, 174, 80, "float");
    addLedge(1610, 138, 80, "float");
    addLedge(1770, 174, 80, "float");

    blocks.push(
      { x: 350, y: GROUND_Y - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "hp_up" },
      { x: 880, y: 142 - 26, w: 26, h: 26, kind: "blue", hp: 2, broken: false, drop: "atk_up" },
      { x: 1180, y: GROUND_Y - 26, w: 26, h: 26, kind: "common", hp: 1, broken: false, drop: "health" }
    );

    spikes.push({ x: 396, y: GROUND_Y - 14, count: 2 });
    spikes.push({ x: 760, y: GROUND_Y - 14, count: 3 });

    flora.push(
      { x: 140, y: GROUND_Y, kind: "plant3", hitTimer: 0 },
      { x: 1210, y: GROUND_Y, kind: "fungus2", hitTimer: 0 }
    );

    checkpoints.push({ idx: 0, x: 1265, y: GROUND_Y, active: false, animTime: 0 });

    enemies.push(
      makeEnemy("grenade", 290, GROUND_Y, 100, 6),
      makeEnemy("biped", 680, GROUND_Y, 120, 6),
      makeEnemy("flyer", 900, 110, 160, 6)
    );

    addPickup(1310, GROUND_Y - 20, "health");
    addPickup(1338, GROUND_Y - 20, "mana");

    boss = {
      name: "OVERLORD CYCLOPS",
      kind: "overlord",
      x: 1760,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      hp: 38,
      maxHp: 38,
      phase: 1,
      arenaMinX: 1380,
      arenaMaxX: 1890,
      active: false,
      defeated: false,
      defeatTimer: 0,
      state: "idle",
      stateTimer: 1.0,
      hitFlash: 0,
      animTime: 0,
      facing: -1,
      attackCycle: 0,
    };

    relicX = 1648;
    relicY = GROUND_Y - 30;
  }

  return {
    platforms,
    blocks,
    spikes,
    flora,
    checkpoints,
    pickups,
    enemies,
    boss,
    relicX,
    relicY,
    spawnX: 72,
    spawnY: GROUND_Y,
    hasShip: ch === 1 || ch === 6,
  };
}

export class StoryGameEngine {
  private ctx: CanvasRenderingContext2D;
  private sprites: StorySpriteBank;
  private callbacks: StoryEngineCallbacks;
  private chapter: StoryChapterDef;
  private hero: HeroId;

  private platforms: Platform[] = [];
  private blocks: DestructBlock[] = [];
  private spikes: SpikeStrip[] = [];
  private flora: FloraProp[] = [];
  private checkpoints: Checkpoint[] = [];
  private pickups: Pickup[] = [];
  private enemies: Enemy[] = [];
  private boss: BossEntity | null = null;
  private projectiles: Projectile[] = [];
  private vfx: VfxBurst[] = [];
  private debris: DebrisParticle[] = [];
  private floats: FloatingText[] = [];

  private player: PlayerState;
  private spawnX = 72;
  private spawnY = GROUND_Y;
  private relicX = 1200;
  private relicY = GROUND_Y - 30;
  private relicSpawned = true;
  private hasShip = false;

  private cameraX = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private worldTime = 0;
  private elapsedSec = 0;
  private kills = 0;
  private orbs = 0;
  private paused = false;
  private cleared = false;
  private weaponMode: "common" | "blue" = "common";
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private hudThrottleTimer = 0;
  private prevInput: StoryInputState = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    dash: false,
    special: false,
  };

  private bgParticles: { x: number; y: number; speed: number; kind: 0 | 1 }[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    sprites: StorySpriteBank,
    chapterId: number,
    hero: HeroId,
    callbacks: StoryEngineCallbacks,
    resumeOptions?: { checkpointIdx?: number; maxHp?: number; attackBonus?: number }
  ) {
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable");
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.sprites = sprites;
    this.hero = hero;
    this.callbacks = callbacks;
    this.chapter =
      STORY_CHAPTERS.find((c) => c.id === chapterId) || STORY_CHAPTERS[0];

    for (let i = 0; i < 24; i++) {
      this.bgParticles.push({
        x: Math.random() * VIEW_W,
        y: Math.random() * (VIEW_H - 40),
        speed: 8 + Math.random() * 14,
        kind: i % 2 === 0 ? 0 : 1,
      });
    }

    this.player = {
      x: 72,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      w: 16,
      h: 28,
      facing: 1,
      grounded: true,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      jumpsLeft: 2,
      hp: resumeOptions?.maxHp || 6,
      maxHp: resumeOptions?.maxHp || 6,
      mana: 60,
      maxMana: 100,
      attackBonus: resumeOptions?.attackBonus || 0,
      attackTimer: 0,
      attackDuration: 0.24,
      attackCd: 0,
      comboStep: 0,
      comboResetTimer: 0,
      attackHitSet: new Set(),
      dashTimer: 0,
      dashCd: 0,
      invulnTimer: 0,
      hurtTimer: 0,
      prayTimer: 0,
      dead: false,
      deadTimer: 0,
      animTime: 0,
      dustTimer: 0,
    };

    this.loadLevel(resumeOptions?.checkpointIdx);
    this.showBanner(`CH ${this.chapter.id}: ${this.chapter.title.toUpperCase()}`, 2.4);
    this.emitHud(true);
  }

  private loadLevel(resumeCheckpointIdx?: number): void {
    const built = buildChapterLevel(this.chapter);
    this.platforms = built.platforms;
    this.blocks = built.blocks;
    this.spikes = built.spikes;
    this.flora = built.flora;
    this.checkpoints = built.checkpoints;
    this.pickups = built.pickups;
    this.enemies = built.enemies;
    this.boss = built.boss;
    this.relicX = built.relicX;
    this.relicY = built.relicY;
    this.hasShip = built.hasShip;
    this.spawnX = built.spawnX;
    this.spawnY = built.spawnY;

    // If chapter has a boss, spawn relic only after boss is defeated
    this.relicSpawned = !this.boss;

    if (
      typeof resumeCheckpointIdx === "number" &&
      resumeCheckpointIdx >= 0 &&
      resumeCheckpointIdx < this.checkpoints.length
    ) {
      const cp = this.checkpoints[resumeCheckpointIdx];
      cp.active = true;
      this.spawnX = cp.x;
      this.spawnY = cp.y;
    }

    this.player.x = this.spawnX;
    this.player.y = this.spawnY;
    this.cameraX = Math.max(
      0,
      Math.min(this.chapter.lengthPx - VIEW_W, this.player.x - VIEW_W * 0.35)
    );
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setHero(hero: HeroId): void {
    this.hero = hero;
  }

  public respawnAtCheckpoint(): void {
    this.player.x = this.spawnX;
    this.player.y = this.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hp = this.player.maxHp;
    this.player.mana = Math.max(this.player.mana, 60);
    this.player.dead = false;
    this.player.deadTimer = 0;
    this.player.invulnTimer = 1.2;
    this.player.hurtTimer = 0;
    this.projectiles = [];
    if (this.boss && !this.boss.defeated) {
      this.boss.hp = this.boss.maxHp;
      this.boss.phase = 1;
      this.boss.active = false;
      this.boss.state = "idle";
      this.boss.stateTimer = 1.0;
    }
    this.showBanner("RESPAWNED AT CHECKPOINT", 1.5);
    this.emitHud(true);
  }

  private showBanner(text: string, duration = 2.0): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private addShake(intensity: number, duration = 0.14): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnVfx(
    kind: VfxBurst["kind"],
    x: number,
    y: number,
    maxLife = 0.32,
    scale = 1,
    flipX = false
  ): void {
    this.vfx.push({ kind, x, y, life: 0, maxLife, scale, flipX });
  }

  private spawnFloat(x: number, y: number, text: string, color = "#ffec27"): void {
    this.floats.push({ x, y, vy: -34, text, color, life: 0.75 });
  }

  private spawnBlockDebris(block: DestructBlock): void {
    const keys: StoryAssetKey[] =
      block.kind === "blue" ? ["bbP1", "bbP2"] : ["cbP1", "cbP2"];
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 70 + Math.random() * 90;
      this.debris.push({
        x: block.x + block.w / 2 + (Math.random() - 0.5) * 12,
        y: block.y + block.h / 2 + (Math.random() - 0.5) * 12,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        life: 0.55 + Math.random() * 0.25,
        spriteKey: keys[i % keys.length],
        color: block.kind === "blue" ? "#66d8ff" : "#d9895b",
        size: 6,
      });
    }
    if (block.drop !== "none") {
      this.pickups.push({
        x: block.x + block.w / 2,
        y: block.y + 8,
        vy: -130,
        kind: block.drop,
        collected: false,
        bobOffset: 0,
      });
    }
  }

  private getAttackDamage(isSpecial: boolean): number {
    const base = isSpecial ? 3 : this.hero === "knight" ? 2 : 1;
    return base + this.player.attackBonus;
  }

  public step(rawDt: number, input: StoryInputState): void {
    const dt = Math.min(0.033, Math.max(0.001, rawDt));
    this.worldTime += dt;

    if (this.paused) {
      this.render();
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.render();
      return;
    }

    if (!this.cleared && !this.player.dead) {
      this.elapsedSec += dt;
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    // Update drifting bg particles
    for (const p of this.bgParticles) {
      p.x -= p.speed * dt;
      if (p.x < -8) {
        p.x = VIEW_W + 8;
        p.y = Math.random() * (VIEW_H - 40);
      }
    }

    this.updatePlayer(dt, input);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateCheckpoints(dt);
    this.updateFlora(dt);
    this.updateVfx(dt);
    this.updateCamera(dt);

    this.prevInput = { ...input };
    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.06) {
      this.hudThrottleTimer = 0;
      this.emitHud(false);
    }

    this.render();
  }

  private updatePlayer(dt: number, input: StoryInputState): void {
    const p = this.player;
    p.animTime += dt;

    if (p.dead) {
      p.deadTimer += dt;
      p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
      p.y += p.vy * dt;
      if (p.y > GROUND_Y + 80) p.y = GROUND_Y + 80;
      return;
    }

    // Passive mana regen
    p.mana = Math.min(p.maxMana, p.mana + dt * 5.2);

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.prayTimer > 0) p.prayTimer = Math.max(0, p.prayTimer - dt);
    if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboStep = 0;
    }

    const jumpJustPressed = input.jump && !this.prevInput.jump;
    const attackJustPressed = input.attack && !this.prevInput.attack;
    const dashJustPressed = input.dash && !this.prevInput.dash;
    const specialJustPressed = input.special && !this.prevInput.special;

    if (jumpJustPressed) p.jumpBufferTimer = 0.13;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    if (p.grounded) p.coyoteTimer = 0.11;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

    // Dash / Roll
    if (dashJustPressed && p.dashCd <= 0 && p.dashTimer <= 0) {
      p.dashTimer = 0.22;
      p.dashCd = 0.52;
      p.invulnTimer = Math.max(p.invulnTimer, 0.24);
      p.vy = Math.min(p.vy, 0);
      this.spawnVfx("dust_jump", p.x, p.y - 6, 0.28, 0.55, p.facing === -1);
      this.callbacks.onSfx("jump");
    }

    // Horizontal movement
    let moveDir = 0;
    if (input.left) moveDir -= 1;
    if (input.right) moveDir += 1;

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.facing * 275;
    } else if (p.hurtTimer > 0.08) {
      p.vx *= 0.88;
    } else {
      const speed = 148;
      p.vx = moveDir * speed;
      if (moveDir !== 0 && p.attackTimer <= 0.04) {
        p.facing = moveDir > 0 ? 1 : -1;
      }
    }

    // Jump & Double Jump
    if (p.jumpBufferTimer > 0) {
      if (p.coyoteTimer > 0 || p.jumpsLeft > 0) {
        const isDouble = p.coyoteTimer <= 0;
        p.vy = isDouble ? -270 : -302;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = isDouble ? 0 : 1;
        this.spawnVfx("dust_jump", p.x, p.y - 4, 0.26, 0.5, p.facing === -1);
        this.callbacks.onSfx("jump");
      }
    }
    // Variable jump height cut when released
    if (!input.jump && p.vy < -120) {
      p.vy *= 0.84;
    }

    // Attack
    if (attackJustPressed && p.attackCd <= 0 && !this.cleared) {
      if (this.hero === "knight") {
        p.attackTimer = 0.24;
        p.attackDuration = 0.24;
        p.attackCd = 0.28;
        p.comboStep = (p.comboStep + 1) % 3;
        p.comboResetTimer = 0.65;
        p.attackHitSet.clear();
        this.weaponMode = "common";
        this.callbacks.onSfx("attack");
      } else {
        // Hunter blaster shot
        p.attackTimer = 0.14;
        p.attackDuration = 0.14;
        p.attackCd = 0.18;
        this.weaponMode = "common";
        this.projectiles.push({
          x: p.x + p.facing * 14,
          y: p.y - 13,
          vx: p.facing * 310,
          vy: 0,
          radius: 5,
          fromPlayer: true,
          kind: "common",
          dmg: this.getAttackDamage(false),
          gravity: 0,
          life: 1.1,
          pierce: false,
          hitIds: new Set(),
        });
        this.spawnVfx("imp_common", p.x + p.facing * 18, p.y - 13, 0.16, 0.45);
        this.callbacks.onSfx("attack");
      }
    }

    // Special (Knight Sword Wave / Hunter Blue Charged Bolt)
    if (specialJustPressed && p.attackCd <= 0 && !this.cleared) {
      const cost = this.hero === "knight" ? 25 : 18;
      if (p.mana >= cost) {
        p.mana -= cost;
        p.attackTimer = 0.24;
        p.attackDuration = 0.24;
        p.attackCd = 0.34;
        this.weaponMode = "blue";
        this.projectiles.push({
          x: p.x + p.facing * 16,
          y: p.y - 15,
          vx: p.facing * 270,
          vy: 0,
          radius: 9,
          fromPlayer: true,
          kind: "blue",
          dmg: this.getAttackDamage(true),
          gravity: 0,
          life: 1.35,
          pierce: true,
          hitIds: new Set(),
        });
        this.spawnVfx("sparks", p.x + p.facing * 18, p.y - 15, 0.24, 0.6);
        this.callbacks.onSfx("attack");
      } else {
        this.spawnFloat(p.x, p.y - 32, "LOW MANA", "#88d8ff");
      }
    }

    // Active Knight melee hitbox
    if (p.attackTimer > 0) {
      p.attackTimer = Math.max(0, p.attackTimer - dt);
      if (this.hero === "knight") {
        const reachX = p.facing === 1 ? p.x + 2 : p.x - 42;
        const reachW = 40;
        const reachY = p.y - 38;
        const reachH = 42;

        // Hit enemies
        for (const e of this.enemies) {
          if (e.state === "dead" || p.attackHitSet.has(e)) continue;
          if (
            e.x + e.w / 2 >= reachX &&
            e.x - e.w / 2 <= reachX + reachW &&
            e.y >= reachY &&
            e.y - e.h <= reachY + reachH
          ) {
            p.attackHitSet.add(e);
            this.damageEnemy(e, this.getAttackDamage(false), p.facing);
          }
        }

        // Hit boss
        if (this.boss && this.boss.active && !this.boss.defeated && !p.attackHitSet.has(this.boss)) {
          const b = this.boss;
          if (
            b.x + 30 >= reachX &&
            b.x - 30 <= reachX + reachW &&
            b.y >= reachY &&
            b.y - 72 <= reachY + reachH
          ) {
            p.attackHitSet.add(b);
            this.damageBoss(this.getAttackDamage(false));
          }
        }

        // Hit destructible blocks
        for (const blk of this.blocks) {
          if (blk.broken || p.attackHitSet.has(blk)) continue;
          if (
            blk.x + blk.w >= reachX &&
            blk.x <= reachX + reachW &&
            blk.y + blk.h >= reachY &&
            blk.y <= reachY + reachH
          ) {
            p.attackHitSet.add(blk);
            this.damageBlock(blk, this.getAttackDamage(false));
          }
        }

        // Hit flora
        for (const fl of this.flora) {
          if (Math.abs(fl.x - (reachX + reachW / 2)) < 26 && Math.abs(fl.y - p.y) < 32) {
            fl.hitTimer = 0.25;
          }
        }
      }
    }

    // Integrate X & clamp to world / locked boss arena
    p.x += p.vx * dt;
    let minWorldX = 14;
    let maxWorldX = this.chapter.lengthPx - 14;
    if (this.boss && this.boss.active && !this.boss.defeated) {
      minWorldX = this.boss.arenaMinX + 12;
      maxWorldX = this.boss.arenaMaxX - 12;
    }
    p.x = Math.max(minWorldX, Math.min(maxWorldX, p.x));

    // Integrate Y with one-way / solid platform collision
    const prevY = p.y;
    const wasGrounded = p.grounded;
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
    p.y += p.vy * dt;
    p.grounded = false;

    if (p.vy >= 0) {
      for (const plat of this.platforms) {
        if (p.x + 7 > plat.x && p.x - 7 < plat.x + plat.w) {
          if (prevY <= plat.y + 8 && p.y >= plat.y) {
            p.y = plat.y;
            if (!wasGrounded && p.vy > 130) {
              this.spawnVfx("dust_fall", p.x, p.y - 2, 0.28, 0.52);
            }
            p.vy = 0;
            p.grounded = true;
            p.jumpsLeft = 2;
            break;
          }
        }
      }
    }

    // Running dust
    if (p.grounded && Math.abs(p.vx) > 60 && p.dashTimer <= 0) {
      p.dustTimer += dt;
      if (p.dustTimer > 0.2) {
        p.dustTimer = 0;
        this.spawnVfx("dust_run", p.x - p.facing * 8, p.y - 4, 0.25, 0.42, p.facing === -1);
      }
    }

    // Fall into pit
    if (p.y > VIEW_H + 34) {
      this.hurtPlayer(2, 0);
      if (!p.dead) {
        p.x = Math.max(this.spawnX, p.x - 96);
        p.y = GROUND_Y - 12;
        p.vy = -140;
      }
    }

    // Check spikes
    for (const sp of this.spikes) {
      const sw = sp.count * 16;
      if (
        p.x + 6 > sp.x + 2 &&
        p.x - 6 < sp.x + sw - 2 &&
        p.y > sp.y + 4 &&
        p.y - p.h < sp.y + 14
      ) {
        this.hurtPlayer(1, p.x < sp.x + sw / 2 ? -1 : 1);
      }
    }
  }

  private damageBlock(blk: DestructBlock, dmg: number): void {
    blk.hp -= dmg;
    this.spawnVfx(
      blk.kind === "blue" ? "sparks" : "hit",
      blk.x + blk.w / 2,
      blk.y + blk.h / 2,
      0.24,
      0.55
    );
    this.callbacks.onSfx("hit");
    if (blk.hp <= 0) {
      blk.broken = true;
      this.spawnBlockDebris(blk);
      this.addShake(2.2, 0.1);
    }
  }

  private damageEnemy(e: Enemy, dmg: number, dir: 1 | -1): void {
    e.hp -= dmg;
    e.state = "hurt";
    e.stateTimer = 0.2;
    e.vx = dir * 80;
    this.spawnVfx("hit", e.x, e.y - e.h / 2, 0.24, 0.65);
    this.spawnFloat(e.x, e.y - e.h - 4, `-${dmg}`, "#fff1e8");
    this.hitstopTimer = 0.032;
    this.addShake(1.8, 0.09);
    this.callbacks.onSfx("hit");

    if (e.hp <= 0) {
      e.state = "dead";
      e.deadTimer = 0;
      this.kills += 1;
      this.callbacks.onEnemyKilled();
      this.spawnVfx("explosion", e.x, e.y - e.h / 2, 0.36, 0.72);
      this.callbacks.onSfx("explosion");
      if (Math.random() < 0.65) {
        this.pickups.push({
          x: e.x,
          y: e.y - 10,
          vy: -120,
          kind: this.player.hp < this.player.maxHp && Math.random() < 0.55 ? "health" : "mana",
          collected: false,
          bobOffset: 0,
        });
      }
    }
  }

  private damageBoss(dmg: number): void {
    const b = this.boss;
    if (!b || b.defeated) return;
    b.hp = Math.max(0, b.hp - dmg);
    b.hitFlash = 0.14;
    this.spawnVfx("hit", b.x + (Math.random() - 0.5) * 24, b.y - 36, 0.24, 0.8);
    this.spawnFloat(b.x, b.y - 72, `-${dmg}`, "#ffec27");
    this.hitstopTimer = 0.028;
    this.addShake(2.4, 0.1);
    this.callbacks.onSfx("hit");

    if (b.phase === 1 && b.hp > 0 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2;
      b.state = "roar";
      b.stateTimer = 0.8;
      this.showBanner(`${b.name} ENRAGED!`, 1.8);
      this.spawnVfx("rose", b.x, b.y - 38, 0.48, 1.3);
      this.callbacks.onSfx("boss");
    }

    if (b.hp <= 0) {
      b.defeated = true;
      b.defeatTimer = 0;
      this.kills += 1;
      this.callbacks.onEnemyKilled();
      this.addShake(5.5, 0.45);
      this.spawnVfx("rose", b.x, b.y - 36, 0.55, 1.45);
      this.spawnVfx("explosion", b.x - 16, b.y - 26, 0.45, 1.1);
      this.spawnVfx("explosion", b.x + 18, b.y - 46, 0.48, 1.15);
      this.callbacks.onSfx("explosion");
      this.relicSpawned = true;
      this.showBanner(`${b.name} DEFEATED! CLAIM THE ${this.chapter.relicName.toUpperCase()}!`, 3.2);
    }
  }

  private hurtPlayer(dmg: number, knockDir: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dead || this.cleared) return;
    p.hp = Math.max(0, p.hp - dmg);
    p.invulnTimer = 0.95;
    p.hurtTimer = 0.28;
    p.vy = -175;
    if (knockDir !== 0) p.vx = knockDir * 140;
    this.spawnFloat(p.x, p.y - 30, `-${dmg}`, "#ff3366");
    this.addShake(3.2, 0.16);
    this.callbacks.onSfx("hurt");

    if (p.hp <= 0) {
      p.dead = true;
      p.deadTimer = 0;
      this.callbacks.onSfx("die");
      this.emitHud(true);
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      e.animTime += dt;
      if (e.state === "dead") {
        e.deadTimer += dt;
        continue;
      }

      if (e.state === "hurt") {
        e.stateTimer -= dt;
        e.x += e.vx * dt;
        e.vx *= 0.85;
        if (e.stateTimer <= 0) e.state = "patrol";
      } else if (e.kind === "flyer") {
        e.x += e.facing * 52 * dt;
        e.y = e.baseY + Math.sin(e.animTime * 3.1) * 16;
        if (e.x < e.minX) e.facing = 1;
        if (e.x > e.maxX) e.facing = -1;
      } else if (e.kind === "grenade") {
        // Patrol slowly and lob pink grenades when player is nearby
        const dist = Math.abs(p.x - e.x);
        if (dist < 220 && !p.dead) {
          e.facing = p.x > e.x ? 1 : -1;
          e.attackCd -= dt;
          if (e.attackCd <= 0) {
            e.attackCd = 2.4;
            e.state = "attack";
            e.stateTimer = 0.35;
            this.projectiles.push({
              x: e.x + e.facing * 8,
              y: e.y - 16,
              vx: e.facing * Math.min(130, Math.max(55, dist * 0.72)),
              vy: -170,
              radius: 6,
              fromPlayer: false,
              kind: "grenade",
              dmg: 1,
              gravity: 390,
              life: 2.0,
              pierce: false,
              hitIds: new Set(),
            });
          }
        } else {
          e.x += e.facing * 24 * dt;
          if (e.x < e.minX) e.facing = 1;
          if (e.x > e.maxX) e.facing = -1;
        }
        if (e.state === "attack") {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) e.state = "patrol";
        }
      } else {
        // Slime & Biped
        const speed = e.kind === "biped" ? 50 : 30;
        e.x += e.facing * speed * dt;
        if (e.x < e.minX) e.facing = 1;
        if (e.x > e.maxX) e.facing = -1;
      }

      // Contact damage with player
      if (
        !p.dead &&
        Math.abs(p.x - e.x) < (p.w + e.w) * 0.42 &&
        p.y > e.y - e.h + 2 &&
        p.y - p.h < e.y - 2
      ) {
        this.hurtPlayer(1, p.x < e.x ? -1 : 1);
      }
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    const p = this.player;
    if (!b || b.defeated) {
      if (b && b.defeated) b.defeatTimer += dt;
      return;
    }

    b.animTime += dt;
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);

    if (!b.active) {
      if (p.x >= b.arenaMinX + 44) {
        b.active = true;
        b.state = "roar";
        b.stateTimer = 0.9;
        this.showBanner(`BOSS: ${b.name}!`, 2.0);
        this.addShake(3.2, 0.35);
        this.callbacks.onSfx("boss");
      }
      return;
    }

    b.facing = p.x < b.x ? -1 : 1;
    b.stateTimer -= dt;
    const speedBoost = b.phase === 2 ? 1.38 : 1;

    if (b.state === "idle" || b.state === "roar") {
      if (b.stateTimer <= 0) {
        b.attackCycle = (b.attackCycle + 1) % 3;
        if (b.attackCycle === 0) {
          b.state = "attack";
          b.stateTimer = 0.8;
          // Fire radial / fan burst of boss projectiles
          const count = b.phase === 2 ? 4 : 3;
          for (let i = 0; i < count; i++) {
            const spread = -0.32 + (i / (count - 1)) * 0.64;
            const dx = p.x - b.x;
            const dy = p.y - 18 - (b.y - 42);
            const baseAng = Math.atan2(dy, dx) + spread;
            const spd = b.phase === 2 ? 168 : 140;
            this.projectiles.push({
              x: b.x + b.facing * 20,
              y: b.y - 42,
              vx: Math.cos(baseAng) * spd,
              vy: Math.sin(baseAng) * spd,
              radius: 7,
              fromPlayer: false,
              kind: "boss",
              dmg: 1,
              gravity: 0,
              life: 2.5,
              pierce: false,
              hitIds: new Set(),
            });
          }
          this.callbacks.onSfx("boss");
        } else if (b.attackCycle === 1) {
          b.state = "dash";
          b.stateTimer = 0.72;
          b.vx = b.facing * 145 * speedBoost;
        } else {
          b.state = "move";
          b.stateTimer = 1.05;
          b.vx = b.facing * 72 * speedBoost;
        }
      }
    } else if (b.state === "dash" || b.state === "move") {
      b.x += b.vx * dt;
      b.x = Math.max(b.arenaMinX + 42, Math.min(b.arenaMaxX - 42, b.x));
      if (b.stateTimer <= 0) {
        b.state = "idle";
        b.stateTimer = b.phase === 2 ? 0.62 : 0.95;
      }
    } else if (b.state === "attack") {
      if (b.stateTimer <= 0) {
        b.state = "idle";
        b.stateTimer = b.phase === 2 ? 0.6 : 0.9;
      }
    }

    // Boss contact damage
    if (
      !p.dead &&
      Math.abs(p.x - b.x) < 32 &&
      p.y > b.y - 68 &&
      p.y - p.h < b.y
    ) {
      this.hurtPlayer(1, p.x < b.x ? -1 : 1);
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    const kept: Projectile[] = [];

    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) continue;
      pr.vy += pr.gravity * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      let alive = true;

      if (pr.fromPlayer) {
        // Enemy hits
        for (const e of this.enemies) {
          if (e.state === "dead" || pr.hitIds.has(e)) continue;
          if (
            Math.abs(pr.x - e.x) < e.w * 0.65 + pr.radius &&
            pr.y > e.y - e.h - pr.radius &&
            pr.y < e.y + pr.radius
          ) {
            pr.hitIds.add(e);
            this.damageEnemy(e, pr.dmg, pr.vx >= 0 ? 1 : -1);
            this.spawnVfx(pr.kind === "blue" ? "imp_blue" : "imp_common", pr.x, pr.y, 0.2, 0.5);
            if (!pr.pierce) {
              alive = false;
              break;
            }
          }
        }
        // Boss hit
        if (alive && this.boss && this.boss.active && !this.boss.defeated && !pr.hitIds.has(this.boss)) {
          const b = this.boss;
          if (
            Math.abs(pr.x - b.x) < 34 + pr.radius &&
            pr.y > b.y - 74 &&
            pr.y < b.y
          ) {
            pr.hitIds.add(b);
            this.damageBoss(pr.dmg);
            this.spawnVfx(pr.kind === "blue" ? "imp_blue" : "imp_common", pr.x, pr.y, 0.22, 0.58);
            if (!pr.pierce) alive = false;
          }
        }
        // Block hit
        if (alive) {
          for (const blk of this.blocks) {
            if (blk.broken || pr.hitIds.has(blk)) continue;
            if (
              pr.x + pr.radius > blk.x &&
              pr.x - pr.radius < blk.x + blk.w &&
              pr.y + pr.radius > blk.y &&
              pr.y - pr.radius < blk.y + blk.h
            ) {
              pr.hitIds.add(blk);
              this.damageBlock(blk, pr.dmg);
              if (!pr.pierce) {
                alive = false;
                break;
              }
            }
          }
        }
      } else {
        // Enemy / Boss projectile hits player
        if (
          !p.dead &&
          Math.abs(pr.x - p.x) < 10 + pr.radius &&
          pr.y > p.y - p.h &&
          pr.y < p.y + 4
        ) {
          this.hurtPlayer(pr.dmg, pr.vx >= 0 ? 1 : -1);
          this.spawnVfx(pr.kind === "boss" ? "imp_boss" : "explosion", pr.x, pr.y, 0.28, 0.65);
          alive = false;
        } else if (pr.kind === "grenade" && pr.y >= GROUND_Y - 2) {
          this.spawnVfx("rose", pr.x, GROUND_Y - 12, 0.34, 0.72);
          this.callbacks.onSfx("explosion");
          alive = false;
        }
      }

      if (alive) kept.push(pr);
    }

    this.projectiles = kept;
  }

  private updatePickups(dt: number): void {
    const p = this.player;
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      pk.bobOffset += dt * 4;
      if (pk.vy !== 0) {
        pk.vy = Math.min(260, pk.vy + 520 * dt);
        pk.y += pk.vy * dt;
        for (const plat of this.platforms) {
          if (pk.x >= plat.x && pk.x <= plat.x + plat.w && pk.y >= plat.y - 8 && pk.y <= plat.y + 12) {
            pk.y = plat.y - 8;
            pk.vy = 0;
          }
        }
      }
      if (Math.hypot(p.x - pk.x, p.y - 14 - pk.y) < 24) {
        pk.collected = true;
        this.orbs += 1;
        this.spawnVfx("item", pk.x, pk.y, 0.34, 0.62);
        this.callbacks.onSfx("pickup");
        if (pk.kind === "health") {
          p.hp = Math.min(p.maxHp, p.hp + 2);
          this.spawnFloat(pk.x, pk.y - 8, "+2 HP", "#6effa0");
        } else if (pk.kind === "mana") {
          p.mana = Math.min(p.maxMana, p.mana + 35);
          this.spawnFloat(pk.x, pk.y - 8, "+35 MP", "#66d8ff");
        } else if (pk.kind === "hp_up") {
          p.maxHp = Math.min(10, p.maxHp + 1);
          p.hp = p.maxHp;
          this.spawnFloat(pk.x, pk.y - 10, "MAX HP +1!", "#ffec27");
        } else if (pk.kind === "atk_up") {
          p.attackBonus = Math.min(3, p.attackBonus + 1);
          this.spawnFloat(pk.x, pk.y - 10, "POWER +1!", "#ff9944");
        }
      }
    }

    // Check chapter Relic!
    if (this.relicSpawned && !this.cleared) {
      if (Math.hypot(p.x - this.relicX, p.y - 16 - this.relicY) < 28) {
        this.cleared = true;
        this.spawnVfx("rose", this.relicX, this.relicY, 0.6, 1.3);
        this.spawnVfx("item", this.relicX, this.relicY, 0.5, 1.1);
        this.callbacks.onSfx("win");
        this.showBanner(`${this.chapter.relicName.toUpperCase()} RECLAIMED!`, 2.5);
        this.emitHud(true);
        this.callbacks.onChapterClear({
          chapterId: this.chapter.id,
          kills: this.kills,
          elapsedSec: Math.round(this.elapsedSec * 10) / 10,
          maxHp: this.player.maxHp,
          attackBonus: this.player.attackBonus,
        });
      }
    }
  }

  private updateCheckpoints(dt: number): void {
    const p = this.player;
    for (const cp of this.checkpoints) {
      if (cp.active) {
        cp.animTime += dt;
      } else if (Math.abs(p.x - cp.x) < 28 && Math.abs(p.y - cp.y) < 52) {
        cp.active = true;
        this.spawnX = cp.x;
        this.spawnY = cp.y;
        p.hp = p.maxHp;
        p.mana = p.maxMana;
        p.prayTimer = 0.65;
        this.spawnVfx("sparks", cp.x, cp.y - 24, 0.4, 0.9);
        this.spawnFloat(cp.x, cp.y - 54, "CHECKPOINT SAVED", "#66ffe0");
        this.showBanner("CHECKPOINT ACTIVATED · HP RESTORED", 1.8);
        this.callbacks.onSfx("checkpoint");
        this.callbacks.onCheckpoint(cp.idx, p.maxHp, p.attackBonus);
      }
    }
  }

  private updateFlora(dt: number): void {
    const p = this.player;
    for (const fl of this.flora) {
      if (fl.hitTimer > 0) fl.hitTimer = Math.max(0, fl.hitTimer - dt);
      else if (Math.abs(p.x - fl.x) < 12 && Math.abs(p.y - fl.y) < 18 && Math.abs(p.vx) > 40) {
        fl.hitTimer = 0.2;
      }
    }
  }

  private updateVfx(dt: number): void {
    this.vfx = this.vfx.filter((v) => {
      v.life += dt;
      return v.life < v.maxLife;
    });

    this.debris = this.debris.filter((d) => {
      d.life -= dt;
      d.vy += 420 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      return d.life > 0;
    });

    this.floats = this.floats.filter((f) => {
      f.life -= dt;
      f.y += f.vy * dt;
      return f.life > 0;
    });
  }

  private updateCamera(dt: number): void {
    let targetX = this.player.x - VIEW_W * 0.36;
    if (this.boss && this.boss.active && !this.boss.defeated) {
      targetX = (this.boss.arenaMinX + this.boss.arenaMaxX) / 2 - VIEW_W / 2;
    }
    const clamped = Math.max(0, Math.min(this.chapter.lengthPx - VIEW_W, targetX));
    this.cameraX += (clamped - this.cameraX) * Math.min(1, dt * 6.5);
  }

  private emitHud(force: boolean): void {
    if (!force && !this.callbacks.onHudUpdate) return;
    this.callbacks.onHudUpdate({
      chapterId: this.chapter.id,
      chapterTitle: this.chapter.title,
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      mana: Math.floor(this.player.mana),
      maxMana: this.player.maxMana,
      kills: this.kills,
      orbs: this.orbs,
      elapsedSec: this.elapsedSec,
      checkpointReached: this.checkpoints.some((c) => c.active),
      bossName:
        this.boss && this.boss.active && !this.boss.defeated ? this.boss.name : null,
      bossHp: this.boss ? this.boss.hp : 0,
      bossMaxHp: this.boss ? this.boss.maxHp : 0,
      bossPhase: this.boss ? this.boss.phase : 1,
      statusBanner: this.bannerText,
      relicCollected: this.cleared,
      weaponMode: this.weaponMode,
      attackBonus: this.player.attackBonus,
      playerDead: this.player.dead,
    });
  }

  // Rendering
  private render(): void {
    const ctx = this.ctx;
    ctx.imageSmoothingEnabled = false;

    const sx =
      this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeIntensity * 2) : 0;
    const sy =
      this.shakeTimer > 0 ? Math.round((Math.random() - 0.5) * this.shakeIntensity * 2) : 0;

    ctx.save();
    ctx.fillStyle = "#190c1b";
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.translate(sx, sy);

    this.drawParallax(ctx);
    ctx.save();
    ctx.translate(-Math.round(this.cameraX), 0);

    this.drawPlatforms(ctx);
    this.drawDropship(ctx);
    this.drawFlora(ctx);
    this.drawSpikes(ctx);
    this.drawBlocks(ctx);
    this.drawCheckpoints(ctx);
    this.drawPickups(ctx);
    this.drawEnemies(ctx);
    this.drawBoss(ctx);
    this.drawPlayer(ctx);
    this.drawProjectiles(ctx);
    this.drawVfx(ctx);
    this.drawDebris(ctx);
    this.drawFloats(ctx);

    ctx.restore();
    ctx.restore();
  }

  private drawParallax(ctx: CanvasRenderingContext2D): void {
    const { bg1, bg2, bg3, bg4, bg5, bgP1, bgP2 } = this.sprites;
    if (bg1) {
      ctx.drawImage(bg1, 0, 0, VIEW_W, VIEW_H);
    }
    ctx.fillStyle = this.chapter.skyTint;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Floating circles (bg5)
    if (bg5) {
      const off5 = Math.round(-(this.cameraX * 0.08) % VIEW_W);
      ctx.drawImage(bg5, off5, 22, VIEW_W, 126);
      ctx.drawImage(bg5, off5 + VIEW_W, 22, VIEW_W, 126);
    }

    // Clouds (bg2)
    if (bg2) {
      const off2 = Math.round(-(this.cameraX * 0.14 + this.worldTime * 4) % VIEW_W);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(bg2, off2, 0, VIEW_W, VIEW_H);
      ctx.drawImage(bg2, off2 + VIEW_W, 0, VIEW_W, VIEW_H);
      ctx.globalAlpha = 1;
    }

    // Distant mountains (bg3)
    if (bg3) {
      const off3 = Math.round(-(this.cameraX * 0.22) % VIEW_W);
      ctx.drawImage(bg3, off3, VIEW_H - 160, VIEW_W, 128);
      ctx.drawImage(bg3, off3 + VIEW_W, VIEW_H - 160, VIEW_W, 128);
      ctx.fillStyle = this.chapter.mountainTint;
      ctx.fillRect(0, VIEW_H - 160, VIEW_W, 128);
    }

    // Closer jagged cliffs (bg4)
    if (bg4) {
      const off4 = Math.round(-(this.cameraX * 0.36) % VIEW_W);
      ctx.drawImage(bg4, off4, VIEW_H - 134, VIEW_W, 118);
      ctx.drawImage(bg4, off4 + VIEW_W, VIEW_H - 134, VIEW_W, 118);
      ctx.fillStyle = this.chapter.cliffTint;
      ctx.fillRect(0, VIEW_H - 120, VIEW_W, 120);
    }

    // Ambient floating dust particles
    for (const p of this.bgParticles) {
      const img = p.kind === 0 ? bgP1 : bgP2;
      if (img) ctx.drawImage(img, Math.round(p.x), Math.round(p.y));
    }
  }

  private drawPlatforms(ctx: CanvasRenderingContext2D): void {
    const tiles = this.sprites.tileset;
    for (const plat of this.platforms) {
      if (plat.x + plat.w < this.cameraX - 32 || plat.x > this.cameraX + VIEW_W + 32) {
        continue;
      }
      if (!tiles) {
        ctx.fillStyle = plat.style === "crimson" ? "#4a1b34" : "#3a212e";
        ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
        ctx.fillStyle = plat.style === "crimson" ? "#ff5566" : "#ffbe44";
        ctx.fillRect(plat.x, plat.y, plat.w, 6);
        continue;
      }

      if (plat.style === "float") {
        // Horizontal thin platform from Tileset row 3 (y=48, h=16)
        const cols = Math.ceil(plat.w / 16);
        for (let i = 0; i < cols; i++) {
          const sx = i === 0 ? 0 : i === cols - 1 ? 32 : 16;
          ctx.drawImage(tiles, sx, 48, 16, 16, plat.x + i * 16, plat.y, 16, 16);
        }
      } else {
        const isCrimson = plat.style === "crimson";
        const ty = isCrimson ? 64 : 0;
        const cols = Math.ceil(plat.w / 16);
        const rows = Math.ceil(plat.h / 16);
        for (let c = 0; c < cols; c++) {
          const sx = c === 0 ? 0 : c === cols - 1 ? 32 : 16;
          for (let r = 0; r < rows; r++) {
            const sy = r === 0 ? ty : r === rows - 1 ? ty + 32 : ty + 16;
            ctx.drawImage(tiles, sx, sy, 16, 16, plat.x + c * 16, plat.y + r * 16, 16, 16);
          }
        }
      }
    }
  }

  private drawDropship(ctx: CanvasRenderingContext2D): void {
    if (!this.hasShip || !this.sprites.props) return;
    // Sci-fi landing ship sits at x=112..224, y=0..48 in props.png
    const shipX = this.chapter.id === 1 ? 20 : this.chapter.lengthPx - 142;
    ctx.drawImage(this.sprites.props, 112, 0, 112, 48, shipX, GROUND_Y - 46, 112, 48);
  }

  private drawFlora(ctx: CanvasRenderingContext2D): void {
    for (const fl of this.flora) {
      if (fl.x < this.cameraX - 40 || fl.x > this.cameraX + VIEW_W + 40) continue;
      const hit = fl.hitTimer > 0;
      if (fl.kind === "plant1") {
        const img = hit ? this.sprites.plant1Hit : this.sprites.plant1Idle;
        const frames = hit ? 4 : 8;
        drawStripFrameCenter(ctx, img, (this.worldTime * (hit ? 14 : 6)) % frames, frames, fl.x, fl.y - 8, 1);
      } else if (fl.kind === "plant3") {
        const img = hit ? this.sprites.plant3Hit : this.sprites.plant3Idle;
        const frames = hit ? 4 : 10;
        drawStripFrameCenter(ctx, img, (this.worldTime * (hit ? 14 : 6)) % frames, frames, fl.x, fl.y - 8, 1);
      } else if (fl.kind === "fungus1") {
        drawStripFrameCenter(ctx, this.sprites.fungus1Idle, (this.worldTime * 5) % 10, 10, fl.x, fl.y - 8, 1);
      } else {
        drawStripFrameCenter(ctx, this.sprites.fungus2Idle, (this.worldTime * 5) % 10, 10, fl.x, fl.y - 8, 1);
      }
    }
  }

  private drawSpikes(ctx: CanvasRenderingContext2D): void {
    const img = this.sprites.spike;
    const frame = Math.floor(this.worldTime * 6) % 6;
    for (const sp of this.spikes) {
      for (let i = 0; i < sp.count; i++) {
        if (img) {
          ctx.drawImage(img, frame * 16, 0, 16, 16, sp.x + i * 16, sp.y, 16, 16);
        } else {
          ctx.fillStyle = "#c0cbe0";
          ctx.fillRect(sp.x + i * 16 + 3, sp.y + 2, 10, 14);
        }
      }
    }
  }

  private drawBlocks(ctx: CanvasRenderingContext2D): void {
    for (const blk of this.blocks) {
      if (blk.broken) continue;
      const img = blk.kind === "blue" ? this.sprites.blueBlock : this.sprites.commonBlock;
      if (img) {
        ctx.drawImage(img, blk.x, blk.y, blk.w, blk.h);
      } else {
        ctx.fillStyle = blk.kind === "blue" ? "#3399ff" : "#aa6644";
        ctx.fillRect(blk.x, blk.y, blk.w, blk.h);
      }
    }
  }

  private drawCheckpoints(ctx: CanvasRenderingContext2D): void {
    const img = this.sprites.checkpoint;
    for (const cp of this.checkpoints) {
      if (!img) {
        ctx.fillStyle = cp.active ? "#38ffbe" : "#667799";
        ctx.fillRect(cp.x - 10, cp.y - 54, 20, 54);
        continue;
      }
      // 21 frames of 112x104
      const frame = cp.active ? 14 + (Math.floor(cp.animTime * 8) % 6) : 0;
      ctx.drawImage(
        img,
        frame * 112,
        0,
        112,
        104,
        Math.round(cp.x - 39),
        Math.round(cp.y - 68),
        78,
        72
      );
      if (cp.active) {
        ctx.fillStyle = "rgba(102, 255, 224, 0.14)";
        ctx.fillRect(cp.x - 12, cp.y - 56, 24, 52);
      }
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D): void {
    for (const pk of this.pickups) {
      if (pk.collected) continue;
      const by = pk.y + Math.sin(pk.bobOffset) * 3;
      if (pk.kind === "health") {
        drawStripFrameCenter(ctx, this.sprites.healthOrb, (this.worldTime * 8) % 7, 7, pk.x, by, 0.72);
      } else if (pk.kind === "mana") {
        drawStripFrameCenter(ctx, this.sprites.manaOrb, (this.worldTime * 8) % 7, 7, pk.x, by, 0.72);
      } else if (pk.kind === "hp_up") {
        drawStripFrameCenter(ctx, this.sprites.healthUpgrade, (this.worldTime * 8) % 6, 6, pk.x, by, 1.15);
      } else if (pk.kind === "atk_up") {
        drawStripFrameCenter(ctx, this.sprites.ammoUpgrade, (this.worldTime * 8) % 6, 6, pk.x, by, 1.15);
      }
    }

    // Chapter Relic Goal
    if (this.relicSpawned && !this.cleared) {
      const rKey = RELIC_KEY_FOR_CHAPTER[this.chapter.id] || "relicCoin";
      const rImg = this.sprites[rKey];
      const by = this.relicY + Math.sin(this.worldTime * 4) * 5;
      // Glow halo
      ctx.save();
      ctx.fillStyle = this.chapter.ambientGlow;
      ctx.globalAlpha = 0.25 + Math.sin(this.worldTime * 6) * 0.1;
      ctx.beginPath();
      ctx.arc(this.relicX, by, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (rImg) {
        ctx.drawImage(rImg, Math.round(this.relicX - 13), Math.round(by - 13), 26, 26);
      }
    }
  }

  private drawEnemies(ctx: CanvasRenderingContext2D): void {
    for (const e of this.enemies) {
      if (e.state === "dead") continue;
      if (e.x < this.cameraX - 60 || e.x > this.cameraX + VIEW_W + 60) continue;
      const flip = e.facing === 1;
      if (e.kind === "slime") {
        const row = e.state === "hurt" ? 2 : 4;
        const frames = e.state === "hurt" ? 4 : 5;
        drawGridFrame(ctx, this.sprites.slimeSheet, Math.floor(e.animTime * 8) % frames, row, 59, 43, e.x, e.y + 1, 1, flip);
      } else if (e.kind === "flyer") {
        const row = e.state === "hurt" ? 3 : 2;
        const frames = e.state === "hurt" ? 4 : 9;
        drawGridFrame(ctx, this.sprites.flyerSheet, Math.floor(e.animTime * 10) % frames, row, 59, 43, e.x, e.y + 8, 1, flip);
      } else if (e.kind === "biped") {
        const row = e.state === "hurt" ? 3 : 6;
        const frames = e.state === "hurt" ? 4 : 8;
        drawGridFrame(ctx, this.sprites.bipedSheet, Math.floor(e.animTime * 9) % frames, row, 59, 43, e.x, e.y + 1, 1, flip);
      } else {
        const row = e.state === "hurt" ? 2 : e.state === "attack" ? 0 : 4;
        const frames = e.state === "hurt" ? 5 : e.state === "attack" ? 6 : 10;
        drawGridFrame(ctx, this.sprites.grenadeSheet, Math.floor(e.animTime * 9) % frames, row, 59, 43, e.x, e.y + 1, 1, flip);
      }
    }
  }

  private drawBoss(ctx: CanvasRenderingContext2D): void {
    const b = this.boss;
    if (!b || !this.sprites.bossSheet) return;
    if (b.defeated && b.defeatTimer > 0.7) return;
    const row = b.defeated ? 1 : b.state === "attack" || b.state === "roar" ? 0 : b.state === "dash" ? 3 : 2;
    const frames = b.defeated ? 4 : row === 0 ? 8 : row === 3 ? 4 : 9;
    const col = b.defeated ? 16 + Math.min(3, Math.floor(b.defeatTimer * 6)) : Math.floor(b.animTime * 8) % frames;
    const scale = b.kind === "overlord" ? 1.15 : 0.96;
    const flip = b.facing === 1;
    ctx.save();
    if (b.hitFlash > 0) ctx.filter = "brightness(2.4)";
    drawGridFrame(ctx, this.sprites.bossSheet, col, row, 96, 96, b.x, b.y + 4, scale, flip);
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const p = this.player;
    const blink = p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0;
    const flip = p.facing === -1;

    if (this.hero === "hunter") {
      // h1_complete_sheet (39x32 cells, 17x16 grid)
      let row = 5;
      let frames = 17;
      let fps = 8;
      if (p.dead) {
        row = 2;
        frames = 10;
        fps = 8;
      } else if (p.hurtTimer > 0) {
        row = 4;
        frames = 4;
        fps = 10;
      } else if (!p.grounded) {
        row = 6;
        frames = 4;
        fps = 8;
      } else if (Math.abs(p.vx) > 10) {
        row = p.attackTimer > 0 ? 14 : 15;
        frames = 8;
        fps = 12;
      } else if (p.attackTimer > 0) {
        row = 3;
        frames = 4;
        fps = 14;
      }
      const col = p.dead
        ? Math.min(frames - 1, Math.floor(p.deadTimer * fps))
        : Math.floor(p.animTime * fps) % frames;
      drawGridFrame(
        ctx,
        this.sprites.hunterSheet,
        col,
        row,
        39,
        32,
        p.x,
        p.y + 1,
        1.25,
        flip,
        blink ? 0.55 : 1
      );
      return;
    }

    // Knight (2D_SL_Knight_v1.0 — 128x64 cells)
    let img = this.sprites.knightIdle;
    let cols = 2;
    let totalFrames = 8;
    let frame = Math.floor(p.animTime * 9) % totalFrames;

    if (p.dead) {
      img = this.sprites.knightDeath;
      cols = 2;
      totalFrames = 4;
      frame = Math.min(totalFrames - 1, Math.floor(p.deadTimer * 8));
    } else if (p.hurtTimer > 0) {
      img = this.sprites.knightHurt;
      cols = 2;
      totalFrames = 4;
      frame = Math.floor(p.animTime * 14) % totalFrames;
    } else if (p.prayTimer > 0) {
      img = this.sprites.knightPray;
      cols = 4;
      totalFrames = 12;
      frame = Math.floor((0.65 - p.prayTimer) * 16) % totalFrames;
    } else if (p.dashTimer > 0) {
      img = this.sprites.knightRoll;
      cols = 2;
      totalFrames = 4;
      frame = Math.floor((0.22 - p.dashTimer) * 18) % totalFrames;
    } else if (p.attackTimer > 0 && !p.grounded) {
      img = this.sprites.knightAirAttack;
      cols = 2;
      totalFrames = 8;
      frame = Math.min(7, Math.floor(((p.attackDuration - p.attackTimer) / p.attackDuration) * 8));
    } else if (p.attackTimer > 0) {
      img = this.sprites.knightAttacks;
      cols = 8;
      const startFrame = p.comboStep === 0 ? 0 : p.comboStep === 1 ? 10 : 15;
      const count = p.comboStep === 2 ? 5 : 6;
      frame = startFrame + Math.min(count - 1, Math.floor(((p.attackDuration - p.attackTimer) / p.attackDuration) * count));
    } else if (!p.grounded) {
      img = this.sprites.knightJump;
      cols = 2;
      totalFrames = 8;
      frame = p.vy < 0 ? 1 + (Math.floor(p.animTime * 8) % 2) : 5 + (Math.floor(p.animTime * 8) % 2);
    } else if (Math.abs(p.vx) > 10) {
      img = this.sprites.knightRun;
      cols = 2;
      totalFrames = 8;
      frame = Math.floor(p.animTime * 12) % totalFrames;
    }

    const col = frame % cols;
    const row = Math.floor(frame / cols);
    drawGridFrame(ctx, img, col, row, 128, 64, p.x, p.y + 4, 0.92, flip, blink ? 0.55 : 1);
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D): void {
    for (const pr of this.projectiles) {
      const flip = pr.vx < 0;
      if (pr.kind === "common") {
        drawStripFrameCenter(ctx, this.sprites.commonProj, (this.worldTime * 14) % 8, 8, pr.x, pr.y, 0.85, flip);
      } else if (pr.kind === "blue") {
        drawStripFrameCenter(ctx, this.sprites.blueProj, (this.worldTime * 14) % 5, 5, pr.x, pr.y, 1.05, flip);
      } else if (pr.kind === "boss") {
        drawStripFrameCenter(ctx, this.sprites.bossProj, (this.worldTime * 12) % 5, 5, pr.x, pr.y, 1.0, flip);
      } else {
        drawStripFrameCenter(ctx, this.sprites.grenadeProj, (this.worldTime * 14) % 6, 6, pr.x, pr.y, 0.8, flip);
      }
    }
  }

  private drawVfx(ctx: CanvasRenderingContext2D): void {
    for (const v of this.vfx) {
      const t = v.life / v.maxLife;
      let img: HTMLImageElement | undefined;
      let frames = 6;
      if (v.kind === "hit") {
        img = this.sprites.hitFx;
        frames = 6;
      } else if (v.kind === "explosion") {
        img = this.sprites.explosion;
        frames = 8;
      } else if (v.kind === "rose") {
        img = this.sprites.roseExplosion;
        frames = 10;
      } else if (v.kind === "sparks") {
        img = this.sprites.blueSparks;
        frames = 15;
      } else if (v.kind === "item") {
        img = this.sprites.itemFeedback;
        frames = 10;
      } else if (v.kind === "imp_common") {
        img = this.sprites.impactCommon;
        frames = 5;
      } else if (v.kind === "imp_blue") {
        img = this.sprites.impactBlue;
        frames = 5;
      } else if (v.kind === "imp_boss") {
        img = this.sprites.impactBoss;
        frames = 5;
      } else if (v.kind === "dust_run") {
        img = this.sprites.dustRun;
        frames = 5;
      } else if (v.kind === "dust_jump") {
        img = this.sprites.dustJump;
        frames = 7;
      } else {
        img = this.sprites.dustFall;
        frames = 8;
      }
      drawStripFrameCenter(ctx, img, t * frames, frames, v.x, v.y, v.scale, v.flipX);
    }
  }

  private drawDebris(ctx: CanvasRenderingContext2D): void {
    for (const d of this.debris) {
      const img = d.spriteKey ? this.sprites[d.spriteKey] : undefined;
      if (img) {
        ctx.drawImage(img, Math.round(d.x - 5), Math.round(d.y - 5), 10, 10);
      } else {
        ctx.fillStyle = d.color;
        ctx.fillRect(Math.round(d.x), Math.round(d.y), d.size, d.size);
      }
    }
  }

  private drawFloats(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = 'bold 8px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    for (const f of this.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
      ctx.fillStyle = "#120718";
      ctx.fillText(f.text, Math.round(f.x) + 1, Math.round(f.y) + 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
    }
    ctx.restore();
  }
}
