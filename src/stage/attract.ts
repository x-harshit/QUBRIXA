import * as THREE from "three";
import { VIBES, type VibeName } from "../card/vibes";
import type { GenreName } from "../card/presets";
import { stripTrailingStopwords, truncateStr } from "../card/designCard";
import {
  C,
  ditherVerticalGradient,
  ditherDisc,
  drawPixelText,
  makeGenreSpriteCanvas,
  marqueeArt,
  sideArt,
  splitSideTitleLines,
  type MockMarqueeOpts,
  type MockSideOpts,
} from "./skinCompositor";

export type BuildStageName =
  | "designing"
  | "coding"
  | "playtesting"
  | "testing"
  | "finishing"
  | "painting"
  | "ready";

export type MockScreenMode =
  | "create"
  | "build"
  | "play"
  | "switch"
  | "attract";

export interface AttractPreviewState {
  step: number;
  qStep?: "name" | "genre" | "hero" | "vibe" | "ready";
  name: string;
  genre: GenreName;
  hero: string;
  vibe: VibeName;
  vibeSelected?: boolean;
  mode?: MockScreenMode;
  mockGameKey?: MockGameKey;
  buildMode?: boolean;
  buildStage?: BuildStageName;
  buildPct?: number;
  buildTitle?: string;
  attractArt?: HTMLImageElement | HTMLCanvasElement | null;
  heroOffsetX?: number;
  heroJumpY?: number;
}

const SW = 160;
const SH = 100;

function mk(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function spriteFromRows(
  rows: string[],
  map: Record<string, string>
): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const c = mk(w, h);
  const x = c.getContext("2d")!;
  rows.forEach((r, j) => {
    [...r].forEach((ch, i) => {
      const col = map[ch];
      if (col) {
        x.fillStyle = col;
        x.fillRect(i, j, 1, 1);
      }
    });
  });
  return c;
}

// Compact 3x5 bitmap font
const F35: Record<string, string> = {
  "0": "111101101101111",
  "1": "010110010010111",
  "2": "111001111100111",
  "3": "111001111001111",
  "4": "101101111001001",
  "5": "111100111001111",
  "6": "111100111101111",
  "7": "111001001001001",
  "8": "111101111101111",
  "9": "111101111001111",
  A: "010101111101101",
  B: "110101110101110",
  C: "011100100100011",
  D: "110101101101110",
  E: "111100110100111",
  F: "111100110100100",
  G: "011100101101011",
  H: "101101111101101",
  I: "111010010010111",
  J: "001001001101010",
  K: "101101110101101",
  L: "100100100100111",
  M: "101111111101101",
  N: "110101101101101",
  O: "010101101101010",
  P: "110101110100100",
  Q: "010101101110011",
  R: "110101110101101",
  S: "011100010001110",
  T: "111010010010010",
  U: "101101101101111",
  V: "101101101101010",
  W: "101101111111101",
  X: "101101010101101",
  Y: "101101010010010",
  Z: "111001010100111",
  " ": "000000000000000",
  ":": "000010000010000",
  "-": "000000111000000",
  "!": "010010010000010",
  ".": "000000000000010",
  ",": "000000000010100",
  "*": "000101111111010",
  "/": "001001010100100",
  ">": "100010001010100",
  "_": "000000000000111",
  "%": "101001010100101",
  "?": "111001011000010",
  "'": "010010000000000",
  "=": "000111000111000",
  "+": "000010111010000",
};

export const tinyW = (s: string): number => s.length * 4 - 1;

export function tiny(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  col: string,
  sh?: string
): void {
  if (sh) tiny(ctx, str, x + 1, y + 1, sh);
  ctx.fillStyle = col;
  [...str.toUpperCase()].forEach((ch, n) => {
    const g = F35[ch] || F35[" "];
    for (let i = 0; i < 15; i++) {
      if (g[i] === "1") {
        ctx.fillRect(x + n * 4 + (i % 3), y + Math.floor(i / 3), 1, 1);
      }
    }
  });
}

export function tiny2(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  col: string,
  sh?: string
): void {
  const w = Math.max(1, tinyW(str) + 2);
  const c = mk(w, 7);
  const cx = c.getContext("2d")!;
  tiny(cx, str, 0, 0, col, sh);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, x, y, c.width * 2, c.height * 2);
}

