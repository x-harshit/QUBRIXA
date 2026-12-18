import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import GUI from "lil-gui";
import type { GameDesignCard } from "../card/schema";
import { buildPresetCard } from "../card/designCard";
import { PALETTE_32 } from "../card/vibes";
import {
  makeCRTMaterial,
  createCrtDataTexture,
  updateCrtDataTexture,
  computeFrameAverageColor,
} from "./crtShader";
import {
  C,
  composeCabinetSkin,
  composeProceduralSkin,
  composeUvTestCard,
  loadBaseCabinetImage,
  loadImageSource,
  ditherVerticalGradient,
  ditherDisc,
  blankSide,
  pendingMarquee,
  wipeMarqueeStep,
  wipeSideStep,
  dissolve,
  type VibeId,
  type GenreId,
  type ComposedRegions,
} from "./skinCompositor";
import {
  AttractScreen,
  MOCK_GAMES,
  getMockSkinCanvases,
  drawBuildCRT,
  type BuildStageName,
  type MockGameKey,
} from "./attract";

export type StepCameraMode =
  | 1
  | 2
  | 3
  | 4
  | "create"
  | "build"
  | "play"
  | "attract"
  | "switch"
  | "uv-left";

export interface PreviewState {
  step?: 1 | 2 | 3 | 4 | "create" | "build" | "play" | "switch";
  qStep?: "name" | "genre" | "hero" | "vibe" | "ready";
  name?: string;
  arcadeName?: string;
  genre?: GenreId | null;
  hero?: string;
  vibe?: VibeId | null;
  vibeSelected?: boolean;
  mockGameKey?: MockGameKey;
  buildMode?: boolean;
  buildStage?: BuildStageName;
  buildProgress?: number;
  buildPct?: number;
  buildTitle?: string;
  heroOffsetX?: number;
  heroJumpY?: number;
}

export interface ApplyCardSkinArt {
  bannerUrl?: string;
  sideUrl?: string;
  attractUrl?: string;
  banner?: HTMLImageElement | HTMLCanvasElement | null;
  side?: HTMLImageElement | HTMLCanvasElement | null;
  attract?: HTMLImageElement | HTMLCanvasElement | null;
}

export interface SwitchSkinInput {
  marquee: HTMLCanvasElement;
  side: HTMLCanvasElement;
  trim: string;
  body?: string;
  btn?: string;
  buttons?: string[];
}

export interface BenchResult {
  mode: string;
  frames: number;
  durationMs: number;
  p50Ms: number;
  p95Ms: number;
  maxMsAfterWarmup: number;
  maxDrawCalls: number;
  maxTriangles: number;
  avgDrawCalls: number;
  avgTriangles: number;
  renderer: string;
  isSoftwareRenderer: boolean;
  passed: boolean;
}

