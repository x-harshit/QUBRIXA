import * as THREE from "three";

export interface CRTShaderOptions {
  curve?: number;
  cornerMask?: number;
  scanCount?: number;
  scanIntensity?: number;
  width?: number;
  height?: number;
}

/**
 * Create a NearestFilter RGBA DataTexture for streaming cartridge frames (320x200 or 128x128).
 */
export function createCrtDataTexture(width = 320, height = 200): THREE.DataTexture {
  const data = new Uint8Array(width * height * 4);
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Copy an RGBA byte array (either 320x200x4 or 128x128x4) into a CRT DataTexture.
 * If the incoming frame dimensions differ from the current DataTexture, a new DataTexture is allocated.
 */
export function updateCrtDataTexture(
  tex: THREE.DataTexture,
  rgba: Uint8Array | Uint8ClampedArray
): THREE.DataTexture {
  let targetW = tex.image.width;
  let targetH = tex.image.height;

  if (rgba.byteLength === 320 * 200 * 4) {
    targetW = 320;
    targetH = 200;
  } else if (rgba.byteLength === 128 * 128 * 4) {
    targetW = 128;
    targetH = 128;
  } else if (rgba.byteLength === 160 * 100 * 4) {
    targetW = 160;
    targetH = 100;
  }

  let outTex = tex;
  if (outTex.image.width !== targetW || outTex.image.height !== targetH) {
    outTex.dispose();
    outTex = createCrtDataTexture(targetW, targetH);
  }

  const dst = outTex.image.data as Uint8Array;
  const src =
    rgba instanceof Uint8Array
      ? rgba
      : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength);
  dst.set(src.subarray(0, dst.length));
  outTex.needsUpdate = true;
  return outTex;
}

/**
 * Compute the average RGB color of an RGBA buffer or ImageData (sampled at a stride for speed)
 * so the point light in front of the screen dynamically tints the room.
 */
export function computeFrameAverageColor(
  rgba: Uint8Array | Uint8ClampedArray,
  target = new THREE.Color()
): THREE.Color {
  const len = rgba.length;
  if (len < 4) return target.setRGB(1, 0.64, 0);
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;
  const step = Math.max(4, Math.floor(len / (4 * 256)) * 4);
  for (let i = 0; i < len; i += step) {
    r += rgba[i];
    g += rgba[i + 1];
    b += rgba[i + 2];
    count++;
  }
  if (count === 0) return target;
  // Boost saturation/brightness slightly so dark game backgrounds still emit a warm glow
  const nr = Math.min(1, (r / (count * 255)) * 1.4 + 0.08);
  const ng = Math.min(1, (g / (count * 255)) * 1.4 + 0.05);
  const nb = Math.min(1, (b / (count * 255)) * 1.4 + 0.06);
  return target.setRGB(nr, ng, nb);
}

/**
 * Custom CRT ShaderMaterial:
 * - Barrel distortion (divisors 10.0 / 9.0)
 * - Scanlines at 100 rows (1 dark line at 0.72 every 2 rows of 320x200)
 * - 3% soft edge falloff + anti-aliased bezel mask eliminating edge streaks
 * - +14% center glow (`1. + .14 * exp(-dot(d, d) * 7.)`) and 1.08 brightness
 * - Power-down collapse (`uPower` 1 -> 0 collapses vertically to a horizontal line then a center dot)
 */
export function makeCRTMaterial(
  initialTex?: THREE.Texture | null,
  opts: CRTShaderOptions = {}
): THREE.ShaderMaterial {
  const tex = initialTex ?? createCrtDataTexture(opts.width ?? 320, opts.height ?? 200);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;

  const uTexObj = { value: tex };