// Pixel sprites
const PIP_ROWS = [
  "......oooo......",
  "....oorrrroo....",
  "...orryyyyrro...",
  "..oryYYyyyyyro..",
  "..orYYyyyyyyro..",
  ".oryYyyyyyyyyro.",
  ".oryywkyyywkyro.",
  ".oryykkyyykkyro.",
  ".oryykkyyykkyro.",
  ".orpyyyyyyyypro.",
  ".oryyyykkyyyyro.",
  "..oryyyyyyyyro..",
  "..orryyyyyyrro..",
  "...oorrrrrroo...",
  ".....oooooo.....",
  "....oRo..oRo....",
  "....ooo..ooo....",
];
const PIP_MAP = {
  o: C.dplum,
  r: C.orange,
  R: C.dorange,
  y: C.yellow,
  Y: C.lyellow,
  k: C.dbrown,
  w: C.cream,
  p: C.pink,
};
const pipCan = spriteFromRows(PIP_ROWS, PIP_MAP);
const pipBlink = spriteFromRows(
  PIP_ROWS.map((r, j) => (j === 6 || j === 7 ? r.replace(/wk|kk/g, "yy") : r)),
  PIP_MAP
);

const FOX_TOP = [
  "..........o..o..",
  ".........oro.oro",
  ".........orrrrro",
  "........orrkrrwo",
  "........orrrrwwk",
  ".oo.....owwwwwo.",
  "orro...ossssso..",
  "orrro.orrsrrrro.",
  ".owrrrorrrrrrro.",
  "..owrrrrrrrrrro.",
  "...oorrrrrrrroo.",
];
const FOX_A = [...FOX_TOP, "....orro..orro..", "....ooo...ooo..."];
const FOX_B = [...FOX_TOP, "...orro....orro.", "...ooo.....ooo.."];
const FOX_MAP = {
  o: C.dbrown,
  r: C.dorange,
  w: C.cream,
  k: C.black,
  s: C.blue,
};
export const foxA = spriteFromRows(FOX_A, FOX_MAP);
export const foxB = spriteFromRows(FOX_B, FOX_MAP);

export const SHIP = spriteFromRows(
  [
    ".....o.....",
    "....oco....",
    "....oco....",
    "...owcwo...",
    "..owwwwwo..",
    ".orwwwwwro.",
    "orrwwwwwrro",
    "oo.oyyyo.oo",
    "....oyo....",
  ],
  { o: C.dnavy, c: C.blue, w: C.lgray, r: C.red, y: C.orange }
);

export const MOTH = spriteFromRows(
  [
    ".oo.....oo.",
    "owwo.k.owwo",
    "owwwokowwwo",
    "owpwokowpwo",
    ".owwokowwo.",
    "..oo.o.oo..",
  ],
  { o: C.dnavy, w: C.cream, p: C.pink, k: C.lav }
);

export const SLIME = spriteFromRows(
  [
    "....oooo....",
    "..oohgggoo..",
    ".ohhggggggo.",
    ".ogggggggggo",
    "ogkggggkgggo",
    "ogkggggkgggo",
    "oggggggggggo",
    "oggggmmggggo",
    ".oggggggggo.",
    "..oooooooo..",
  ],
  { o: C.navy, g: C.ylime, h: C.lyellow, k: C.dnavy, m: C.green }
);

export const CUPCAKE = spriteFromRows(
  [
    ".....rr.....",
    ".....oo.....",
    "...oppppo...",
    "..oppwpppo..",
    ".opppppppwo.",
    ".oppppppppo.",
    "oooooooooooo",
    "obtbtbtbtbto",
    ".obtbtbtbto.",
    ".obtbtbtbto.",
    "..obtbtbto..",
    "..oooooooo..",
  ],
  { o: C.dplum, p: C.pink, w: C.cream, b: C.brown, t: C.peach, r: C.red }
);

