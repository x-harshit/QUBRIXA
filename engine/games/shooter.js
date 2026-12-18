export function create(engine, card) {
  const P = card?.engine_palette || { bg: 17, fg: 28, accent1: 12, accent2: 14, ui: 7 };
  const heroName = String(card?.hero?.short || "SHIP").slice(0, 10).toUpperCase();

  // 11x10 6-color dark-outlined starfighter (2-frame thruster animation)
  const shipPal = { o: 16, c: P.accent1, b: P.fg, w: 7, f: 9, y: P.accent2 };
  const ship1 = engine.sprite([".....o.....","....owo....","...ocwco...","..ocwwwco..",".obcwwwcbo.","obbcwwwcbbo","obwwwwwwwbo","obbyyyyybbo",".oo.ofo.oo.","....oyo...."].join("\n"), shipPal);
  const ship2 = engine.sprite([".....o.....","....owo....","...ocwco...","..ocwwwco..",".obcwwwcbo.","obbcwwwcbbo","obwwwwwwwbo","obbyyyyybbo",".oo.oyo.oo.","...of.fo..."].join("\n"), shipPal);

  // 2-frame pulsing space jelly, kamikaze diver, 15x11 Armored Dreadnought Mini-Boss
  const jellyPal = { o: 16, f: P.fg, c: P.accent2, w: 7, k: 16 };
  const jelly1 = engine.sprite(["..ooooooo..",".offwwwffo.","offfffffffo","offwkffkwfo","occccccccco",".oc.ccc.co.",".o..o.o..o.","...o...o..."].join("\n"), jellyPal);
  const jelly2 = engine.sprite(["..ooooooo..",".offwwwffo.","offfffffffo","offwkffkwfo","occccccccco",".occ.c.cco.","..o..o..o..",".o.......o."].join("\n"), jellyPal);
  const diverSpr = engine.sprite(["...oyo...","..offfo..",".orrrrro.","orrwwwrro","orrrwrrro",".orrrrro.","..or.ro..","..o...o..","...o.o..."].join("\n"), { o: 16, r: 8, f: 9, y: P.accent2, w: 7 });
  const bossSpr = engine.sprite([
    "..ooooooooooo..", ".obbbbbbbbbbbo.", "obbccyyyyyccbbo", "obcwwrrrrrwwcbo",
    "obcwrrrrrrrwcbo", "obbbbbbbbbbbbbo", ".obyybbbbbbybo.", ".ob.obbbbbo.bo.",
    "..o..ob.bo..o..", ".....o...o.....", ".....oo.oo.....",
  ].join("\n"), { o: 16, b: P.fg, c: P.accent1, y: P.accent2, r: 8, w: 7 });
  const cellSpr = engine.sprite(["..oooo..",".occcco.","ocwwwwco","ocwwwwco",".occcco.","..oooo.."].join("\n"), { o: 16, c: P.accent2, w: 7 });
  const ruby1 = engine.sprite(["..oooo..",".orwwro.","orrrrrro","orrrprro","orppprro",".oppppo.","..oooo.."].join("\n"), { o: 16, r: 8, p: 24, w: 7 });
  const ruby2 = engine.sprite(["..oooo..",".orrrro.","orwrrrro","orrwprro","orpprrpo",".oppppo.","..oooo.."].join("\n"), { o: 16, r: 8, p: 14, w: 7 });

  let x = 149, y = 166, lives = 3, inv = 0, fireCd = 0, spreadTimer = 0;
  let waveTimer = 1.6, cellTimer = 2.0, rubyTimer = 2.6, waveNum = 1, waveCleared = false, empRadius = 0, empCd = 0;
  let bullets = [], eBullets = [], particles = [], popups = [], cells = [{ x: 152, y: 72, vy: 42 }];
  let rubies = [{ x: 112, y: 64, vy: 38, phase: 0, collected: false }];
  let enemies = [
    { x: 150, baseX: 150, y: 24, vy: 26, phase: 0, hp: 1, maxHp: 1, kind: 0, fireCd: 1.5, flash: 0 },
    { x: 104, baseX: 104, y: 16, vy: 28, phase: 1.5, hp: 1, maxHp: 1, kind: 0, fireCd: 1.9, flash: 0 },
    { x: 196, baseX: 196, y: 16, vy: 28, phase: 3.0, hp: 1, maxHp: 1, kind: 0, fireCd: 2.2, flash: 0 },
  ];
  engine.lives(lives);

  function explode(px, py, col, n) {
    for (let i = 0; i < n; i++) {
      const ang = engine.rng() * 6.283, spd = 20 + engine.rng() * 80;
      const c = Array.isArray(col) ? col[i % col.length] : col;
      particles.push({ x: px, y: py, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.2 + engine.rng() * 0.25, col: c });
    }
  }
  function addPopup(txt, px, py, col) {
    popups.push({ txt, x: Math.max(28, Math.min(292, px)), y: py, col, life: 0.6 });
  }

  return {
    update(dt, input) {
      x = Math.max(8, Math.min(290, x + ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 140 * dt));
      y = Math.max(40, Math.min(176, y + ((input.down ? 1 : 0) - (input.up ? 1 : 0)) * 135 * dt));
      if (spreadTimer > 0) spreadTimer -= dt;
      if (inv > 0) inv -= dt;
      if (empCd > 0) empCd -= dt;

      if (input.pressed.b && empCd <= 0) {
        empCd = 3.2; empRadius = 6;
        engine.sfx("powerup"); engine.shake(4, 1); addPopup("EMP PULSE", x + 11, y - 6, 12);
      }
      if (empRadius > 0) {
        empRadius += 230 * dt;
        eBullets = eBullets.filter((eb) => {
          if (Math.hypot(eb.x - (x + 11), eb.y - (y + 10)) <= empRadius + 6) {
            engine.score(2); explode(eb.x, eb.y, 12, 3); return false;
          }
          return true;
        });
        if (empRadius > 88) empRadius = 0;
      }

      fireCd -= dt;
      const activeMove = input.a || input.b || input.left || input.right || input.up || input.down;
      if (fireCd <= 0 && activeMove) {
        bullets.push({ x: x + 11, y: y - 4, vx: 0, vy: -245 });
        if (spreadTimer > 0) bullets.push({ x: x + 5, y: y - 2, vx: -58, vy: -230 }, { x: x + 17, y: y - 2, vx: 58, vy: -230 });
        fireCd = 0.16; engine.sfx("shoot");
      }
      for (const b of bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
      bullets = bullets.filter((b) => b.y > -10 && b.x > -10 && b.x < 330);

      waveTimer -= dt;
      if (waveTimer <= 0) {
        waveNum++; waveCleared = false;
        if (waveNum % 3 === 0) enemies.push({ x: 145, baseX: 145, y: -18, vy: 28, phase: 0, hp: 5, maxHp: 5, kind: 2, fireCd: 1.1, flash: 0 });
        const count = 2 + (engine.time > 14 ? 1 : 0), startX = engine.rngInt(36, 240);
        for (let i = 0; i < count; i++) {
          const ex = Math.max(20, Math.min(268, startX + (i - 1) * 44));
          const isDiver = engine.time > 10 && i === count - 1 && waveNum % 2 === 0;
          enemies.push({ x: ex, baseX: ex, y: -14 - i * 12, vy: isDiver ? 78 : 30 + Math.min(42, engine.time * 1.1), phase: engine.rng() * 6.28, hp: 1, maxHp: 1, kind: isDiver ? 1 : 0, fireCd: 0.9 + engine.rng() * 1.0, flash: 0 });
        }
        waveTimer = Math.max(0.95, 1.85 - engine.time * 0.014);
      }

      cellTimer -= dt;
      if (cellTimer <= 0) {
        cells.push({ x: engine.rngInt(24, 286), y: -10, vy: 45 });
        cellTimer = 3.2 + engine.rng() * 1.5;
      }
      for (const c of cells) c.y += c.vy * dt;
      cells = cells.filter((c) => {
        if (Math.abs(c.x - (x + 7)) < 15 && Math.abs(c.y - (y + 7)) < 15) {
          engine.score(25); spreadTimer = 6.0; engine.sfx("powerup");
          explode(c.x, c.y, P.accent2, 8); addPopup("SPREAD +25", c.x, c.y, P.accent2);
          return false;
        }
        return c.y < 208;
      });
      rubyTimer -= dt;
      if (rubyTimer <= 0) {
        rubies.push({ x: engine.rngInt(28, 280), y: -10, vy: 42, phase: engine.rng() * 6.28, collected: false });
        rubyTimer = 2.8 + engine.rng() * 1.4;
      }
      for (const rb of rubies) {
        rb.y += rb.vy * dt;
        rb.x = Math.max(12, Math.min(296, rb.x + Math.sin(engine.time * 3 + rb.phase) * 18 * dt));
      }
      rubies = rubies.filter((rb) => {
        if (!rb.collected && Math.abs(rb.x - (x + 7)) < 16 && Math.abs(rb.y - (y + 7)) < 16) {
          rb.collected = true; engine.collect(1); engine.score(25); engine.sfx("gem");
          explode(rb.x + 6, rb.y + 6, [8, 14, 7], 10); addPopup("+1 RUBY", rb.x + 6, rb.y, 14);
          return false;
        }
        return !rb.collected && rb.y < 208;
      });

      for (const e of enemies) {
        if (e.flash > 0) e.flash -= dt;
        if (e.kind === 2) {
          if (e.y < 30) e.y += e.vy * dt;
