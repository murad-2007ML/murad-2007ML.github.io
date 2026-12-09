/* ==========================================================================
   main.js — Murad's Island: game state, input, camera and the game loop
   Loads last (all island scripts use `defer`, so they run in order).
   ========================================================================== */
(function () {
  "use strict";

  const Island = window.Island || {};
  const { World, Player, UI } = Island;
  const DATA = window.RESUME_DATA;
  const canvas = document.getElementById("island-canvas");
  const stage = document.getElementById("island-stage");
  if (!canvas || !stage || !World || !Player || !UI || !DATA) return;

  const ctx = canvas.getContext("2d");
  const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- State ----------
  const state = {
    reduced: reducedQuery.matches,
    read: new Set(),     // interactions read (kiosk screens show a check)
    visited: new Set(),  // quest places visited
    unlocked: new Set(), // journal entries revealed
    score: null,         // scoreboard text
    scoreAnim: null,
    near: null,          // interaction spot the player is standing at
    t: 0,                // animation clock (s)
  };

  let world = World.create({ reduced: state.reduced });
  const player = Player.create(World.SPAWN.x, World.SPAWN.y);
  const cam = { x: 0, y: 0 };
  const view = { scale: 1, w: 0, h: 0 };

  const dialogue = UI.createDialogue(document.getElementById("dialogue"), () => state.reduced);
  const toast = UI.createToasts(document.getElementById("toasts"));

  reducedQuery.addEventListener("change", (e) => {
    state.reduced = e.matches;
    world = World.create({ reduced: state.reduced });
  });

  // ---------- Input ----------
  const keys = new Set();
  const MOVE_KEYS = {
    KeyW: [0, -1], ArrowUp: [0, -1],
    KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0],
    KeyD: [1, 0], ArrowRight: [1, 0],
  };

  // The game only takes keys while it is on screen, so arrow keys still
  // scroll the page when the player has scrolled away from it.
  let onScreen = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (!onScreen) keys.clear();
      },
      { threshold: 0.35 }
    ).observe(stage);
  }

  function isTyping(el) {
    return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  }

  // Enter on a focused button or link belongs to that control
  function isControl(el) {
    return el && el.closest && el.closest("button, a, summary, [role='button']");
  }

  document.addEventListener("keydown", (e) => {
    if (!onScreen || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    if (MOVE_KEYS[e.code]) {
      keys.add(e.code);
      e.preventDefault();
    }
    if (e.key === "Shift") keys.add("Shift");
    if (e.repeat) return;

    if (e.code === "KeyE" || (e.key === "Enter" && !isControl(e.target))) {
      e.preventDefault();
      interact();
    } else if (e.key === "Escape" && dialogue.open) {
      dialogue.close();
    }
  });

  document.addEventListener("keyup", (e) => {
    keys.delete(e.code);
    if (e.key === "Shift") keys.delete("Shift");
  });
  window.addEventListener("blur", () => keys.clear());

  function readInput() {
    if (dialogue.open) return { x: 0, y: 0, run: false };
    let x = 0, y = 0;
    keys.forEach((k) => {
      if (MOVE_KEYS[k]) {
        x += MOVE_KEYS[k][0];
        y += MOVE_KEYS[k][1];
      }
    });
    return { x: Math.sign(x), y: Math.sign(y), run: keys.has("Shift") };
  }

  // ---------- Canvas size and camera ----------
  // Draws at a whole-number scale (device px per world px) so pixel art
  // stays crisp; smaller screens zoom out a little.
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const zoom = rect.width < 500 ? 1.25 : rect.width < 760 ? 1.5 : 2;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    view.scale = Math.max(1, Math.round(dpr * zoom));
    view.w = canvas.width / view.scale;
    view.h = canvas.height / view.scale;
    view.dpr = dpr;
    snapCamera();
  }

  function cameraTarget() {
    const fit = (pos, size, total) => (size >= total ? (total - size) / 2 : Math.min(Math.max(pos - size / 2, 0), total - size));
    return { x: fit(player.x, view.w, World.W), y: fit(player.y - 12, view.h, World.H) };
  }

  function snapCamera() {
    const target = cameraTarget();
    cam.x = target.x;
    cam.y = target.y;
  }

  function updateCamera(dt) {
    const target = cameraTarget();
    const k = 1 - Math.exp(-dt * 8);
    cam.x += (target.x - cam.x) * k;
    cam.y += (target.y - cam.y) * k;
  }

  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener("resize", resize);

  // ---------- Interactions ----------
  function findNear() {
    let best = null;
    let bestDist = Infinity;
    world.interactables.forEach((spot) => {
      const d = Math.hypot(player.x - spot.x, player.y - spot.y);
      if (d <= spot.r && d < bestDist) {
        best = spot;
        bestDist = d;
      }
    });
    return best;
  }

  function interact() {
    if (dialogue.open) {
      dialogue.advance();
      return;
    }
    if (!state.near) return;
    const id = state.near.id;
    const info = DATA.interactions[id];
    if (!info) return;

    state.read.add(id);
    (info.unlocks || []).forEach((entry) => state.unlocked.add(entry));
    if (info.scoreboard) startScoreboard(info.scoreboard);

    const placeIsNew = info.place && !state.visited.has(info.place);
    if (placeIsNew) state.visited.add(info.place);

    dialogue.show(info.title, info.lines, () => {
      if (placeIsNew) {
        const place = DATA.places.find((p) => p.id === info.place);
        toast(`Visited ${place.name} · ${state.visited.size}/${DATA.places.length}`, "place");
      }
    });
  }

  // The School No. 115 scoreboard counts up to the exam score
  function startScoreboard(board) {
    if (state.scoreAnim || state.score) return;
    if (state.reduced) {
      state.score = board.value.toFixed(1);
      return;
    }
    state.scoreAnim = { t: 0, duration: 1.6, value: board.value };
  }

  function updateScoreboard(dt) {
    const anim = state.scoreAnim;
    if (!anim) return;
    anim.t += dt;
    const k = Math.min(1, anim.t / anim.duration);
    const eased = 1 - Math.pow(1 - k, 3);
    state.score = (anim.value * eased).toFixed(1);
    if (k >= 1) state.scoreAnim = null;
  }

  // ---------- Update ----------
  function update(dt) {
    state.t += dt;
    Player.update(player, readInput(), dt, world, state.reduced);
    updateCamera(dt);
    state.near = dialogue.open ? null : findNear();
    dialogue.update(dt);
    updateScoreboard(dt);
  }

  // ---------- Render ----------
  function render() {
    const s = view.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#2b70a3";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const ox = -Math.round(cam.x * s), oy = -Math.round(cam.y * s);
    ctx.setTransform(s, 0, 0, s, ox, oy);

    // Visible area in world px (with a little margin)
    const vx0 = -ox / s - 4, vy0 = -oy / s - 4;
    const vx1 = vx0 + view.w + 8, vy1 = vy0 + view.h + 8;

    ctx.drawImage(world.terrain, 0, 0);
    if (!state.reduced) {
      const T = World.TILE;
      World.drawWaves(ctx, world, Math.floor(vx0 / T), Math.floor(vy0 / T), Math.ceil(vx1 / T), Math.ceil(vy1 / T), state.t, false);
    }

    // Depth-sorted scene: everything with a lower base y is drawn first
    const scene = world.drawables.filter((d) => d.box[0] < vx1 && d.box[2] > vx0 && d.box[1] < vy1 && d.box[3] > vy0);
    scene.push({ type: "player", y: player.y });
    scene.sort((a, b) => a.y - b.y);

    Player.drawDust(ctx, player);
    scene.forEach((d) => {
      if (d.type === "player") Player.draw(ctx, player);
      else World.drawEntity(ctx, d, state.t, state);
    });

    if (state.near) World.drawPrompt(ctx, state.near.ax, state.near.ay, state.t, state.reduced);
  }

  // ---------- Loop ----------
  let running = false;
  let rafId = 0;
  let last = 0;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    render();
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    keys.clear();
  }

  // Pause while the tab is hidden
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

  resize();
  start();
})();