function mk(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function hexRgb(h: string): [number, number, number] {
  const clean = h.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

const lin = (h: string): THREE.Color => new THREE.Color(h);
const lam = (
  col: string,
  o: THREE.MeshLambertMaterialParameters = {}
): THREE.MeshLambertMaterial => new THREE.MeshLambertMaterial({ color: col, ...o });

function canTex(c: HTMLCanvasElement, rx = 1, ry = 1): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (rx !== 1 || ry !== 1) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  t.needsUpdate = true;
  return t;
}

function planks(): HTMLCanvasElement {
  const c = mk(64, 64);
  const x = c.getContext("2d")!;
  const cols = [C.rust, C.rust, C.mauve, C.rust];
  for (let r = 0; r < 8; r++) {
    x.fillStyle = cols[r % 4];
    x.fillRect(0, r * 8, 64, 8);
    x.fillStyle = C.mauve;
    x.fillRect(0, r * 8 + 7, 64, 1);
    x.fillRect(((r * 23) % 56) + 4, r * 8, 1, 7);
    x.fillStyle = r % 2 ? C.brown : C.tan;
    x.fillRect((r * 17) % 60, r * 8 + 3, 5, 1);
  }
  return c;
}

function rugTex(): HTMLCanvasElement {
  const c = mk(48, 32);
  const x = c.getContext("2d")!;
  x.fillStyle = C.plum;
  x.fillRect(0, 0, 48, 32);
  x.fillStyle = C.dplum;
  x.fillRect(2, 2, 44, 28);
  x.fillStyle = C.salmon;
  x.fillRect(4, 4, 40, 24);
  x.fillStyle = C.crimson;
  x.fillRect(5, 5, 38, 22);
  for (let i = 0; i < 6; i++) {
    x.fillStyle = [C.orange, C.lpeach, C.pink][i % 3];
    x.fillRect(7 + i * 6, 8, 3, 16);
  }
  x.fillStyle = C.peach;
  for (let i = 0; i < 48; i += 2) {
    x.fillRect(i, 0, 1, 1);
    x.fillRect(i, 31, 1, 1);
  }
  return c;
}

function wallTex(): HTMLCanvasElement {
  const c = mk(32, 32);
  const x = c.getContext("2d")!;
  x.fillStyle = C.mauve;
  x.fillRect(0, 0, 32, 32);
  x.fillStyle = C.dplum;
  x.fillRect(0, 0, 14, 32);
  x.fillStyle = C.tan;
  x.fillRect(22, 10, 1, 1);
  x.fillRect(6, 26, 1, 1);
  return c;
}

function windowTex(sunDropOffset = 0): HTMLCanvasElement {
  const c = mk(64, 52);
  const x = c.getContext("2d")!;
  ditherVerticalGradient(x, 0, 0, 64, 52, [
    C.navy,
    C.dmauve,
    C.plum,
    C.crimson,
    C.salmon,
    C.dorange,
    C.orange,
    C.yellow,
  ]);
  ditherDisc(x, 40, Math.round(40 + sunDropOffset), 11, C.yellow, C.orange, 3);
  x.fillStyle = C.lpeach;
  x.fillRect(6, 14, 14, 2);
  x.fillRect(10, 12, 7, 2);
  x.fillRect(44, 8, 12, 2);
  x.fillRect(48, 6, 5, 2);
  // rooftops silhouette
  x.fillStyle = C.dplum;
  const r = [44, 42, 46, 40, 43, 38, 45, 41, 44, 47, 42, 39, 44, 46, 43, 45];
  r.forEach((h, i) => x.fillRect(i * 4, h, 4, 52 - h));
  x.fillStyle = C.yellow;
  [
    [5, 46],
    [13, 44],
    [26, 45],
    [41, 48],
    [53, 47],
  ].forEach(([a, b]) => x.fillRect(a, b, 1, 1));
  x.fillStyle = C.lyellow;
  x.fillRect(3, 3, 1, 1);
  x.fillRect(22, 6, 1, 1);
  x.fillRect(58, 3, 1, 1);
  return c;
}

/**
 * Merge an array of positioned/rotated BufferGeometries into a single BufferGeometry
 * so static room props with identical materials render in 1 draw call.
 */
function mergeGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  let hasUv = false;
  let hasColor = false;

  for (const g of geos) {
    const pos = g.attributes.position;
    totalVerts += pos.count;
    if (g.index) totalIndices += g.index.count;
    else totalIndices += pos.count;
    if (g.attributes.uv) hasUv = true;
    if (g.attributes.color) hasColor = true;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = hasUv ? new Float32Array(totalVerts * 2) : null;
  const colors = hasColor ? new Float32Array(totalVerts * 3) : null;
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const col = g.attributes.color;
    const count = pos.count;

    for (let i = 0; i < count; i++) {
      positions[(vOffset + i) * 3] = pos.getX(i);
      positions[(vOffset + i) * 3 + 1] = pos.getY(i);
      positions[(vOffset + i) * 3 + 2] = pos.getZ(i);
      if (norm) {
        normals[(vOffset + i) * 3] = norm.getX(i);
        normals[(vOffset + i) * 3 + 1] = norm.getY(i);
        normals[(vOffset + i) * 3 + 2] = norm.getZ(i);
      }
      if (uvs && uv) {
        uvs[(vOffset + i) * 2] = uv.getX(i);
        uvs[(vOffset + i) * 2 + 1] = uv.getY(i);
      }
      if (colors && col) {
        colors[(vOffset + i) * 3] = col.getX(i);
        colors[(vOffset + i) * 3 + 1] = col.getY(i);
        colors[(vOffset + i) * 3 + 2] = col.getZ(i);
      }
    }

    if (g.index) {
      const idxAttr = g.index;
      for (let i = 0; i < idxAttr.count; i++) {
        indices[iOffset + i] = idxAttr.getX(i) + vOffset;
      }
      iOffset += idxAttr.count;
    } else {
      for (let i = 0; i < count; i++) {
        indices[iOffset + i] = vOffset + i;
      }
      iOffset += count;
    }

    vOffset += count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  if (uvs) merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  if (colors) merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

interface ButtonAnimState {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  pressOffset: number;
  targetPress: number;
  mat: THREE.MeshStandardMaterial;
  baseEmissiveIntensity: number;
}

interface JoystickAnimState {
  ballMeshes: THREE.Mesh[];
  shaftMeshes: THREE.Mesh[];
  ballBasePos: THREE.Vector3[];
  shaftBasePos: THREE.Vector3[];
  tiltX: number;
  tiltZ: number;
  targetTiltX: number;
  targetTiltZ: number;
  releaseTimer: number;
}

export class ArcadeStage {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  // Low-res pixel render target + crisp overlay layer
  private rtScene!: THREE.WebGLRenderTarget;
  private rtPost!: THREE.WebGLRenderTarget;
  private quantMat!: THREE.ShaderMaterial;
  private blitMat!: THREE.ShaderMaterial;
  private depthOnly!: THREE.MeshBasicMaterial;
  private postScene!: THREE.Scene;
  private postCam!: THREE.OrthographicCamera;
  private postQuad!: THREE.Mesh;
  private pxs = 3;
  private rw = 1;
  private rh = 1;
  private customPxs: number | null = null;
  private postEnabled = true;

  // CRT & Attract / Mock states
  private crtTex: THREE.DataTexture;
  private crtMat: THREE.ShaderMaterial;
  private attractScreen: AttractScreen;
  private usingAttract = true;
  private fixedTime: number | null = null;
  private reducedMotion = false;
  private parallaxEnabled = true;

  // Cabinet & Room references
  private cabinetGroup: THREE.Group = new THREE.Group();
  private cabinetRoot: THREE.Group | null = null;
  private dustPoints: THREE.Points | null = null;
  private windowMesh: THREE.Mesh | null = null;
  private lastSunDropStep = -1;

  // Room lights
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private rim2Light!: THREE.DirectionalLight;
  private keySpotLight!: THREE.SpotLight;
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private lampLight!: THREE.PointLight;
  private screenLight!: THREE.PointLight;
  private screenLightTargetColor = new THREE.Color(C.orange);

  // Cabinet materials
  private matCabinetBody!: THREE.MeshStandardMaterial;
  private matMarquee!: THREE.MeshStandardMaterial;
  private matSidePanel!: THREE.MeshStandardMaterial;
  private matTrim!: THREE.MeshStandardMaterial;
  private matControlBase!: THREE.MeshStandardMaterial;
  private matButtonsPrimary!: THREE.MeshStandardMaterial;
  private matButtonsSecondary!: THREE.MeshStandardMaterial;

  // Live offscreen canvases for marquee (288x40) and side (100x202) progressive wipes / switch dissolve
  private currentMarqueeCanvas: HTMLCanvasElement;
  private currentSideCanvas: HTMLCanvasElement;
  private marqueeTex: THREE.CanvasTexture;
  private sideTex: THREE.CanvasTexture;

  // Active progressive wipes & switch transitions
  private activeMarqueeWipe: {
    from: HTMLCanvasElement;
    to: HTMLCanvasElement;
    elapsed: number;
    duration: number;
    resolve?: () => void;
  } | null = null;

  private activeSideWipe: {
    from: HTMLCanvasElement;
    to: HTMLCanvasElement;
    elapsed: number;
    duration: number;
    resolve?: () => void;
  } | null = null;

  private activeSwitch: {
    fromMq: HTMLCanvasElement;
    toMq: HTMLCanvasElement;
    fromSd: HTMLCanvasElement;
    toSd: HTMLCanvasElement;
    fromTrim: THREE.Color;
    toTrim: THREE.Color;
    fromBody: THREE.Color;
    toBody: THREE.Color;
    fromBtn: THREE.Color;
    toBtn: THREE.Color;
    elapsed: number;
    duration: number;
    continuousMock?: boolean;
    onComplete?: () => void;
    resolve?: () => void;
  } | null = null;

  private mockBuildCtx: {
    fullMq: HTMLCanvasElement;
    fullSd: HTMLCanvasElement;
    blankMq: HTMLCanvasElement;
    blankSd: HTMLCanvasElement;
  } | null = null;

  private buttonStates: Map<string, ButtonAnimState> = new Map();
  private joystickState: JoystickAnimState = {
    ballMeshes: [],
    shaftMeshes: [],
    ballBasePos: [],
    shaftBasePos: [],
    tiltX: 0,
    tiltZ: 0,
    targetTiltX: 0,
    targetTiltZ: 0,
    releaseTimer: 0,
  };

  // Camera framing and spring damping
  private cameraMode: StepCameraMode = "create";
  private camDesiredPos = new THREE.Vector3(0.95, 1.22, 2.2);
  private camDesiredTarget = new THREE.Vector3(0.0, 0.9, 0.0);
  private camDesiredFov = 30;
  private camDesiredShiftX = -0.3;

  private camCurrentPos = new THREE.Vector3(0.95, 1.22, 2.2);
  private camCurrentTarget = new THREE.Vector3(0.0, 0.9, 0.0);
  private camCurrentFov = 30;
  private camCurrentShiftX = -0.3;

  private camVelPos = new THREE.Vector3();
  private camVelTarget = new THREE.Vector3();
  private camVelFov = 0;
  private camVelShiftX = 0;

  // Mouse pointer orbit state (only active during Create / Build / Attract, never during Play)
  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private boundOnPointerMove: (e: PointerEvent) => void;
  private boundOnPointerReset: () => void;

  // Live cartridge <-> 3D cabinet reactive FX state
  private fxGlowBoost = 0;
  private fxJoltAmp = 0;
  private fxJoltPhase = 0;
  private fxJoltDir = 1;
  private baseTrimGlow = 0.9;
  private baseScreenGlow = 1.4;

  private currentVibe: VibeId = "sunset";
  private lastCard: GameDesignCard | null = null;
  private hasCustomSkin = false;
  private skinApplySeq = 0;
  private lastWipedBannerKey: unknown = undefined;
  private lastWipedSideKey: unknown = undefined;

  private clock = new THREE.Clock();
  private t0 = performance.now();
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private boundOnWindowResize: () => void;
  private destroyed = false;
  private powerAnimState: { active: boolean; elapsed: number } = {
    active: false,
    elapsed: 0,
  };
  private gui: GUI | null = null;

  // Benchmark recording state
  private benchRecording: {
    frameTimes: number[];
    drawCalls: number[];
    triangles: number[];
    lastFrameStamp: number;
  } | null = null;

  constructor(container: HTMLElement) {
    this.container = container;
    this.crtTex = createCrtDataTexture(320, 200);
    this.attractScreen = new AttractScreen(320, 200);
    this.crtMat = makeCRTMaterial(this.attractScreen.texture);

    this.currentMarqueeCanvas = pendingMarquee("");
    this.currentSideCanvas = blankSide();
    this.marqueeTex = canTex(this.currentMarqueeCanvas);
    this.sideTex = canTex(this.currentSideCanvas);

    this.boundOnWindowResize = () => this.handleResize();
    this.boundOnPointerMove = (e: PointerEvent) => {
      if (typeof window === "undefined") return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.pointerTargetX = Math.max(-1, Math.min(1, (e.clientX / w) * 2 - 1));
      this.pointerTargetY = Math.max(-1, Math.min(1, -((e.clientY / h) * 2 - 1)));
    };
    this.boundOnPointerReset = () => {
      this.pointerTargetX = 0;
      this.pointerTargetY = 0;
    };

    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search);
      if (q.has("t")) {
        const parsed = parseFloat(q.get("t") || "0");
        if (!Number.isNaN(parsed)) this.fixedTime = parsed;
      }
      if (q.get("post") === "0") {
        this.postEnabled = false;
      }
      if (typeof window.matchMedia === "function") {
        this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      }
    }
  }

  public async init(): Promise<void> {
    if (this.destroyed) return;

    // Preload pixel & UI fonts
    if (typeof document !== "undefined" && document.fonts) {
      await Promise.allSettled([
        document.fonts.load('16px "Press Start 2P"'),
        document.fonts.load('8px "Press Start 2P"'),
        document.fonts.load('700 34px "Bricolage Grotesque"'),
        document.fonts.load('500 14px "JetBrains Mono"'),
      ]);
    }

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.imageRendering = "pixelated";
    this.container.appendChild(this.renderer.domElement);

    // Scene setup & dusk fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(C.dplum).convertSRGBToLinear();
    this.scene.fog = new THREE.Fog(
      new THREE.Color(C.dplum).convertSRGBToLinear(),
      5,
      12
    );

    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.05, 50);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.enabled = false;

    // Set up low-res pixel pipeline + crisp overlay layer
    this.initPixelPipeline();

    // Build the room and lighting
    this.buildRoom();

    // Init Cabinet Materials & Load GLB
    this.initCabinetMaterials();
    await Promise.all([loadBaseCabinetImage(), this.loadCabinetModel()]);

    // Configure initial state from URL query params (?state=create|build|play|switch, ?q=genre, ?uvtest=1)
    this.applyInitialUrlState();

    // Resize & frame camera
    this.handleResize(true);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
    window.addEventListener("resize", this.boundOnWindowResize);
    window.addEventListener("pointermove", this.boundOnPointerMove, { passive: true });
    window.addEventListener("blur", this.boundOnPointerReset);
    if (typeof document !== "undefined" && document.documentElement) {
      document.documentElement.addEventListener("mouseleave", this.boundOnPointerReset);
    }

    // Optional ?debug GUI
    if (typeof window !== "undefined") {
      window.__ARCADE_STAGE__ = this;
      window.__QUBRIXA_STAGE__ = this;
      const q = new URLSearchParams(window.location.search);
      if (q.has("debug")) {
        this.initDebugGui();
      }
      if (q.has("bench")) {
        window.__BENCH_RUNNING__ = true;
        const isFast = q.get("bench") === "fast";
        setTimeout(() => {
          this.runBenchmark({ fast: isFast }).catch((err) => {
            console.error("[bench] error:", err);
          });
        }, 50);
      }
    }

    this.clock.start();
    this.t0 = performance.now();
    const tick = () => {
      if (this.destroyed) return;
      this.rafId = requestAnimationFrame(tick);
      this.updateFrame();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private initPixelPipeline(): void {
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType,
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: true,
    });
    this.rtPost = new THREE.WebGLRenderTarget(4, 4, {
      magFilter: THREE.NearestFilter,
      minFilter: THREE.NearestFilter,
      depthBuffer: false,
    });

    const palUniform = PALETTE_32.map(
      (h) => new THREE.Vector3(...hexRgb(h).map((v) => v / 255))
    );

    this.quantMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: this.rtScene.texture },
        res: { value: new THREE.Vector2(1, 1) },
        pal: { value: palUniform },
        dither: { value: 0.035 },
        enable: { value: this.postEnabled ? 1 : 0 },
        exposure: { value: 1.0 },
        vig: { value: 1.25 },
        bloomGain: { value: 0.07 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tScene;
        uniform vec2 res;
        uniform vec3 pal[32];
        uniform float dither, enable, exposure, vig, bloomGain;
        varying vec2 vUv;

        float b2(vec2 a) {
          a = floor(a);
          return fract(dot(a, vec2(.5, a.y * .75)));
        }
        float b4(vec2 a) {
          return b2(.5 * a) * .25 + b2(a);
        }

        void main() {
          vec2 px = 1. / res;
          vec3 c = texture2D(tScene, vUv).rgb * exposure;
          vec3 g = vec3(0.);
          for (int i = 0; i < 10; i++) {
            float a = float(i) * .6283;
            vec2 o = vec2(cos(a), sin(a));
            g += max(texture2D(tScene, vUv + o * px * 2.).rgb - .7, 0.);
            g += max(texture2D(tScene, vUv + o * px * 5.).rgb - .7, 0.) * .7;
          }
          c += g * bloomGain;
          vec3 s = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
          vec2 q = vUv - .5;
          s *= 1. - dot(q * vec2(1., .8), q) * vig;
          if (enable < .5) {
            gl_FragColor = vec4(s, 1.);
            return;
          }
          s = max(s, vec3(.20, .11, .14));
          float lum = dot(s, vec3(.299, .587, .114));
          s += (b4(gl_FragCoord.xy) - .5) * dither * smoothstep(.12, .35, lum);
          float best = 1e9;
          vec3 bc = vec3(0.);
          for (int i = 0; i < 32; i++) {
            vec3 p = pal[i];
            vec3 e = s - p;
            float rm = (s.r + p.r) * .5;
            float d = (2. + rm) * e.r * e.r + 4. * e.g * e.g + (3. - rm) * e.b * e.b;
            if (d < best) {
              best = d;
              bc = p;
            }
          }
          gl_FragColor = vec4(bc, 1.);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });

    this.blitMat = new THREE.ShaderMaterial({
      uniforms: {
        tPost: { value: this.rtPost.texture },
        px: { value: 3 },
        rsize: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: /* glsl */ `
