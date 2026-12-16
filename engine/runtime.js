// engine/runtime.js — Pure indexed-framebuffer (320x200) cart runtime
// Runs identically inside the sandboxed browser iframe and in Node 22 headless runner.

export const W = 320;
export const H = 200;

export const PALETTE = [
  // 0-15: Base PICO-8
  "#000000", "#1D2B53", "#7E2553", "#008751",
  "#AB5236", "#5F574F", "#C2C3C7", "#FFF1E8",
  "#FF004D", "#FFA300", "#FFEC27", "#00E436",
  "#29ADFF", "#83769C", "#FF77A8", "#FFCCAA",
  // 16-31: Secret PICO-8
  "#291814", "#111D35", "#422136", "#125359",
  "#742F29", "#49333B", "#A28879", "#F3EF7D",
  "#BE1250", "#FF6C24", "#A8E72E", "#00B543",
  "#065AB5", "#754665", "#FF6E59", "#FF9D81",
];

// Precomputed RGBA bytes per palette index
export const PALETTE_RGBA = new Uint8Array(32 * 4);
for (let i = 0; i < 32; i++) {
  const hex = PALETTE[i];
  PALETTE_RGBA[i * 4 + 0] = parseInt(hex.slice(1, 3), 16);
  PALETTE_RGBA[i * 4 + 1] = parseInt(hex.slice(3, 5), 16);
  PALETTE_RGBA[i * 4 + 2] = parseInt(hex.slice(5, 7), 16);
  PALETTE_RGBA[i * 4 + 3] = 255;
}

// 3x5 bitmap font (each entry is 15 chars of '0'|'1', row-major 3 wide x 5 high)
export const FONT_3X5 = {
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
  "A": "010101111101101",
  "B": "110101110101110",
  "C": "011100100100011",
  "D": "110101101101110",
  "E": "111100110100111",
  "F": "111100110100100",
  "G": "011100101101011",
  "H": "101101111101101",
  "I": "111010010010111",
  "J": "001001001101010",
  "K": "101101110101101",
  "L": "100100100100111",
  "M": "101111111101101",
  "N": "110101101101101",
  "O": "010101101101010",
  "P": "110101110100100",
  "Q": "010101101110011",
  "R": "110101110101101",
  "S": "011100010001110",
  "T": "111010010010010",
  "U": "101101101101111",
  "V": "101101101101010",
  "W": "101101111111101",
  "X": "101101010101101",
  "Y": "101101010010010",
  "Z": "111001010100111",
  " ": "000000000000000",
  ".": "000000000000010",
  ",": "000000000010100",
  "!": "010010010000010",
  "?": "111001011000010",
  ":": "000010000010000",
  ";": "000010000010100",
  "-": "000000111000000",
  "+": "000010111010000",
  "=": "000111000111000",
  "x": "000101010101000",
  "/": "001001010100100",
  "\\": "100001010001001",
  "|": "010010010010010",
  "*": "000101111111010",
  ">": "100010001010100",
  "<": "001010100010001",
  "(": "010100100100010",
  ")": "010001001001010",
  "[": "110100100100110",
  "]": "011001001001011",
  "{": "011010110010011",
  "}": "110010011010110",
  "#": "101111101111101",
  "$": "011110010011110",
  "&": "110100111101011",
  "@": "111101111100111",
  "_": "000000000000111",
  "%": "101001010100101",
  "'": "010010000000000",
  "\"": "101101000000000",
  "^": "010101000000000",
  "~": "000011110000000",
  "♥": "101111111010010",
};

// 4x4 Bayer matrix (0..15)
const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
];

// 5x5 HUD heart bitmap (1 = filled)
const HEART_5X5 = [
  0, 1, 0, 1, 0,
  1, 1, 1, 1, 1,
  1, 1, 1, 1, 1,
  0, 1, 1, 1, 0,
  0, 0, 1, 0, 0,
];

// Default char -> palette index map ('0'-'9' -> 0-9, 'a'-'v' -> 10-31)
const DEFAULT_SPRITE_MAP = {};
for (let i = 0; i < 10; i++) DEFAULT_SPRITE_MAP[String(i)] = i;
for (let i = 0; i < 22; i++) DEFAULT_SPRITE_MAP[String.fromCharCode(97 + i)] = 10 + i;