const makeCoin = (f: number): HTMLCanvasElement => {
  const w = [6, 4, 2, 4][f % 4];
  const c = mk(6, 7);
  const x = c.getContext("2d")!;
  const l = (6 - w) / 2;
  x.fillStyle = C.dorange;
  x.fillRect(l, 1, w, 5);
  x.fillRect(l + (w > 2 ? 1 : 0), 0, Math.max(1, w - 2), 7);
  x.fillStyle = C.yellow;
  x.fillRect(l + (w > 2 ? 1 : 0), 1, Math.max(1, w - 2), 5);
  if (w > 2) {
    x.fillStyle = C.cream;
    x.fillRect(l + 1, 1, 1, 2);
  }
  return c;
};
const coins = [0, 1, 2, 3].map(makeCoin);
const STAR = spriteFromRows(
  ["..y..", ".yYy.", "yYwYy", ".yYy.", "..y.."],
  { y: C.orange, Y: C.yellow, w: C.cream }
);

// Game preview screens (160x100)
function hillStrip(
  w: number,
  h: number,
  base: number,
  amp: number,
  col: string,
  top: string | null,
  seed: number
): HTMLCanvasElement {
  const c = mk(w, h);
  const x = c.getContext("2d")!;
  for (let i = 0; i < w; i++) {
    const a = (i / w) * Math.PI * 2;
    const y = Math.round(
      base + Math.sin(a * 2 + seed) * amp + Math.sin(a * 5 + seed * 2) * amp * 0.4
    );
    x.fillStyle = col;
    x.fillRect(i, y, 1, h - y);
    if (top) {
      x.fillStyle = top;
      x.fillRect(i, y, 1, 1);
    }
  }
  return c;
}

const runnerSky = (() => {
  const c = mk(SW, SH);
  const x = c.getContext("2d")!;
  ditherVerticalGradient(x, 0, 0, SW, 72, [
    C.dnavy,
    C.navy,
    C.dmauve,
    C.plum,
    C.crimson,
    C.dorange,
    C.orange,
    C.yellow,
  ]);
  ditherDisc(x, 112, 58, 20, C.yellow, C.dorange, 4);
  x.fillStyle = C.cream;
  [
    [14, 8],
    [40, 14],
    [70, 5],
    [96, 11],
    [150, 7],
    [130, 18],
    [24, 24],
  ].forEach(([a, b]) => x.fillRect(a, b, 1, 1));
  return c;
})();

const farHills = hillStrip(320, 100, 56, 6, C.plum, C.crimson, 1);
const nearHills = hillStrip(320, 100, 68, 5, C.dplum, C.dmauve, 3);

const groundTile = (() => {
  const c = mk(16, 22);
  const x = c.getContext("2d")!;
  x.fillStyle = C.rust;
  x.fillRect(0, 0, 16, 22);
  x.fillStyle = C.mgreen;
  x.fillRect(0, 0, 16, 3);
  x.fillStyle = C.ylime;
  x.fillRect(0, 0, 16, 1);
  x.fillRect(3, 1, 1, 1);
  x.fillRect(11, 1, 2, 1);
  x.fillStyle = C.green;
  x.fillRect(0, 3, 16, 1);
  x.fillRect(5, 4, 1, 1);
  x.fillRect(13, 4, 1, 1);
  x.fillStyle = C.brown;
  x.fillRect(2, 8, 3, 2);
  x.fillRect(10, 13, 4, 2);
  x.fillRect(5, 18, 2, 1);
  x.fillStyle = C.dbrown;
  x.fillRect(0, 21, 16, 1);
  x.fillRect(7, 10, 1, 1);
  x.fillRect(12, 17, 1, 1);
  return c;
})();

const crate = (() => {
  const c = mk(10, 10);
  const x = c.getContext("2d")!;
  x.fillStyle = C.dbrown;
  x.fillRect(0, 0, 10, 10);
  x.fillStyle = C.brown;
  x.fillRect(1, 1, 8, 8);
  x.fillStyle = C.peach;
  x.fillRect(1, 1, 8, 1);
  x.fillStyle = C.rust;
  for (let i = 1; i < 9; i++) {
    x.fillRect(i, i, 1, 1);
    x.fillRect(9 - i, i, 1, 1);
  }
  return c;
})();

