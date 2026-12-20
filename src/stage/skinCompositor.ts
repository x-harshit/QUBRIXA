import * as THREE from "three";
import type { GameDesignCard } from "../card/schema";
import { VIBES, PALETTE_32, type VibeName } from "../card/vibes";
import type { GenreName } from "../card/presets";
import { truncateStr, stripTrailingStopwords } from "../card/designCard";

export type VibeId = VibeName;
export type GenreId = GenreName;

// 4x4 Bayer matrix (0..15) for ordered dithering
const BAYER_4X4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

const PALETTE_RGB: Array<[number, number, number]> = PALETTE_32.map(hexToRgb);

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  if (typeof document === "undefined") {
    return { width: w, height: h } as unknown as HTMLCanvasElement;
  }
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Draws a vertical dithered gradient through a list of hex colors.
 */
export function ditherVerticalGradient(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  hexStops: string[]
): void {
  const id = ctx.createImageData(w, h);
  const d = id.data;
  const rgb = hexStops.map(hexToRgb);
  const maxIdx = Math.max(0, rgb.length - 1);
  for (let j = 0; j < h; j++) {
    const f = (j / Math.max(1, h - 1)) * maxIdx;
    const i0 = Math.min(maxIdx, Math.floor(f));
    const fr = f - i0;
    for (let i = 0; i < w; i++) {
      const th = (BAYER_4X4[((y0 + j) & 3) * 4 + ((x0 + i) & 3)] + 0.5) / 16;
      const c = rgb[Math.min(maxIdx, fr > th ? i0 + 1 : i0)];
      const k = (j * w + i) * 4;
      d[k] = c[0];
      d[k + 1] = c[1];
      d[k + 2] = c[2];
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(id, x0, y0);
}

/**
 * Draws a dithered sun disc with optional horizontal scan stripes.
 */
export function ditherDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  colTop: string,
  colBot: string,
  stripes = 0
): void {
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const f = (y + r) / (2 * r);
      const th = (BAYER_4X4[((cy + y) & 3) * 4 + ((cx + x) & 3)] + 0.5) / 16;
      if (stripes && y > 0 && (y + 1) % stripes < Math.max(1, Math.floor((y / r) * 3))) continue;
      ctx.fillStyle = f > th ? colBot : colTop;
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

/**
 * Snap every pixel in a canvas to the nearest of the 32 PICO-8 + secret palette colours
 * using redmean distance and 4x4 Bayer ordered dither (amplitude = 0.06 per 03-design-card-and-art.md).
 */
export function snapCanvasToPalette32(canvas: HTMLCanvasElement, ditherAmp = 0.06): void {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const amp255 = ditherAmp * 255;

  for (let y = 0; y < h; y++) {
    const rowBayer = (y & 3) * 4;
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const bayer = (BAYER_4X4[rowBayer + (x & 3)] / 16 - 0.5) * amp255;
      const sr = Math.max(0, Math.min(255, d[idx] + bayer));
      const sg = Math.max(0, Math.min(255, d[idx + 1] + bayer));
      const sb = Math.max(0, Math.min(255, d[idx + 2] + bayer));

      let bestDist = 1e18;
      let bestColor = PALETTE_RGB[0];
      for (let i = 0; i < PALETTE_RGB.length; i++) {
        const p = PALETTE_RGB[i];
        const er = sr - p[0];
        const eg = sg - p[1];
        const eb = sb - p[2];
        const rm = (sr + p[0]) * 0.5 / 255;
        const dist = (2 + rm) * er * er + 4 * eg * eg + (3 - rm) * eb * eb;
        if (dist < bestDist) {
          bestDist = dist;
          bestColor = p;
        }
      }
      d[idx] = bestColor[0];
      d[idx + 1] = bestColor[1];
      d[idx + 2] = bestColor[2];
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Crisp, alpha-thresholded text helper for "Press Start 2P".
 */
export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  opts: {
    size?: number;
    font?: string;
    align?: "left" | "center" | "right";
    color?: string;
    grad?: [string, string];
    outline?: string;
    shadow?: string;
    shadowD?: number;
  } = {}
): number {
  if (typeof document === "undefined") return str.length * 8;
  const size = opts.size || 8;
  const font = opts.font || "Press Start 2P";
  const cw = Math.max(640, Math.ceil(str.length * size * 1.25) + 32);
  const ch = Math.max(96, size * 2 + 16);
  const scratch = makeCanvas(cw, ch);
  const tx = scratch.getContext("2d", { willReadFrequently: true })!;
  tx.clearRect(0, 0, cw, ch);
  tx.font = `${size}px "${font}", monospace`;
  tx.textBaseline = "top";
  tx.fillStyle = "#ffffff";
  const w = Math.max(4, Math.min(cw - 4, Math.ceil(tx.measureText(str).width) + 4));
  const h = Math.min(ch - 4, size + 6);
  tx.fillText(str, 1, 1);

  const id = tx.getImageData(0, 0, w, h);
  for (let i = 3; i < id.data.length; i += 4) {
    id.data[i] = id.data[i] > 100 ? 255 : 0;
  }
  const mask = makeCanvas(w, h);
  mask.getContext("2d")!.putImageData(id, 0, 0);

  const tint = (col: string) => {
    const t = makeCanvas(w, h);
    const tctx = t.getContext("2d")!;
    tctx.drawImage(mask, 0, 0);
    tctx.globalCompositeOperation = "source-in";
    tctx.fillStyle = col;
    tctx.fillRect(0, 0, w, h);
    return t;
  };

  const x0 =
    Math.round(opts.align === "center" ? x - w / 2 : opts.align === "right" ? x - w : x) - 1;
  const y0 = Math.round(y) - 1;

  if (opts.shadow) {
    const sh = tint(opts.shadow);
    const sd = opts.shadowD || 1;
    for (let k = 1; k <= sd; k++) {
      ctx.drawImage(sh, x0 + k, y0 + k);
    }
  }
  if (opts.outline) {
    const out = tint(opts.outline);
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
      [1, -1],
    ]) {
      ctx.drawImage(out, x0 + dx, y0 + dy);
    }
  }
  if (opts.grad) {
    const t = tint(opts.grad[1]);
    const tctx = t.getContext("2d")!;
    tctx.globalCompositeOperation = "source-atop";
    tctx.fillStyle = opts.grad[0];
    tctx.fillRect(0, 0, w, 1 + Math.floor(size / 2));
    ctx.drawImage(t, x0, y0);
  } else {
    ctx.drawImage(tint(opts.color || "#FFF1E8"), x0, y0);
  }
  return w - 2;
}

// 16x12 hero sprites for each game genre
const GENRE_SPRITE_ROWS: Record<GenreName, { rows: string[]; map: Record<string, string> }> = {
  runner: {
    rows: [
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
      "....orro..orro..",
      "....ooo...ooo...",
    ],
    map: { o: "#291814", r: "#FF6C24", w: "#FFF1E8", k: "#000000", s: "#29ADFF" },
  },
  shooter: {
    rows: [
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
    map: { o: "#111D35", c: "#29ADFF", w: "#C2C3C7", r: "#FF004D", y: "#FFA300" },
  },
  maze: {
    rows: [
      ".oo.....oo.",
      "owwo.k.owwo",
      "owwwokowwwo",
      "owpwokowpwo",
      ".owwokowwo.",
      "..oo.o.oo..",
    ],
    map: { o: "#111D35", w: "#FFF1E8", p: "#FF77A8", k: "#83769C" },
  },
  breakout: {
    rows: [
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
    map: { o: "#422136", p: "#FF77A8", w: "#FFF1E8", b: "#AB5236", t: "#FFCCAA", r: "#FF004D" },
  },
  platformer: {
    rows: [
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
    map: { o: "#1D2B53", g: "#A8E72E", h: "#F3EF7D", k: "#111D35", m: "#008751" },
  },
  dodger: {
    rows: [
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
    ],
    map: {
      o: "#422136",
      r: "#FFA300",
      R: "#FF6C24",
      y: "#FFEC27",
      Y: "#F3EF7D",
      k: "#291814",
      w: "#FFF1E8",
      p: "#FF77A8",
    },
  },
};

export function makeGenreSpriteCanvas(genre: GenreName = "runner"): HTMLCanvasElement {
  const def = GENRE_SPRITE_ROWS[genre] || GENRE_SPRITE_ROWS.runner;
  const h = def.rows.length;
  const w = Math.max(...def.rows.map((r) => r.length));
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d")!;
  def.rows.forEach((row, j) => {
    [...row].forEach((ch, i) => {
      const col = def.map[ch];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(i, j, 1, 1);
      }
    });
  });
  return c;
}

let cachedBaseImage: HTMLImageElement | HTMLCanvasElement | null = null;

/**
 * Create a procedural 1024x1024 baked ambient-occlusion + woodgrain texture if /assets/ArcadeMachine.png
 * hasn't loaded yet or fails to load.
 */
export function createFallbackBaseCabinetCanvas(): HTMLCanvasElement {
  const c = makeCanvas(1024, 1024);
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ece6eb";
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle woodgrain lines
  ctx.fillStyle = "rgba(66, 33, 54, 0.06)";
  for (let y = 0; y < 1024; y += 4) {
    ctx.fillRect(0, y, 1024, 2);
  }

  // Soft ambient occlusion borders around UV islands
  const drawAoRect = (x: number, y: number, w: number, h: number) => {
    ctx.strokeStyle = "rgba(41, 24, 20, 0.22)";
    ctx.lineWidth = 8;
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
  };
  drawAoRect(120, 20, 784, 140); // marquee band
  drawAoRect(0, 180, 420, 800); // left side panel
  drawAoRect(604, 180, 420, 800); // right side panel

  return c;
}

/**
 * Load /assets/ArcadeMachine.png (with caching and procedural fallback).
 */
export async function loadBaseCabinetImage(
  url = "https://www.gstatic.com/aistudio/starter-apps/pixel-arcade/ArcadeMachine.png"
): Promise<HTMLImageElement | HTMLCanvasElement> {
  if (cachedBaseImage) return cachedBaseImage;
  try {
    const img = await loadImageSource(url);
    if (img) {
      cachedBaseImage = img;
      return img;
    }
  } catch {
    // fall back without caching so subsequent calls can retry
  }
  return createFallbackBaseCabinetCanvas();
}

export function loadImageSource(
  src?: string | HTMLImageElement | HTMLCanvasElement | null
): Promise<HTMLImageElement | HTMLCanvasElement | null> {
  if (!src) return Promise.resolve(null);
  if (src instanceof HTMLImageElement || src instanceof HTMLCanvasElement) {
    return Promise.resolve(src);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    if (
      src.startsWith("data:") ||
      src.startsWith("http") ||
      src.startsWith("/") ||
      src.startsWith("./") ||
      src.startsWith("assets/") ||
      /\.(png|jpg|jpeg|webp|svg)(\?.*)?$/i.test(src)
    ) {
      img.src = src;
    } else {
      img.src = `data:image/png;base64,${src}`;
    }
  });
}

function drawCenterCropped(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  const sw = img.width || (img as HTMLImageElement).naturalWidth || dw;
  const sh = img.height || (img as HTMLImageElement).naturalHeight || dh;
  const targetAspect = dw / dh;
  const srcAspect = sw / sh;