export const FORBIDDEN_TOKENS = [
  /\bwindow\b/,
  /\bdocument\b/,
  /\bglobalThis\b/,
  /\bfetch\b/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bimport\s*\(/,
  /\simport\s+/,
  /^import\s+/m,
  /\beval\b/,
  /\bFunction\b/,
  /\bsetTimeout\b/,
  /\bsetInterval\b/,
  /\bDate\b/,
  /\bMath\.random\b/,
];

/**
 * Scan game source code for forbidden tokens or oversize files (<= 60 KB).
 */
export function scanSource(source) {
  const issues = [];
  if (typeof source !== "string") {
    return { ok: false, issues: ["Source is not a string"] };
  }
  const byteLen = new TextEncoder().encode(source).length;
  if (byteLen > 60 * 1024) {
    issues.push(`File size ${byteLen} bytes exceeds 60 KB limit`);
  }
  // Strip single-line and block comments before scanning for forbidden tokens
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

  for (const rx of FORBIDDEN_TOKENS) {
    if (rx.test(stripped)) {
      issues.push(`Forbidden token matched: ${rx.source}`);
    }
  }
  return { ok: issues.length === 0, issues, byteLen };
}

export function createMulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BTN_KEY_MAP = {
  0: "left",
  1: "right",
  2: "up",
  3: "down",
  4: "a",
  5: "b",
  6: "start",
  left: "left",
  right: "right",
  up: "up",
  down: "down",
  a: "a",
  b: "b",
  start: "start",
  action: "a",
  jump: "a",
  fire: "a",
  shoot: "a",
  dash: "b",
  special: "b",
};

/**
 * Create a self-contained CartRunner instance.
 */
export function createCartRunner({
  card,
  seed = 7,
  initialSave = {},
  onSfx = () => {},
  onFx = () => {},
  onScore = () => {},
  onCollect = () => {},
  onSave = () => {},
  onGameOver = () => {},
  onError = () => {},
} = {}) {
  const fb = new Uint8Array(W * H);
  const saveStore = { ...initialSave };
  let currentSeed = (seed ?? card?.seed ?? 7) >>> 0;
  let rngFn = createMulberry32(currentSeed);
  let fxRngFn = createMulberry32((currentSeed ^ 0xA5A5A5A5) >>> 0);

  let frameCount = 0;
  let scoreVal = 0;
  let collectedRun = 0;
  let livesVal = 3;
  let bestScore = Number(saveStore.best || 0);
  let shakeFrames = 0;
  let shakePx = 0;
  let flashFrames = 0;
  let flashMaxFrames = 1;
  let flashCol = 7;
  let hitstopFrames = 0;
  let hudPulseFrames = 0;
  let camX = 0;
  let camY = 0;
  let clipX0 = 0;
  let clipY0 = 0;
  let clipX1 = W;
  let clipY1 = H;
  let palMap = null;

  let particles = [];
  let popups = [];
  let fxDrawnThisFrame = false;

  let mode = "title"; // "title" | "playing" | "gameover"
  let paused = false;
  let gameOverReason = "";
  let createFn = null;
  let gameInstance = null;

  // Violations & telemetry tracked for headless runner verification
  const violations = {
    invalidPaletteIndex: false,
    textTooLong: false,
    exceptions: [],
  };
  const stats = {
    sprCalls: 0,
    drawCalls: 0,
  };

  const prevInput = {
    left: false, right: false, up: false, down: false,
    a: false, b: false, start: false,
  };
  const curInput = {
    left: false, right: false, up: false, down: false,
    a: false, b: false, start: false,
  };
  const curPressed = {
    left: false, right: false, up: false, down: false,
    a: false, b: false, start: false,
  };

  function checkColor(c) {
    if (typeof c !== "number" || !Number.isFinite(c)) {
      violations.invalidPaletteIndex = true;
      return 0;
    }
    const idx = c | 0;
    if (idx < 0 || idx > 31) {
      violations.invalidPaletteIndex = true;
      return ((idx % 32) + 32) % 32;
    }
    return palMap ? palMap[idx] : idx;
  }

  function rawPset(x, y, c) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < clipX0 || ix >= clipX1 || iy < clipY0 || iy >= clipY1) return;
    fb[iy * W + ix] = c;
  }

  function parseRawSpriteGrid(s) {
    const rawLines = (Array.isArray(s) ? s : String(s).split(/\r?\n/))
      .map((l) => String(l ?? "").trim())
      .filter((l) => l.length > 0);
    const sh = rawLines.length;
    if (sh === 0) return null;
    let sw = 0;
    for (let i = 0; i < sh; i++) {
      if (rawLines[i].length > sw) sw = rawLines[i].length;
    }
    if (sw === 0) return null;
    const pixels = new Int16Array(sw * sh);
    pixels.fill(-1);
    for (let sy = 0; sy < sh; sy++) {
      const row = rawLines[sy];
      for (let sx = 0; sx < row.length; sx++) {
        const ch = row[sx];
        if (!ch || ch === "." || ch === " ") continue;
        const col = Object.prototype.hasOwnProperty.call(DEFAULT_SPRITE_MAP, ch)
          ? DEFAULT_SPRITE_MAP[ch]
          : parseInt(ch, 16);
        if (!Number.isNaN(col)) {
          pixels[sy * sw + sx] = col & 31;
        }
      }
    }
    return { w: sw, h: sh, _pixels: pixels, _raw: true };
  }

  function drawEngineFx() {
    if (fxDrawnThisFrame) return;
    fxDrawnThisFrame = true;

    const prevClipX0 = clipX0, prevClipY0 = clipY0, prevClipX1 = clipX1, prevClipY1 = clipY1;
    const prevPalMap = palMap;
    clipX0 = 0; clipY0 = 0; clipX1 = W; clipY1 = H;
    palMap = null;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const sz = p.life < p.maxLife * 0.35 ? 1 : p.size;
      if (sz <= 1) {
        gfx.pset(p.x, p.y, p.c);
      } else {
        gfx.rect(p.x - (sz >> 1), p.y - (sz >> 1), sz, sz, p.c);
      }
    }

    for (let i = 0; i < popups.length; i++) {
      const pop = popups[i];
      if (pop.life < pop.maxLife * 0.25 && (frameCount & 1) === 1) continue;
      if (pop.screenSpace) {
        const prevCamX = camX, prevCamY = camY;
        camX = 0; camY = 0;
        gfx.text(pop.str, pop.x, pop.y, pop.c, { align: "center", shadow: 16 });
        camX = prevCamX; camY = prevCamY;
      } else {
        gfx.text(pop.str, pop.x, pop.y, pop.c, { align: "center", shadow: 16 });
      }
    }

    if (flashFrames > 0) {
      const threshold = flashFrames >= flashMaxFrames * 0.6 ? 8 : 4;
      const col = flashCol & 31;
      for (let py = 0; py < H; py++) {
        const row = py * W;
        const by = (py & 3) * 4;
        for (let px = 0; px < W; px++) {
          if (BAYER_4X4[by + (px & 3)] < threshold) {
            fb[row + px] = col;
          }
        }
      }
    }

    clipX0 = prevClipX0; clipY0 = prevClipY0; clipX1 = prevClipX1; clipY1 = prevClipY1;
    palMap = prevPalMap;
  }

  const gfx = {
    W,
    H,
    cls(c = 0) {
      const col = checkColor(c);
      fb.fill(col);
    },
    pset(x, y, c) {
      const col = checkColor(c);
      rawPset((x | 0) - camX, (y | 0) - camY, col);
    },
    pix(x, y, c) {
      this.pset(x, y, c);
    },
    pget(x, y) {
      const ix = (x | 0) - camX;
      const iy = (y | 0) - camY;
      if (ix < 0 || ix >= W || iy < 0 || iy >= H) return 0;
      return fb[iy * W + ix];
    },
    clip(x, y, w, h) {
      if (x === undefined || w === undefined) {
        clipX0 = 0;
        clipY0 = 0;
        clipX1 = W;
        clipY1 = H;
        return;
      }
      clipX0 = Math.max(0, Math.min(W, x | 0));
      clipY0 = Math.max(0, Math.min(H, y | 0));
      clipX1 = Math.max(clipX0, Math.min(W, (x | 0) + (w | 0)));
      clipY1 = Math.max(clipY0, Math.min(H, (y | 0) + (h | 0)));
    },
    rect(x, y, w, h, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      const x0 = Math.max(clipX0, (x | 0) - camX);
      const y0 = Math.max(clipY0, (y | 0) - camY);
      const x1 = Math.min(clipX1, (x | 0) - camX + (w | 0));
      const y1 = Math.min(clipY1, (y | 0) - camY + (h | 0));
      for (let py = y0; py < y1; py++) {
        const row = py * W;
        for (let px = x0; px < x1; px++) {
          fb[row + px] = col;
        }
      }
    },
    rectfill(x, y, w, h, c) {
      this.rect(x, y, w, h, c);
    },
    rectb(x, y, w, h, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      const rx = (x | 0) - camX;
      const ry = (y | 0) - camY;
      const rw = w | 0;
      const rh = h | 0;
      if (rw <= 0 || rh <= 0) return;
      for (let i = 0; i < rw; i++) {
        rawPset(rx + i, ry, col);
        rawPset(rx + i, ry + rh - 1, col);
      }
      for (let j = 0; j < rh; j++) {
        rawPset(rx, ry + j, col);
        rawPset(rx + rw - 1, ry + j, col);
      }
    },
    rrect(x, y, w, h, r = 2, c = 7) {
      stats.drawCalls++;
      const rw = w | 0;
      const rh = h | 0;
      if (rw <= 0 || rh <= 0) return;
      const ir = Math.max(0, Math.min(r | 0, (rw / 2) | 0, (rh / 2) | 0));
      if (ir <= 0) {
        this.rect(x, y, rw, rh, c);
        return;
      }
      const col = checkColor(c);
      const rx = (x | 0) - camX;
      const ry = (y | 0) - camY;
      const r2 = ir * ir;
      for (let dy = 0; dy < rh; dy++) {
        const cy = dy < ir ? ir - dy : (dy >= rh - ir ? dy - (rh - 1 - ir) : 0);
        for (let dx = 0; dx < rw; dx++) {
          const cx = dx < ir ? ir - dx : (dx >= rw - ir ? dx - (rw - 1 - ir) : 0);
          if (cx > 0 && cy > 0 && cx * cx + cy * cy > r2) continue;
          rawPset(rx + dx, ry + dy, col);
        }
      }
    },
    rrectb(x, y, w, h, r = 2, c = 7) {
      stats.drawCalls++;
      const rw = w | 0;
      const rh = h | 0;
      if (rw <= 0 || rh <= 0) return;
      const ir = Math.max(0, Math.min(r | 0, (rw / 2) | 0, (rh / 2) | 0));
      if (ir <= 0) {
        this.rectb(x, y, rw, rh, c);
        return;
      }
      const col = checkColor(c);
      const rx = (x | 0) - camX;
      const ry = (y | 0) - camY;
      const r2 = ir * ir;
      const inside = (dx, dy) => {
        if (dx < 0 || dx >= rw || dy < 0 || dy >= rh) return false;
        const cx = dx < ir ? ir - dx : (dx >= rw - ir ? dx - (rw - 1 - ir) : 0);
        const cy = dy < ir ? ir - dy : (dy >= rh - ir ? dy - (rh - 1 - ir) : 0);
        return !(cx > 0 && cy > 0 && cx * cx + cy * cy > r2);
      };
      for (let dy = 0; dy < rh; dy++) {
        for (let dx = 0; dx < rw; dx++) {
          if (!inside(dx, dy)) continue;
          if (!inside(dx - 1, dy) || !inside(dx + 1, dy) || !inside(dx, dy - 1) || !inside(dx, dy + 1)) {
            rawPset(rx + dx, ry + dy, col);
          }
        }
      }
    },
    circ(x, y, r, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      const cx = (x | 0) - camX;
      const cy = (y | 0) - camY;
      const ir = r | 0;
      if (ir < 0) return;
      const r2 = ir * ir;
      for (let dy = -ir; dy <= ir; dy++) {
        for (let dx = -ir; dx <= ir; dx++) {
          if (dx * dx + dy * dy <= r2) {
            rawPset(cx + dx, cy + dy, col);
          }
        }
      }
    },
    circfill(x, y, r, c) {
      this.circ(x, y, r, c);
    },
    circb(x, y, r, c) {
      stats.drawCalls++;
