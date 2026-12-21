import React, { useEffect, useRef, useState, useCallback } from "react";
import { humController } from "../audio/hum";
import { RETRO_ASSETS } from "../ui/retroAssets";
import {
  STORY_CHAPTERS,
  STORY_EPILOGUE,
  STORY_PROLOGUE,
  loadStorySave,
  loadStorySaveSync,
  resetStorySave,
  saveStorySave,
  type HeroId,
  type StorySaveData,
} from "./storyData";
import {
  StoryGameEngine,
  type StoryHudSnapshot,
  type StoryInputState,
} from "./storyEngine";
import {
  STORY_ASSET_URLS,
  loadStorySprites,
  type StorySpriteBank,
} from "./storySprites";

type StoryScreen = "loading" | "hub" | "prologue" | "play" | "clear" | "ending";

interface StoryModeProps {
  onBackToMainMenu: () => void;
  onSwitchToArcade: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

const EMPTY_HUD: StoryHudSnapshot = {
  chapterId: 1,
  chapterTitle: "Forgotten Village",
  hp: 6,
  maxHp: 6,
  mana: 60,
  maxMana: 100,
  kills: 0,
  orbs: 0,
  elapsedSec: 0,
  checkpointReached: false,
  bossName: null,
  bossHp: 0,
  bossMaxHp: 0,
  bossPhase: 1,
  statusBanner: null,
  relicCollected: false,
  weaponMode: "common",
  attackBonus: 0,
  playerDead: false,
};

function playStorySfx(
  kind:
    | "jump"
    | "attack"
    | "hit"
    | "pickup"
    | "checkpoint"
    | "hurt"
    | "boss"
    | "explosion"
    | "win"
    | "die"
): void {
  if (kind === "jump") humController.playSfx("jump");
  else if (kind === "attack") humController.playSfx("blip", 540);
  else if (kind === "hit") humController.playSfx("hit");
  else if (kind === "pickup") humController.playSfx("coin");
  else if (kind === "checkpoint") humController.playChime("poweron");
  else if (kind === "hurt") humController.playSfx("hurt");
  else if (kind === "boss") humController.playSfx("boom", 110);
  else if (kind === "explosion") humController.playSfx("boom", 160);
  else if (kind === "win") humController.playSfx("win");
  else if (kind === "die") humController.playChime("poweroff");
}

function applyStoryKey(input: StoryInputState, key: string, down: boolean): boolean {
  const k = key.toLowerCase();
  if (k === "arrowleft" || k === "a") {
    input.left = down;
    return true;
  }
  if (k === "arrowright" || k === "d") {
    input.right = down;
    return true;
  }
  if (k === "arrowup" || k === "w") {
    input.up = down;
    input.jump = down;
    return true;
  }
  if (k === "arrowdown" || k === "s") {
    input.down = down;
    return true;
  }
  if (k === " ") {
    input.jump = down;
    return true;
  }
  if (k === "z" || k === "j" || k === "f" || k === "enter") {
    input.attack = down;
    return true;
  }
  if (k === "x" || k === "k" || k === "shift") {
    input.dash = down;
    return true;
  }
  if (k === "c" || k === "e" || k === "q") {
    input.special = down;
    return true;
  }
  return false;
}

export const StoryMode: React.FC<StoryModeProps> = ({
  onBackToMainMenu,
  onSwitchToArcade,
  muted,
  onToggleMute,
}) => {
  const [screen, setScreen] = useState<StoryScreen>("loading");
  const [loadPct, setLoadPct] = useState<number>(0);
  const [save, setSave] = useState<StorySaveData>(() => loadStorySaveSync());
  const [selectedChapter, setSelectedChapter] = useState<number>(1);
  const [prologueIdx, setPrologueIdx] = useState<number>(0);
  const [epilogueIdx, setEpilogueIdx] = useState<number>(0);
  const [hud, setHud] = useState<StoryHudSnapshot>(EMPTY_HUD);
  const [paused, setPaused] = useState<boolean>(false);
  const [scanlines, setScanlines] = useState<boolean>(true);
  const [clearStats, setClearStats] = useState<{
    chapterId: number;
    kills: number;
    elapsedSec: number;
    maxHp: number;
    attackBonus: number;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spriteBankRef = useRef<StorySpriteBank | null>(null);
  const engineRef = useRef<StoryGameEngine | null>(null);
  const rafRef = useRef<number>(0);
  const pausedRef = useRef<boolean>(false);
  pausedRef.current = paused;
  const saveRef = useRef<StorySaveData>(save);
  saveRef.current = save;

  const keyInputRef = useRef<StoryInputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    dash: false,
    special: false,
  });
  const touchInputRef = useRef<StoryInputState>({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    dash: false,
    special: false,
  });
  const mouseInputRef = useRef<{ attack: boolean; special: boolean }>({
    attack: false,
    special: false,
  });