export function drawRunner(
  x: CanvasRenderingContext2D,
  t: number,
  opts: { debug?: boolean } = {}
): number {
  const speed = 46;
  const scroll = t * speed;
  x.imageSmoothingEnabled = false;
  x.drawImage(runnerSky, 0, 0);
  const fh = Math.floor(scroll * 0.15) % 320;
  const nh = Math.floor(scroll * 0.45) % 320;
  x.drawImage(farHills, -fh, 0);
  x.drawImage(farHills, 320 - fh, 0);
  x.drawImage(nearHills, -nh, 0);
  x.drawImage(nearHills, 320 - nh, 0);
  // falling stars
  for (let i = 0; i < 4; i++) {
    const p = (t * 0.35 + i * 0.27) % 1;
    const sx = ((i * 53 + 20 - p * 40 + 400) % 170) - 5;
    const sy = -6 + p * 60;
    x.fillStyle = C.lyellow;
    x.fillRect(Math.round(sx + 3), Math.round(sy - 3), 1, 1);
    x.fillRect(Math.round(sx + 5), Math.round(sy - 5), 1, 1);
    x.drawImage(STAR, Math.round(sx - 2), Math.round(sy - 2));
  }
  const gy = 78;
  const gs = Math.floor(scroll) % 16;
  for (let i = -1; i < 12; i++) {
    x.drawImage(groundTile, i * 16 - gs, gy);
  }
  // obstacles + coins
  const per = 96;
  const foxX = 34;
  for (let k = Math.floor(scroll / per) - 1; k < Math.floor(scroll / per) + 3; k++) {
    const ox = Math.round(k * per + 70 - scroll + 60);
    x.drawImage(crate, ox, gy - 10);
    if (k % 2 === 0) x.drawImage(crate, ox, gy - 20);
    for (let j = 0; j < 3; j++) {
      x.drawImage(
        coins[(Math.floor(t * 8) + j) % 4],
        ox - 14 + j * 14,
        gy - (k % 2 === 0 ? 38 : 30) - (j === 1 ? 4 : 0)
      );
    }
  }
  // fox: jump when crate approaches
  const d = (((scroll + foxX - 130) % per) + per) % per;
  const u = d >= 72 ? (d - 72) / 44 : (d + 24) / 44;
  const air = u < 1 ? Math.sin(Math.PI * u) * 30 : 0;
  const fy = Math.round(gy - 13 - air);
  if (air < 1) {
    x.fillStyle = C.peach;
    const p = Math.floor(t * 12) % 3;
    x.fillRect(foxX - 2 - p, gy - 2, 1, 1);
    x.fillRect(foxX - 5 - p, gy - 3, 1, 1);
  }
  x.drawImage(air > 0 ? foxB : Math.floor(t * 10) % 2 ? foxA : foxB, foxX, fy);
  if (opts.debug) {
    x.strokeStyle = C.lime;
    x.lineWidth = 1;
    x.strokeRect(foxX + 0.5, fy + 0.5, 15, 12);
    tiny(x, "PLAYTEST 27", 4, 92, C.lime, C.black);
  }
  // HUD
  const score = Math.floor(scroll * 3) % 100000;
  tiny(x, "SCORE " + String(score).padStart(6, "0"), 4, 4, C.cream, C.dnavy);
  x.drawImage(coins[0], 104, 3);
  tiny(x, "X" + String(12 + (Math.floor(t) % 40)).padStart(2, "0"), 112, 4, C.yellow, C.dnavy);
  x.fillStyle = C.red;
  for (let i = 0; i < 3; i++) tiny(x, "*", 140 + i * 6, 4, C.red, C.dnavy);
  return score;
}

export function drawShooter(
  x: CanvasRenderingContext2D,
  t: number,
  opts: { debug?: boolean } = {}
): void {
  x.imageSmoothingEnabled = false;
  x.fillStyle = C.black;
  x.fillRect(0, 0, SW, SH);
  for (let i = 0; i < 40; i++) {
    const sy = (i * 37 + t * (10 + (i % 3) * 14)) % SH;
    x.fillStyle = i % 3 ? C.dblue : C.lgray;
    x.fillRect((i * 71) % SW, Math.floor(sy), 1, i % 5 ? 1 : 2);
  }
  ditherDisc(x, 130, 22, 12, C.pink, C.plum);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 7; c++) {
      const ex = 24 + c * 16 + Math.round(Math.sin(t * 2 + r) * 6);
      const ey = 12 + r * 12;
      x.fillStyle = [C.red, C.pink, C.orange][r];
      x.fillRect(ex, ey, 8, 5);
      x.fillStyle = C.black;
      x.fillRect(ex + 2, ey + 2, 1, 1);
      x.fillRect(ex + 5, ey + 2, 1, 1);
      x.fillStyle = [C.red, C.pink, C.orange][r];
      x.fillRect(ex + (Math.floor(t * 4) % 2 ? 0 : 6), ey + 5, 2, 2);
    }
  }
  const sx = Math.round(74 + Math.sin(t * 1.3) * 50);
  for (let b = 0; b < 4; b++) {
    const by = 84 - ((t * 90 + b * 22) % 80);
    x.fillStyle = C.yellow;
    x.fillRect(sx + 5, Math.floor(by), 1, 4);
  }
  x.drawImage(SHIP, sx, 84);
  if (opts.debug) {
    x.strokeStyle = C.lime;
    x.lineWidth = 1;
    x.strokeRect(sx + 0.5, 84.5, 11, 9);
    tiny(x, "PLAYTEST 27", 4, 92, C.lime, C.black);
  }
  tiny(x, "1UP 008870", 4, 3, C.cream);
  tiny(x, "WAVE 3", 132, 3, C.blue);
}

