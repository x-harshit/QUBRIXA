import type { VibeName } from "./vibes";

export type GenreName = "runner" | "shooter" | "maze" | "breakout" | "platformer" | "dodger";

export const GENRE_LIST: GenreName[] = [
  "runner",
  "shooter",
  "maze",
  "breakout",
  "platformer",
  "dodger",
];

export interface GenrePreset {
  genre: GenreName;
  defaultTitle: string;
  defaultTagline: string;
  defaultHero: { description: string; short: string };
  defaultEnemy: { description: string; behaviour: string };
  defaultEnemies: Array<{ description: string; behaviour: string }>;
  defaultCollectible: string;
  defaultTwist: string;
  defaultMechanics: string[];
  defaultWinLose: string;
  defaultArt: { scene: string; hero_pose: string };
  defaultVibe: VibeName;
}

export const GENRE_PRESETS: Record<GenreName, GenrePreset> = {
  runner: {
    genre: "runner",
    defaultTitle: "FOXFIRE RUN",
    defaultTagline: "outrun the dusk, grab every star",
    defaultHero: {
      description: "a small orange fox in a tiny blue scarf with white-tipped tail",
      short: "fox",
    },
    defaultEnemy: {
      description: "rolling boulders",
      behaviour: "roll in from the right, faster over time",
    },
    defaultEnemies: [
      {
        description: "rolling boulders",
        behaviour: "roll in from the right, faster over time",
      },
      {
        description: "swooper drones",
        behaviour: "dive at mid-air height to test jump timing",
      },
    ],
    defaultCollectible: "stars",
    defaultTwist: "double jump",
    defaultMechanics: ["double jump + fast-fall slam", "B: scarf surge dash"],
    defaultWinLose: "3 hits and you're out; score = distance + stars",
    defaultArt: {
      scene: "sunset dither sky, pine ridge silhouettes, starlit turf",
      hero_pose: "mid-leap, scarf flying",
    },
    defaultVibe: "sunset",
  },
  shooter: {
    genre: "shooter",
    defaultTitle: "COMET POP",
    defaultTagline: "blast through the jelly nebula",
    defaultHero: {
      description: "a stubby retro starfighter with glowing wings and twin thrusters",
      short: "starfighter",
    },
    defaultEnemy: {
      description: "wobbly space jellies",
      behaviour: "swoop down in sine-wave formations and fire sparks",
    },
    defaultEnemies: [
      {
        description: "wobbly space jellies",
        behaviour: "swoop down in sine-wave formations and fire sparks",
      },
      {
        description: "armored dreadnoughts",
        behaviour: "cruise across top lane taking 5 hits and firing 3-way bursts",
      },
    ],
    defaultCollectible: "power cells",
    defaultTwist: "spread shot",
    defaultMechanics: ["spread shot waves", "B: nova pulse clears enemy shots"],
    defaultWinLose: "3 hits and you're out; clear waves for bonus points",
    defaultArt: {
      scene: "deep nebula sky, ringed planets, drifting starfield",
      hero_pose: "banking upwards, lasers firing",
    },
    defaultVibe: "cosmic",
  },
  maze: {
    genre: "maze",
    defaultTitle: "MOTH MAZE",
    defaultTagline: "chase the glow, dodge the ghosts",
    defaultHero: {
      description: "a fluffy lunar moth with glowing antennae and patterned wings",
      short: "moth",
    },
    defaultEnemy: {
      description: "grumpy ghosts",
      behaviour: "patrol intersections and chase when close",
    },
    defaultEnemies: [
      {
        description: "grumpy ghosts",
        behaviour: "patrol intersections and chase when close",
      },
      {