  // Load saved story progress & preload sprite bank
  useEffect(() => {
    let alive = true;
    Promise.all([
      loadStorySave(),
      loadStorySprites((done, total) => {
        if (alive) setLoadPct(Math.round((done / total) * 100));
      }),
    ]).then(([loadedSave, bank]) => {
      if (!alive) return;
      spriteBankRef.current = bank;
      setSave(loadedSave);
      setSelectedChapter(loadedSave.unlockedChapter);
      setScreen(loadedSave.seenPrologue ? "hub" : "prologue");
    });
    return () => {
      alive = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      engineRef.current = null;
    };
  }, []);

  const persistSave = useCallback((next: StorySaveData) => {
    setSave(next);
    saveRef.current = next;
    saveStorySave(next);
  }, []);

  const launchChapter = useCallback(
    (chapterId: number, resumeFromCheckpoint = false) => {
      humController.playChime("coin");
      const cur = saveRef.current;
      const resumeCp =
        resumeFromCheckpoint &&
        cur.lastCheckpoint &&
        cur.lastCheckpoint.chapterId === chapterId
          ? {
              checkpointIdx: cur.lastCheckpoint.checkpointIdx,
              maxHp: cur.lastCheckpoint.maxHp,
              attackBonus: cur.lastCheckpoint.attackBonus,
            }
          : undefined;
      setSelectedChapter(chapterId);
      setClearStats(null);
      setPaused(false);
      keyInputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        attack: false,
        dash: false,
        special: false,
      };
      setScreen("play");
      // Defer engine creation until canvas mounts
      requestAnimationFrame(() => {
        const canvas = canvasRef.current;
        const bank = spriteBankRef.current;
        if (!canvas || !bank) return;
        engineRef.current = new StoryGameEngine(
          canvas,
          bank,
          chapterId,
          saveRef.current.hero,
          {
            onHudUpdate: (snap) => setHud(snap),
            onSfx: (kind) => playStorySfx(kind),
            onCheckpoint: (checkpointIdx, maxHp, attackBonus) => {
              const latest = saveRef.current;
              persistSave({
                ...latest,
                lastCheckpoint: {
                  chapterId,
                  checkpointIdx,
                  maxHp,
                  attackBonus,
                },
              });
            },
            onEnemyKilled: () => {
              const latest = saveRef.current;
              persistSave({
                ...latest,
                totalKills: latest.totalKills + 1,
              });
            },
            onChapterClear: (stats) => {
              const latest = saveRef.current;
              const completed = Array.from(
                new Set([...latest.completedChapters, stats.chapterId])
              ).sort((a, b) => a - b);
              const relics = Array.from(
                new Set([...latest.relics, stats.chapterId])
              ).sort((a, b) => a - b);
              const bestTimesSec = { ...latest.bestTimesSec };
              const prevBest = bestTimesSec[stats.chapterId];
              if (!prevBest || stats.elapsedSec < prevBest) {
                bestTimesSec[stats.chapterId] = stats.elapsedSec;
              }
              const nextUnlocked = Math.min(
                6,
                Math.max(latest.unlockedChapter, stats.chapterId + 1)
              );
              persistSave({
                ...latest,
                unlockedChapter: nextUnlocked,
                completedChapters: completed,
                relics,
                bestTimesSec,
                storyFinished: latest.storyFinished || stats.chapterId === 6,
                lastCheckpoint:
                  latest.lastCheckpoint?.chapterId === stats.chapterId
                    ? null
                    : latest.lastCheckpoint,
              });
              setClearStats(stats);
              setTimeout(() => {
                if (stats.chapterId === 6) {
                  setEpilogueIdx(0);
                  setScreen("ending");
                } else {
                  setScreen("clear");
                }
              }, 900);
            },
          },
          resumeCp
        );
      });
    },
    [persistSave]
  );

  // Main 60Hz loop while playing
  useEffect(() => {
    if (screen !== "play") {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    let last = performance.now();
    const tick = (now: number) => {
      rafRef.current = requestAnimationFrame(tick);
      const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
      last = now;

      const eng = engineRef.current;
      if (!eng) return;

      eng.setPaused(pausedRef.current);
      const k = keyInputRef.current;
      const t = touchInputRef.current;
      const m = mouseInputRef.current;
      eng.step(dt, {
        left: k.left || t.left,
        right: k.right || t.right,
        up: k.up || t.up,
        down: k.down || t.down,
        jump: k.jump || t.jump,
        attack: k.attack || t.attack || m.attack,
        dash: k.dash || t.dash,
        special: k.special || t.special || m.special,
      });
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [screen]);

  // Keyboard bindings
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (screen === "prologue") {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (prologueIdx + 1 < STORY_PROLOGUE.length) {
            setPrologueIdx((i) => i + 1);
            humController.playChime("select");
          } else {
            persistSave({ ...saveRef.current, seenPrologue: true });
            setScreen("hub");
          }
        } else if (e.key === "Escape") {
          persistSave({ ...saveRef.current, seenPrologue: true });
          setScreen("hub");
        }
        return;
      }

      if (screen === "play") {
        if (e.key === "Escape" || e.key.toLowerCase() === "p") {
          e.preventDefault();
          setPaused((prev) => !prev);
          humController.playChime("select");
          return;
        }
        if (e.key.toLowerCase() === "r" && hud.playerDead) {
          e.preventDefault();
          engineRef.current?.respawnAtCheckpoint();
          return;
        }
        if (applyStoryKey(keyInputRef.current, e.key, true)) {
          e.preventDefault();
        }
      }
    };

    const onUp = (e: KeyboardEvent) => {
      applyStoryKey(keyInputRef.current, e.key, false);
    };

    const onMouseUp = (e: PointerEvent | MouseEvent) => {
      if (e.button === 0) mouseInputRef.current.attack = false;
      if (e.button === 2) mouseInputRef.current.special = false;
    };

    const onBlur = () => {
      keyInputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        attack: false,
        dash: false,
        special: false,
      };
      touchInputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        attack: false,
        dash: false,
        special: false,
      };
      mouseInputRef.current = { attack: false, special: false };
    };

    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("pointerup", onMouseUp);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("pointerup", onMouseUp);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [screen, prologueIdx, persistSave, hud.playerDead]);

  useEffect(() => {
    if (paused || hud.playerDead || screen !== "play") {
      mouseInputRef.current = { attack: false, special: false };
      touchInputRef.current = {
        left: false,
        right: false,
        up: false,
        down: false,
        jump: false,
        attack: false,
        dash: false,
        special: false,
      };
    }
  }, [paused, hud.playerDead, screen]);

  const setTouch = (field: keyof StoryInputState, down: boolean) => {
    touchInputRef.current[field] = down;
  };

  const handleSelectHero = (hero: HeroId) => {
    humController.playChime("select");
    persistSave({ ...saveRef.current, hero });
  };

  const activeChapter =
    STORY_CHAPTERS.find((c) => c.id === selectedChapter) || STORY_CHAPTERS[0];
  const hasResumeCheckpoint =
    save.lastCheckpoint && save.lastCheckpoint.chapterId === selectedChapter;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const manaPct = Math.max(0, Math.min(100, (hud.mana / Math.max(1, hud.maxMana)) * 100));
  const bossPct =
    hud.bossMaxHp > 0
      ? Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100))
      : 0;

  return (
    <div className="story-shell" role="region" aria-label="QUBRIXA Story Mode">
      {/* Top Story Navigation Bar */}
      <header className="story-topbar">
        <div className="story-topbar-left">
          <button
            type="button"
            className="px-icon-btn"
            onClick={() => {
              humController.playChime("select");
              if (screen === "play") {
                setPaused(false);
                setScreen("hub");
              } else {
                onBackToMainMenu();
              }
            }}
          >
            <span>{screen === "play" ? "\u2039 CHAPTERS" : "\u2039 MAIN MENU"}</span>
          </button>
          <span className="story-brand-title">
            STORY MODE · {activeChapter.title.toUpperCase()}
          </span>
        </div>

        <div className="story-topbar-right">
          <button
            type="button"
            className="px-icon-btn"
            onClick={onSwitchToArcade}
          >
            <span>ARCADE</span>
          </button>
          <button
            type="button"
            className="px-icon-btn"
            onClick={() => setScanlines((s) => !s)}
            aria-pressed={scanlines}
          >
            <span>CRT {scanlines ? "ON" : "OFF"}</span>
          </button>
          <button
            type="button"
            className="px-toggle-btn"
            aria-label={muted ? "unmute sound" : "mute sound"}
            aria-pressed={!muted}
            onClick={onToggleMute}
          >
            <span>SFX</span>
            <img
              src={muted ? RETRO_ASSETS.toggleOff : RETRO_ASSETS.toggleOn}
              alt=""
              className="px-img"
              width={40}
              height={24}
            />
          </button>
        </div>
      </header>

      {/* Main CRT Viewport Container */}
      <div className="story-stage">
        {/* LOADING SCREEN */}
        {screen === "loading" && (
          <div className="story-center-card px-panel">
            <div className="story-card-title">LOADING STORY REALM…</div>
            <div className="px-bar" aria-hidden="true">
              <div className="px-bar-track">
                <div className="px-bar-fill" style={{ width: `${loadPct}%` }} />
              </div>
            </div>
            <div className="story-muted">{loadPct}% ASSETS READY</div>
          </div>
        )}

        {/* PROLOGUE INTRO */}
        {screen === "prologue" && (
          <div className="story-cutscene">
            <div className="story-cutscene-bg" aria-hidden="true">
              <img src={STORY_ASSET_URLS.bg1} alt="" className="story-bg-layer" />
              <img src={STORY_ASSET_URLS.bg2} alt="" className="story-bg-layer" />
              <img src={STORY_ASSET_URLS.bg3} alt="" className="story-bg-layer story-bg-low" />
              <img src={STORY_ASSET_URLS.bg4} alt="" className="story-bg-layer story-bg-low" />
            </div>

            <div className="story-cutscene-actors" aria-hidden="true">
              <div className="story-sprite-preview knight-idle-preview" />
            </div>

            <div className="px-dialogue-box story-dialogue">
              <div className="px-dialogue-tab">
                {STORY_PROLOGUE[prologueIdx].badge}
              </div>
              <div className="px-dialogue-body">
                <div className="story-dlg-speaker">
                  {STORY_PROLOGUE[prologueIdx].speaker}
                </div>
                <p className="story-dlg-text">
                  {STORY_PROLOGUE[prologueIdx].text}
                </p>
              </div>
            </div>

            <div className="story-cutscene-actions">
              <button
                type="button"
                className="px-slot-wide"
                onClick={() => {
                  persistSave({ ...saveRef.current, seenPrologue: true });
                  setScreen("hub");
                }}
              >
                SKIP INTRO
              </button>
              <button
                type="button"
                className="px-btn"
                onClick={() => {
                  humController.playChime("select");
                  if (prologueIdx + 1 < STORY_PROLOGUE.length) {
                    setPrologueIdx((i) => i + 1);
                  } else {
                    persistSave({ ...saveRef.current, seenPrologue: true });
                    setScreen("hub");
                  }
                }}
              >
                {prologueIdx + 1 < STORY_PROLOGUE.length
                  ? "NEXT \u203A"
                  : "BEGIN JOURNEY \u203A"}
              </button>
            </div>
          </div>
        )}

        {/* CHAPTER SELECT / HERO PICKER HUB */}
        {screen === "hub" && (
          <div className="story-hub">
            <div className="story-hub-bg" aria-hidden="true">
              <img src={STORY_ASSET_URLS.bg1} alt="" className="story-bg-layer" />
              <img src={STORY_ASSET_URLS.bg2} alt="" className="story-bg-layer" />
              <img src={STORY_ASSET_URLS.bg3} alt="" className="story-bg-layer story-bg-low" />
              <img src={STORY_ASSET_URLS.bg4} alt="" className="story-bg-layer story-bg-low" />
            </div>

            <div className="story-hub-grid">
              {/* Left Column: Title, Hero Select & Active Chapter Briefing */}
              <div className="px-panel story-hub-brief">
                <div className="story-kicker">
                  QUBRIXA ADVENTURE · {save.relics.length}/6 SEALS · {save.totalKills} DEFEATED
                </div>
                <h1 className="story-title">SHATTERED REALM</h1>

                <div className="story-hero-row">
                  <button
                    type="button"
                    className={`story-hero-btn${save.hero === "knight" ? " active" : ""}`}
                    onClick={() => handleSelectHero("knight")}
                  >
                    <span className="story-hero-name">KNIGHT</span>
                    <span className="story-hero-sub">Sword Combo · Wave</span>
                  </button>
                  <button
                    type="button"
                    className={`story-hero-btn${save.hero === "hunter" ? " active" : ""}`}
                    onClick={() => handleSelectHero("hunter")}
                  >
                    <span className="story-hero-name">HUNTER</span>
                    <span className="story-hero-sub">Blaster · Blue Bolt</span>
                  </button>
                </div>

                <div className="story-chapter-detail">
                  <img
                    src={activeChapter.relicIcon}
                    alt={activeChapter.relicName}
                    className="px-img"
                    width={36}
                    height={36}
                  />
                  <div>
                    <div className="story-ch-name">
                      CH {activeChapter.id}: {activeChapter.title.toUpperCase()}
                    </div>
                    <div className="story-ch-sub">{activeChapter.subtitle}</div>
                    <div className="story-ch-meta">
                      {activeChapter.biome}
                      {activeChapter.bossName ? ` · Boss: ${activeChapter.bossName}` : ""}
                      {save.bestTimesSec[activeChapter.id]
                        ? ` · Best ${save.bestTimesSec[activeChapter.id]}s`
                        : ""}
                    </div>
                  </div>
                </div>

                <div className="story-hub-actions">
                  <button
                    type="button"
                    className="px-btn"
                    onClick={() => launchChapter(selectedChapter, false)}
                  >
                    PLAY CH {selectedChapter} &rsaquo;
                  </button>
                  {hasResumeCheckpoint && (
                    <button
                      type="button"
                      className="px-slot-wide"
                      onClick={() => launchChapter(selectedChapter, true)}
                    >
                      CONTINUE CP
                    </button>
                  )}
                  <button
                    type="button"
                    className="px-slot-wide"
                    onClick={() => {
                      setPrologueIdx(0);
                      setScreen("prologue");
                    }}
                  >
                    INTRO
                  </button>
                </div>

                <div className="story-controls-hint">
                  A/D Move &middot; Space/W Jump (x2) &middot; Left Click / F Attack &middot; Right Click / E Special &middot; Shift Dash &middot; P Pause
                </div>
              </div>

              {/* Right Column: 6 Connected Chapters */}
              <div className="px-panel story-chapter-list">
                <div className="story-list-head">
                  <span>CHAPTERS ({save.completedChapters.length}/6 CLEARED)</span>
                  <button
                    type="button"
                    className="story-reset-link"
                    onClick={() => {
                      if (!confirmReset) {
                        setConfirmReset(true);
                        setTimeout(() => setConfirmReset(false), 3500);
                      } else {
                        const fresh = resetStorySave();
                        setSave(fresh);
                        setSelectedChapter(1);
                        setConfirmReset(false);
                      }
                    }}
                  >
                    {confirmReset ? "CLICK TO CONFIRM RESET" : "RESET SAVE"}
                  </button>
                </div>

                {STORY_CHAPTERS.map((ch) => {
                  const unlocked = ch.id <= save.unlockedChapter;
                  const cleared = save.completedChapters.includes(ch.id);
                  const active = ch.id === selectedChapter;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      disabled={!unlocked}
                      className={`story-ch-row${active ? " active" : ""}${
                        cleared ? " cleared" : ""
                      }${!unlocked ? " locked" : ""}`}
                      onClick={() => {
                        humController.playChime("select");
                        setSelectedChapter(ch.id);
                      }}
                    >
                      <img
                        src={ch.relicIcon}
                        alt=""
                        className="px-img"
                        width={26}
                        height={26}
                      />
                      <div className="story-ch-row-info">
                        <span className="story-ch-row-title">
                          {ch.id}. {ch.title}
                        </span>
                        <span className="story-ch-row-sub">
                          {unlocked
                            ? ch.bossName
                              ? `${ch.relicName} · Boss: ${ch.bossName}`
                              : ch.relicName
                            : `Clear Ch ${ch.id - 1} to unlock`}
                        </span>
                      </div>
                      <span className="story-ch-status">
                        {cleared ? "CLEARED" : unlocked ? "OPEN" : "LOCKED"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ACTIVE GAMEPLAY CANVAS */}
        {screen === "play" && (
          <div className="story-play-wrap">
            <canvas
              ref={canvasRef}
              className="story-canvas"
              width={480}
              height={270}
              onPointerDown={(e) => {
                if (pausedRef.current || hud.playerDead) return;
                if (e.pointerType === "touch") return;
                if (e.button === 0) {
                  e.preventDefault();
                  mouseInputRef.current.attack = true;
                } else if (e.button === 2) {
                  e.preventDefault();
                  mouseInputRef.current.special = true;
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
            />
            {scanlines && <div className="story-scanlines" aria-hidden="true" />}

            {/* Player HP & Mana HUD */}
            <div className="story-hud">
              <div className="story-hud-left">
                <div className="story-meter-wrap">
                  <img
                    src={STORY_ASSET_URLS.healthBarHud}
                    alt="HP"
                    className="px-img story-hud-frame"