const mazeGrid = [
  "###################################",
  "#.......#.........#.........#.....#",
  "#.###.#.#.#######.#.#######.#.###.#",
  "#.#...#...#.....#...#.....#...#...#",
  "#.#.#####.#.###.#####.###.#####.#.#",
  "#...#.....#.#.......#.#.......#.#.#",
  "###.#.#####.#.#####.#.#.#####.#.#.#",
  "#...#.......#.#...#...#.#...#...#.#",
  "#.#########.#.#.#.#####.#.#.#####.#",
  "#.........#...#.#.......#.#.......#",
  "#.#######.#####.#########.#######.#",
  "#.................................#",
  "###################################",
];

export function drawMaze(
  x: CanvasRenderingContext2D,
  t: number,
  opts: { debug?: boolean } = {}
): void {
  x.imageSmoothingEnabled = false;
  x.fillStyle = C.dnavy;
  x.fillRect(0, 0, SW, SH);
  const cs = 4;
  const ox = 10;
  const oy = 18;
  mazeGrid.forEach((r, j) => {
    [...r].forEach((ch, i) => {
      if (ch === "#") {
        x.fillStyle = C.blue;
        x.fillRect(ox + i * cs, oy + j * 6, cs, 6);
        x.fillStyle = C.dblue;
        x.fillRect(ox + i * cs, oy + j * 6 + 5, cs, 1);
      } else if ((i + j) % 2) {
        x.fillStyle = C.yellow;
        x.fillRect(ox + i * cs + 1, oy + j * 6 + 2, 1, 1);
      }
    });
  });
  const p = (t * 0.08) % 1;
  const mx = ox + 4 + p * 128;
  const my = oy + 66;
  const mDrawY = Math.round(my - 2 + Math.sin(t * 10) * 1);
  x.drawImage(MOTH, Math.round(mx), mDrawY);
  x.fillStyle = C.lime;
  x.fillRect(Math.round(ox + 136 - p * 60), oy + 7, 5, 5);
  if (opts.debug) {
    x.strokeStyle = C.lime;
    x.lineWidth = 1;
    x.strokeRect(Math.round(mx) + 0.5, mDrawY + 0.5, 11, 6);
    tiny(x, "PLAYTEST 27", 4, 92, C.lime, C.black);
  }
  tiny(x, "MOTH MAZE", 4, 4, C.cream);
  tiny(x, "0340", 140, 4, C.yellow);
}

export function drawBreakout(
  x: CanvasRenderingContext2D,
  t: number,
  opts: { debug?: boolean } = {}
): void {
  x.imageSmoothingEnabled = false;
  ditherVerticalGradient(x, 0, 0, SW, SH, [C.dplum, C.dplum, C.mauve]);
  const cols = [C.pink, C.lpeach, C.peach, C.lyellow, C.salmon];
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 10; c++) {
      if ((r * 7 + c * 3) % 9 === 0) continue;
      x.fillStyle = cols[r];
      x.fillRect(6 + c * 15, 14 + r * 7, 14, 6);
      x.fillStyle = C.cream;
      x.fillRect(6 + c * 15, 14 + r * 7, 14, 1);
    }
  }
  const bx = 80 + Math.sin(t * 2.1) * 66;
  const by = 60 + Math.abs(Math.sin(t * 3.0)) * -20 + 22;
  x.drawImage(CUPCAKE, Math.round(bx - 6), Math.round(by - 6));
  x.fillStyle = C.cream;
  x.fillRect(Math.round(bx - 14), 92, 28, 3);
  x.fillStyle = C.pink;
  x.fillRect(Math.round(bx - 14), 95, 28, 1);
  if (opts.debug) {
    x.strokeStyle = C.lime;
    x.lineWidth = 1;
    x.strokeRect(Math.round(bx - 6) + 0.5, Math.round(by - 6) + 0.5, 12, 12);
    tiny(x, "PLAYTEST 27", 4, 92, C.lime, C.black);
  }
  tiny(x, "BRICK BAKERY", 4, 4, C.cream);
  tiny(x, "L4", 150, 4, C.pink);
}

