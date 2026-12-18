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

