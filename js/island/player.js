/* ==========================================================================
   player.js — Murad's Island: the player character
   Movement with collisions, a 4-direction walk cycle, shadow and dust puffs.
   The sprite is 8x12 art pixels (16x24 world px), built from the maps below.
   ========================================================================== */
(function () {
  "use strict";

  const Island = (window.Island = window.Island || {});
  const World = Island.World;

  const WALK_SPEED = 180;  // px/s
  const RUN_SPEED = 300;   // px/s with Shift
  const STEP_LENGTH = 14;  // px travelled per animation frame
  const HALF_W = 6;        // collision box: 12x6 px around the feet
  const BOX_H = 6;

  const PALETTE = {
    h: "#2a1f1a", H: "#43332a", // hair
    s: "#f0c39b", S: "#d9a57d", // skin
    e: "#1d1b22",               // eyes
    w: "#f5f4ef", W: "#d4d3cc", // white shirt
    p: "#2f3b57", b: "#1e1e22", // trousers, shoes
  };

  const BODY = {
    down: [
      "..hhhh..",
      ".hhhhhh.",
      ".hHhhhh.",
      ".hssssh.",
      ".sesses.",
      "..sSSs..",
      ".wwwwww.",
      "swwwwwws",
      "sWwwwwWs",
      ".WWWWWW.",
    ],
    up: [
      "..hhhh..",
      ".hhhhhh.",
      ".hhhHhh.",
      ".hhhhhh.",
      ".hHhhHh.",
      "..ssss..",
      ".wwwwww.",
      "swwwwwws",
      "swwwwwws",
      ".WWWWWW.",
    ],
    right: [
      "..hhhh..",
      ".hhhhhh.",
      ".hHhhhh.",
      ".hhhsss.",
      ".hhsses.",
      "..sssS..",
      "..wwww..",
      "..wwsw..",
      "..wWsW..",
      "..WWWW..",
    ],
  };

  // Frames: stand, left step, stand, right step
  const LEGS = {
    front: [
      [".pp..pp.", ".bb..bb."],
      [".pp..pp.", ".bb....."],
      [".pp..pp.", ".bb..bb."],
      [".pp..pp.", ".....bb."],
    ],
    side: [
      ["..pppp..", "..bbbb.."],
      [".pp..pp.", ".b....bb"],
      ["..pppp..", "..bbbb.."],
      ["...pp...", "...bb..."],
    ],
  };

  // Pre-render every direction × frame to a small canvas
  const FRAMES = {};
  function buildFrames() {
    ["down", "up", "right", "left"].forEach((dir) => {
      const body = BODY[dir === "left" ? "right" : dir];
      const legs = LEGS[dir === "left" || dir === "right" ? "side" : "front"];
      FRAMES[dir] = legs.map((leg) =>
        World.sprite(16, 24, (g) => {
          [...body, ...leg].forEach((row, y) => {
            for (let x = 0; x < 8; x++) {
              const color = PALETTE[row[x]];
              if (!color) continue;
              const px = dir === "left" ? 7 - x : x;
              g.fillStyle = color;
              g.fillRect(px * 2, y * 2, 2, 2);
            }
          });
        })
      );
    });
  }
  buildFrames();

  function create(x, y) {
    return { x, y, dir: "down", moving: false, running: false, dist: 0, frame: 0, dustTimer: 0, dust: [] };
  }

  function blockedAt(world, x, y) {
    return World.isBlocked(world, x - HALF_W, y - BOX_H, x + HALF_W, y);
  }

  // Moves along one axis in small steps, stopping at the first obstacle.
  // When blocked head-on, nudges sideways (up to 8px) to slip past corners.
  function moveAxis(world, p, dx, dy, allowNudge) {
    const dist = Math.abs(dx || dy);
    const steps = Math.ceil(dist / 2);
    const sx = dx / steps || 0, sy = dy / steps || 0;
    for (let i = 0; i < steps; i++) {
      const nx = p.x + sx, ny = p.y + sy;
      if (!blockedAt(world, nx, ny)) {
        p.x = nx;
        p.y = ny;
        continue;
      }
      if (!allowNudge) return;
      let slipped = false;
      for (let off = 1; off <= 8 && !slipped; off++) {
        for (const sign of [1, -1]) {
          const ox = sy ? off * sign : 0, oy = sx ? off * sign : 0;
          if (!blockedAt(world, nx + ox, ny + oy) && !blockedAt(world, p.x + ox, p.y + oy)) {
            p.x += Math.sign(ox) * Math.min(1, Math.abs(ox));
            p.y += Math.sign(oy) * Math.min(1, Math.abs(oy));
            slipped = true;
            break;
          }
        }
      }
      return;
    }
  }

  // input: { x, y } in -1..1, run: boolean
  function update(p, input, dt, world, reduced) {
    let ix = input.x, iy = input.y;
    const len = Math.hypot(ix, iy);
    if (len > 1) {
      ix /= len;
      iy /= len;
    }
    p.moving = len > 0.1;
    p.running = p.moving && input.run;

    if (p.moving) {
      // Face the stronger axis (vertical wins ties)
      if (Math.abs(ix) > Math.abs(iy)) p.dir = ix > 0 ? "right" : "left";
      else p.dir = iy > 0 ? "down" : "up";

      const speed = p.running ? RUN_SPEED : WALK_SPEED;
      const ox = p.x, oy = p.y;
      const onlyX = Math.abs(iy) < 0.1, onlyY = Math.abs(ix) < 0.1;
      if (ix) moveAxis(world, p, ix * speed * dt, 0, onlyX);
      if (iy) moveAxis(world, p, 0, iy * speed * dt, onlyY);

      const moved = Math.hypot(p.x - ox, p.y - oy);
      p.dist += moved;
      p.frame = Math.floor(p.dist / STEP_LENGTH) % 4;

      // Dust puffs at the feet
      p.dustTimer -= dt;
      if (!reduced && moved > 0.5 && p.dustTimer <= 0) {
        p.dustTimer = p.running ? 0.07 : 0.13;
        p.dust.push({
          x: p.x + (Math.random() * 8 - 4),
          y: p.y - 1,
          vx: -ix * 14 + (Math.random() * 10 - 5),
          vy: -6 - Math.random() * 6,
          life: 0,
          max: 0.35 + Math.random() * 0.15,
        });
      }
    } else {
      p.frame = 0;
    }

    for (let i = p.dust.length - 1; i >= 0; i--) {
      const d = p.dust[i];
      d.life += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.life >= d.max) p.dust.splice(i, 1);
    }
  }

  function drawShadow(g, p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    g.fillStyle = "rgba(10,25,15,0.3)";
    g.fillRect(x - 6, y - 3, 12, 4);
    g.fillRect(x - 4, y - 4, 8, 6);
  }

  function drawDust(g, p) {
    p.dust.forEach((d) => {
      const k = d.life / d.max;
      const size = 2 + Math.round(k * 2) * 2;
      g.fillStyle = `rgba(236,226,200,${(0.55 * (1 - k)).toFixed(3)})`;
      g.fillRect(Math.round(d.x - size / 2), Math.round(d.y - size / 2), size, size);
    });
  }

  function draw(g, p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    const bob = p.moving && p.frame % 2 === 1 ? -2 : 0;
    drawShadow(g, p);
    g.drawImage(FRAMES[p.dir][p.frame], x - 8, y - 24 + bob);
  }

  Island.Player = { create, update, draw, drawDust, WALK_SPEED, RUN_SPEED };
})();
