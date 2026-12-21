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
