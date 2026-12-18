export function create(engine, card) {
  const P = card?.engine_palette || { bg: 2, fg: 25, accent1: 9, accent2: 10, ui: 7 };
  const heroName = String(card?.hero?.short || "FOX").slice(0, 10).toUpperCase();
  const sp = (rows, pal) => engine.sprite(rows.join("\n"), pal);

  // 16x13 Fox-in-scarf sprite (dark outline, 2-frame run stride + jump pose)
  const heroPal = { o: 16, r: P.accent1, d: P.fg, w: 7, k: 16, s: 12 };
  const heroRun1 = sp([
    "..........o..o..", ".........oro.oro", ".........orrrrro", "........ordkrrwo", "........orrrrwwk",
    ".oo.....owwwwwo.", "orro...ossssso..", "ordro.orrsrrrdo.", ".owrrrorrrrrrdo.", "..owrrrrrrrrddo.",
    "...ooddddddddoo.", "....orro..orro..", "....ooo...ooo...",
  ], heroPal);
  const heroRun2 = sp([
    "..........o..o..", ".........oro.oro", ".........orrrrro", "........ordkrrwo", "........orrrrwwk",
    ".oo.....owwwwwo.", ".orro..osssssso.", ".ordroorrsrrrdo.", "..owrrorrrrrrdo.", "...owrrrrrrrddo.",
    "....oodddddddoo.", "...orro....orro.", "...ooo.....ooo..",
  ], heroPal);
  const heroJump = sp([
    ".........o..o...", "........oro.oro.", "........orrrrro.", ".......ordkrrwo.", ".ooo...orrrrwwk.",
    "osssso.owwwwwo..", ".ooossorrrrrrdo.", ".orrddrrrrrrrdo.", "..owrrrrrrrrddo.", "...ooddddddddoo.",
    "..orro.....orro.", "..ooo......ooo..", "................",
  ], heroPal);

  // 10x10 Rolling boulder (2-frame tumble), stacked spike crate, hovering plasma drone, 8x8 spinning coin
  const bldPal = { o: 16, b: 5, d: 21, l: 6, w: 7, r: P.fg };
  const boulder1 = sp([
    "..oooooo..", ".obllllbo.", "oblwwllbdo", "obllllbddo", "obbrlbbddo",
    "obbrrbbddo", "obbbbbdddo", ".obdddddo.", "..oooooo..", "..........",
  ], bldPal);
  const boulder2 = sp([
    "..oooooo..", ".obddddbo.", "obdllllbdo", "oblwwllbdd", "obllllbbrr",
    "obbbbbbrro", "obddddbbbo", ".obbbbbbo.", "..oooooo..", "..........",
  ], bldPal);
  const crateSpr = sp([
    "oooooooooo", "obwwwwwwbo", "obwrrrrwbo", "obwrwwrwbo", "obwrrrrwbo",
    "obwrwwrwbo", "obwrrrrwbo", "obwwwwwwbo", "obbbbbbbbo", "oooooooooo",
  ], { o: 16, b: P.fg, w: P.accent2, r: 4 });
  const dronePal = { o: 16, b: P.fg, c: P.accent1, w: 7, r: 8 };
  const drone1 = sp(["ooo......ooo", "occco..occco", ".oobbbbbboo.", "..obwrrwbo..", "..obrrrrbo..", "...oooooo...", "....o..o....", "............"], dronePal);
  const drone2 = sp(["............", "ooo.oooo.ooo", ".occcccccco.", "..obwrrwbo..", "..obrrrrbo..", "...oooooo...", "...o....o...", "............"], dronePal);
  const coin1 = sp(["..oooo..", ".oyyyyo.", "oywyywyo", "oywffyyo", "oywffyyo", "oyyyyyyo", ".oyyyyo.", "..oooo.."], { o: 16, y: P.accent2, f: P.accent1, w: 7 });
  const coin2 = sp(["...oo...", "..oyyo..", "..oywo..", "..oyfo..", "..oywo..", "..oyyo..", "...oo...", "........"], { o: 16, y: P.accent2, f: P.accent1, w: 7 });

  const GROUND_Y = 160;
  let y = GROUND_Y - 26, vy = 0, jumpsLeft = 2, slamming = false;
  let lives = 3, inv = 0, boostTimer = 0, boostCd = 0, ghostTimer = 0;
  let combo = 0, obsCount = 0, distAcc = 0, obsTimer = 1.9, starTimer = 0.28, scrollX = 0;

  let stars = [
    { x: 112, y: GROUND_Y - 22, baseY: GROUND_Y - 22, phase: 0, collected: false },
    { x: 166, y: GROUND_Y - 46, baseY: GROUND_Y - 46, phase: 1.5, collected: false },
    { x: 228, y: GROUND_Y - 22, baseY: GROUND_Y - 22, phase: 3.0, collected: false },
  ];
  let obstacles = [{ x: 282, y: GROUND_Y - 20, w: 20, h: 20, kind: 0 }];
  let particles = [], popups = [], ghosts = [];

  engine.lives(lives);

  function spawnParticles(px, py, col, count) {
    for (let i = 0; i < count; i++) {
      const c = Array.isArray(col) ? col[i % col.length] : col;
      particles.push({ x: px, y: py, vx: (engine.rng() - 0.5) * 95, vy: -25 - engine.rng() * 75, life: 0.24 + engine.rng() * 0.2, col: c });
    }
  }
  function addPopup(txt, px, py, col) {
    popups.push({ txt, x: px, y: py, col, life: 0.6 });
  }

  return {
    update(dt, input) {
      if (boostCd > 0) boostCd -= dt;
      if (input.pressed.b && boostCd <= 0) {
        boostTimer = 0.24; boostCd = 0.9; inv = Math.max(inv, 0.24);
        engine.score(5); engine.sfx("jump");
        spawnParticles(52, y + 12, 12, 7); addPopup("SURGE +5", 64, y - 6, 12);
      }

      if (boostTimer > 0) {
        boostTimer -= dt; ghostTimer -= dt;
        if (ghostTimer <= 0) {
          ghosts.push({ x: 36, y, life: 0.14 });
          if (ghosts.length > 3) ghosts.shift();
          ghostTimer = 0.04;
        }
      }

      const speed = 114 + Math.min(82, engine.time * 2.2) + (boostTimer > 0 ? 95 : 0);
      scrollX += speed * dt; distAcc += speed * dt;
      if (distAcc >= 35) { distAcc -= 35; engine.score(1); }

      const grounded = y >= GROUND_Y - 26;
      if (grounded) {
        if (slamming) { slamming = false; engine.shake(3, 1); spawnParticles(56, GROUND_Y - 2, P.accent2, 9); }
        y = GROUND_Y - 26; vy = 0; jumpsLeft = 2;
      }

      const wantJump = input.pressed.up || input.pressed.a || (grounded && (input.up || input.a));
      if (wantJump && jumpsLeft > 0) {
        vy = jumpsLeft === 2 ? -225 : -195; jumpsLeft--; slamming = false;
        engine.sfx("jump"); spawnParticles(56, y + 22, P.ui, 5);
      } else if (!grounded && input.pressed.down && !slamming) {
        vy = 290; slamming = true; engine.sfx("select");
      }

      vy += ((vy < 0 && (input.up || input.a)) ? 430 : 640) * dt;
      y = Math.min(GROUND_Y - 26, y + vy * dt);

      starTimer -= dt;
      if (starTimer <= 0) {
        const sy = engine.rng() < 0.55 ? GROUND_Y - 50 : GROUND_Y - 22;
        stars.push({ x: 332, y: sy, baseY: sy, phase: engine.rng() * 6.28, collected: false });
        starTimer = 0.48 + engine.rng() * 0.36;
      }
      for (const s of stars) {
        s.x -= speed * dt;
        s.y = s.baseY + Math.sin(engine.time * 5 + s.phase) * 4;
      }

      obsTimer -= dt;
      if (obsTimer <= 0) {
        obsCount++;
        const isDrone = engine.time > 8 && obsCount % 4 === 0;
        const isTall = !isDrone && engine.time > 6 && obsCount % 3 === 0;
        const kind = isDrone ? 2 : isTall ? 1 : 0;
        const oy = isDrone ? GROUND_Y - 46 : isTall ? GROUND_Y - 40 : GROUND_Y - 20;
        obstacles.push({ x: 336, y: oy, w: isDrone ? 24 : 20, h: isDrone ? 14 : isTall ? 40 : 20, kind });
        obsTimer = Math.max(0.7, 1.5 - engine.time * 0.011 + engine.rng() * 0.28);
      }
      for (const o of obstacles) {
        o.x -= (speed + (o.kind === 0 ? 18 : o.kind === 2 ? 26 : 0)) * dt;
        if (o.kind === 2) o.y = GROUND_Y - 46 + Math.sin(engine.time * 6 + o.x * 0.03) * 4;
      }

      if (inv > 0) inv -= dt;
      const hx = 44, hy = y;
      stars = stars.filter((s) => {
        if (!s.collected && Math.abs(s.x - (hx + 12)) < 18 && Math.abs(s.y - (hy + 10)) < 18) {
          s.collected = true;
          combo = Math.min(4, combo + 1);
          const pts = 10 * combo;
          engine.collect(1);
          engine.score(pts); engine.sfx("coin"); spawnParticles(s.x + 6, s.y + 6, [P.accent2, 7, P.accent1], 9);
          addPopup(combo > 1 ? `+1 COIN x${combo}` : "+1 COIN", s.x + 6, s.y - 4, combo > 1 ? P.accent2 : 7);
          return false;
        }
        if (s.x <= -18) { combo = 0; return false; }
        return !s.collected;
      });

      for (const o of obstacles) {
        if (inv <= 0 && hx + 24 > o.x + 3 && hx + 4 < o.x + o.w - 3 && hy + 24 > o.y + 3 && hy + 4 < o.y + o.h) {
          lives--; inv = 1.45; combo = 0;
          engine.lives(lives); engine.sfx("hit"); engine.shake(8, 2);
          spawnParticles(hx + 12, hy + 12, P.fg, 10);
          if (lives <= 0) engine.gameOver(`${heroName} WIPED OUT`);
        }
      }

      obstacles = obstacles.filter((o) => o.x > -28);
      for (const p of particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 180 * dt; p.life -= dt; }
      particles = particles.filter((p) => p.life > 0);
      for (const pop of popups) { pop.y -= 22 * dt; pop.life -= dt; }
      popups = popups.filter((pop) => pop.life > 0);
      for (const gh of ghosts) { gh.x -= 60 * dt; gh.life -= dt; }
      ghosts = ghosts.filter((gh) => gh.life > 0);
    },

    draw(g) {
      g.dither(0, 0, 320, 48, 17, P.bg, 1);
      g.dither(0, 48, 320, 48, P.bg, P.fg, 2);
      g.dither(0, 96, 320, 64, P.fg, P.accent1, 2);
      g.circ(232, 106, 34, P.accent1); g.circ(232, 106, 24, P.accent2); g.circ(232, 106, 14, 7);

      for (let i = 0; i < 16; i++) {
        g.pset(((i * 53 - (scrollX * 0.12) | 0) % 320 + 320) % 320, 22 + ((i * 19) % 44), i % 2 === 0 ? 7 : P.accent2);
      }
      for (let x = 0; x < 320; x += 4) {
        const fh = 116 + Math.round(Math.sin((x + scrollX * 0.25) * 0.025) * 12);
        g.rect(x, fh, 4, GROUND_Y - fh, P.bg); g.rect(x, fh, 4, 2, P.fg);
        const nh = 134 + Math.round(Math.sin((x + scrollX * 0.5) * 0.035 + 2) * 9);
        g.rect(x, nh, 4, GROUND_Y - nh, 18); g.rect(x, nh, 4, 2, P.accent1);
      }

      g.rect(0, GROUND_Y, 320, 40, 18);
      g.rect(0, GROUND_Y, 320, 6, P.accent1);
      g.rect(0, GROUND_Y, 320, 2, P.accent2);
      for (let i = 0; i < 12; i++) {
        const tx = ((i * 32 - (scrollX | 0)) % 352 + 352) % 352 - 16;
        g.rect(tx, GROUND_Y + 12, 12, 3, 4); g.rect(tx + 14, GROUND_Y + 22, 8, 2, P.fg);
      }

      for (const s of stars) g.spr(((engine.frame >> 3) & 1) ? coin1 : coin2, s.x, s.y, { scale: 2 });
      for (const o of obstacles) {
        if (o.kind === 2) g.spr(((engine.frame >> 2) & 1) ? drone1 : drone2, o.x, o.y, { scale: 2 });
        else if (o.kind === 1) { g.spr(crateSpr, o.x, GROUND_Y - 20, { scale: 2 }); g.spr(crateSpr, o.x, GROUND_Y - 40, { scale: 2 }); }
        else g.spr(((engine.frame >> 2) & 1) ? boulder1 : boulder2, o.x, o.y, { scale: 2 });
      }
      for (const gh of ghosts) g.spr(heroJump, gh.x, gh.y, { scale: 2 });
      if (inv <= 0 || engine.frame % 6 < 3) {
        const spr = y < GROUND_Y - 27 ? heroJump : (((engine.frame / 5) | 0) % 2 === 0 ? heroRun1 : heroRun2);
        g.spr(spr, 44, y, { scale: 2 });
      }
      for (const p of particles) g.rect(p.x, p.y, 2, 2, p.col);
      for (const pop of popups) g.text(pop.txt, pop.x, pop.y, pop.col, { align: "center" });
      engine.hud(g);
    },
  };
}
