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
