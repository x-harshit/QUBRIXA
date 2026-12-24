# QUBRIXA

QUBRIXA is a retro pixel-art arcade game collection with two modes:

1. **Arcade Mode** — An interactive 3D arcade cabinet with 6 classic pixel-art mini-games running on a custom 320x200 indexed-palette CRT engine.
2. **Story Mode (*Shattered Realm*)** — A 6-chapter action platformer where you play as the **Knight** or **Hunter**, explore biomes from the *Forgotten Village* to the *Final Kingdom*, defeat bosses, and reclaim all six seals.

---

## How to Run on Your Local PC

### What You Need
- **Node.js 20 or newer** ([nodejs.org](https://nodejs.org))
- Any modern browser (Chrome, Edge, Firefox, or Safari)

No API keys or databases are required to play.

### 1. Install Dependencies
Open a terminal inside this folder and run:

```bash
npm install
```

### 2. Start the App
```bash
npm run dev
```

Then open your browser to:

```text
http://localhost:8787
```

> Want to use port 3000 instead?
> - **macOS / Linux:** `PORT=3000 npm run dev`
> - **Windows PowerShell:** `$env:PORT=3000; npm run dev`
> - **Windows CMD:** `set PORT=3000 && npm run dev`

### 3. Production Build (Optional)
```bash
npm run build
npm start
```

---

## Included Games

### Arcade Mode
1. **Foxfire Run** — Collect 15 Gold Coins to unlock Level 2.
2. **Comet Pop** — Collect 12 Rubies to unlock Level 3.
3. **Moth Maze** — Collect 12 Diamonds to unlock Level 4.
4. **Brick Bakery** — Collect 15 Magic Crystals to unlock Level 5.
5. **Slime Hop** — Collect 15 Golden Stars to unlock Level 6.
6. **Sky Dodger** — Collect 18 Prism Crowns to complete Arcade Mode.

### Story Mode (6 Chapters)
1. **Forgotten Village** (*Dawn Coin*)
2. **Magic Cliffs** (*Cliff Ruby*)
3. **Dark Forest** (*Forest Diamond*)
4. **Ancient Dungeon** (*Vault Crystal*)
5. **Fallen Fortress** — Boss: **Siege Warden** (*Fortress Star*)
6. **Final Kingdom** — Final Boss: **Overlord Cyclops** (*Crown of Dawn* + Epilogue Ending)

---

## Controls

### Arcade Mode
- **Move / Aim:** `Arrow Keys` or `W A S D` (on-screen D-pad on mobile)
- **Action / Jump / Fire:** `Space`, `Z`, or `J`
- **Special / Dash:** `X` or `K`
- **Restart on Game Over:** `Enter` or click **START →**
- **Switch Game:** `[` / `]` or the `‹` / `›` buttons
- **Menu / Pause:** `M`, `P`, or `Esc`

### Story Mode
- **Move:** `A` / `D` or `Left` / `Right`
- **Jump / Double Jump:** `Space`, `W`, or `Up`
- **Attack / Fire:** `Left Click`, `F`, `J`, `Z`, or `Enter`
- **Special Wave:** `Right Click`, `E`, `Q`, or `C`
- **Dash / Roll:** `Shift`, `K`, or `X`
- **Pause:** `P` or `Esc`
- **Respawn (when fallen):** `R`

---

## Project Structure

```text
QUBRIXA/
├── src/
│   ├── App.tsx                 # Main app shell, menus, and mode switching
│   ├── store/games.ts          # Loads the 6 arcade games & saves high scores
│   ├── story/
│   │   ├── StoryMode.tsx       # Story Mode screens (prologue, hub, HUD, clear, ending)
│   │   ├── storyEngine.ts      # Physics, combat, bosses, levels, and canvas rendering
│   │   ├── storyData.ts        # Chapter info, dialogue, and save/load helpers
│   │   └── storySprites.ts     # Sprite sheet loader and asset map
│   ├── stage/                  # 3D arcade cabinet scene (Three.js)
│   ├── audio/                  # Retro chiptune SFX synthesizer
│   ├── card/                   # Palette, genres, and game presets
│   ├── skin/                   # Cabinet marquee, side art, and colors
│   └── styles/qubrixa.css      # Retro pixel UI styling
├── engine/games/               # The 6 classic arcade games
├── public/                     # Static sprite sheets, icons, and cart host
├── server/index.ts             # Express dev/prod server
├── scripts/                    # Cart host builder & game sync helper
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## Credits

- UI sprites: **Retro UI Kit Lite by Willosuna** (`public/assets/aistudio/`).
- Knight sprite sheets (`2D_SL_Knight_v1.0`) in `public/assets/aistudio/` (license in `public/assets/aistudio/license_a2a32655.txt`).
