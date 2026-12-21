import React, { useEffect, useRef, useState, useCallback } from "react";
import "./styles/qubrixa.css";
import { ArcadeStage } from "./stage/ArcadeStage";
import { humController } from "./audio/hum";
import {
  loadGameLibrary,
  loadHouseGameSource,
  updateBestScore,
  getBestScoreSync,
  saveCartSlot,
  getCartSlots,
  loadArcadeProgression,
  getArcadeProgressionSync,
  recordCollectiblePickup,
  getLevelSpec,
  getCollectibleCount,
  type ArcadeProgressionState,
  type LibraryGameItem,
} from "./store/games";
import { getHouseSkinForCard, prewarmAllHouseSkins } from "./skin/houseSkins";
import { RETRO_ASSETS, computeHeartSlots } from "./ui/retroAssets";
import { CartHost, type CartInputState } from "./cart/CartHost";
import { StoryMode } from "./story/StoryMode";

export type AppMode = "home" | "play" | "switch" | "story";

function getInitialUrlState(): {
  mode: AppMode;
  explicitStateParam: boolean;
} {
  if (typeof window === "undefined") {
    return { mode: "home", explicitStateParam: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawState = params.get("state");
  const rawMode = params.get("mode");
  const explicitStateParam = params.has("state") || params.has("mode");
  const mode: AppMode =
    rawMode === "story" || rawState === "story"
      ? "story"
      : rawState === "play" || rawState === "switch"
      ? rawState
      : "home";
  return { mode, explicitStateParam };
}

function applyCartKeyInput(
  input: CartInputState,
  lowerKey: string,
  pressed: boolean
): boolean {
  if (lowerKey === "arrowleft" || lowerKey === "a") {
    input.left = pressed;
    return true;
  }
  if (lowerKey === "arrowright" || lowerKey === "d") {
    input.right = pressed;
    return true;
  }
  if (lowerKey === "arrowup" || lowerKey === "w") {
    input.up = pressed;
    return true;
  }
  if (lowerKey === "arrowdown" || lowerKey === "s") {
    input.down = pressed;
    return true;
  }
  if (lowerKey === "z" || lowerKey === "j" || lowerKey === " ") {
    input.a = pressed;
    return true;
  }
  if (lowerKey === "x" || lowerKey === "k") {
    input.b = pressed;
    return true;
  }
  if (lowerKey === "enter") {
    input.start = pressed;
    return true;
  }
  return false;
}

class ArcadeErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.warn("[qubrixa] recovered from UI error:", error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="error-host">
          <div className="px-panel error-panel">
            <div className="px-modal-head">
              <div className="px-modal-title-wrap">
                <img
                  src={RETRO_ASSETS.invader}
                  alt=""
                  className="px-img"
                  width={28}
                  height={23}
                />
                <span>QUBRIXA SYSTEM FAULT</span>
              </div>
            </div>
            <div className="px-modal-tagline">
              THAT CARTRIDGE HIT A GLITCH. REBOOT THE CABINET TO CONTINUE?
            </div>
            <div className="row">
              <button
                type="button"
                className="px-btn"
                onClick={() => {
                  this.setState({ hasError: false });
                  window.location.href = "/";
                }}
              >
                REBOOT CABINET &rarr;
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  return (
    <ArcadeErrorBoundary>
      <QubrixaArcade />
    </ArcadeErrorBoundary>
  );
};

const QubrixaArcade: React.FC = () => {
  const initialUrl = useRef(getInitialUrlState());
  const params =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const isUvTest = params.has("uvtest");
  const isBench = params.has("bench");

  const [appState, setAppState] = useState<AppMode>(initialUrl.current.mode);
  const appStateRef = useRef<AppMode>(appState);
  appStateRef.current = appState;

  const [stageReady, setStageReady] = useState<boolean>(() =>
    Boolean(initialUrl.current.explicitStateParam || isUvTest || isBench)
  );

  // Classic arcade library, play & switch state
  const [library, setLibrary] = useState<LibraryGameItem[]>([]);
  const [activeGameIdx, setActiveGameIdx] = useState<number>(0);
  const [switchTargetIdx, setSwitchTargetIdx] = useState<number>(1);
  const [switchDir, setSwitchDir] = useState<1 | -1>(1);
  const [controlsIdle, setControlsIdle] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(() => humController.isMuted());
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);
  const [liveScore, setLiveScore] = useState<number>(0);
  const [progression, setProgression] = useState<ArcadeProgressionState>(() =>
    getArcadeProgressionSync()
  );
  const [unlockNotice, setUnlockNotice] = useState<{
    title: string;
    subtitle: string;
    icon: string;
    targetLevel?: number;
    isFinal?: boolean;
  } | null>(null);
  const [collectPulse, setCollectPulse] = useState<boolean>(false);
  const [parallaxEnabled, setParallaxEnabled] = useState<boolean>(true);
  const [paletteSnapEnabled, setPaletteSnapEnabled] = useState<boolean>(true);
  const [benchDone, setBenchDone] = useState<boolean>(false);

  const showSettingsRef = useRef<boolean>(false);
  showSettingsRef.current = showSettings;
  const isGameOverRef = useRef<boolean>(false);
  isGameOverRef.current = isGameOver;
  const modalPausedCartRef = useRef<boolean>(false);
  const progressionRef = useRef<ArcadeProgressionState>(progression);
  progressionRef.current = progression;
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<ArcadeStage | null>(null);
  const cartRef = useRef<CartHost | null>(null);
  const bootSeqRef = useRef<number>(0);
  const isSwitchingRef = useRef<boolean>(false);
  const cartBootedRef = useRef<boolean>(false);
  const syntheticStartUntilRef = useRef<number>(0);
  const idleMouseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchSwipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const prevGamepadButtonsRef = useRef<boolean[]>([false, false]);

  const activeGame = library[activeGameIdx] || null;
  const isGameUnlocked = useCallback(
    (game: LibraryGameItem | null | undefined): boolean => {
      if (!game) return false;
      return game.level <= 1 || progression.unlockedIds.includes(game.id);
    },
    [progression.unlockedIds]
  );
  const activeUnlocked = isGameUnlocked(activeGame);
  const unlockedGames = library.filter(
    (g) => g.level <= 1 || progression.unlockedIds.includes(g.id)
  );
  const activeGameRef = useRef<LibraryGameItem | null>(null);
  activeGameRef.current = activeGame;
  const switchTargetGame =
    library[switchTargetIdx] || library[0] || activeGame || null;

  const keyStateRef = useRef<CartInputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    a: false,
    b: false,
    start: false,
  });
  const touchStateRef = useRef<CartInputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    a: false,
    b: false,
    start: false,
  });

  // Clear held keys & touch inputs on state transition or window blur
  useEffect(() => {
    const clearInputs = () => {
      keyStateRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        a: false,
        b: false,
        start: false,
      };
      touchStateRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        a: false,
        b: false,
        start: false,
      };
    };
    clearInputs();
    window.addEventListener("blur", clearInputs);
    return () => window.removeEventListener("blur", clearInputs);
  }, [appState]);

  // Load the 6 classic arcade cartridges, collectible progression & prewarm cabinet skins
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadGameLibrary(), loadArcadeProgression()]).then(
      ([items, prog]) => {
        if (cancelled) return;
        setLibrary(items);
        setProgression(prog);
        if (typeof window !== "undefined") {
          const gameParam = new URLSearchParams(window.location.search).get(
            "game"
          );
          if (gameParam) {
            const matchIdx = items.findIndex(
              (g) =>
                (g.houseKey === gameParam || g.id === `house_${gameParam}`) &&
                (g.level <= 1 || prog.unlockedIds.includes(g.id))
            );
            if (matchIdx >= 0) {
              setActiveGameIdx(matchIdx);
            }
          }
        }
      }
    );
    const idleTimer = setTimeout(() => {
      prewarmAllHouseSkins();
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(idleTimer);
    };
  }, []);

  // Boot a classic game cartridge into CartHost and start gameplay right away
  const bootGameInCart = useCallback(async (game: LibraryGameItem) => {
    const stage = stageRef.current;
    const cart = cartRef.current;
    if (!cart || !game) return;
    const seq = ++bootSeqRef.current;
    cartBootedRef.current = true;
    setIsGameOver(false);
    setLiveScore(0);

    if (stage) {
      stage.setStepCamera("play", false);
      stage.useAttractScreen(false);
      await stage.applyCardSkin(
        game.card,
        {
          bannerUrl: game.skin.marqueeUrl,
          sideUrl: game.skin.sideUrl,
          attractUrl: game.skin.attractUrl,
        },
        { instant: true }
      );
      if (bootSeqRef.current !== seq) return;
    }

    const saveSlots = await getCartSlots(game.id);
    if (bootSeqRef.current !== seq) return;
    const best = getBestScoreSync(game.id);

    const pulseImmediateStart = () => {
      if (bootSeqRef.current !== seq) return;
      syntheticStartUntilRef.current = performance.now() + 240;
      cart.tick(16.67, {
        left: false,
        right: false,
        up: false,
        down: false,
        a: false,
        b: false,
        start: true,
      });
      cart.tick(16.67, {
        left: false,
        right: false,
        up: false,
        down: false,
        a: false,
        b: false,
        start: false,
      });
    };

    try {
      await cart.load(game.source, game.card, {
        seed: game.card.seed,
        save: { ...saveSlots, best },
        timeoutMs: 2500,
      });
      if (bootSeqRef.current !== seq) return;
      pulseImmediateStart();
    } catch {
      if (bootSeqRef.current !== seq) return;
      const fallbackSrc = await loadHouseGameSource(game.genre);
      if (bootSeqRef.current !== seq) return;
      await cart
        .load(fallbackSrc, game.card, {
          seed: game.card.seed,
          save: { ...saveSlots, best },
          timeoutMs: 2500,
        })
        .catch(() => {});
      if (bootSeqRef.current !== seq) return;
      pulseImmediateStart();
    }
  }, []);

  // Initialize 3D ArcadeStage + CartHost
  useEffect(() => {
    const container = stageWrapRef.current;
    if (!container) return;

    const stage = new ArcadeStage(container);
    stageRef.current = stage;

    const cart = new CartHost(document.body, {
      onFrame: (rgba) => {
        stageRef.current?.updateCrtFramebuffer(rgba);
      },
      onSfx: (sfxName, note) => {
        humController.playSfx(sfxName, note);
      },
      onFx: (fx) => {
        stageRef.current?.pulseCabinetFx(fx.kind, fx.intensity);
      },
      onScore: ({ score }) => {
        const cleanScore = Math.max(0, Math.floor(score || 0));
        setLiveScore(cleanScore);
        const cur = activeGameRef.current;
        if (cur && cleanScore > cur.bestScore) {
          updateBestScore(cur.id, cleanScore).then((best) => {
            setLibrary((prev) =>
              prev.map((g) => (g.id === cur.id ? { ...g, bestScore: best } : g))
            );
          });
        }
      },
      onCollect: ({ amount }) => {
        const cur = activeGameRef.current;
        if (!cur) return;
        recordCollectiblePickup(cur.id, amount).then((res) => {
          setProgression(res.state);
          if (res.added > 0) {
            setCollectPulse(true);
            if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
            pulseTimerRef.current = setTimeout(() => setCollectPulse(false), 320);
          }
          if (res.isFinalVictory) {
            humController.playSfx("win");
            stageRef.current?.pulseCabinetFx("win", 1);
            setUnlockNotice({
              title: "ARCADE MASTERED!",
              subtitle: `COLLECTED ${cur.requiredCollectibles} ${cur.collectiblePlural.toUpperCase()} — ALL 6 LEVELS COMPLETE!`,
              icon: cur.collectibleIcon,
              isFinal: true,
            });
            if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
            noticeTimerRef.current = setTimeout(() => setUnlockNotice(null), 9000);
          } else if (res.newlyUnlockedLevel) {
            const nextLvl = res.newlyUnlockedLevel;
            humController.playSfx("win");
            stageRef.current?.pulseCabinetFx("win", 0.9);
            setUnlockNotice({
              title: `LEVEL ${String(nextLvl.level).padStart(2, "0")} UNLOCKED!`,
              subtitle: `${cur.collectiblePlural.toUpperCase()} GOAL COMPLETE — NEXT CHALLENGE READY`,
              icon: nextLvl.collectibleIcon,
              targetLevel: nextLvl.level,
            });
            if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
            noticeTimerRef.current = setTimeout(() => setUnlockNotice(null), 7000);
          }
        });
      },
      onSave: ({ key, value }) => {
        const cur = activeGameRef.current;
        if (cur) {
          saveCartSlot(cur.id, key, value).catch(() => {});
        }
      },
      onGameOver: ({ score, best, reason }) => {
        const cleanScore = Math.max(0, Math.floor(score || 0));
        setIsGameOver(true);
        stageRef.current?.pulseCabinetFx(
          reason === "win" ? "win" : "gameover",
          0.85
        );
        const cur = activeGameRef.current;
        if (cur) {
          const high = Math.max(cleanScore, best || 0);
          updateBestScore(cur.id, high).then((newBest) => {
            setLibrary((prev) =>
              prev.map((g) =>
                g.id === cur.id ? { ...g, bestScore: newBest } : g
              )
            );
          });
        }
      },
      onError: () => {
        const cur = activeGameRef.current;
        if (cur) {
          loadHouseGameSource(cur.genre).then((houseSrc) => {
