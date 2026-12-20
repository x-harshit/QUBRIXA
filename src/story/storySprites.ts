/**
 * Sprite registry & crisp pixel-art preloader for QUBRIXA Story Mode.
 * Uses the uploaded 2D_SL_Knight_v1.0 and Pixelvania assets in /public/assets/aistudio/.
 */

export const STORY_ASSET_URLS = {
  // Knight (128x64 cells)
  knightIdle: "./assets/aistudio/Idle_881248b6.png",
  knightRun: "./assets/aistudio/Run_c7c3af57.png",
  knightJump: "./assets/aistudio/Jump_23fa569e.png",
  knightRoll: "./assets/aistudio/Roll_cfc9ccf1.png",
  knightAttacks: "./assets/aistudio/Attacks_0256cdaa.png",
  knightAirAttack: "./assets/aistudio/attack_from_air_2ed9088f.png",
  knightHurt: "./assets/aistudio/Hurt_11a7888e.png",
  knightDeath: "./assets/aistudio/Death_fa839f60.png",
  knightPray: "./assets/aistudio/Pray_0a80a40f.png",

  // Hunter Hero (39x32 cells, 17x16 grid)
  hunterSheet: "./assets/aistudio/h1_complete_sheet_c5065720.png",

  // Enemies (59x43 cells) & Boss (96x96 cells, 20x4 grid)
  slimeSheet: "./assets/aistudio/silme_complete_sheet_44d9d217.png",
  flyerSheet: "./assets/aistudio/flying_creature_complete_sheet_f15f62ce.png",
  bipedSheet: "./assets/aistudio/bipedo_full_sheet_aad3fc50.png",
  grenadeSheet: "./assets/aistudio/creature_with_grenade_full_sheet_3eefe8d9.png",
  grenadeProj: "./assets/aistudio/Attack-Sheet_e1a7249c.png",
  bossSheet: "./assets/aistudio/boss_full_sheet_83779844.png",

  // Environment & Props
  tileset: "./assets/aistudio/Tileset_b2296e13.png",
  props: "./assets/aistudio/props_d4e1b946.png",
  checkpoint: "./assets/aistudio/Animated_Checkpoint-Sheet_7a0b7c43.png",
  spike: "./assets/aistudio/Spike-Sheet_3955eae6.png",
  commonBlock: "./assets/aistudio/Common_Block_9781059c.png",
  blueBlock: "./assets/aistudio/Blue_Block_e72ee838.png",
  cbP1: "./assets/aistudio/CB_Particles1_2a9068b5.png",
  cbP2: "./assets/aistudio/CB_Particles2_32bf7d48.png",
  bbP1: "./assets/aistudio/BB_Particles1_f39a00f0.png",
  bbP2: "./assets/aistudio/BB_Particles2_3cf8ca57.png",

  // Flora
  plant1Idle: "./assets/aistudio/Plant1_Idle-Sheet_395047be.png",
  plant1Hit: "./assets/aistudio/Plant1_Hit-Sheet_3350bfd5.png",
  plant3Idle: "./assets/aistudio/Plant3_Idle-Sheet_9d51e637.png",
  plant3Hit: "./assets/aistudio/Plant3_Hit-Sheet_5e813f44.png",
  fungus1Idle: "./assets/aistudio/Fungus1_Idle-Sheet_a931edee.png",
  fungus2Idle: "./assets/aistudio/Fungus2_Idle-Sheet_86d07c3f.png",

  // Parallax
  bg1: "./assets/aistudio/bg1_1735cf22.png",
  bg2: "./assets/aistudio/bg2_8a364b5f.png",
  bg3: "./assets/aistudio/bg3_2226ede0.png",
  bg4: "./assets/aistudio/bg4_5e4a7d67.png",
  bg5: "./assets/aistudio/bg5_0453903b.png",
  bgP1: "./assets/aistudio/bg_particle_1_1fabc9fb.png",
  bgP2: "./assets/aistudio/bg_particle_2_cc3ce8e8.png",

  // Projectiles & Pickups
  commonProj: "./assets/aistudio/Common_Projectile-Sheet_abf4d454.png",
  blueProj: "./assets/aistudio/Blue_Projectile-Sheet_203b7c86.png",
  bossProj: "./assets/aistudio/boss_projectile-Sheet_d753ddd2.png",
  healthOrb: "./assets/aistudio/health_orb-Sheet_c8123b59.png",
  manaOrb: "./assets/aistudio/mana_orb-Sheet_9dc7f3dd.png",
  healthUpgrade: "./assets/aistudio/Health_Upgrade-Sheet_5f3f378f.png",
  ammoUpgrade: "./assets/aistudio/Ammo_Upgrade-Sheet_6777c4a6.png",

  // VFX
  explosion: "./assets/aistudio/Explosion-Sheet_34725371.png",
  roseExplosion: "./assets/aistudio/Rose_Explosion-Sheet_1caf1808.png",
  hitFx: "./assets/aistudio/Hit-Sheet_e4a65107.png",
  blueSparks: "./assets/aistudio/Blue_Sparks-Sheet_732e9643.png",
  itemFeedback: "./assets/aistudio/Item_Feedback-Sheet_ddae0ccd.png",
  impactCommon: "./assets/aistudio/Impact_Common_Projectile-Sheet_2190edf1.png",
  impactBlue: "./assets/aistudio/Impact_Blue_Projectile-Sheet_1b190804.png",
  impactBoss: "./assets/aistudio/Impact_Boss_Projectile-Sheet_0933a2e9.png",
  dustRun: "./assets/aistudio/Dust_Run-Sheet_b19ab9fc.png",
  dustJump: "./assets/aistudio/Dust_Jump-Sheet_28ad8b12.png",
  dustFall: "./assets/aistudio/Dust_Fall_Impact-Sheet_e5a96ee7.png",

  // HUD
  healthBarHud: "./assets/aistudio/Health_Bar_HUD_fb482cc6.png",
  manaBarHud: "./assets/aistudio/Mana_Bar_HUD_1085e2e5.png",
  selectorHud: "./assets/aistudio/Selector_Projectile_HUD_c9f74291.png",
  commonIcon: "./assets/aistudio/common_projectile_icon_5c7cdbf1.png",
  blueIcon: "./assets/aistudio/blue_projectile_icon_850e3683.png",
  bossBarEmpty: "./assets/aistudio/boss_bar_1_empty_da046f15.png",
  bossBarFull: "./assets/aistudio/boss_bar_1_full_182c6775.png",

  // Relics (Collectibles)
  relicCoin: "./assets/collectibles/gold_coin.png",
  relicRuby: "./assets/collectibles/ruby.png",
  relicDiamond: "./assets/collectibles/diamond.png",
  relicCrystal: "./assets/collectibles/magic_crystal.png",
  relicStar: "./assets/collectibles/golden_star.png",
  relicCrown: "./assets/collectibles/prism_crown.png",
} as const;

