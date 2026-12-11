/* ==========================================================================
   main.js — Murad's Island: game state, input, camera and the game loop
   Loads last (all island scripts use `defer`, so they run in order).
   ========================================================================== */
(function () {
  "use strict";

  const Island = window.Island || {};
  const { World, Player, UI, Audio } = Island;
  const DATA = window.RESUME_DATA;
  const canvas = document.getElementById("island-canvas");
  const stage = document.getElementById("island-stage");
  if (!canvas || !stage || !World || !Player || !UI || !Audio || !DATA) return;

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
    gems: new Set(),     // indexes of skill gems collected
    journalAll: false,   // journal shows everything (skip / game complete)
    started: false,      // "Click to play" pressed
    focused: false,      // the game has the keyboard (see Input)
    moved: 0,            // px walked, to retire the first-time hint
    playing: false,      // the clock starts on the first step or interaction
    playTime: 0,         // s, paused with the tab
    complete: false,
    endTimer: -1,        // counts down to the "Profile complete" card
    t: 0,                // animation clock (s)
  };

  let world = World.create({ reduced: state.reduced });
  const player = Player.create(World.SPAWN.x, World.SPAWN.y);
  const cam = { x: 0, y: 0 };
  const view = { scale: 1, w: 0, h: 0 };

  const T = World.TILE;
  const gems = World.GEM_SPOTS.map(([col, row], i) => ({
    i,
    name: DATA.gems[i],
    color: World.GEM_COLORS[i],
    x: (col + 0.5) * T,
    y: (row + 0.5) * T + 4,
  }));
  const sparks = [];

  // ---------- Sound ----------
  const soundButton = document.getElementById("sound-toggle");
  const audio = Audio.create({
    startMuted: state.reduced,
    onMuteChange(muted) {
      soundButton.textContent = muted ? "🔇" : "🔊";
      soundButton.setAttribute("aria-label", muted ? "Unmute sound" : "Mute sound");
      soundButton.title = muted ? "Unmute (M)" : "Mute (M)";
    },
  });
  soundButton.hidden = !Audio.supported;
  soundButton.addEventListener("click", (e) => {
    audio.toggleMute();
    if (e.detail) canvas.focus({ preventScroll: true }); // mouse or tap: back to the game
  });

  const dialogue = UI.createDialogue(document.getElementById("dialogue"), () => state.reduced, () => audio.play("tick"));
  const toast = UI.createToasts(document.getElementById("toasts"));
  const hud = UI.createHud(DATA, World.GEM_COLORS);
  const journal = UI.createJournal(document.getElementById("journal"), DATA, () => ({
    unlocked: state.unlocked,
    gems: state.gems,
    all: state.journalAll,
  }));
  const game = stage.closest(".island"); // toolbar + stage + journal
  const startButton = document.getElementById("island-start");
  const fullscreenButton = document.getElementById("fullscreen-toggle");
  const journalButton = document.getElementById("open-journal");
  const hint = document.getElementById("island-hint");
  const endCard = document.getElementById("island-end");
  const celebration = UI.createCelebration();
  const dpad = UI.createDpad(document.getElementById("dpad"));

  function openJournal() {
    keys.clear();
    dpad.reset();
    journal.show();
    journalButton.classList.remove("has-news");
  }

  journalButton.addEventListener("click", openJournal);

  // "Skip game": the full journal, everything unlocked
  document.getElementById("skip-game").addEventListener("click", () => {
    state.journalAll = true;
    openJournal();
  });

  // Touch: E and J buttons; the controls appear on the first touch too
  document.getElementById("touch-e").addEventListener("click", () => interact());
  document.getElementById("touch-j").addEventListener("click", openJournal);
  const coarse = window.matchMedia("(pointer: coarse)");
  function useTouch() {
    stage.classList.add("is-touch");
    if (hint) hint.innerHTML = "<kbd>D-pad</kbd> to walk · <kbd>E</kbd> to interact · <kbd>J</kbd> journal";
  }
  if (coarse.matches) useTouch();
  stage.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" && !stage.classList.contains("is-touch")) useTouch();
  });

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

  // The game only takes keys once started, while it has focus and is on
  // screen, so arrow keys and Space still scroll the page otherwise.
  // "Focus" is the last place clicked or tabbed to: anywhere in the game
  // section counts, so the toolbar and dialogue buttons don't drop it.
  function trackFocus(e) {
    if (!state.started || !(e.target instanceof Node)) return;
    state.focused = game.contains(e.target);
    if (!state.focused) keys.clear();
  }
  document.addEventListener("pointerdown", trackFocus, true);
  document.addEventListener("focusin", trackFocus);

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
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;

    if (e.code === "KeyM" && onScreen && !e.repeat) {
      audio.toggleMute();
      return;
    }

    // While the journal is open, only J and Esc (to close it) belong to the game
    if (journal.open) {
      if (e.key === "Escape" || e.code === "KeyJ") {
        e.preventDefault();
        journal.hide();
      }
      return;
    }

    // The end card has its own buttons; Esc closes it
    if (!endCard.hidden) {
      if (e.key === "Escape") hideEnd();
      return;
    }

    if (!onScreen) return;
    if (e.code === "KeyJ" && !e.repeat) {
      e.preventDefault();
      openJournal();
      return;
    }
    if (!state.focused) return;
    if (MOVE_KEYS[e.code]) {
      keys.add(e.code);
      e.preventDefault();
    }
    if (e.code === "Space" && !isControl(e.target)) e.preventDefault();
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
    if (dialogue.open || journal.open || !endCard.hidden) return { x: 0, y: 0, run: false };
    let x = dpad.input.x, y = dpad.input.y;
    keys.forEach((k) => {
      if (MOVE_KEYS[k]) {
        x += MOVE_KEYS[k][0];
        y += MOVE_KEYS[k][1];
      }
    });
    return { x: Math.sign(x), y: Math.sign(y), run: keys.has("Shift") || dpad.input.run };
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
    render(); // resizing clears the canvas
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

  // ---------- Fullscreen ----------
  // The browser exits on Esc; hidden where unsupported (e.g. iPhone)
  if (document.fullscreenEnabled && game.requestFullscreen) {
    fullscreenButton.addEventListener("click", () => {
      const change = document.fullscreenElement ? document.exitFullscreen() : game.requestFullscreen();
      change.catch(() => {});
      if (state.started) canvas.focus({ preventScroll: true });
    });
    document.addEventListener("fullscreenchange", () => {
      fullscreenButton.textContent = document.fullscreenElement === game ? "Exit fullscreen" : "Fullscreen";
      keys.clear();
    });
  } else {
    fullscreenButton.hidden = true;
  }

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
    if (journal.open || !endCard.hidden) return;
    if (dialogue.open) {
      dialogue.advance();
      return;
    }
    if (!state.near) return;
    const id = state.near.id;
    const info = DATA.interactions[id];
    if (!info) return;

    state.read.add(id);
    const before = state.unlocked.size;
    (info.unlocks || []).forEach((entry) => state.unlocked.add(entry));
    const journalChanged = state.unlocked.size > before;
    if (info.scoreboard) startScoreboard(info.scoreboard);

    const placeIsNew = info.place && !state.visited.has(info.place);
    if (placeIsNew) {
      state.visited.add(info.place);
      hud.setPlaces(state.visited);
    }
    hideHint();
    state.playing = true;
    keys.clear();
    dpad.reset();
    stage.classList.add("is-talking");
    audio.play("blip");

    dialogue.show(info.title, info.lines, () => {
      stage.classList.remove("is-talking");
      if (placeIsNew) {
        const place = DATA.places.find((p) => p.id === info.place);
        audio.play("place");
        toast(`Visited ${place.name} · ${state.visited.size}/${DATA.places.length}`, "place");
      } else if (journalChanged) {
        toast("Journal updated · press J");
      }
      if (journalChanged) journalButton.classList.add("has-news");
      if (!state.complete && state.visited.size === DATA.places.length) completeGame();
    });
  }

  // ---------- Ending ----------
  function completeGame() {
    state.complete = true;
    state.journalAll = true;
    audio.ending();
    if (state.reduced) {
      showEnd();
    } else {
      celebration.start(canvas.width, canvas.height, view.dpr);
      state.endTimer = 2.4;
    }
  }

  function formatTime(seconds) {
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  // One line per journal section, from the same data as the journal
  function buildSummary() {
    const list = document.getElementById("end-summary");
    list.innerHTML = "";
    DATA.journal.forEach((section) => {
      const items = section.groups
        ? section.groups.flatMap((g) => g.items)
        : section.entries.map((e) => (section.id === "languages" ? `${e.title} (${e.detail})` : e.summary || e.title));
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = section.label;
      dd.textContent = items.join(" · ");
      row.append(dt, dd);
      list.appendChild(row);
    });
  }

  function showEnd() {
    state.endTimer = -1;
    document.getElementById("end-time").textContent = formatTime(state.playTime);
    document.getElementById("end-gems").textContent = `${state.gems.size}/${gems.length}`;
    buildSummary();
    keys.clear();
    dpad.reset();
    endCard.hidden = false;
    stage.classList.add("is-ended");
    endCard.querySelector(".end-card").focus();
  }

  function hideEnd() {
    endCard.hidden = true;
    stage.classList.remove("is-ended");
    canvas.focus();
  }

  function playAgain() {
    celebration.stop();
    audio.restart();
    state.read.clear();
    state.visited.clear();
    state.unlocked.clear();
    state.gems.clear();
    state.score = null;
    state.scoreAnim = null;
    state.journalAll = false;
    state.playing = false;
    state.playTime = 0;
    state.complete = false;
    state.endTimer = -1;
    Object.assign(player, Player.create(World.SPAWN.x, World.SPAWN.y));
    sparks.length = 0;
    hud.setPlaces(state.visited);
    hud.setGems(state.gems);
    journalButton.classList.remove("has-news");
    snapCamera();
    hideEnd();
  }

  document.getElementById("play-again").addEventListener("click", playAgain);
  endCard.querySelector(".end-close").addEventListener("click", hideEnd);

  // ---------- Skill gems ----------
  function collectGems() {
    gems.forEach((gem) => {
      if (state.gems.has(gem.i)) return;
      if (Math.hypot(player.x - gem.x, player.y - gem.y) > 18) return;
      state.gems.add(gem.i);
      hud.setGems(state.gems);
      audio.play("gem");
      if (journal.open) journal.render();
      toast(`Skill found: ${gem.name} · ${state.gems.size}/${gems.length}`, "gem");
      if (!state.reduced) {
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          sparks.push({ x: gem.x, y: gem.y - 8, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60 - 20, life: 0, color: gem.color });
        }
      }
    });
  }

  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 120 * dt;
      if (s.life > 0.5) sparks.splice(i, 1);
    }
  }

  // ---------- First-time hint ----------
  function hideHint() {
    if (hint && !hint.hidden) hint.classList.add("is-gone");
  }

  // ---------- Footsteps ----------
  // One per STRIDE px actually walked, so running steps come faster and
  // pushing against a wall is silent. The first one comes after half a stride.
  const STRIDE = 58;
  let stride = STRIDE / 2;

  function updateFootsteps(distance) {
    if (!player.moving) {
      stride = STRIDE / 2;
      return;
    }
    stride += distance;
    if (stride >= STRIDE) {
      stride -= STRIDE;
      audio.play("step");
    }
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
    const before = { x: player.x, y: player.y };
    Player.update(player, readInput(), dt, world, state.reduced);
    const step = Math.hypot(player.x - before.x, player.y - before.y);
    state.moved += step;
    updateFootsteps(step);
    audio.setPaused(journal.open);
    if (state.moved > 260) hideHint();
    if (step > 0) state.playing = true;
    if (state.playing && !state.complete) state.playTime += dt;
    collectGems();
    updateSparks(dt);
    updateCamera(dt);
    state.near = dialogue.open ? null : findNear();
    dialogue.update(dt);
    updateScoreboard(dt);
    celebration.update(dt);
    if (state.endTimer > 0) {
      state.endTimer -= dt;
      if (state.endTimer <= 0) showEnd();
    }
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
      World.drawWaves(ctx, world, Math.floor(vx0 / T), Math.floor(vy0 / T), Math.ceil(vx1 / T), Math.ceil(vy1 / T), state.t, false);
    }

    // Depth-sorted scene: everything with a lower base y is drawn first
    const scene = world.drawables.filter((d) => d.box[0] < vx1 && d.box[2] > vx0 && d.box[1] < vy1 && d.box[3] > vy0);
    scene.push({ type: "player", y: player.y });
    gems.forEach((gem) => {
      if (!state.gems.has(gem.i) && gem.x > vx0 && gem.x < vx1 && gem.y > vy0 && gem.y < vy1 + 16) scene.push({ type: "gem", gem, y: gem.y });
    });
    scene.sort((a, b) => a.y - b.y);

    Player.drawDust(ctx, player);
    scene.forEach((d) => {
      if (d.type === "player") Player.draw(ctx, player);
      else if (d.type === "gem") World.drawGem(ctx, d.gem.x, d.gem.y, d.gem.color, state.t, state.reduced, d.gem.i);
      else World.drawEntity(ctx, d, state.t, state);
    });

    sparks.forEach((s) => {
      ctx.globalAlpha = 1 - s.life / 0.5;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
    });
    ctx.globalAlpha = 1;

    if (state.near) World.drawPrompt(ctx, state.near.ax, state.near.ay, state.t, state.reduced);

    // Screen space: arrow to the nearest place not visited yet
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const target = nearestUnvisited();
    if (target && !dialogue.open) {
      UI.drawGuideArrow(ctx, target.x * s + ox, target.y * s + oy, canvas.width, canvas.height, view.dpr, state.t, state.reduced);
    }
    celebration.draw(ctx);
  }

  function nearestUnvisited() {
    let best = null;
    let bestDist = Infinity;
    DATA.places.forEach((place) => {
      if (state.visited.has(place.id)) return;
      const p = World.PLACE_POINTS[place.id];
      const d = Math.hypot(p.x - player.x, p.y - player.y);
      if (d < bestDist) {
        best = p;
        bestDist = d;
      }
    });
    return best;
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
    if (running || !state.started) return;
    running = true;
    audio.setPaused(false);
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
    audio.setPaused(true);
    keys.clear();
    dpad.reset();
  }

  // Pause while the tab is hidden
  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));

  // The island is drawn still until "Click to play" is pressed
  startButton.addEventListener("click", () => {
    state.started = true;
    startButton.hidden = true;
    canvas.focus({ preventScroll: true });
    state.focused = true;
    audio.start();
    start();
  });

  hud.setPlaces(state.visited);
  hud.setGems(state.gems);
  resize();
})();
