// ==========================================================================
// game.js — Caspian Scan, the gamified resume (resume.html)
// All text comes from js/resume-data.js; this file is only the game.
// ==========================================================================
(() => {
  "use strict";

  const DATA = window.RESUME_DATA;
  const stage = document.getElementById("game-stage");
  const canvas = document.getElementById("game-canvas");
  if (!DATA || !stage || !canvas || !canvas.getContext) return;

  const ctx = canvas.getContext("2d");
  const byId = (id) => document.getElementById(id);
  const ui = {
    intro: byId("game-intro"),
    start: byId("start-mission"),
    complete: byId("game-complete"),
    readLog: byId("read-log"),
    playAgainOverlay: byId("play-again-overlay"),
    statusHud: stage.querySelector(".hud--status"),
    controlsHud: stage.querySelector(".hud--controls"),
    rank: byId("hud-rank"),
    xp: byId("hud-xp"),
    xpBar: byId("hud-xp-bar"),
    found: byId("hud-found"),
    toasts: byId("toasts"),
    note: byId("game-note"),
    log: byId("mission-log"),
    logBody: byId("log-body"),
    logCount: byId("log-count"),
    report: byId("report"),
    reportEyebrow: byId("report-eyebrow"),
    reportTitle: byId("report-title"),
    reportStats: byId("report-stats"),
    reportBody: byId("report-body"),
    playAgain: byId("play-again"),
    skip: byId("skip-to-log"),
    logToggle: byId("log-toggle"),
    announcer: byId("game-announcer"),
  };

  // Live media queries: checked every frame, so changes apply immediately
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const coarsePointer = window.matchMedia("(pointer: coarse)");
  const sheetLayout = window.matchMedia("(max-width: 760px)");

  const CATEGORIES = new Map(DATA.categories.map((c) => [c.id, c]));
  const TOTAL = DATA.signals.length;
  const MAX_XP = TOTAL * DATA.xpPerSignal;

  // ---------- Tunables ----------
  const SWEEP_PERIOD = 2.6;   // seconds per radar revolution
  const SWEEP_TRAIL = 0.9;    // radians of fading trail behind the sweep line
  const GLOW_TIME = 2;        // seconds a revealed signal stays visible
  const MOVE_SPEED = 0.36;    // keyboard speed, in map heights per second
  const COAST_MARGIN = 0.025; // keep signals this far from the coastline
  const SCAN_TIME = 0.7;      // classify animation (expanding rings)
  const hitRadius = () => (coarsePointer.matches ? 28 : 22);  // px, larger for fingers
  const TEAL = "61, 214, 198";
  const CREAM = "233, 223, 201";
  const TAU = Math.PI * 2;

  const mod = (a, n) => ((a % n) + n) % n;
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

  // ---------- Map ----------
  // A simplified Caspian coastline as [longitude, latitude], clockwise from
  // the Volga delta. Projected so that 1 map unit = the map's full height.
  const COAST = [
    [47.0, 45.6], [47.6, 45.9], [48.4, 46.1], [49.2, 46.4], [50.0, 46.6],
    [51.0, 46.9], [51.9, 47.1], [52.9, 46.8], [53.2, 46.3], [53.1, 45.7],
    [52.6, 45.4], [51.8, 45.3], [51.2, 44.9], [50.4, 44.6], [51.0, 44.2],
    [51.3, 43.6], [51.7, 43.1], [52.6, 42.4], [52.8, 41.8], [53.0, 41.4],
    [53.6, 41.8], [54.4, 41.6], [54.5, 41.0], [53.7, 40.7], [53.0, 40.9],
    [52.9, 40.2], [52.8, 39.6], [53.1, 39.3], [53.8, 38.2], [53.95, 37.4],
    [54.0, 36.9], [53.2, 36.85], [52.0, 36.62], [51.0, 36.75], [50.3, 37.1],
    [49.6, 37.45], [49.0, 37.6], [48.85, 38.4], [49.0, 38.9], [49.4, 39.3],
    [49.3, 39.8], [49.6, 40.15], [50.0, 40.3], [50.4, 40.35], [50.4, 40.45],
    [50.0, 40.55], [49.5, 40.65], [49.2, 41.1], [48.6, 41.85], [47.9, 42.5],
    [47.5, 43.0], [47.5, 43.7], [47.2, 44.2], [46.9, 44.6], [46.8, 45.1],
  ];
  const LON_LEFT = 44.5, LON_RIGHT = 56.5, LAT_TOP = 47.6, LAT_BOTTOM = 36;
  const KM_PER_LON = 82.5;  // one degree of longitude at ~42°N
  const KM_PER_LAT = 111;
  const MAP_KM = (LAT_TOP - LAT_BOTTOM) * KM_PER_LAT;
  const MAP_W = ((LON_RIGHT - LON_LEFT) * KM_PER_LON) / MAP_KM;

  const project = ([lon, lat]) => ({
    u: ((lon - LON_LEFT) * KM_PER_LON) / MAP_KM,
    v: ((LAT_TOP - lat) * KM_PER_LAT) / MAP_KM,
  });

  const SEA = COAST.map(project);
  const SEA_BOX = {
    minU: Math.min(...SEA.map((p) => p.u)), maxU: Math.max(...SEA.map((p) => p.u)),
    minV: Math.min(...SEA.map((p) => p.v)), maxV: Math.max(...SEA.map((p) => p.v)),
  };
  const START = project([50.9, 42.3]);  // middle Caspian
  const BAKU = project([49.87, 40.38]);
  const LABELS = [
    ["RUSSIA", 45.7, 45.0], ["KAZAKHSTAN", 54.7, 45.9], ["TURKMENISTAN", 54.8, 39.3],
    ["IRAN", 51.5, 36.3], ["AZERBAIJAN", 47.2, 39.9], ["CASPIAN SEA", 50.2, 45.6],
  ];

  // ---------- State ----------
  const state = {
    signals: [],
    scanner: { ...START },
    target: null,         // where the scanner glides to (follows the mouse)
    keys: new Set(),
    sweep: -Math.PI / 2,
    time: 0,              // game clock in seconds; stops while paused
    started: false,
    xp: 0,
    found: 0,
    unlocked: new Set(),  // achievement ids
    effects: [],          // ring animations: { kind, u, v, t0 }
  };
  const view = { w: 0, h: 0, dpr: 1, scale: 1, ox: 0, oy: 0 };
  const staticLayer = document.createElement("canvas");
  const monoFont = getComputedStyle(document.documentElement).getPropertyValue("--font-mono").trim() || "monospace";

  const toPx = (p) => ({ x: view.ox + p.u * view.scale, y: view.oy + p.v * view.scale });
  const toMap = (x, y) => ({ u: (x - view.ox) / view.scale, v: (y - view.oy) / view.scale });
  const sweepRadius = () => clamp(view.scale * 0.2, 70, 150);

  // ---------- Geometry ----------
  function insideSea(u, v) {
    let inside = false;
    for (let i = 0, j = SEA.length - 1; i < SEA.length; j = i++) {
      const a = SEA[i], b = SEA[j];
      if ((a.v > v) !== (b.v > v) && u < ((b.u - a.u) * (v - a.v)) / (b.v - a.v) + a.u) inside = !inside;
    }
    return inside;
  }

  function distanceToCoast(u, v) {
    let best = Infinity;
    for (let i = 0, j = SEA.length - 1; i < SEA.length; j = i++) {
      const a = SEA[j], b = SEA[i];
      const du = b.u - a.u, dv = b.v - a.v;
      const t = clamp(((u - a.u) * du + (v - a.v) * dv) / (du * du + dv * dv), 0, 1);
      best = Math.min(best, Math.hypot(u - (a.u + t * du), v - (a.v + t * dv)));
    }
    return best;
  }

  function randomSeaPoint() {
    for (;;) {
      const u = SEA_BOX.minU + Math.random() * (SEA_BOX.maxU - SEA_BOX.minU);
      const v = SEA_BOX.minV + Math.random() * (SEA_BOX.maxV - SEA_BOX.minV);
      if (insideSea(u, v) && distanceToCoast(u, v) >= COAST_MARGIN) return { u, v };
    }
  }

  // ---------- Signals ----------
  // Best-candidate sampling: each signal takes the spot (of 40 random sea
  // positions) farthest from everything placed so far, so the signals spread
  // evenly and never overlap. The scanner's start counts as taken.
  function placeSignals() {
    const taken = [START];
    state.signals = DATA.signals.map((entry, index) => {
      let best = null;
      let bestGap = -1;
      for (let i = 0; i < 40; i++) {
        const c = randomSeaPoint();
        const gap = Math.min(...taken.map((t) => Math.hypot(t.u - c.u, t.v - c.v)));
        if (gap > bestGap) { best = c; bestGap = gap; }
      }
      taken.push(best);
      return { ...entry, index, u: best.u, v: best.v, status: "hidden", revealedAt: -Infinity, scanAt: 0 };
    });
  }

  // ---------- Sizing ----------
  function resize() {
    const rect = stage.getBoundingClientRect();
    view.w = Math.max(1, Math.round(rect.width));
    view.h = Math.max(1, Math.round(rect.height));
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    fitMap();
    buildStaticLayer();
    draw();
  }

  // Fit the map into the stage so no HUD panel sits over the sea. Tries the
  // whole stage, the space right of the panels, and the space between them,
  // and keeps the largest map that leaves the sea clear.
  function fitMap() {
    const pad = 14;
    const fit = ([top, right, bottom, left]) => {
      view.scale = Math.max(1, Math.min((view.w - left - right) / MAP_W, view.h - top - bottom));
      view.ox = left + (view.w - left - right - MAP_W * view.scale) / 2;
      view.oy = top + (view.h - top - bottom - view.scale) / 2;
    };

    const stageRect = stage.getBoundingClientRect();
    const [status, controls] = [ui.statusHud, ui.controlsHud].map((el) => {
      const r = el.getBoundingClientRect();
      return { left: r.left - stageRect.left, right: r.right - stageRect.left, top: r.top - stageRect.top, bottom: r.bottom - stageRect.top };
    });

    const layouts = [
      [pad, pad, pad, pad],
      [pad, pad, pad, Math.max(status.right, controls.right) + 10],
      [status.bottom + 10, pad, view.h - controls.top + 10, pad],
    ];
    let best = layouts[2];  // always clear of both panels
    let bestScale = 0;
    for (const layout of layouts) {
      fit(layout);
      if (view.scale > bestScale && !seaUnder(status) && !seaUnder(controls)) {
        best = layout;
        bestScale = view.scale;
      }
    }
    fit(best);
  }

  function seaUnder(r) {
    const m = 12;  // breathing room around the panel
    const hit = (x, y) => x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m;
    for (let i = 0; i < SEA.length; i++) {
      const a = toPx(SEA[i]), b = toPx(SEA[(i + 1) % SEA.length]);
      for (let t = 0; t <= 1; t += 0.1) {
        if (hit(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return true;
      }
    }
    const corners = [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]];
    return corners.some(([x, y]) => { const p = toMap(x, y); return insideSea(p.u, p.v); });
  }

  // ---------- Drawing: static map (rebuilt only on resize) ----------
  function traceCoast(g) {
    const pts = SEA.map(toPx);
    const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    const start = mid(pts[pts.length - 1], pts[0]);
    g.beginPath();
    g.moveTo(start.x, start.y);
    pts.forEach((p, i) => {
      const m = mid(p, pts[(i + 1) % pts.length]);
      g.quadraticCurveTo(p.x, p.y, m.x, m.y);
    });
    g.closePath();
  }

  function traceGraticule(g) {
    const stepX = (KM_PER_LON / MAP_KM) * view.scale;
    const stepY = (KM_PER_LAT / MAP_KM) * view.scale;
    const x0 = mod(view.ox + (Math.ceil(LON_LEFT) - LON_LEFT) * stepX, stepX);
    const y0 = mod(view.oy + (LAT_TOP - Math.floor(LAT_TOP)) * stepY, stepY);
    g.beginPath();
    for (let x = x0; x < view.w; x += stepX) { g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, view.h); }
    for (let y = y0; y < view.h; y += stepY) { g.moveTo(0, Math.round(y) + 0.5); g.lineTo(view.w, Math.round(y) + 0.5); }
  }

  let noiseTile = null;
  function noisePattern(g) {
    if (!noiseTile) {
      noiseTile = document.createElement("canvas");
      noiseTile.width = noiseTile.height = 128;
      const n = noiseTile.getContext("2d");
      const img = n.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.random() * 255;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
        img.data[i + 3] = Math.random() * 16;
      }
      n.putImageData(img, 0, 0);
    }
    return g.createPattern(noiseTile, "repeat");
  }

  function buildStaticLayer() {
    staticLayer.width = canvas.width;
    staticLayer.height = canvas.height;
    const g = staticLayer.getContext("2d");
    g.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    // Land + a faint graticule (one line per degree)
    g.fillStyle = "#080808";
    g.fillRect(0, 0, view.w, view.h);
    g.lineWidth = 1;
    g.strokeStyle = "rgba(255, 255, 255, 0.035)";
    traceGraticule(g);
    g.stroke();

    // Sea: fill, noise and a teal graticule inside it
    traceCoast(g);
    g.fillStyle = "#0a1314";
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = noisePattern(g);
    g.fillRect(0, 0, view.w, view.h);
    g.strokeStyle = `rgba(${TEAL}, 0.06)`;
    traceGraticule(g);
    g.stroke();
    g.restore();

    // Coastline: soft glow under a crisp line
    traceCoast(g);
    g.lineJoin = "round";
    g.strokeStyle = `rgba(${TEAL}, 0.08)`;
    g.lineWidth = 6;
    g.stroke();
    g.strokeStyle = `rgba(${TEAL}, 0.5)`;
    g.lineWidth = 1.2;
    g.stroke();

    // Labels
    const size = clamp(view.scale / 50, 9, 11);
    g.font = `${size}px ${monoFont}`;
    if ("letterSpacing" in g) g.letterSpacing = `${(size * 0.2).toFixed(1)}px`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    for (const [text, lon, lat] of LABELS) {
      const p = toPx(project([lon, lat]));
      g.fillStyle = text === "CASPIAN SEA" ? `rgba(${TEAL}, 0.28)` : "rgba(168, 167, 161, 0.32)";
      g.fillText(text, p.x, p.y);
    }

    // Baku
    const b = toPx(BAKU);
    g.fillStyle = `rgba(${CREAM}, 0.9)`;
    g.beginPath();
    g.arc(b.x, b.y, 2.5, 0, TAU);
    g.fill();
    g.textAlign = "right";
    g.fillStyle = `rgba(${CREAM}, 0.6)`;
    g.fillText("BAKU", b.x - 8, b.y);
  }

  // ---------- Drawing: every frame ----------
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(staticLayer, 0, 0);
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    const s = toPx(state.scanner);
    drawSweep(s);
    for (const sig of state.signals) drawSignal(sig);
    drawEffects();
    // The reticle turns teal when a glowing signal is close enough to classify
    const locked = state.started && nearestGlowing(s.x, s.y);
    drawScanner(s, locked ? TEAL : CREAM);
  }

  function drawSweep(s) {
    if (reducedMotion.matches) return;  // no sweep: signals stay visible instead
    const r = sweepRadius();
    ctx.strokeStyle = `rgba(${TEAL}, 0.16)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r, 0, TAU);
    ctx.stroke();

    // Fading trail: thin wedges, brightest right behind the line
    const slices = 18;
    const step = SWEEP_TRAIL / slices;
    for (let i = 0; i < slices; i++) {
      const a = state.sweep - i * step;
      ctx.fillStyle = `rgba(${TEAL}, ${(0.14 * (1 - i / slices)).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.arc(s.x, s.y, r, a - step - 0.01, a);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = `rgba(${TEAL}, 0.85)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x + Math.cos(state.sweep) * r, s.y + Math.sin(state.sweep) * r);
    ctx.stroke();
  }

  // 0..1: fades in quickly when the sweep passes, then out over GLOW_TIME.
  // With reduced motion there is no sweep, so hidden signals stay visible.
  function glowAlpha(sig) {
    if (reducedMotion.matches) return 0.85;
    const t = state.time - sig.revealedAt;
    if (t >= GLOW_TIME) return 0;
    if (t < 0.15) return t / 0.15;
    return 1 - ((t - 0.15) / (GLOW_TIME - 0.15)) ** 2;
  }

  function drawGlow(p, a) {
    const halo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 20);
    halo.addColorStop(0, `rgba(${TEAL}, ${(0.45 * a).toFixed(3)})`);
    halo.addColorStop(1, `rgba(${TEAL}, 0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, TAU);
    ctx.fill();

    ctx.fillStyle = `rgba(${TEAL}, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = `rgba(${TEAL}, ${(0.6 * a).toFixed(3)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, TAU);
    ctx.stroke();
  }

  function drawSignal(sig) {
    const p = toPx(sig);
    if (sig.status === "scanning") {
      drawGlow(p, 1);
      return;
    }
    if (sig.status === "classified") {
      // Solid marker, with the category code once there's room for it
      ctx.strokeStyle = `rgba(${TEAL}, 0.55)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 9, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgb(${CREAM})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, TAU);
      ctx.fill();
      if (view.w >= 520) {
        ctx.font = `10px ${monoFont}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = `rgba(${CREAM}, 0.6)`;
        ctx.fillText(CATEGORIES.get(sig.category).code, p.x + 13, p.y);
      }
      return;
    }
    const a = glowAlpha(sig);
    if (a > 0.01) drawGlow(p, a);
  }

  // Classify: three expanding teal rings. Miss: one small cream ring.
  function drawEffects() {
    state.effects = state.effects.filter((fx) => state.time - fx.t0 < 1);
    for (const fx of state.effects) {
      const p = toPx(fx);
      const rings = fx.kind === "scan" ? [0, 0.12, 0.24] : [0];
      const life = fx.kind === "scan" ? SCAN_TIME - 0.24 : 0.35;
      for (const delay of rings) {
        const e = (state.time - fx.t0 - delay) / life;
        if (e < 0 || e > 1) continue;
        ctx.strokeStyle = fx.kind === "scan"
          ? `rgba(${TEAL}, ${(0.9 * (1 - e)).toFixed(3)})`
          : `rgba(${CREAM}, ${(0.5 * (1 - e)).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, fx.kind === "scan" ? 6 + 34 * e : 8 + 14 * e, 0, TAU);
        ctx.stroke();
      }
    }
  }

  function drawScanner(s, color = CREAM) {
    ctx.strokeStyle = `rgba(${color}, 0.95)`;
    ctx.fillStyle = `rgba(${color}, 0.95)`;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 12, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(s.x + dx * 7, s.y + dy * 7);
      ctx.lineTo(s.x + dx * 17, s.y + dy * 17);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.5, 0, TAU);
    ctx.fill();
  }

  // ---------- Update ----------
  const KEY_DIRS = {
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  };

  function update(dt) {
    state.time += dt;
    moveScanner(dt);
    advanceSweep(dt);
    for (const sig of state.signals) {
      if (sig.status === "scanning" && state.time - sig.scanAt >= SCAN_TIME) completeClassify(sig);
    }
  }

  function moveScanner(dt) {
    const sc = state.scanner;
    let dx = 0, dy = 0;
    for (const code of state.keys) {
      const d = KEY_DIRS[code];
      if (d) { dx += d[0]; dy += d[1]; }
    }
    if (dx || dy) {
      const len = Math.hypot(dx, dy);
      sc.u += (dx / len) * MOVE_SPEED * dt;
      sc.v += (dy / len) * MOVE_SPEED * dt;
      state.target = null;
    } else if (state.target) {
      const k = 1 - Math.exp(-dt * 14);  // smooth glide, frame-rate independent
      sc.u += (state.target.u - sc.u) * k;
      sc.v += (state.target.v - sc.v) * k;
    }
    // Keep the scanner on the canvas
    const min = toMap(0, 0), max = toMap(view.w, view.h);
    sc.u = clamp(sc.u, min.u, max.u);
    sc.v = clamp(sc.v, min.v, max.v);
  }

  // Reveal every hidden signal in range that the sweep line passed this frame
  function advanceSweep(dt) {
    const delta = (TAU * dt) / SWEEP_PERIOD;
    const from = state.sweep;
    state.sweep = mod(from + delta, TAU);
    if (!state.started || reducedMotion.matches) return;

    const s = toPx(state.scanner);
    const r = sweepRadius();
    for (const sig of state.signals) {
      if (sig.status !== "hidden") continue;
      const p = toPx(sig);
      const dx = p.x - s.x, dy = p.y - s.y;
      if (dx * dx + dy * dy > r * r) continue;
      if (mod(Math.atan2(dy, dx) - from, TAU) <= delta) sig.revealedAt = state.time;
    }
  }

  // ---------- Classify ----------
  const isGlowing = (sig) => sig.status === "hidden" && glowAlpha(sig) > 0;

  // The glowing signal nearest to (x, y) px, if one is within reach
  function nearestGlowing(x, y) {
    let best = null;
    let bestD = hitRadius();
    for (const sig of state.signals) {
      if (!isGlowing(sig)) continue;
      const p = toPx(sig);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= bestD) { best = sig; bestD = d; }
    }
    return best;
  }

  function tryClassify(x, y) {
    const sig = nearestGlowing(x, y);
    const still = reducedMotion.matches;
    if (!sig) {
      const p = toMap(x, y);
      if (!still) state.effects.push({ kind: "miss", u: p.u, v: p.v, t0: state.time });
      return;
    }
    if (still) {  // no rings: classify straight away
      completeClassify(sig);
      return;
    }
    sig.status = "scanning";
    sig.scanAt = state.time;
    state.effects.push({ kind: "scan", u: sig.u, v: sig.v, t0: state.time });
  }

  function completeClassify(sig) {
    const rankBefore = rankFor(state.xp);
    sig.status = "classified";
    state.found += 1;
    state.xp += DATA.xpPerSignal;
    addLogEntry(sig);
    updateHud();
    announce(`Classified: ${sig.title}. Plus ${DATA.xpPerSignal} XP, ${state.found} of ${TOTAL} signals.`);
    bumpLogCount();

    const rank = rankFor(state.xp);
    if (rank !== rankBefore) toast("Rank up", rank.name);
    checkAchievements();
    if (state.found === TOTAL) finish();
  }

  // ---------- XP, ranks, achievements ----------
  function rankFor(xp) {
    const share = xp / MAX_XP;
    return DATA.ranks.reduce((best, r) => (share >= r.at - 1e-9 ? r : best), DATA.ranks[0]);
  }

  const hasFlag = (sig, flag) => (sig.flags || []).includes(flag);
  const classified = (sig) => sig.status === "classified";

  // Unlock rules for the achievements listed in resume-data.js
  const ACHIEVEMENT_RULES = {
    first: () => state.found >= 1,
    topScore: () => state.signals.some((s) => hasFlag(s, "topScore") && classified(s)),
    podium: () => state.signals.filter((s) => hasFlag(s, "podium")).every(classified),
    full: () => state.found === TOTAL,
  };

  function checkAchievements() {
    for (const a of DATA.achievements) {
      const rule = ACHIEVEMENT_RULES[a.id];
      if (state.unlocked.has(a.id) || !rule || !rule()) continue;
      state.unlocked.add(a.id);
      toast("Achievement unlocked", a.title, a.text);
    }
  }

  function updateHud() {
    ui.rank.textContent = rankFor(state.xp).name;
    ui.xp.textContent = `${state.xp} / ${MAX_XP} XP`;
    ui.xpBar.style.width = `${(state.xp / MAX_XP) * 100}%`;
    ui.found.textContent = `${state.found} / ${TOTAL} signals`;
    ui.logCount.textContent = `${state.found} / ${TOTAL}`;
  }

  // Screen readers: polite live region (cleared first so repeats are read)
  function announce(message) {
    ui.announcer.textContent = "";
    requestAnimationFrame(() => { ui.announcer.textContent = message; });
  }

  // Mobile: pulse the count on the closed bottom sheet
  function bumpLogCount() {
    ui.logCount.classList.remove("is-bumped");
    void ui.logCount.offsetWidth;  // restart the animation
    ui.logCount.classList.add("is-bumped");
  }

  // Mobile bottom sheet
  function setSheet(open) {
    ui.log.classList.toggle("is-open", open);
    ui.logToggle.setAttribute("aria-expanded", String(open));
  }

  const scrollBehavior = () => (reducedMotion.matches ? "auto" : "smooth");

  // ---------- Toasts ----------
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function toast(label, title, text) {
    const node = el("div", "toast");
    node.append(el("p", "toast-label", label), el("p", "toast-title", title));
    if (text) node.append(el("p", "toast-text", text));
    ui.toasts.append(node);
    while (ui.toasts.children.length > 3) ui.toasts.firstElementChild.remove();
    setTimeout(() => {
      node.classList.add("is-leaving");
      setTimeout(() => node.remove(), 350);
    }, 3600);
  }

  // ---------- Mission Log ----------
  // One entry, built as text: <strong>title</strong> — detail
  function entryElement(sig) {
    const li = el("li", "log-entry");
    li.append(el("strong", null, sig.title));
    if (sig.detail) li.append((CATEGORIES.get(sig.category).separator || " — ") + sig.detail);
    return li;
  }

  const logGroups = new Map();

  function buildLog() {
    ui.logBody.textContent = "";
    logGroups.clear();
    for (const cat of DATA.categories) {
      const size = DATA.signals.filter((s) => s.category === cat.id).length;
      const group = el("section", "log-group");
      const count = el("span", "log-group-count", `0 / ${size}`);
      const head = el("h3", "log-group-head");
      head.append(el("span", null, cat.label), count);
      const empty = el("p", "log-empty", "No signals classified yet.");
      const list = el("ul", "log-list");
      group.append(head, empty, list);
      ui.logBody.append(group);
      logGroups.set(cat.id, { count, empty, list, size, found: 0 });
    }
  }

  // Entries stay in resume order, whatever order they were found in
  function addLogEntry(sig) {
    const g = logGroups.get(sig.category);
    const li = entryElement(sig);
    li.dataset.index = sig.index;
    li.classList.add("is-new");
    const next = [...g.list.children].find((c) => Number(c.dataset.index) > sig.index);
    g.list.insertBefore(li, next || null);
    g.found += 1;
    g.count.textContent = `${g.found} / ${g.size}`;
    g.empty.hidden = true;
    // Bring the new entry into view inside the panel (never scrolls the page)
    const box = ui.logBody.getBoundingClientRect();
    const r = li.getBoundingClientRect();
    if (r.top < box.top || r.bottom > box.bottom) ui.logBody.scrollTop += r.top - box.top - 16;
  }

  // ---------- Full Mission Log (readable resume) ----------
  function renderReport() {
    const done = state.found === TOTAL;
    ui.reportEyebrow.textContent = done ? "Full coverage" : "Mission Log";
    ui.reportTitle.textContent = done ? "Mission complete" : "Full Mission Log";
    ui.reportStats.textContent =
      `${state.found} / ${TOTAL} signals classified · ${state.xp} XP · ${rankFor(state.xp).name}`;
    ui.reportBody.textContent = "";
    for (const cat of DATA.categories) {
      const group = el("div", "report-group");
      const list = el("ul", "report-list");
      DATA.signals.forEach((entry) => {
        if (entry.category === cat.id) list.append(entryElement(entry));
      });
      group.append(el("h3", null, cat.label), list);
      ui.reportBody.append(group);
    }
  }

  function showReport() {
    renderReport();
    ui.report.hidden = false;
    setSheet(false);
    ui.report.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
    ui.report.focus({ preventScroll: true });
  }

  function finish() {
    renderReport();
    ui.report.hidden = false;
    setTimeout(() => {
      ui.complete.hidden = false;
      ui.readLog.focus({ preventScroll: true });
    }, 1200);
  }

  function resetGame() {
    placeSignals();
    Object.assign(state, { scanner: { ...START }, target: null, xp: 0, found: 0, effects: [], started: true });
    state.unlocked.clear();
    buildLog();
    updateHud();
    ui.complete.hidden = true;
    ui.report.hidden = true;
    ui.toasts.textContent = "";
    ui.intro.hidden = true;
    stage.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
    canvas.focus({ preventScroll: true });
    announce("New mission: all signals hidden again.");
  }

  // ---------- Loop ----------
  let rafId = 0;
  let lastTs = 0;

  function frame(ts) {
    rafId = requestAnimationFrame(frame);
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0;
    lastTs = ts;
    update(dt);
    draw();
  }

  function startLoop() {
    if (rafId) return;
    lastTs = 0;  // so the first frame after a pause doesn't jump ahead
    rafId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    cancelAnimationFrame(rafId);
    rafId = 0;
    state.keys.clear();
  }

  // Pause while the tab is hidden: no frames, and the game clock stops too
  document.addEventListener("visibilitychange", () => (document.hidden ? stopLoop() : startLoop()));

  // ---------- Input ----------
  function pointerPx(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function startMission() {
    state.started = true;
    ui.intro.hidden = true;
    canvas.focus({ preventScroll: true });
  }

  // Mouse: the scanner follows the cursor; click classifies.
  // Touch: drag anywhere moves the scanner by the same amount (so a finger
  // never hides it); a quick tap on a glowing signal classifies it.
  let drag = null;

  canvas.addEventListener("pointermove", (e) => {
    if (!state.started) return;
    if (e.pointerType !== "touch") {
      const p = pointerPx(e);
      state.target = toMap(p.x, p.y);
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) drag.moved = true;
    if (!drag.moved) return;  // until then it may still be a tap
    state.target = null;
    state.scanner.u += (e.clientX - drag.lastX) / view.scale;
    state.scanner.v += (e.clientY - drag.lastY) / view.scale;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (!state.started) return;
    canvas.focus({ preventScroll: true });
    if (e.pointerType === "touch") {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, t: performance.now(), moved: false };
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const p = pointerPx(e);
    state.target = toMap(p.x, p.y);
    tryClassify(p.x, p.y);
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && performance.now() - drag.t < 400) {
      const p = pointerPx(e);
      tryClassify(p.x, p.y);
    }
    drag = null;
  });
  canvas.addEventListener("pointercancel", () => { drag = null; });

  canvas.addEventListener("keydown", (e) => {
    if (!state.started) return;
    if (KEY_DIRS[e.code]) {
      state.keys.add(e.code);
      e.preventDefault();  // arrows / space must not scroll the page
    } else if (e.code === "Space" || e.code === "Enter") {
      e.preventDefault();
      if (!e.repeat) {
        const s = toPx(state.scanner);
        tryClassify(s.x, s.y);
      }
    }
  });
  canvas.addEventListener("keyup", (e) => state.keys.delete(e.code));
  canvas.addEventListener("blur", () => state.keys.clear());
  ui.start.addEventListener("click", startMission);
  ui.readLog.addEventListener("click", () => { ui.complete.hidden = true; showReport(); });
  ui.playAgainOverlay.addEventListener("click", resetGame);
  ui.playAgain.addEventListener("click", resetGame);

  // "Skip to Mission Log": the complete resume, straight away
  ui.skip.addEventListener("click", showReport);

  ui.logToggle.addEventListener("click", () => setSheet(!ui.log.classList.contains("is-open")));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && ui.log.classList.contains("is-open")) setSheet(false);
  });
  // Leaving the mobile layout: close the sheet so it can't stay stuck open
  sheetLayout.addEventListener("change", () => setSheet(false));

  // ---------- Init ----------
  ui.note.textContent = `${TOTAL} signals hidden · ${MAX_XP} XP to Mission Lead`;
  buildLog();
  updateHud();
  placeSignals();
  const observer = new ResizeObserver(resize);
  [stage, ui.statusHud, ui.controlsHud].forEach((el) => observer.observe(el));
  resize();
  startLoop();

  // Test hook (only with ?debug in the URL): read-only access to positions
  if (/[?&]debug\b/.test(location.search)) {
    window.caspianScan = { state, view, toPx, glowAlpha, isGlowing };
  }
})();
