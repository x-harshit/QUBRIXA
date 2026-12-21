/**
 * Centralized asset registry for Willosuna Retro UI Kit Lite sprites
 * stored in /public/assets/aistudio/.
 *
 * All sprites in this pack are native x4 pixel art (nine-slice border = 24px).
 */

export const RETRO_ASSETS = {
  cursor: "./assets/aistudio/cursor_fd3c453e.png",
  invader: "./assets/aistudio/invader_2987ff61.png",
  heartFull: "./assets/aistudio/heart_full_0714c3d5.png",
  heartHalf: "./assets/aistudio/heart_half_be03fde8.png",
  heartEmpty: "./assets/aistudio/heart_empty_82621e8d.png",
  questAvailable: "./assets/aistudio/quest_available_f75fccd3.png",

  buttonPinkNormal: "./assets/aistudio/button_pink_normal_23704d76.png",
  buttonPinkHover: "./assets/aistudio/button_pink_hover_05ecc69c.png",
  buttonPinkPressed: "./assets/aistudio/button_pink_pressed_a3833831.png",
  closeNormal: "./assets/aistudio/close_normal_9fe410fd.png",

  toggleOn: "./assets/aistudio/toggle_on_e6ae373e.png",
  toggleOff: "./assets/aistudio/toggle_off_5c00ad0e.png",
  checkboxOn: "./assets/aistudio/checkbox_on_1b23d7d9.png",
  checkboxOff: "./assets/aistudio/checkbox_off_dfa050d1.png",

  slotNormal: "./assets/aistudio/slot_normal_caf960f6.png",
  slotSelected: "./assets/aistudio/slot_selected_f268b500.png",

  panelMedium: "./assets/aistudio/panel_medium_2744e18e.png",
  dialogueBox: "./assets/aistudio/dialogue_box_8d811b22.png",
  bubbleTalkLeft: "./assets/aistudio/bubble_talk_left_8d645718.png",

  barFrame: "./assets/aistudio/bar_frame_1f8094e6.png",
  barFillPink: "./assets/aistudio/bar_fill_pink_6aee943a.png",

  gamepadA: "./assets/aistudio/button_a_normal_5a412f25.png",
  gamepadB: "./assets/aistudio/button_b_normal_7853f6bc.png",

  keyW: "./assets/aistudio/key_w_normal_4ab8f4bd.png",
  keyA: "./assets/aistudio/key_a_normal_1f1d1f03.png",
  keyS: "./assets/aistudio/key_s_normal_658c2123.png",
  keyD: "./assets/aistudio/key_d_normal_22566096.png",
  keyE: "./assets/aistudio/key_e_normal_f6140f83.png",
  keyEsc: "./assets/aistudio/key_esc_normal_011806fe.png",
  keySpace: "./assets/aistudio/key_space_normal_231b390f.png",

  collectibleCoin: "./assets/collectibles/gold_coin.png",
  collectibleRuby: "./assets/collectibles/ruby.png",
  collectibleDiamond: "./assets/collectibles/diamond.png",
  collectibleCrystal: "./assets/collectibles/magic_crystal.png",
  collectibleStar: "./assets/collectibles/golden_star.png",
  collectibleCrown: "./assets/collectibles/prism_crown.png",
} as const;

export type HeartState = "full" | "half" | "empty";

/**
 * Maps a game's best score to a 3-heart arcade rank (0..3 in 0.5 steps).
 */
export function computeHeartSlots(bestScore: number): [HeartState, HeartState, HeartState] {
  const s = Math.max(0, bestScore || 0);
  let halves = 1; // Minimum 0.5 heart for every arcade cartridge
  if (s >= 2500) halves = 6;
  else if (s >= 1500) halves = 5;
  else if (s >= 800) halves = 4;
  else if (s >= 300) halves = 3;
  else if (s >= 50) halves = 2;

  const out: [HeartState, HeartState, HeartState] = ["empty", "empty", "empty"];
  for (let i = 0; i < 3; i++) {
    const rem = halves - i * 2;
    if (rem >= 2) out[i] = "full";
    else if (rem === 1) out[i] = "half";
    else out[i] = "empty";
  }
  return out;
}