export type StoryAssetKey = keyof typeof STORY_ASSET_URLS;
export type StorySpriteBank = Partial<Record<StoryAssetKey, HTMLImageElement>>;

let cachedBank: StorySpriteBank | null = null;
let loadingPromise: Promise<StorySpriteBank> | null = null;

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export function loadStorySprites(
  onProgress?: (loaded: number, total: number) => void
): Promise<StorySpriteBank> {
  if (cachedBank) {
    const entries = Object.keys(STORY_ASSET_URLS).length;
    onProgress?.(entries, entries);
    return Promise.resolve(cachedBank);
  }
  if (loadingPromise) return loadingPromise;

  const entries = Object.entries(STORY_ASSET_URLS) as [StoryAssetKey, string][];
  let done = 0;
  const bank: StorySpriteBank = {};

  loadingPromise = Promise.all(
    entries.map(async ([key, url]) => {
      const img = await loadImage(url);
      if (img) bank[key] = img;
      done += 1;
      onProgress?.(done, entries.length);
    })
  ).then(() => {
    cachedBank = bank;
    return bank;
  });

  return loadingPromise;
}

/** Draw a frame from a grid sprite sheet anchored bottom-center at (cx, bottomY). */
export function drawGridFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  col: number,
  row: number,
  cellW: number,
  cellH: number,
  cx: number,
  bottomY: number,
  scale = 1,
  flipX = false,
  alpha = 1
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  const dw = cellW * scale;
  const dh = cellH * scale;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(Math.round(cx), Math.round(bottomY));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(
    img,
    col * cellW,
    row * cellH,
    cellW,
    cellH,
    Math.round(-dw / 2),
    Math.round(-dh),
    Math.round(dw),
    Math.round(dh)
  );
  ctx.restore();
  return true;
}

/** Draw a horizontal strip frame centered at (cx, cy). */
export function drawStripFrameCenter(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  frameIdx: number,
  frameCount: number,
  cx: number,
  cy: number,
  scale = 1,
  flipX = false,
  alpha = 1
): boolean {
  if (!img || !img.complete || img.naturalWidth === 0 || frameCount <= 0) return false;
  const cw = Math.floor(img.naturalWidth / frameCount);
  const ch = img.naturalHeight;
  const idx = Math.max(0, Math.min(frameCount - 1, Math.floor(frameIdx)));
  const dw = cw * scale;
  const dh = ch * scale;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = Math.max(0, alpha);
  ctx.translate(Math.round(cx), Math.round(cy));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(
    img,
    idx * cw,
    0,
    cw,
    ch,
    Math.round(-dw / 2),
    Math.round(-dh / 2),
    Math.round(dw),
    Math.round(dh)
  );
  ctx.restore();
  return true;
}
