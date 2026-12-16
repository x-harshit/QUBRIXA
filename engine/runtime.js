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
      const col = checkColor(c);
      const cx = (x | 0) - camX;
      const cy = (y | 0) - camY;
      const ir = r | 0;
      if (ir < 0) return;
      let dx = ir;
      let dy = 0;
      let err = 1 - dx;
      while (dx >= dy) {
        rawPset(cx + dx, cy + dy, col);
        rawPset(cx + dy, cy + dx, col);
        rawPset(cx - dy, cy + dx, col);
        rawPset(cx - dx, cy + dy, col);
        rawPset(cx - dx, cy - dy, col);
        rawPset(cx - dy, cy - dx, col);
        rawPset(cx + dy, cy - dx, col);
        rawPset(cx + dx, cy - dy, col);
        dy++;
        if (err < 0) {
          err += 2 * dy + 1;
        } else {
          dx--;
          err += 2 * (dy - dx + 1);
        }
      }
    },
    oval(x, y, rx, ry, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      const cx = (x | 0) - camX;
      const cy = (y | 0) - camY;
      const irx = rx | 0;
      const iry = ry | 0;
      if (irx < 0 || iry < 0) return;
      if (irx === 0 || iry === 0) {
        rawPset(cx, cy, col);
        return;
      }
      const rx2 = irx * irx;
      const ry2 = iry * iry;
      const limit = rx2 * ry2;
      for (let dy = -iry; dy <= iry; dy++) {
        const dyTerm = dy * dy * rx2;
        for (let dx = -irx; dx <= irx; dx++) {
          if (dx * dx * ry2 + dyTerm <= limit) {
            rawPset(cx + dx, cy + dy, col);
          }
        }
      }
    },
    ovalb(x, y, rx, ry, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      const cx = (x | 0) - camX;
      const cy = (y | 0) - camY;
      const irx = rx | 0;
      const iry = ry | 0;
      if (irx < 0 || iry < 0) return;
      if (irx === 0 || iry === 0) {
        rawPset(cx, cy, col);
        return;
      }
      const rx2 = irx * irx;
      const ry2 = iry * iry;
      const limit = rx2 * ry2;
      const inside = (dx, dy) => dx * dx * ry2 + dy * dy * rx2 <= limit;
      for (let dy = -iry; dy <= iry; dy++) {
        for (let dx = -irx; dx <= irx; dx++) {
          if (!inside(dx, dy)) continue;
          if (!inside(dx - 1, dy) || !inside(dx + 1, dy) || !inside(dx, dy - 1) || !inside(dx, dy + 1)) {
            rawPset(cx + dx, cy + dy, col);
          }
        }
      }
    },
    tri(x0, y0, x1, y1, x2, y2, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      let ax = (x0 | 0) - camX;
      let ay = (y0 | 0) - camY;
      let bx = (x1 | 0) - camX;
      let by = (y1 | 0) - camY;
      let cx = (x2 | 0) - camX;
      let cy = (y2 | 0) - camY;

      let area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (area === 0) {
        this.line(x0, y0, x1, y1, c);
        this.line(x1, y1, x2, y2, c);
        return;
      }
      if (area < 0) {
        const tx = bx, ty = by;
        bx = cx; by = cy;
        cx = tx; cy = ty;
        area = -area;
      }

      const minX = Math.max(clipX0, Math.min(ax, bx, cx));
      const maxX = Math.min(clipX1 - 1, Math.max(ax, bx, cx));
      const minY = Math.max(clipY0, Math.min(ay, by, cy));
      const maxY = Math.min(clipY1 - 1, Math.max(ay, by, cy));

      for (let py = minY; py <= maxY; py++) {
        const row = py * W;
        for (let px = minX; px <= maxX; px++) {
          const w0 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
          const w1 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
          const w2 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
          if (w0 >= 0 && w1 >= 0 && w2 >= 0) {
            fb[row + px] = col;
          }
        }
      }
    },
    trifill(x0, y0, x1, y1, x2, y2, c) {
      this.tri(x0, y0, x1, y1, x2, y2, c);
    },
    trib(x0, y0, x1, y1, x2, y2, c) {
      this.line(x0, y0, x1, y1, c);
      this.line(x1, y1, x2, y2, c);
      this.line(x2, y2, x0, y0, c);
    },
    line(x0, y0, x1, y1, c) {
      stats.drawCalls++;
      const col = checkColor(c);
      let ix0 = (x0 | 0) - camX;
      let iy0 = (y0 | 0) - camY;
      const ix1 = (x1 | 0) - camX;
      const iy1 = (y1 | 0) - camY;
      const dx = Math.abs(ix1 - ix0);
      const sx = ix0 < ix1 ? 1 : -1;
      const dy = -Math.abs(iy1 - iy0);
      const sy = iy0 < iy1 ? 1 : -1;
      let err = dx + dy;
      for (let steps = 0; steps < 1024; steps++) {
        rawPset(ix0, iy0, col);
        if (ix0 === ix1 && iy0 === iy1) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; ix0 += sx; }
        if (e2 <= dx) { err += dx; iy0 += sy; }
      }
    },
    spr(s, x, y, opts) {
      if (!s) return;
      const spriteObj = s._pixels ? s : (typeof s === "string" || Array.isArray(s) ? parseRawSpriteGrid(s) : null);
      if (!spriteObj || !spriteObj._pixels) return;
      stats.sprCalls++;
      stats.drawCalls++;

      const isBoolOpts = typeof opts === "boolean";
      const flipX = isBoolOpts ? opts : Boolean(opts && opts.flipX);
      const flipY = !isBoolOpts && Boolean(opts && opts.flipY);
      const rawScale = (!isBoolOpts && opts && opts.scale) ? (opts.scale | 0) : 1;
      const scale = (rawScale >= 1 && rawScale <= 4) ? rawScale : 1;
      const hasFlash = !isBoolOpts && opts && opts.flash !== undefined && opts.flash !== false && opts.flash !== null;
      const flashColor = hasFlash ? checkColor(opts.flash === true ? 7 : opts.flash) : -1;
      const hasOutline = !isBoolOpts && opts && opts.outline !== undefined && opts.outline !== false && opts.outline !== null;
      const outlineColor = hasOutline ? checkColor(opts.outline === true ? 16 : opts.outline) : -1;

      const ox = (x | 0) - camX;
      const oy = (y | 0) - camY;
      const sw = spriteObj.w;
      const sh = spriteObj.h;
      const data = spriteObj._pixels;
      const isRaw = Boolean(spriteObj._raw);

      if (outlineColor >= 0) {
        for (let sy = 0; sy < sh; sy++) {
          const srcY = flipY ? (sh - 1 - sy) : sy;
          for (let sx = 0; sx < sw; sx++) {
            const srcX = flipX ? (sw - 1 - sx) : sx;
            const rawCol = data[srcY * sw + srcX];
            if (isRaw ? rawCol < 0 : rawCol === 0) continue;
            const px0 = ox + sx * scale;
            const py0 = oy + sy * scale;
            for (let d = 0; d < scale; d++) {
              rawPset(px0 + d, py0 - 1, outlineColor);
              rawPset(px0 + d, py0 + scale, outlineColor);
              rawPset(px0 - 1, py0 + d, outlineColor);
              rawPset(px0 + scale, py0 + d, outlineColor);
            }
          }
        }
      }

      for (let sy = 0; sy < sh; sy++) {
        const srcY = flipY ? (sh - 1 - sy) : sy;
        for (let sx = 0; sx < sw; sx++) {
          const srcX = flipX ? (sw - 1 - sx) : sx;
          const rawCol = data[srcY * sw + srcX];
          if (isRaw ? rawCol < 0 : rawCol === 0) continue;
          const col = flashColor >= 0 ? flashColor : (palMap ? palMap[rawCol & 31] : (rawCol & 31));
          if (scale === 1) {
            rawPset(ox + sx, oy + sy, col);
          } else {
            for (let dy = 0; dy < scale; dy++) {
              for (let dx = 0; dx < scale; dx++) {
                rawPset(ox + sx * scale + dx, oy + sy * scale + dy, col);
              }
            }
          }
        }
      }
    },
    text(str, x, y, c = 7, opts) {
      const col = checkColor(c);
      const s = String(str ?? "");
      if (s.length > 40) {
        violations.textTooLong = true;
      }
      const clipped = s.slice(0, 80).toUpperCase();
      const rawScale = (opts && opts.scale) ? (opts.scale | 0) : 1;
      const scale = (rawScale >= 1 && rawScale <= 3) ? rawScale : 1;
      const align = (opts && opts.align) || "left";
      const charAdvance = 4 * scale;
      const totalW = clipped.length > 0 ? clipped.length * charAdvance - scale : 0;
      let ox = (x | 0) - camX;
      const oy = (y | 0) - camY;
      if (align === "center") ox -= (totalW / 2) | 0;
      else if (align === "right") ox -= totalW;

      const drawSpan = (offX, offY, drawCol) => {
        for (let n = 0; n < clipped.length; n++) {
          const ch = clipped[n];
          const glyph = FONT_3X5[ch] || FONT_3X5[ch.toLowerCase()] || FONT_3X5[" "];
          const cx = ox + n * charAdvance + offX;
          const cy = oy + offY;
          for (let i = 0; i < 15; i++) {
            if (glyph[i] === "1") {
              const gx = i % 3;
              const gy = (i / 3) | 0;
              if (scale === 1) {
                rawPset(cx + gx, cy + gy, drawCol);
              } else {
                for (let dy = 0; dy < scale; dy++) {
                  for (let dx = 0; dx < scale; dx++) {
                    rawPset(cx + gx * scale + dx, cy + gy * scale + dy, drawCol);
                  }
                }
              }
            }
          }
        }
      };

      if (opts && opts.outline !== undefined && opts.outline !== false && opts.outline !== null) {
        const outCol = checkColor(opts.outline === true ? 16 : opts.outline);
        drawSpan(-1, 0, outCol);
        drawSpan(1, 0, outCol);
        drawSpan(0, -1, outCol);
        drawSpan(0, 1, outCol);
      }
      if (opts && opts.shadow !== undefined && opts.shadow !== false && opts.shadow !== null) {
        const shCol = checkColor(opts.shadow === true ? 16 : opts.shadow);
        drawSpan(1, 1, shCol);
      }
      drawSpan(0, 0, col);
    },
    print(str, x, y, c = 7, opts) {
      this.text(str, x, y, c, opts);
    },
    dither(x, y, w, h, c1, yCol2, level) {
      const col1 = checkColor(c1);
      const col2 = checkColor(yCol2);
      const lvl = Math.max(0, Math.min(4, level | 0));
      const threshold = lvl * 4; // 0 -> 0, 1 -> 4, 2 -> 8, 3 -> 12, 4 -> 16
      const x0 = Math.max(clipX0, (x | 0) - camX);
      const y0 = Math.max(clipY0, (y | 0) - camY);
      const x1 = Math.min(clipX1, (x | 0) - camX + (w | 0));
      const y1 = Math.min(clipY1, (y | 0) - camY + (h | 0));
      for (let py = y0; py < y1; py++) {
        const row = py * W;
        const by = (py & 3) * 4;
        for (let px = x0; px < x1; px++) {
          const bval = BAYER_4X4[by + (px & 3)];
          fb[row + px] = bval < threshold ? col2 : col1;
        }
      }
    },
    starfield(scrollX = 0, scrollY = 0, count = 28, c1 = 6, c2 = 7) {
      const col1 = checkColor(c1);
      const col2 = checkColor(c2);
      const n = Math.max(0, Math.min(160, count | 0));
      const sx = Number(scrollX) || 0;
      const sy = Number(scrollY) || 0;
      for (let i = 0; i < n; i++) {
        const h1 = Math.imul(i + 1, 2654435761) >>> 0;
        const h2 = Math.imul(i + 1, 2246822519) >>> 0;
        const layer = (i % 3) + 1;
        const speed = layer * 0.45;
        const px = (((h1 % W) - ((sx * speed) | 0)) % W + W) % W;
        const py = ((((h2 >>> 8) % (H - 22)) - ((sy * speed) | 0)) % (H - 22) + (H - 22)) % (H - 22) + 20;
        rawPset(px, py, layer === 1 ? col1 : col2);
      }
    },
    bar(x, y, w, h, pct, fgCol = 11, bgCol = 16, borderCol) {
      const rw = Math.max(1, w | 0);
      const rh = Math.max(1, h | 0);
      const p = Math.max(0, Math.min(1, Number(pct) || 0));
      this.rect(x, y, rw, rh, bgCol);
      if (borderCol !== undefined && borderCol !== null && borderCol !== false) {
        this.rectb(x, y, rw, rh, borderCol === true ? 7 : borderCol);
        const innerW = Math.max(0, rw - 2);
        const fillW = Math.round(innerW * p);
        if (fillW > 0 && rh > 2) {
          this.rect(x + 1, y + 1, fillW, rh - 2, fgCol);
        }
      } else {
        const fillW = Math.round(rw * p);
        if (fillW > 0) {
          this.rect(x, y, fillW, rh, fgCol);
        }
      }
    },
    camera(x = 0, y = 0) {
      camX = x | 0;
      camY = y | 0;
    },
    cam(x = 0, y = 0) {
      this.camera(x, y);
    },
    pal(c0, c1) {
      if (c0 === undefined) {
        palMap = null;
        return;
      }
      if (!palMap) {
        palMap = new Uint8Array(32);
        for (let i = 0; i < 32; i++) palMap[i] = i;
      }
      palMap[c0 & 31] = c1 & 31;
    },
    resetPal() {
      palMap = null;
    },
    vibePalette() {
      const ep = card?.engine_palette || { bg: 2, fg: 25, accent1: 9, accent2: 10, ui: 7 };
      return {
        bg: ep.bg,
        fg: ep.fg,
        primary: ep.accent1,
        secondary: ep.accent2,
        accent: ep.accent1,
        accent1: ep.accent1,
        accent2: ep.accent2,
        ui: ep.ui,
        hazard: 8,
      };
    },
    fx() {
      drawEngineFx();
    },
  };

  const engine = {
    W,
    H,
    get time() {
      return frameCount / 60;
    },
    get frame() {
      return frameCount;
    },
    rng() {
      return rngFn();
    },
    rngInt(min, maxIncl) {
      const lo = Math.ceil(min);
      const hi = Math.floor(maxIncl);
      if (hi <= lo) return lo;
      return lo + Math.floor(rngFn() * (hi - lo + 1));
    },
    rngFloat(min = 0, max = 1) {
      return min + rngFn() * (max - min);
    },
    rngChoice(arr) {
      if (!Array.isArray(arr) || arr.length === 0) return undefined;
      return arr[this.rngInt(0, arr.length - 1)];
    },
    pick(arr) {
      return this.rngChoice(arr);
    },
    chance(p = 0.5) {
      return rngFn() < p;
    },
    clamp(v, lo = 0, hi = 1) {
      return Math.max(lo, Math.min(hi, v));
    },
    lerp(a, b, t) {
      return a + (b - a) * t;
    },
    dist(x1, y1, x2, y2) {
      return Math.hypot(x2 - x1, y2 - y1);
    },
    angle(x1, y1, x2, y2) {
      return Math.atan2(y2 - y1, x2 - x1);
    },
    aabb(ax, ay, aw, ah, bx, by, bw, bh) {
      if (typeof ax === "object" && ax !== null && typeof ay === "object" && ay !== null) {
        const a = ax;
        const b = ay;
        return (
          a.x < b.x + (b.w ?? 8) &&
          a.x + (a.w ?? 8) > b.x &&
          a.y < b.y + (b.h ?? 8) &&
          a.y + (a.h ?? 8) > b.y
        );
      }
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    },
    circleHit(ax, ay, ar, bx, by, br) {
      if (typeof ax === "object" && ax !== null && typeof ay === "object" && ay !== null) {
        const a = ax;
        const b = ay;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const r = (a.r ?? 4) + (b.r ?? 4);
        return dx * dx + dy * dy <= r * r;
      }
      const dx = ax - bx;
      const dy = ay - by;
      const r = ar + br;
      return dx * dx + dy * dy <= r * r;
    },
    btn(k) {
      const key = BTN_KEY_MAP[typeof k === "string" ? k.toLowerCase() : k];
      return key ? Boolean(curInput[key]) : false;
    },
    btnp(k) {
      const key = BTN_KEY_MAP[typeof k === "string" ? k.toLowerCase() : k];
      return key ? Boolean(curPressed[key]) : false;
    },
    score(add) {
      const delta = Number(add) || 0;
      if (delta !== 0) {
        scoreVal = Math.max(0, Math.floor(scoreVal + delta));
        if (scoreVal > bestScore) {
          bestScore = scoreVal;
          saveStore.best = bestScore;
          onSave({ key: "best", value: bestScore });
        }
        onScore({ score: scoreVal, lives: livesVal });
        if (delta >= 25) {
          hudPulseFrames = 10;
          this.popup(`+${Math.floor(delta)}`, 36, 22, card?.engine_palette?.accent2 ?? 10, 0.55, true);
          onFx({ kind: "score", intensity: 0.6 });
        }
      }
    },
    get scoreValue() {
      return scoreVal;
    },
    collect(amount = 1) {
      if (mode !== "playing" || paused) return 0;
      const n = Math.max(0, Math.min(5, Math.floor(Number(amount) || 0)));
      if (n <= 0) return 0;
      collectedRun += n;
      hudPulseFrames = 10;
      onCollect({ amount: n, totalRun: collectedRun, frame: frameCount });
      onFx({ kind: "collect", intensity: 0.7 });
      return collectedRun;
    },
    get collectedValue() {
      return collectedRun;
    },
    lives(n) {
      if (n === undefined) return livesVal;
      const next = Math.max(0, n | 0);
      const lost = next < livesVal;
      if (next !== livesVal) {
        livesVal = next;
        onScore({ score: scoreVal, lives: livesVal });
        if (lost) {
          onFx({ kind: "hit", intensity: 0.8 });
        }
      }
      return livesVal;
    },
    loseLife(n = 1) {
      const dec = Math.max(1, n | 0);
      const prev = livesVal;
      this.lives(livesVal - dec);
      if (prev === 0) {
        onFx({ kind: "hit", intensity: 0.8 });
      }
      return livesVal;
    },
    get livesValue() {
      return livesVal;
    },
    gameOver(reason = "") {
      if (mode === "gameover") return;
      mode = "gameover";
      gameOverReason = String(reason || "").slice(0, 32);
      if (scoreVal > bestScore) {
        bestScore = scoreVal;
        saveStore.best = bestScore;
        onSave({ key: "best", value: bestScore });
      }
      onFx({ kind: "gameover", intensity: 1 });
      onGameOver({ score: scoreVal, best: bestScore, reason: gameOverReason });
    },
    sfx(name, noteOrOpts = 0) {
      const note =
        typeof noteOrOpts === "number"
          ? noteOrOpts
          : noteOrOpts && typeof noteOrOpts.note === "number"
            ? noteOrOpts.note
            : 0;
      onSfx({ name: String(name), note });
    },
    shake(frames = 4, px) {
      const f = Math.max(0, frames | 0);
      shakeFrames = f;
