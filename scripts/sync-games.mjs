#!/usr/bin/env node
// scripts/sync-games.mjs — Sync the 6 house games into public/house-games/

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const gamesDir = path.join(rootDir, "engine", "games");
const publicHouseGamesDir = path.join(rootDir, "public", "house-games");

function main() {
  fs.mkdirSync(publicHouseGamesDir, { recursive: true });

  const gameFiles = fs
    .readdirSync(gamesDir)
    .filter((f) => f.endsWith(".js"))
    .sort();

  for (const gf of gameFiles) {
    fs.copyFileSync(
      path.join(gamesDir, gf),
      path.join(publicHouseGamesDir, gf)
    );
  }

  console.log(
    `[sync-games] Synced ${gameFiles.length} house games (${gameFiles.join(", ")}) to public/house-games/.`
  );
}

main();