export function drawPlatform(
  x: CanvasRenderingContext2D,
  t: number,
  opts: { debug?: boolean } = {}
): void {
  x.imageSmoothingEnabled = false;
  ditherVerticalGradient(x, 0, 0, SW, SH, [C.dnavy, C.teal, C.mgreen]);
  x.fillStyle = C.cream;
  for (let i = 0; i < 6; i++) {
    const cx = (i * 41 - t * 6) % 200;
    x.fillRect(Math.round((cx + 200) % 200) - 20, 10 + (i % 3) * 8, 14, 3);
  }
  const plats = [
    [8, 80, 40],
    [56, 66, 34],
    [100, 52, 30],
    [126, 80, 34],
    [20, 40, 26],
  ];
  plats.forEach(([px, py, pw]) => {
    x.fillStyle = C.green;
    x.fillRect(px, py, pw, 5);
    x.fillStyle = C.ylime;
    x.fillRect(px, py, pw, 1);
    x.fillStyle = C.teal;
    x.fillRect(px, py + 5, pw, 2);
  });
  const ph = (t * 0.5) % 1;
  const seg = Math.floor(ph * 3);
  const u = (ph * 3) % 1;
  const path = [
    [16, 80],
    [62, 66],
    [106, 52],
    [140, 80],
  ];
  const a = path[seg];
  const b = path[seg + 1];
  const sx = a[0] + (b[0] - a[0]) * u;
  const sy = a[1] + (b[1] - a[1]) * u - Math.sin(Math.PI * u) * 20;
  x.drawImage(SLIME, Math.round(sx), Math.round(sy - 10));
  x.fillStyle = C.yellow;
  x.fillRect(118, 38, 1, 14);
  x.fillStyle = C.red;
  x.fillRect(119, 38, 6, 4);
  if (opts.debug) {
    x.strokeStyle = C.lime;
    x.lineWidth = 1;
    x.strokeRect(Math.round(sx) + 0.5, Math.round(sy - 10) + 0.5, 12, 10);
    tiny(x, "PLAYTEST 27", 4, 92, C.lime, C.black);
  }
  tiny(x, "SLIME HOP", 4, 4, C.cream);
  tiny(x, "*3", 150, 4, C.ylime);
}

export function drawDodger(
  x: CanvasRenderingContext2D,
  t: number,
  opts: { debug?: boolean } = {}
): void {
  x.imageSmoothingEnabled = false;
  ditherVerticalGradient(x, 0, 0, SW, SH, [C.dnavy, C.plum, C.crimson, C.dorange]);
  ditherDisc(x, 80, 46, 18, C.yellow, C.orange, 3);
  x.fillStyle = C.dplum;
  x.fillRect(0, 82, SW, 18);
  x.fillStyle = C.orange;
  x.fillRect(0, 82, SW, 2);
  for (let i = 0; i < 6; i++) {
    const rx = (i * 27 + 12) % (SW - 14);
    const ry = Math.floor((t * 48 + i * 19) % 80);
    x.drawImage(crate, rx, ry);
  }
  const px = Math.round(72 + Math.sin(t * 2.4) * 48);
  x.drawImage(pipCan, px, 66);
  if (opts.debug) {
    x.strokeStyle = C.lime;
    x.lineWidth = 1;
    x.strokeRect(px + 0.5, 66.5, 16, 17);
    tiny(x, "PLAYTEST 27", 4, 92, C.lime, C.black);
  }
  tiny(x, "SKY DODGER", 4, 4, C.cream, C.dplum);
  tiny(x, String(Math.floor(t * 25) % 9999).padStart(4, "0"), 138, 4, C.yellow, C.dplum);
}

