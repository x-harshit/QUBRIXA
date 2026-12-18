export function create(engine, card) {
  const P = card?.engine_palette || { bg: 19, fg: 27, accent1: 11, accent2: 15, ui: 7 };
  const heroName = String(card?.hero?.short || "SLIME").toUpperCase();
  const heroPal = { o: 16, k: 16, w: 7, g: P.accent1, h: P.accent2, m: P.fg };
  const slimeIdle = engine.sprite("....ooooo....\n..oohhhhhoo..\n.ohwwgggggho.\nohwgggggggggo\nogggwokggwkgo\nogggookggokgo\nogghgggggggho\nogggggmmggggo\nomgggggggggmo\n.ommmmmmmmmo.\n..ooooooooo..", heroPal);
  const slimeAir = engine.sprite("...ooooooo...\n..ohwwggggho.\n.ohwgggggggo.\n.oggwokggwkgo\n.oggookggokgo\n.ogghggggghgo\n.oggggmmggggo\n..omggggggmo.\n..ommmmmmmmo.\n...oo.oo.oo..\n...o..oo..o..", heroPal);
  const bPal = { o: 16, k: 16, f: P.fg, w: 7, r: P.accent2, a: P.accent1 };
  const beetle1 = engine.sprite("........ao..\n..ooooooaoo.\n.offwffffwfo\nofffrffffoko\nofffrffffwfo\nofffffffffoo\n.orrrrrrrro.\n.oo..oo..oo.", bPal);
  const beetle2 = engine.sprite(".........ao.\n..ooooooaoo.\n.offwffffwfo\nofffrffffoko\nofffrffffwfo\nofffffffffoo\n.orrrrrrrro.\n..oo..oo..o.", bPal);
  const star1 = engine.sprite("...oo...\n..oyyo..\nooywwyoo\n.oyyyyo.\n..oyyo..\n.oy..yo.\noo....oo", { o: 16, y: 10, w: 7 });
  const star2 = engine.sprite("...oo...\n..owyo..\nooyyyyoo\n.oywwyo.\n..oyyo..\n.oy..yo.\noo....oo", { o: 16, y: 9, w: 7 });
  const flag1 = engine.sprite("oo.......\noaaaaao..\noawwhahao\noaaaaahao\noo...ooo.\noo.......\noo.......\noo.......\noooo.....", { o: 16, a: P.accent1, h: P.accent2, w: 7 });
  const flag2 = engine.sprite("oo.......\noaaaaoo..\noawwaaaho\noaaaaahoo\noo..oooo.\noo.......\noo.......\noo.......\noooo.....", { o: 16, a: P.accent1, h: P.accent2, w: 7 });

  const platforms = [
    { x: 16, y: 176, w: 288, baseX: 16, amp: 0, spd: 0 },
    { x: 32, y: 144, w: 96, baseX: 32, amp: 20, spd: 1.4 },
    { x: 184, y: 140, w: 100, baseX: 184, amp: 18, spd: -1.3 },
    { x: 88, y: 108, w: 128, baseX: 88, amp: 28, spd: 1.6 },
    { x: 24, y: 74, w: 92, baseX: 24, amp: 14, spd: 1.2 },
    { x: 192, y: 74, w: 92, baseX: 192, amp: 14, spd: -1.2 },
    { x: 112, y: 42, w: 96, baseX: 112, amp: 0, spd: 0 },
  ];

  let gems = [], sparks = [], popups = [], stage = 1;
  function spawnGems() {
    gems = [
      { x: 112, y: 156, collected: false }, { x: 186, y: 156, collected: false },
      { x: 76, y: 124, collected: false }, { x: 228, y: 120, collected: false },
      { x: 148, y: 88, collected: false }, { x: 64, y: 54, collected: false },
      { x: 236, y: 54, collected: false },
    ];
  }
  spawnGems();

  const beetles = [
    { platIdx: 0, offset: 220, dir: -1, spd: 52, dead: 0 },
    { platIdx: 3, offset: 24, dir: 1, spd: 44, dead: 0 },
    { platIdx: 5, offset: 30, dir: 1, spd: 48, dead: 0 },
  ];

  let hx = 148, hy = 154, vx = 0, vy = 0, wallVx = 0, dashCd = 0;
  let grounded = true, jumpsLeft = 2, facingLeft = false, lives = 3, inv = 0, lavaY = 198;
  engine.lives(lives);

  function burst(x, y, col, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + engine.rng() * 0.5;
      const c = Array.isArray(col) ? col[i % col.length] : col;
      sparks.push({ x, y, vx: Math.cos(a) * 65, vy: Math.sin(a) * 65, life: 0.3, col: c });
    }
  }
  const addPopup = (txt, x, y, col = 7) => popups.push({ txt, x, y, col, life: 0.65 });

  return {
    update(dt, input) {
      if (inv > 0) inv -= dt;
      if (dashCd > 0) dashCd -= dt;
      wallVx *= Math.max(0, 1 - 5.5 * dt);

      for (const p of platforms) {
        const prevX = p.x;
        if (p.amp !== 0) p.x = p.baseX + Math.sin(engine.time * p.spd) * p.amp;
        p.dx = p.x - prevX;
      }

      const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (move !== 0) facingLeft = move < 0;
      if (input.pressed.b && dashCd <= 0) {
        dashCd = 0.85; wallVx = (facingLeft ? -1 : 1) * 175;
        vy = Math.min(vy, -90); engine.sfx("jump"); burst(hx + 12, hy + 12, P.accent2, 6);
      }
      vx = move * 125 + wallVx;

      const wallDir = !grounded ? (hx <= 7 ? 1 : hx >= 287 ? -1 : 0) : 0;
      if (wallDir !== 0 && vy > 0) {
        vy = Math.min(vy, 45);
        if (engine.frame % 4 === 0) {
          sparks.push({ x: wallDir > 0 ? 7 : 312, y: hy + 12, vx: wallDir * 22, vy: -18, life: 0.2, col: 7 });
        }
      }

      const wantJump = input.pressed.up || input.pressed.a || (grounded && (input.up || input.a));
      if (wallDir !== 0 && (input.pressed.up || input.pressed.a)) {
        vy = -215; vx = wallDir * 140; wallVx = vx; jumpsLeft = 1;
        facingLeft = wallDir < 0; engine.sfx("jump");
        burst(wallDir > 0 ? 8 : 310, hy + 12, 7, 6);
      } else if (wantJump && jumpsLeft > 0) {
        vy = jumpsLeft === 2 ? -218 : -192;
        grounded = false; jumpsLeft--; engine.sfx("jump");
      }

      vy += 520 * dt;
      hx = Math.max(6, Math.min(288, hx + vx * dt));
      const prevY = hy;
      hy += vy * dt;
      grounded = false;

      if (vy >= 0) {
        for (const p of platforms) {
          if (hx + 20 > p.x && hx + 4 < p.x + p.w && prevY + 22 <= p.y + 6 && hy + 22 >= p.y) {
            hy = p.y - 22; vy = 0; grounded = true; jumpsLeft = 2; hx += p.dx || 0;
            break;
          }
        }
