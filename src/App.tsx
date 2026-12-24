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
            cartRef.current?.load(houseSrc, cur.card).catch(() => {});
          });
        }
      },
    });
    cartRef.current = cart;

    let disposed = false;
    stage.init().then(async () => {
      if (disposed) return;
      const glCanvas = container.querySelector("canvas");
      if (glCanvas) {
        glCanvas.id = "gl";
      }

      if (isUvTest) {
        stage.applyUvTestCard();
        return;
      }

      if (isBench) {
        const res = await stage.runBenchmark();
        window.__BENCH_RESULT__ = res;
        setBenchDone(true);
        return;
      }

      if (typeof document !== "undefined" && document.fonts?.ready) {
        await Promise.race([
          document.fonts.ready,
          new Promise((r) => setTimeout(r, 350)),
        ]);
      }
      requestAnimationFrame(() => {
        if (!disposed) setStageReady(true);
      });
    });

    return () => {
      disposed = true;
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
      cart.destroy();
      stage.destroy();
      stageRef.current = null;
      cartRef.current = null;
    };
  }, [isBench, isUvTest]);

  // Sync Homescreen game preview onto the cursor-reactive 3D arcade cabinet
  useEffect(() => {
    if (isUvTest || isBench) return;
    const stage = stageRef.current;
    if (!stage || !stageReady || appState !== "home") return;
    const target = library[activeGameIdx] || library[0];
    stage.setStepCamera("attract");
    stage.useAttractScreen(true);
    if (target) {
      stage
        .applyCardSkin(
          target.card,
          {
            bannerUrl: target.skin.marqueeUrl,
            sideUrl: target.skin.sideUrl,
            attractUrl: target.skin.attractUrl,
          },
          { instant: true }
        )
        .catch(() => {});
      stage.setPreviewState({
        step: "play",
        genre: target.genre,
        buildTitle: target.title,
      });
    }
  }, [isUvTest, isBench, stageReady, appState, library, activeGameIdx]);

  // Automatically boot selected cartridge if entering Play mode directly
  useEffect(() => {
    if (isUvTest || isBench) return;
    if (!stageReady || appState !== "play") return;
    if (cartBootedRef.current) return;
    const target = library[activeGameIdx] || library[0];
    if (!target) return;
    bootGameInCart(target);
  }, [isUvTest, isBench, stageReady, appState, library, activeGameIdx, bootGameInCart]);

  // Pause CartHost automatically when browser tab is hidden
  useEffect(() => {
    const onVisChange = () => {
      if (document.hidden) {
        cartRef.current?.pause();
      } else if (appState === "play" && !showSettingsRef.current) {
        cartRef.current?.resume();
      }
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, [appState]);

  // Switch between unlocked arcade games
  const handleSwitch = useCallback(
    async (dir: 1 | -1) => {
      if (library.length === 0 || isSwitchingRef.current) return;
      const unlockedList = library.filter(
        (g) => g.level <= 1 || progressionRef.current.unlockedIds.includes(g.id)
      );
      if (unlockedList.length <= 1) return;

      isSwitchingRef.current = true;
      try {
        humController.playChime("poweroff");
        cartRef.current?.pause();

        const curItem = library[activeGameIdx] || unlockedList[0];
        const curUnlockedPos = Math.max(
          0,
          unlockedList.findIndex((g) => g.id === curItem?.id)
        );
        const nextUnlockedPos =
          (curUnlockedPos + dir + unlockedList.length) % unlockedList.length;
        const toGame = unlockedList[nextUnlockedPos];
        const toIdx = library.findIndex((g) => g.id === toGame.id);

        setSwitchDir(dir);
        setSwitchTargetIdx(toIdx >= 0 ? toIdx : 0);
        modalPausedCartRef.current = false;
        setShowSettings(false);
        setAppState("switch");

        const stage = stageRef.current;
        if (stage && toGame) {
          stage.setStepCamera("switch");
          stage.useAttractScreen(true);
          const toSkin = getHouseSkinForCard(toGame.card);
          await stage.startSwitchTransition({
            marquee: toSkin.marqueeCanvas,
            side: toSkin.sideCanvas,
            trim: toGame.skin.trimColor || toSkin.trim,
            body: toGame.skin.bodyColor || toSkin.body,
            btn: toSkin.btn,
          });
        } else {
          await new Promise((r) => setTimeout(r, 850));
        }

        setActiveGameIdx(toIdx >= 0 ? toIdx : 0);
        humController.playChime("poweron");
        setAppState("play");
        if (toGame) {
          await bootGameInCart(toGame);
        }
      } finally {
        isSwitchingRef.current = false;
      }
    },
    [library, activeGameIdx, bootGameInCart]
  );

  // 60 Hz input polling (Keyboard + Gamepad + Touch) during Play
  useEffect(() => {
    if (appState !== "play") return;

    let rafId = 0;
    let lastTick = performance.now();

    const loop = (now: number) => {
      rafId = requestAnimationFrame(loop);
      const dt = now - lastTick;
      if (dt < 14) return;
      lastTick = now;

      let gpLeft = false;
      let gpRight = false;
      let gpUp = false;
      let gpDown = false;
      let gpA = false;
      let gpB = false;
      let gpStart = false;

      if (typeof navigator !== "undefined" && navigator.getGamepads) {
        try {
          const pad = navigator.getGamepads()[0];
          if (pad) {
            const axX = pad.axes[0] || 0;
            const axY = pad.axes[1] || 0;
            gpLeft = Boolean(pad.buttons[14]?.pressed) || axX < -0.35;
            gpRight = Boolean(pad.buttons[15]?.pressed) || axX > 0.35;
            gpUp = Boolean(pad.buttons[12]?.pressed) || axY < -0.35;
            gpDown = Boolean(pad.buttons[13]?.pressed) || axY > 0.35;
            gpA = Boolean(pad.buttons[0]?.pressed);
            gpB = Boolean(pad.buttons[1]?.pressed);
            gpStart = Boolean(pad.buttons[9]?.pressed);

            const l1 = Boolean(pad.buttons[4]?.pressed);
            const r1 = Boolean(pad.buttons[5]?.pressed);
            if (l1 && !prevGamepadButtonsRef.current[0]) {
              handleSwitch(-1);
            } else if (r1 && !prevGamepadButtonsRef.current[1]) {
              handleSwitch(1);
            }
            prevGamepadButtonsRef.current = [l1, r1];
          }
        } catch {
          // ignore gamepad permission issues
        }
      }

      const k = keyStateRef.current;
      const t = touchStateRef.current;
      const synthStart = now < syntheticStartUntilRef.current;

      if (gpStart && isGameOverRef.current) {
        setIsGameOver(false);
        setLiveScore(0);
      }

      const combined: CartInputState = {
        left: k.left || t.left || gpLeft,
        right: k.right || t.right || gpRight,
        up: k.up || t.up || gpUp,
        down: k.down || t.down || gpDown,
        a: k.a || t.a || gpA,
        b: k.b || t.b || gpB,
        start: k.start || t.start || gpStart || synthStart,
      };

      cartRef.current?.tick(Math.min(33, dt), combined);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [appState, handleSwitch]);

  // Launch selected unlocked game from Homescreen into Play mode
  const handleLaunchFromHome = useCallback(
    async (idx?: number) => {
      let items = library;
      if (items.length === 0) {
        items = await loadGameLibrary();
        setLibrary(items);
      }
      if (items.length === 0) return;
      const targetIdx =
        typeof idx === "number" && idx >= 0 && idx < items.length
          ? idx
          : activeGameIdx >= 0 && activeGameIdx < items.length
          ? activeGameIdx
          : 0;
      const chosen = items[targetIdx] || items[0];
      if (!chosen) return;
      const unlocked =
        chosen.level <= 1 ||
        progressionRef.current.unlockedIds.includes(chosen.id);
      if (!unlocked) {
        humController.playChime("click");
        return;
      }
      humController.playChime("coin");
      modalPausedCartRef.current = false;
      setUnlockNotice(null);
      setShowSettings(false);
      setActiveGameIdx(targetIdx);
      setAppState("play");
      await bootGameInCart(chosen);
    },
    [library, activeGameIdx, bootGameInCart]
  );

  // Enter Story Mode adventure (pausing Arcade CartHost cleanly)
  const handleEnterStory = useCallback(() => {
    humController.playChime("coin");
    bootSeqRef.current += 1;
    cartRef.current?.pause();
    modalPausedCartRef.current = false;
    setShowSettings(false);
    setUnlockNotice(null);
    setAppState("story");
  }, []);

  // Return from Play / Switch / Story back to the cursor-reactive Main Menu
  const handleBackToHome = useCallback(() => {
    humController.playChime("select");
    bootSeqRef.current += 1;
    cartBootedRef.current = false;
    modalPausedCartRef.current = false;
    setIsGameOver(false);
    setLiveScore(0);
    setShowSettings(false);
    cartRef.current?.pause();
    const stage = stageRef.current;
    const cur = activeGameRef.current;
    if (stage) {
      stage.useAttractScreen(true);
      stage.setStepCamera("attract");
      if (cur) {
        stage
          .applyCardSkin(
            cur.card,
            {
              bannerUrl: cur.skin.marqueeUrl,
              sideUrl: cur.skin.sideUrl,
              attractUrl: cur.skin.attractUrl,
            },
            { instant: true }
          )
          .catch(() => {});
      }
    }
    setAppState("home");
  }, []);

  const handleOpenSettings = useCallback(() => {
    humController.playChime("select");
    if (appStateRef.current === "play") {
      cartRef.current?.pause();
      modalPausedCartRef.current = true;
    }
    setShowSettings(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    humController.playChime("click");
    setShowSettings(false);
    if (modalPausedCartRef.current) {
      modalPausedCartRef.current = false;
      if (appStateRef.current === "play") {
        cartRef.current?.resume();
      }
    }
  }, []);

  const handleToggleParallax = useCallback(() => {
    humController.playChime("select");
    setParallaxEnabled((prev) => {
      const next = !prev;
      stageRef.current?.setParallaxEnabled(next);
      return next;
    });
  }, []);

  const handleTogglePaletteSnap = useCallback(() => {
    humController.playChime("select");
    setPaletteSnapEnabled((prev) => {
      const next = !prev;
      stageRef.current?.setPaletteSnapEnabled(next);
      return next;
    });
  }, []);




  // Restart round when START -> button is pressed on Game Over
  const handlePressStart = useCallback(() => {
    setIsGameOver(false);
    setLiveScore(0);
    humController.playChime("coin");
    stageRef.current?.pressCabinetButton("enter");
    cartRef.current?.resume();
    syntheticStartUntilRef.current = performance.now() + 260;
    if (!cartBootedRef.current && activeGameRef.current) {
      bootGameInCart(activeGameRef.current);
      return;
    }
    cartRef.current?.tick(16.67, {
      left: false,
      right: false,
      up: false,
      down: false,
      a: false,
      b: false,
      start: true,
    });
  }, [bootGameInCart]);

  // Global keyboard listener for Home, Play, Switch, and Menu Modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA";

      if (showSettingsRef.current) {
        if (e.key === "Escape" || (!inInput && e.key.toLowerCase() === "m")) {
          e.preventDefault();
          handleCloseSettings();
        }
        return;
      }

      if (appState === "story") {
        return;
      }

      if (!inInput && (e.key.toLowerCase() === "m" || (e.key.toLowerCase() === "p" && appState === "play"))) {
        e.preventDefault();
        handleOpenSettings();
        return;
      }

      if (appState === "home") {
        if (inInput) return;
        const k = e.key.toLowerCase();
        if (k === "arrowleft" || k === "a" || e.key === "[") {
          e.preventDefault();
          if (library.length > 0) {
            humController.playChime("select");
            setActiveGameIdx((prev) => (prev - 1 + library.length) % library.length);
          }
          return;
        }
        if (k === "arrowright" || k === "d" || e.key === "]") {
          e.preventDefault();
          if (library.length > 0) {
            humController.playChime("select");
            setActiveGameIdx((prev) => (prev + 1) % library.length);
          }
          return;
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleLaunchFromHome();
          return;
        }
        return;
      }

      if (appState === "switch") {
        if (e.key === "[" || e.key === "ArrowLeft") {
          e.preventDefault();
          handleSwitch(-1);
        } else if (e.key === "]" || e.key === "ArrowRight") {
          e.preventDefault();
          handleSwitch(1);
        } else if (e.key === "Escape") {
          if (!isSwitchingRef.current) {
            handleBackToHome();
          }
        }
        return;
      }

      if (appState === "play") {
        if (inInput) return;
        stageRef.current?.pressCabinetButton(e.key);
        const k = e.key.toLowerCase();

        if (!cartBootedRef.current && activeGameRef.current) {
          bootGameInCart(activeGameRef.current);
        }

        if (e.key === "[") {
          e.preventDefault();
          handleSwitch(-1);
          return;
        }
        if (e.key === "]") {
          e.preventDefault();
          handleSwitch(1);
          return;
        }
        if (e.key === "Escape") {
          e.preventDefault();
          handleBackToHome();
          return;
        }

        if (applyCartKeyInput(keyStateRef.current, k, true)) {
          if (k === "enter" && isGameOverRef.current) {
            setIsGameOver(false);
            setLiveScore(0);
          }
          e.preventDefault();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      applyCartKeyInput(keyStateRef.current, e.key.toLowerCase(), false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [
    appState,
    library.length,
    handleLaunchFromHome,
    handleBackToHome,
    handleSwitch,
    handleOpenSettings,
    handleCloseSettings,
    bootGameInCart,
  ]);

  // Fade Play `.corner` controls gently after 3s without pointer activity
  useEffect(() => {
    if (appState !== "play") {
      setControlsIdle(false);
      return;
    }
    const resetIdle = () => {
      setControlsIdle(false);
      if (idleMouseTimerRef.current) {
        clearTimeout(idleMouseTimerRef.current);
      }
      idleMouseTimerRef.current = setTimeout(() => {
        setControlsIdle(true);
      }, 3000);
    };
    resetIdle();
    window.addEventListener("mousemove", resetIdle, { passive: true });
    window.addEventListener("touchstart", resetIdle, { passive: true });
    return () => {
      if (idleMouseTimerRef.current) {
        clearTimeout(idleMouseTimerRef.current);
      }
      window.removeEventListener("mousemove", resetIdle);
      window.removeEventListener("touchstart", resetIdle);
    };
  }, [appState]);

  // Mobile horizontal touch swipe to switch games in Play/Switch
  useEffect(() => {
    if (appState !== "play" && appState !== "switch") return;
    const onTouchStart = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest(".touch-controls") || target?.closest("button")) {
        touchSwipeStartRef.current = null;
        return;
      }
      const t = e.touches[0];
      if (t) {
        touchSwipeStartRef.current = { x: t.clientX, y: t.clientY };
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      const start = touchSwipeStartRef.current;
      touchSwipeStartRef.current = null;
      if (!start) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        handleSwitch(dx < 0 ? 1 : -1);
      }
    };
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [appState, handleSwitch]);

  const handleToggleMute = () => {
    const nextMuted = humController.toggleMute();
    setMuted(nextMuted);
  };

  const setTouchBtn = (btn: keyof CartInputState, pressed: boolean) => {
    touchStateRef.current[btn] = pressed;
    if (pressed) {
      if (!cartBootedRef.current && activeGameRef.current) {
        bootGameInCart(activeGameRef.current);
      }
      stageRef.current?.pressCabinetButton(btn);
    }
  };

  const activeHearts = computeHeartSlots(activeGame?.bestScore || 0);
  const activeCount = activeGame
    ? getCollectibleCount(progression, activeGame.collectibleKey)
    : 0;
  const activeTarget = activeGame?.requiredCollectibles || 15;
  const activePct = Math.min(100, Math.round((activeCount / activeTarget) * 100));
  const activeCompleted = activeGame
    ? progression.completedLevels.includes(activeGame.level)
    : false;
  const prevSpec =
    activeGame && activeGame.level > 1
      ? getLevelSpec(activeGame.level - 1)
      : undefined;
  const prevCount = prevSpec
    ? getCollectibleCount(progression, prevSpec.collectibleKey)
    : 0;
  const prevPct = prevSpec
    ? Math.min(100, Math.round((prevCount / prevSpec.required) * 100))
    : 0;
  const allLevelsCleared = progression.completedLevels.length >= 6;

  return (
    <>
      <div
        className={`boot-loader${stageReady ? " done" : ""}`}
        aria-hidden={stageReady}
      >
        <div className="boot-loader-logo">
          <img
            src={RETRO_ASSETS.invader}
            alt=""
            className="px-img"
            width={48}
            height={40}
          />
          <span>QUBRIXA</span>
        </div>
        <div className="px-bar" aria-hidden="true">
          <div className="px-bar-track">
            <div className="px-bar-fill boot-fill" />
          </div>
        </div>
        <div className="boot-loader-sub">WARMING UP THE CRT&hellip;</div>
      </div>

      <div className="stage-wrap" ref={stageWrapRef} />

      <div
        id="ui"
        data-state={appState}
        data-bench-done={benchDone ? "true" : undefined}
      >
        <div className="scrim" />

        {/* Permanent Top Arcade Bar */}
        <header className="top-bar">
          <div className="wordmark">
            <img
              src={RETRO_ASSETS.invader}
              alt=""
              className="px-img"
              width={24}
              height={20}
            />
            <span>QUBRIXA</span>
          </div>

          {appState === "play" && activeGame && (
            <div className="play-hud-badge" aria-live="polite">
              <span className="play-hud-title">
                LVL {String(activeGame.level).padStart(2, "0")} &middot;{" "}
                {activeGame.title.toUpperCase()}
              </span>
              <span className="play-hud-stat">
                SCORE {liveScore.toLocaleString()}
              </span>
              <span
                className={`play-hud-collectible${collectPulse ? " pulse" : ""}`}
              >
                <img
                  src={activeGame.collectibleIcon}
                  alt={activeGame.collectibleName}
                  className="px-img"
                  width={18}
                  height={18}
                />
                <span>
                  {activeCount}/{activeTarget}{" "}
                  {activeGame.collectiblePlural.toUpperCase()}
                </span>
              </span>
              {activeGame.bestScore > 0 && (
                <span className="play-hud-stat">
                  BEST {activeGame.bestScore.toLocaleString()}
                </span>
              )}
            </div>
          )}

          <div className="top-actions">
            {activeGame && (
              <button
                type="button"
                className={`px-coin-badge${collectPulse ? " pulse" : ""}`}
                onClick={handleOpenSettings}
                title={`Level ${activeGame.level}: ${activeCount}/${activeTarget} ${activeGame.collectiblePlural}`}
                aria-label={`${activeCount} of ${activeTarget} ${activeGame.collectiblePlural} collected`}
              >
                <img
                  src={activeGame.collectibleIcon}
                  alt=""
                  className="px-img"
                  width={20}
                  height={20}
                />
                <span>
                  {activeCount}/{activeTarget}
                </span>
                <span className="px-badge-div">
                  {progression.unlockedLevels.length}/6
                </span>
              </button>
            )}
            <button
              type="button"
              className="px-icon-btn"
              aria-label="open arcade menu and settings"
              onClick={handleOpenSettings}
            >
              <img
                src={RETRO_ASSETS.questAvailable}
                alt=""
                className="px-img"
                width={18}
                height={24}
              />
              <span>MENU</span>
            </button>
            <button
              type="button"
              className="px-toggle-btn"
              aria-label={muted ? "unmute sound" : "mute sound"}
              aria-pressed={!muted}
              onClick={handleToggleMute}
            >
              <span>SFX</span>
              <img
                src={muted ? RETRO_ASSETS.toggleOff : RETRO_ASSETS.toggleOn}
                alt=""
                className="px-img"
                width={44}
                height={26}
              />
            </button>
          </div>
        </header>

        {/* Level Unlock / Final Victory Toast */}
        {unlockNotice && (
          <div
            className={`px-panel px-unlock-toast${unlockNotice.isFinal ? " victory" : ""}`}
            role="status"
            aria-live="polite"
          >
            <img
              src={unlockNotice.icon}
              alt=""
              className="px-img"
              width={36}
              height={36}
            />
            <div className="px-unlock-copy">
              <div className="px-unlock-title">{unlockNotice.title}</div>
              <div className="px-unlock-sub">{unlockNotice.subtitle}</div>
            </div>
            {unlockNotice.targetLevel && (
              <button
                type="button"
                className="px-btn px-btn-sm"
                onClick={() => {
                  const targetIdx = library.findIndex(
                    (g) => g.level === unlockNotice.targetLevel
                  );
                  setUnlockNotice(null);
                  if (targetIdx >= 0) {
                    handleLaunchFromHome(targetIdx);
                  }
                }}
              >
                PLAY LVL {unlockNotice.targetLevel} &rarr;
              </button>
            )}
            <button
              type="button"
              className="px-close-btn"
              aria-label="dismiss notification"
              onClick={() => setUnlockNotice(null)}
            />
          </div>
        )}

        {/* HOMESCREEN / MAIN MENU: Choose Arcade Mode (6 Games) or Story Mode (6 Chapters) */}
        <section className="state s-home">
          <div className="host">
            <div className="mode-switch-row" role="tablist" aria-label="Choose game mode">
              <button
                type="button"
                role="tab"
                aria-selected="true"
                className="mode-tab-btn active"
              >
                ARCADE
              </button>
              <button
                type="button"
                role="tab"
                aria-selected="false"
                className="mode-tab-btn"
                onClick={handleEnterStory}
              >
                STORY MODE
              </button>
            </div>

            <div className="home-meta-row">
              <span className="step">
                LVL {String(activeGame?.level || 1).padStart(2, "0")}/
                {String(library.length || 6).padStart(2, "0")}
              </span>
              <span className="home-meta-sep" aria-hidden="true">&middot;</span>
              <span className="home-meta-text">
                {activeGame?.card?.genre || "runner"}
              </span>
              {activeUnlocked ? (
                <>
                  <span className="hearts-row" aria-label="arcade score rank">
                    {activeHearts.map((hs, idx) => (
                      <img
                        key={idx}
                        src={
                          hs === "full"
                            ? RETRO_ASSETS.heartFull
                            : hs === "half"
                            ? RETRO_ASSETS.heartHalf
                            : RETRO_ASSETS.heartEmpty
                        }
                        alt=""
                        className="px-img"
                        width={16}
                        height={14}
                      />
                    ))}
                  </span>
                  {activeCompleted && (
                    <span className="home-done-tag">CLEARED</span>
                  )}
                  {activeGame && activeGame.bestScore > 0 && (
                    <span className="home-meta-text home-best-stat">
                      BEST {activeGame.bestScore.toLocaleString()}
                    </span>
                  )}
                </>
              ) : (
                <span className="home-lock-tag">LOCKED</span>
              )}
            </div>

            <div className="say" aria-live="polite">
              {(activeGame ? activeGame.title : "foxfire run").toUpperCase()}
            </div>

            {activeGame && (
              <div className="home-quest-strip">
                <img
                  src={
                    activeUnlocked || !prevSpec
                      ? activeGame.collectibleIcon
                      : prevSpec.collectibleIcon
                  }
                  alt=""
                  className="px-img"
                  width={28}
                  height={28}
                />
                <div className="home-quest-body">
                  <div className="home-quest-label">
                    {activeUnlocked ? (
                      <>
                        <span>
                          {activeGame.collectiblePlural.toUpperCase()}{" "}
                          {activeCount}/{activeTarget}
                        </span>
                        <span className="home-quest-goal">
                          {activeGame.level === 6
                            ? activeCompleted
                              ? "MASTERED"
                              : "FINAL GOAL"
                            : activeCompleted
                            ? `LVL ${activeGame.level + 1} OPEN`
                            : `UNLOCK LVL ${activeGame.level + 1}`}
                        </span>
                      </>
                    ) : prevSpec ? (
                      <>
                        <span>
                          NEED {prevSpec.required}{" "}
                          {prevSpec.collectiblePlural.toUpperCase()} (LVL{" "}
                          {prevSpec.level})
                        </span>
                        <span className="home-quest-goal">
                          {prevCount}/{prevSpec.required}
                        </span>
                      </>
                    ) : null}
                  </div>
                  <div className="px-step-bar" aria-hidden="true">
                    <div
                      className={`px-step-bar-fill${activeCompleted ? " done" : ""}`}
                      style={{
                        width: `${activeUnlocked ? activePct : prevPct}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="home-tagline">
              {activeGame?.card?.tagline || "retro pixel-art arcade cabinet"}
            </div>

            <div className="row">
              {activeUnlocked || !activeGame ? (
                <button
                  type="button"
                  className="px-btn"
                  onClick={() => handleLaunchFromHome()}
                >
                  PLAY LVL {activeGame?.level || 1} &rsaquo;
                </button>
              ) : (
                <button type="button" className="px-btn" disabled>
                  LOCKED ({prevCount}/{prevSpec?.required || 0})
                </button>
              )}
              {library.length > 1 && (
                <div className="arrows">
                  <button
                    type="button"
                    className="px-slot"
                    aria-label="previous level"
                    onClick={() => {
                      humController.playChime("select");
                      setActiveGameIdx(
                        (prev) => (prev - 1 + library.length) % library.length
                      );
                    }}
                  >
                    &lsaquo;
                  </button>
                  <button
                    type="button"
                    className="px-slot"
                    aria-label="next level"
                    onClick={() => {
                      humController.playChime("select");
                      setActiveGameIdx((prev) => (prev + 1) % library.length);
                    }}
                  >
                    &rsaquo;
                  </button>
                </div>
              )}
              <button
                type="button"
                className="px-slot"
                aria-label="level select and progression vault"
                onClick={handleOpenSettings}
              >
                <img
                  src={RETRO_ASSETS.questAvailable}
                  alt=""
                  className="px-img"
                  width={16}
                  height={22}
                />
              </button>
            </div>
          </div>
        </section>

        {/* PLAY: CRT Arcade Gameplay */}
        <section className="state s-play">
          <div className={`corner l${controlsIdle ? " idle" : ""}`}>
            <button
              type="button"
              className="px-slot-wide"
              onClick={handleBackToHome}
            >
              &larr; HOME
            </button>
            <button
              type="button"
              className="px-slot"
              aria-label="pause and settings"
              onClick={handleOpenSettings}
            >
              <img
                src={RETRO_ASSETS.questAvailable}
                alt=""
                className="px-img"
                width={16}
                height={22}
              />
            </button>
          </div>

          <div className={`corner r${controlsIdle ? " idle" : ""}`}>
            {unlockedGames.length > 1 && (
              <div className="arrows">
                <button
                  type="button"
                  className="px-slot"
                  aria-label="previous game"
                  onClick={() => handleSwitch(-1)}
                >
                  &lsaquo;
                </button>
                <button
                  type="button"
                  className="px-slot"
                  aria-label="next game"
                  onClick={() => handleSwitch(1)}
                >
                  &rsaquo;
                </button>
              </div>
            )}
            {isGameOver && (
              <button
                type="button"
                className="px-btn"
                aria-label="restart game"
                onClick={handlePressStart}
              >
                START &rarr;
              </button>
            )}
          </div>

          {/* Mobile / Tablet Touch Controls */}
          <div className="touch-controls">
            <div className="touch-dpad">
              {(
                [
                  { cls: "up", key: "up", label: "up", sym: "\u25B2" },
                  { cls: "down", key: "down", label: "down", sym: "\u25BC" },
                  { cls: "left", key: "left", label: "left", sym: "\u25C0" },
                  { cls: "right", key: "right", label: "right", sym: "\u25B6" },
                ] as const
              ).map((dir) => (
                <button
                  key={dir.key}
                  type="button"
                  className={`px-slot ${dir.cls}`}
                  aria-label={dir.label}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                    setTouchBtn(dir.key, true);
                  }}
                  onPointerUp={() => setTouchBtn(dir.key, false)}
                  onPointerCancel={() => setTouchBtn(dir.key, false)}
                  onLostPointerCapture={() => setTouchBtn(dir.key, false)}
                >
                  {dir.sym}
                </button>
              ))}
            </div>
            <div className="touch-ab">
              <button
                type="button"
                className="touch-sprite-btn"
                aria-label="button b"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  setTouchBtn("b", true);
                }}
                onPointerUp={() => setTouchBtn("b", false)}
                onPointerCancel={() => setTouchBtn("b", false)}
                onLostPointerCapture={() => setTouchBtn("b", false)}
              >
                <img
                  src={RETRO_ASSETS.gamepadB}
                  alt="B"
                  className="px-img"
                  width={54}
                  height={64}
                />
              </button>
              <button
                type="button"
                className="touch-sprite-btn"
                aria-label="button a"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  setTouchBtn("a", true);
                }}
                onPointerUp={() => setTouchBtn("a", false)}
                onPointerCancel={() => setTouchBtn("a", false)}
                onLostPointerCapture={() => setTouchBtn("a", false)}
              >
                <img
                  src={RETRO_ASSETS.gamepadA}
                  alt="A"
                  className="px-img"
                  width={54}
                  height={64}
                />
              </button>
            </div>
          </div>
        </section>

        {/* SWITCH: Cartridge Swap Animation */}
        <section className="state s-switch">
          <div className="host">
            <div className="px-dialogue-box" aria-live="polite">
              <div className="px-dialogue-tab">NEXT UP</div>
              <div className="px-dialogue-body">
                <div className="switch-title">
                  {(switchTargetGame?.title || "comet pop").toUpperCase()}
                </div>
                <div className="switch-sub">
                  {(switchTargetGame?.card?.genre || "arcade").toUpperCase()} &middot;{" "}
                  {(switchTargetGame?.card?.vibe || "sunset").toUpperCase()} VIBE
                </div>
              </div>
            </div>
            <div className="arrows">
              <button
                type="button"
                className={`px-slot${switchDir === -1 ? " on" : ""}`}
                aria-label="previous"
                onClick={() => handleSwitch(-1)}
              >
                &larr;
              </button>
              <button
                type="button"
                className={`px-slot${switchDir === 1 ? " on" : ""}`}
                aria-label="next"
                onClick={() => handleSwitch(1)}
              >
                &rarr;
              </button>
            </div>
          </div>
        </section>

        {/* Retro Settings / Pause / Game Info & Controls Modal */}
        {showSettings && (
          <div
            className="px-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="arcade menu and settings"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseSettings();
            }}
          >
            <div className="px-panel px-modal">
              <div className="px-modal-head">
                <div className="px-modal-title-wrap">
                  <img
                    src={RETRO_ASSETS.invader}
                    alt=""
                    className="px-img"
                    width={28}
                    height={23}
                  />
                  <span>{appState === "play" ? "PAUSE / MENU" : "ARCADE MENU"}</span>
                </div>
                <button
                  type="button"
                  className="px-close-btn"
                  aria-label="close menu"
                  onClick={handleCloseSettings}
                />
              </div>

              <div className="px-dialogue-box px-modal-card">
                <div className="px-dialogue-tab">
                  LEVEL {String(activeGame?.level || 1).padStart(2, "0")}
                </div>
                <div className="px-dialogue-body">
                  <div className="px-modal-game-title">
                    {(activeGame?.title || "FOXFIRE RUN").toUpperCase()}
                  </div>
                  <div className="px-modal-game-meta">
                    <span>
                      {(activeGame?.card?.genre || "runner").toUpperCase()} &middot;{" "}
                      {(activeGame?.card?.vibe || "sunset").toUpperCase()}
                    </span>
                    <span className="hearts-row">
                      {activeHearts.map((hs, idx) => (
                        <img
                          key={idx}
                          src={
                            hs === "full"
                              ? RETRO_ASSETS.heartFull
                              : hs === "half"
                              ? RETRO_ASSETS.heartHalf
                              : RETRO_ASSETS.heartEmpty
                          }
                          alt=""
                          className="px-img"
                          width={18}
                          height={16}
                        />
                      ))}
                      <span>BEST {(activeGame?.bestScore || 0).toLocaleString()}</span>
                    </span>
                  </div>
                  <div className="px-modal-tagline">
                    {activeGame
                      ? `${activeGame.collectiblePlural.toUpperCase()}: ${activeCount}/${activeTarget} · ${
                          activeGame.card?.tagline || ""
                        }`
                      : "retro pixel-art arcade cabinet"}
                  </div>
                </div>
              </div>

              {allLevelsCleared && (
                <div className="px-victory-banner">
                  <img
                    src={RETRO_ASSETS.collectibleCrown}
                    alt=""
                    className="px-img"
                    width={28}
                    height={28}
                  />
                  <span>
                    ARCADE MASTERED! ALL 6 LEVELS &amp; FINAL OBJECTIVE COMPLETE!
                  </span>
                </div>
              )}

              <div className="px-controls-grid">
                <div className="px-controls-label">
                  LEVEL PROGRESSION &middot; {progression.unlockedLevels.length}/6 UNLOCKED &middot;{" "}
                  {progression.completedLevels.length}/6 CLEARED
                </div>
                <div className="px-vault-list">
                  {library.map((item, idx) => {
                    const unlocked = isGameUnlocked(item);
                    const completed = progression.completedLevels.includes(item.level);
                    const count = getCollectibleCount(
                      progression,
                      item.collectibleKey
                    );
                    const pct = Math.min(
                      100,
                      Math.round((count / item.requiredCollectibles) * 100)
                    );
                    const isCurrent = idx === activeGameIdx;
                    const reqPrev =
                      item.level > 1 ? getLevelSpec(item.level - 1) : undefined;
                    return (
                      <div
                        key={item.id}
                        className={`px-vault-row${unlocked ? "" : " locked"}${
                          completed ? " completed" : ""
                        }`}
                      >
                        <img
                          src={item.collectibleIcon}
                          alt={item.collectibleName}
                          className="px-img px-vault-icon"
                          width={28}
                          height={28}
                        />
                        <div className="px-vault-info">
                          <span className="px-vault-title">
                            LVL {item.level} &middot; {item.title.toUpperCase()}
                            {completed ? " ★" : ""}
                          </span>
                          <span className="px-vault-sub">
                            {count}/{item.requiredCollectibles}{" "}
                            {item.collectiblePlural.toUpperCase()}
                            {!unlocked && reqPrev
                              ? ` · NEED ${reqPrev.required} ${reqPrev.collectiblePlural.toUpperCase()} IN LVL ${reqPrev.level}`
                              : item.level === 6
                              ? completed
                                ? " · VICTORY!"
                                : " · FINAL GOAL"
                              : completed
                              ? " · CLEARED"
                              : ` · UNLOCKS LVL ${item.level + 1}`}
                          </span>
                          <div className="px-step-bar vault" aria-hidden="true">
                            <div
                              className={`px-step-bar-fill${completed ? " done" : ""}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        {unlocked ? (
                          <button
                            type="button"
                            className={`px-slot-wide px-vault-btn${isCurrent ? " on" : ""}`}
                            onClick={() => {
                              setActiveGameIdx(idx);
                              handleLaunchFromHome(idx);
                            }}
                          >
                            {isCurrent && appState === "play"
                              ? "ACTIVE"
                              : "PLAY"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="px-slot-wide px-vault-btn"
                            onClick={() => {
                              humController.playChime("select");
                              setActiveGameIdx(idx);
                              handleCloseSettings();
                            }}
                          >
                            LOCKED
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-controls-grid">
                <div className="px-controls-label">CONTROLS</div>
                <div className="px-controls-row">
                  <span className="px-key-group">
                    <img src={RETRO_ASSETS.keyW} alt="W" className="px-img" width={26} height={32} />
                    <img src={RETRO_ASSETS.keyA} alt="A" className="px-img" width={26} height={32} />
                    <img src={RETRO_ASSETS.keyS} alt="S" className="px-img" width={26} height={32} />
                    <img src={RETRO_ASSETS.keyD} alt="D" className="px-img" width={26} height={32} />
                    <span>MOVE</span>
                  </span>
                  <span className="px-key-group">
                    <img src={RETRO_ASSETS.keySpace} alt="SPACE" className="px-img" width={78} height={26} />
                    <img src={RETRO_ASSETS.gamepadA} alt="A" className="px-img" width={22} height={26} />
                    <span>ACTION</span>
                  </span>
                  <span className="px-key-group">
                    <img src={RETRO_ASSETS.gamepadB} alt="B" className="px-img" width={22} height={26} />
                    <span>SPECIAL</span>
                  </span>
                  <span className="px-key-group">
                    <img src={RETRO_ASSETS.keyEsc} alt="ESC" className="px-img" width={42} height={26} />
                    <span>EXIT</span>
                  </span>
                </div>
              </div>

              <div className="px-settings-list">
                <button
                  type="button"
                  className="px-setting-row"
                  aria-pressed={!muted}
                  onClick={handleToggleMute}
                >
                  <span>ARCADE AUDIO &amp; CRT HUM</span>
                  <img
                    src={muted ? RETRO_ASSETS.toggleOff : RETRO_ASSETS.toggleOn}
                    alt={muted ? "OFF" : "ON"}
                    className="px-img"
                    width={48}
                    height={28}
                  />
                </button>

                <button
                  type="button"
                  className="px-setting-row"
                  aria-pressed={parallaxEnabled}
                  onClick={handleToggleParallax}
                >
                  <span>CURSOR CAMERA PARALLAX</span>
                  <img
                    src={parallaxEnabled ? RETRO_ASSETS.checkboxOn : RETRO_ASSETS.checkboxOff}
                    alt={parallaxEnabled ? "ON" : "OFF"}
                    className="px-img"
                    width={26}
                    height={28}
                  />
                </button>

                <button
                  type="button"
                  className="px-setting-row"
                  aria-pressed={paletteSnapEnabled}
                  onClick={handleTogglePaletteSnap}
                >
                  <span>CRT PALETTE QUANTIZE</span>
                  <img
                    src={paletteSnapEnabled ? RETRO_ASSETS.checkboxOn : RETRO_ASSETS.checkboxOff}
                    alt={paletteSnapEnabled ? "ON" : "OFF"}
                    className="px-img"
                    width={26}
                    height={28}
                  />
                </button>
              </div>

              <div className="px-modal-foot">
                {appState === "play" && (
                  <button
                    type="button"
                    className="px-slot-wide"
                    onClick={handleBackToHome}
                  >
                    &larr; HOME
                  </button>
                )}
                <button
                  type="button"
                  className="px-btn"
                  onClick={handleCloseSettings}
                >
                  {appState === "play" ? "RESUME" : "CLOSE"}
                </button>
              </div>
            </div>
          </div>
        )}
        {/* STORY MODE: Separate 6-Chapter Pixel-Art Action Adventure */}
        {appState === "story" && (
          <StoryMode
            onBackToMainMenu={handleBackToHome}
            onSwitchToArcade={() => {
              humController.playChime("select");
              handleBackToHome();
            }}
            muted={muted}
            onToggleMute={handleToggleMute}
          />
        )}
      </div>
    </>
  );
};

export default App;
