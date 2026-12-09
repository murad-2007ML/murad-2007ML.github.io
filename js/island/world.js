/* ==========================================================================
   world.js — Murad's Island: map, buildings, props and collisions
   Everything is drawn with code (no sprites or image files). World units
   are pixels; one "art pixel" is 2 world px, so shapes use even numbers.
   ========================================================================== */
(function () {
  "use strict";

  const Island = (window.Island = window.Island || {});

  const TILE = 32;
  const COLS = 40;
  const ROWS = 28;
  const W = COLS * TILE;
  const H = ROWS * TILE;
  const T = { WATER: 0, SAND: 1, GRASS: 2, PATH: 3, FLOOR: 4 };

  // Deterministic 0..1 noise, so the island looks the same on every visit
  function hash(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 982451653);
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h = Math.imul(h ^ (h >>> 13), 3266489917);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // ---------- Layout (all in tiles: x, y, w, h) ----------
  const PATHS = [
    { x: 17, y: 13, w: 6, h: 5 },  // plaza (spawn)
    { x: 19, y: 7, w: 2, h: 6 },   // north → ADA University
    { x: 21, y: 10, w: 9, h: 2 },  // → Hackathon Arena
    { x: 4, y: 13, w: 13, h: 2 },  // west → Project Lab kiosks
    { x: 8, y: 20, w: 11, h: 2 },  // → School No. 115
    { x: 19, y: 18, w: 2, h: 8 },  // south
    { x: 21, y: 24, w: 4, h: 2 },  // → SeaSentry Station
    { x: 23, y: 17, w: 10, h: 2 }, // east → Holberton School
  ];

  const ARENA = { x: 25, y: 6, w: 9, h: 4 };

  // wall = rows of front wall; the rest of the footprint is roof.
  // door/doorW = tile column(s) of the door in the front wall.
  const BUILDINGS = [
    {
      id: "ada", label: "ADA UNIVERSITY", x: 15, y: 2, w: 10, h: 5, wall: 2, door: 19, doorW: 2,
      roof: "#2f5d7c", roofDark: "#22465e", roofLight: "#4a7fa3",
      wallColor: "#ece5d3", wallDark: "#cfc6b0", columns: true,
    },
    {
      id: "school", label: "SCHOOL No.115", x: 7, y: 17, w: 4, h: 3, wall: 1, door: 8, doorW: 2,
      roof: "#b5553f", roofDark: "#8c3f2f", roofLight: "#cf7058",
      wallColor: "#efe3c8", wallDark: "#d4c4a2",
    },
    {
      id: "holberton", label: "HOLBERTON", x: 29, y: 13, w: 5, h: 4, wall: 2, door: 31, doorW: 1,
      roof: "#3a3f4b", roofDark: "#2a2e37", roofLight: "#555c6e",
      wallColor: "#e7e3db", wallDark: "#c8c2b5", stripe: "#d64545",
    },
    {
      id: "seasentry", label: "SEASENTRY", x: 22, y: 21, w: 5, h: 3, wall: 1, door: 24, doorW: 1,
      roof: "#2f8f86", roofDark: "#226b64", roofLight: "#47b3a8",
      wallColor: "#f0f2f2", wallDark: "#cdd5d7", dish: true,
    },
    {
      id: "lab", label: "PROJECT LAB", x: 4, y: 8, w: 5, h: 3, wall: 1, door: 6, doorW: 1,
      roof: "#5d4f8c", roofDark: "#463b6b", roofLight: "#7a6bb0",
      wallColor: "#e9e6f0", wallDark: "#c9c4d8",
    },
  ];

  // Props stand on one tile (the scoreboard on two). Solid unless noted.
  const PROPS = [
    { id: "sign", kind: "signpost", col: 18, row: 13 },
    { id: "kiosk1", kind: "kiosk", col: 4, row: 12, n: "1" },
    { id: "kiosk2", kind: "kiosk", col: 6, row: 12, n: "2" },
    { id: "kiosk3", kind: "kiosk", col: 8, row: 12, n: "3" },
    { id: "trophy5", kind: "trophy", col: 26, row: 7, n: "5" },
    { id: "trophy3", kind: "trophy", col: 28, row: 7, n: "3" },
    { id: "statue", kind: "statue", col: 30, row: 7 },
    { id: "board", kind: "board", col: 32, row: 7 },
    { id: "scoreboard", kind: "scoreboard", col: 11, row: 19, w: 2 },
    { id: "pole-l", kind: "pole", col: 25, row: 6 },
    { id: "pole-r", kind: "pole", col: 33, row: 6 },
  ];

  // Skill gems sit on the paths, in the order of RESUME_DATA.gems
  const GEM_SPOTS = [
    [20, 9], [24, 10], [27, 11], [14, 13], [11, 14], [16, 21],
    [12, 20], [19, 22], [22, 25], [25, 18], [28, 17], [33, 9],
  ];
  const GEM_COLORS = [
    "#ffd43b", "#5b9bd5", "#f2994a", "#ff7043", "#ba68c8", "#4dd0e1",
    "#66bb6a", "#3dd6c6", "#ef5350", "#c0ca33", "#26a69a", "#e0e0e0",
  ];

  const SPAWN = { x: 19 * TILE, y: 15.3 * TILE };

  // ---------- Small drawing helpers ----------
  function rect(g, color, x, y, w, h) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }

  // Pixel-art disc made of 2px rows
  function blob(g, color, cx, cy, r) {
    g.fillStyle = color;
    for (let dy = -r; dy < r; dy += 2) {
      const yy = dy + 1;
      const hw = Math.floor(Math.sqrt(Math.max(0, r * r - yy * yy)) / 2) * 2;
      if (hw > 0) g.fillRect(cx - hw, cy + dy, hw * 2, 2);
    }
  }

  function sprite(w, h, draw) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    draw(g);
    return c;
  }

  function text(g, str, x, y, size, color, align) {
    g.font = `700 ${size}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
    g.textAlign = align || "center";
    g.textBaseline = "middle";
    g.fillStyle = color;
    g.fillText(str, x, y);
  }

  // ---------- Tiles ----------
  function inRect(x, y, r, m) {
    return x >= r.x - m && x < r.x + r.w + m && y >= r.y - m && y < r.y + r.h + m;
  }

  function buildTiles() {
    const tiles = new Uint8Array(COLS * ROWS);
    const cx = 19.5, cy = 13.6, rx = 18, ry = 12.6;

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        let land = false;
        if (x > 0 && y > 0 && x < COLS - 1 && y < ROWS - 1) {
          const dx = (x + 0.5 - cx) / rx;
          const dy = (y + 0.5 - cy) / ry;
          const a = Math.atan2(dy, dx);
          const r = 1 + 0.05 * Math.sin(a * 5 + 0.6) + 0.035 * Math.sin(a * 9 + 2.1) + 0.02 * Math.sin(a * 14 + 4);
          land = dx * dx + dy * dy < r * r;
        }
        tiles[y * COLS + x] = land ? T.GRASS : T.WATER;
      }
    }

    // Every place stands on land, with at least one tile of margin
    const keep = [...PATHS, ARENA, ...BUILDINGS, ...PROPS.map((p) => ({ x: p.col, y: p.row, w: p.w || 1, h: 1 }))];
    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (keep.some((r) => inRect(x, y, r, 1))) tiles[y * COLS + x] = T.GRASS;
      }
    }

    // Beach: land within one tile of water (sometimes two)
    const isWater = (x, y) => x < 0 || y < 0 || x >= COLS || y >= ROWS || tiles[y * COLS + x] === T.WATER;
    const nearWater = (x, y, d) => {
      for (let j = -d; j <= d; j++) for (let i = -d; i <= d; i++) if (isWater(x + i, y + j)) return true;
      return false;
    };
    const beach = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (isWater(x, y)) continue;
        if (nearWater(x, y, 1) || (nearWater(x, y, 2) && hash(x, y, 2) < 0.4)) beach.push(y * COLS + x);
      }
    }
    beach.forEach((i) => (tiles[i] = T.SAND));

    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (PATHS.some((r) => inRect(x, y, r, 0))) tiles[y * COLS + x] = T.PATH;
        if (inRect(x, y, ARENA, 0)) tiles[y * COLS + x] = T.FLOOR;
      }
    }
    return tiles;
  }

  // Distance (in tiles, up to 3) from each water tile to the nearest land
  function waterDepth(tiles) {
    const depth = new Uint8Array(COLS * ROWS);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (tiles[y * COLS + x] !== T.WATER) continue;
        let d = 3;
        for (let j = -2; j <= 2; j++) {
          for (let i = -2; i <= 2; i++) {
            const xx = x + i, yy = y + j;
            if (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS) continue;
            if (tiles[yy * COLS + xx] !== T.WATER) d = Math.min(d, Math.max(Math.abs(i), Math.abs(j)));
          }
        }
        depth[y * COLS + x] = d;
      }
    }
    return depth;
  }

  // ---------- Terrain (pre-rendered once) ----------
  const GRASS = ["#5b9d55", "#5ea258", "#58994f"];
  const WATER = ["", "#3d8ec0", "#3480b4", "#2b70a3"];
  const STONES = ["#c2baa6", "#b8b09b", "#cbc4b1"];
  const PETALS = ["#f48fb1", "#ffffff", "#ce93d8", "#ffab91"];

  function drawTerrain(world, reduced) {
    const { tiles, depth } = world;
    const tileAt = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? T.WATER : tiles[y * COLS + x]);

    return sprite(W, H, (g) => {
      for (let ty = 0; ty < ROWS; ty++) {
        for (let tx = 0; tx < COLS; tx++) {
          const x = tx * TILE, y = ty * TILE;
          const type = tiles[ty * COLS + tx];

          if (type === T.WATER) {
            rect(g, WATER[depth[ty * COLS + tx]], x, y, TILE, TILE);
            if (hash(tx, ty, 4) < 0.35) rect(g, "rgba(255,255,255,0.08)", x + 4 + Math.floor(hash(tx, ty, 5) * 12) * 2, y + 6 + Math.floor(hash(tx, ty, 6) * 10) * 2, 2, 2);
          } else if (type === T.SAND) {
            rect(g, "#e7d39c", x, y, TILE, TILE);
            for (let k = 0; k < 6; k++) {
              const sx = Math.floor(hash(tx, ty, 10 + k) * 15) * 2;
              const sy = Math.floor(hash(tx, ty, 20 + k) * 15) * 2;
              rect(g, k % 2 ? "#d6bf86" : "#f2e3b6", x + sx, y + sy, 2, 2);
            }
          } else if (type === T.GRASS) {
            rect(g, GRASS[Math.floor(hash(tx, ty, 1) * 3)], x, y, TILE, TILE);
            for (let k = 0; k < 4; k++) {
              const sx = 2 + Math.floor(hash(tx, ty, 30 + k) * 13) * 2;
              const sy = 2 + Math.floor(hash(tx, ty, 40 + k) * 12) * 2;
              rect(g, "#4b8a47", x + sx, y + sy, 2, 4);
              rect(g, "#4b8a47", x + sx + 2, y + sy + 2, 2, 2);
              if (k < 2) rect(g, "#72b665", x + sx - 4, y + sy + 4, 2, 2);
            }
          } else if (type === T.PATH) {
            rect(g, "#8e8677", x, y, TILE, TILE);
            for (let r = 0; r < 2; r++) {
              for (let c = 0; c < 2; c++) {
                const sx = x + c * 16 + 1, sy = y + r * 16 + 1;
                rect(g, STONES[Math.floor(hash(tx * 2 + c, ty * 2 + r, 7) * 3)], sx, sy, 14, 14);
                rect(g, "#d8d1bf", sx + 2, sy, 10, 2);
                rect(g, "#a39b88", sx, sy + 12, 14, 2);
              }
            }
          } else if (type === T.FLOOR) {
            rect(g, "#3f4459", x, y, TILE, TILE);
            rect(g, (tx + ty) % 2 ? "#4b5169" : "#474d64", x + 2, y + 2, 28, 28);
            if (tileAt(tx, ty - 1) !== T.FLOOR) rect(g, "#c8b68e", x, y, TILE, 2);
            if (tileAt(tx, ty + 1) !== T.FLOOR) rect(g, "#c8b68e", x, y + 30, TILE, 2);
            if (tileAt(tx - 1, ty) !== T.FLOOR) rect(g, "#c8b68e", x, y, 2, TILE);
            if (tileAt(tx + 1, ty) !== T.FLOOR) rect(g, "#c8b68e", x + 30, y, 2, TILE);
          }
        }
      }

      // Edges: jagged grass over the sand, foam where water meets land
      const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let ty = 0; ty < ROWS; ty++) {
        for (let tx = 0; tx < COLS; tx++) {
          const type = tiles[ty * COLS + tx];
          const x = tx * TILE, y = ty * TILE;
          sides.forEach(([sx, sy], s) => {
            const n = tileAt(tx + sx, ty + sy);
            let color = null;
            if (type === T.SAND && n === T.GRASS) color = GRASS[0];
            else if (type === T.WATER && n !== T.WATER) color = "rgba(214,240,248,0.75)";
            if (!color) return;
            for (let k = 0; k < 8; k++) {
              const d = 2 + Math.floor(hash(tx * 4 + s, ty * 4 + k, 9) * 2.5) * 2;
              if (s === 0) rect(g, color, x + k * 4, y, 4, d);
              if (s === 2) rect(g, color, x + k * 4, y + TILE - d, 4, d);
              if (s === 3) rect(g, color, x, y + k * 4, d, 4);
              if (s === 1) rect(g, color, x + TILE - d, y + k * 4, d, 4);
            }
          });
        }
      }

      // Flowers
      world.flowers.forEach(([tx, ty]) => {
        const count = 1 + Math.floor(hash(tx, ty, 50) * 3);
        for (let k = 0; k < count; k++) {
          const fx = tx * TILE + 4 + Math.floor(hash(tx, ty, 51 + k) * 11) * 2;
          const fy = ty * TILE + 4 + Math.floor(hash(tx, ty, 61 + k) * 11) * 2;
          const petal = PETALS[Math.floor(hash(tx, ty, 71 + k) * PETALS.length)];
          rect(g, petal, fx - 2, fy, 6, 2);
          rect(g, petal, fx, fy - 2, 2, 6);
          rect(g, "#ffd75e", fx, fy, 2, 2);
        }
      });

      // Reduced motion: waves are painted once instead of animated
      if (reduced) drawWaves(g, world, 0, 0, COLS, ROWS, 0, true);
    });
  }

  // ---------- Water animation ----------
  function drawWaves(g, world, tx0, ty0, tx1, ty1, t, still) {
    const { tiles, depth } = world;
    for (let ty = Math.max(0, ty0); ty < Math.min(ROWS, ty1); ty++) {
      for (let tx = Math.max(0, tx0); tx < Math.min(COLS, tx1); tx++) {
        const i = ty * COLS + tx;
        if (tiles[i] !== T.WATER) continue;
        const x = tx * TILE, y = ty * TILE;
        const h = hash(tx, ty, 8);

        if (h < 0.55) {
          const phase = t * 1.4 + h * 40;
          const ox = Math.round((h * 16 + (still ? 0 : Math.sin(phase) * 4)) / 2) * 2;
          const oy = 6 + Math.floor(hash(tx, ty, 12) * 10) * 2;
          const a = still ? 0.2 : 0.14 + 0.12 * (0.5 + 0.5 * Math.sin(phase * 0.8));
          g.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
          g.fillRect(x + ox, y + oy, 8, 2);
          g.fillRect(x + ox + 2, y + oy - 2, 4, 2);
        }

        // Foam on the shoreline breathes in and out
        if (!still && depth[i] === 1) {
          const a = 0.12 + 0.12 * Math.sin(t * 2 + h * 6);
          if (a <= 0.01) continue;
          g.fillStyle = `rgba(230,248,252,${a.toFixed(3)})`;
          const tileAt = (xx, yy) => (xx < 0 || yy < 0 || xx >= COLS || yy >= ROWS ? T.WATER : tiles[yy * COLS + xx]);
          if (tileAt(tx, ty - 1) !== T.WATER) g.fillRect(x, y + 4, TILE, 2);
          if (tileAt(tx, ty + 1) !== T.WATER) g.fillRect(x, y + TILE - 6, TILE, 2);
          if (tileAt(tx - 1, ty) !== T.WATER) g.fillRect(x + 4, y, 2, TILE);
          if (tileAt(tx + 1, ty) !== T.WATER) g.fillRect(x + TILE - 6, y, 2, TILE);
        }
      }
    }
  }

  // ---------- Sprites ----------
  const TREE_SPRITES = [
    // Round tree (40x48; the tile is the bottom 32x32, offset 4px right)
    sprite(40, 48, (g) => {
      rect(g, "#6e4a2e", 17, 30, 6, 14);
      rect(g, "#5a3b24", 21, 30, 2, 14);
      blob(g, "#2f6b3a", 20, 20, 16);
      blob(g, "#3f8547", 19, 18, 13);
      blob(g, "#58a35a", 15, 13, 6);
      rect(g, "#7cc274", 13, 10, 2, 2);
    }),
    // Pine
    sprite(40, 48, (g) => {
      rect(g, "#6e4a2e", 17, 36, 6, 8);
      const layers = [[2, 6, "#2c5e3a"], [10, 10, "#2f6b3a"], [18, 14, "#336f3e"], [26, 16, "#2c5e3a"]];
      layers.forEach(([top, half, color]) => {
        for (let r = 0; r < 12; r += 2) {
          const hw = Math.min(half, 2 + r);
          rect(g, color, 20 - hw, top + r, hw * 2, 2);
        }
      });
      rect(g, "#4c9150", 18, 4, 2, 6);
      rect(g, "#4c9150", 14, 22, 4, 2);
    }),
  ];

  // ---------- Buildings ----------
  function drawBuilding(g, b, t, reduced) {
    const x = b.x * TILE, y = b.y * TILE, w = b.w * TILE, h = b.h * TILE;
    const wallH = b.wall * TILE;
    const roofH = h - wallH;
    const wy = y + roofH;

    // Shadow on the ground
    rect(g, "rgba(16,40,20,0.28)", x + 6, y + h, w - 2, 4);
    rect(g, "rgba(16,40,20,0.28)", x + w, y + 10, 4, h - 6);

    // Front wall
    rect(g, b.wallColor, x + 2, wy, w - 4, wallH);
    rect(g, b.wallDark, x + 2, y + h - 4, w - 4, 4);
    if (b.stripe) rect(g, b.stripe, x + 2, wy + 4, w - 4, 4);

    // Windows (a tall one per column on two-row walls)
    const tall = b.wall > 1;
    for (let c = 0; c < b.w; c++) {
      const col = b.x + c;
      if (col >= b.door && col < b.door + b.doorW) continue;
      const wx = x + c * TILE + 8;
      const wyy = wy + (tall ? 16 : 8);
      const wh = tall ? 30 : 14;
      if (b.columns) {
        rect(g, "#f8f4e8", x + c * TILE, wy, 4, wallH - 4);
        rect(g, "#d8cfba", x + c * TILE + 4, wy, 2, wallH - 4);
      }
      rect(g, "#4a4038", wx, wyy, 16, wh);
      rect(g, "#9fd6e8", wx + 2, wyy + 2, 12, wh - 4);
      rect(g, "#c8ecf6", wx + 2, wyy + 2, 4, 4);
      if (tall) rect(g, "#4a4038", wx, wyy + wh / 2 - 1, 16, 2);
    }

    // Door
    const dx = b.door * TILE, dw = b.doorW * TILE;
    const doorH = tall ? 40 : 26;
    rect(g, "#4a3424", dx + 6, y + h - doorH, dw - 12, doorH);
    rect(g, "#7a5232", dx + 8, y + h - doorH + 2, dw - 16, doorH - 2);
    if (b.doorW > 1) rect(g, "#4a3424", dx + dw / 2 - 1, y + h - doorH + 2, 2, doorH - 2);
    rect(g, "#e0c068", dx + dw - 14, y + h - doorH / 2, 2, 2);

    // Roof with shingle rows
    rect(g, b.roof, x, y, w, roofH + 4);
    for (let ry = y + 8, k = 0; ry < y + roofH - 4; ry += 8, k++) {
      rect(g, b.roofDark, x, ry, w, 2);
      for (let rx = x + (k % 2 ? 4 : 12); rx < x + w; rx += 16) rect(g, b.roofDark, rx, ry - 6, 2, 6);
    }
    rect(g, b.roofLight, x, y, w, 2);
    rect(g, b.roofDark, x, y, 2, roofH + 4);
    rect(g, b.roofDark, x + w - 2, y, 2, roofH + 4);
    rect(g, b.roofDark, x - 2, y + roofH, w + 4, 4);

    // Name plaque
    g.font = '700 9px ui-monospace, "Cascadia Mono", Consolas, monospace';
    const tw = Math.ceil(g.measureText(b.label).width / 2) * 2 + 12;
    const px = Math.round((x + w / 2 - tw / 2) / 2) * 2;
    const py = y + roofH - 20;
    rect(g, "#1b1f27", px, py, tw, 14);
    rect(g, b.roofLight, px, py, tw, 2);
    text(g, b.label, x + w / 2, py + 8, 9, "#f3ead6");

    if (b.dish) drawDish(g, x + w - 30, y + 2, t, reduced);
  }

  // Satellite dish on the SeaSentry roof: the bowl turns around its mast
  function drawDish(g, x, y, t, reduced) {
    const angle = reduced ? 0.7 : t * 0.9;
    const c = Math.cos(angle);
    rect(g, "#8b969c", x + 10, y + 8, 4, 16);
    rect(g, "#6b767c", x + 6, y + 22, 12, 4);
    const half = Math.max(2, Math.round(Math.abs(c) * 10));
    g.fillStyle = c > 0 ? "#e8eef0" : "#b9c6cc";
    g.beginPath();
    g.ellipse(x + 12, y + 6, half, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = c > 0 ? "#c3d0d5" : "#97a6ad";
    g.beginPath();
    g.ellipse(x + 12, y + 6, Math.max(1, half - 3), 6, 0, 0, Math.PI * 2);
    g.fill();
    // Feed arm points out of the bowl
    const fx = x + 12 + Math.round(Math.sin(angle) * 8);
    rect(g, "#5f6b71", Math.min(x + 12, fx), y + 5, Math.abs(fx - (x + 12)) + 2, 2);
    rect(g, "#3dd6c6", fx - 1, y + 4, 4, 4);
    // Blinking beacon
    if (reduced || Math.sin(t * 4) > 0) rect(g, "#ff6b5b", x + 10, y - 6, 4, 4);
  }

  // ---------- Props ----------
  function drawProp(g, p, t, state) {
    const x = p.col * TILE, y = p.row * TILE;
    const read = state.read && state.read.has(p.id);

    switch (p.kind) {
      case "signpost":
        rect(g, "rgba(16,40,20,0.25)", x + 8, y + 28, 16, 4);
        rect(g, "#6e4a2e", x + 14, y + 12, 4, 18);
        rect(g, "#8a6638", x + 2, y + 2, 28, 16);
        rect(g, "#c8a26a", x + 4, y + 4, 24, 12);
        rect(g, "#8a6638", x + 7, y + 7, 18, 2);
        rect(g, "#8a6638", x + 7, y + 11, 12, 2);
        break;

      case "kiosk": {
        rect(g, "rgba(16,40,20,0.25)", x + 6, y + 28, 20, 4);
        rect(g, "#59606e", x + 12, y + 20, 8, 10);
        rect(g, "#2e333d", x + 4, y + 2, 24, 20);
        rect(g, "#454c5a", x + 4, y + 2, 24, 2);
        const flicker = state.reduced ? 1 : 0.85 + 0.15 * Math.sin(t * 6 + x);
        g.globalAlpha = flicker;
        rect(g, read ? "#2a9d8f" : "#3dd6c6", x + 7, y + 5, 18, 12);
        g.globalAlpha = 1;
        if (read) {
          // Checkmark once read
          rect(g, "#0f2f2c", x + 10, y + 11, 2, 2);
          rect(g, "#0f2f2c", x + 12, y + 13, 2, 2);
          rect(g, "#0f2f2c", x + 14, y + 11, 2, 2);
          rect(g, "#0f2f2c", x + 16, y + 9, 2, 2);
          rect(g, "#0f2f2c", x + 18, y + 7, 2, 2);
        } else {
          rect(g, "#1f6f68", x + 9, y + 8, 10, 2);
          rect(g, "#1f6f68", x + 9, y + 12, 14, 2);
        }
        rect(g, "#454c5a", x + 2, y + 28, 28, 2);
        text(g, p.n, x + 16, y + 25, 7, "#e7e3db");
        break;
      }

      case "trophy": {
        rect(g, "rgba(16,40,20,0.3)", x + 4, y + 28, 24, 4);
        rect(g, "#bfb8a9", x + 4, y + 14, 24, 16);
        rect(g, "#e6e1d6", x + 4, y + 14, 24, 2);
        rect(g, "#1b1f27", x + 10, y + 18, 12, 10);
        text(g, p.n, x + 16, y + 23, 9, "#ffcc4d");
        // Cup
        rect(g, "#b8902a", x + 11, y - 12, 12, 2);
        rect(g, "#e8c04a", x + 10, y - 10, 12, 10);
        rect(g, "#b8902a", x + 20, y - 10, 2, 10);
        rect(g, "#e8c04a", x + 6, y - 8, 4, 2);
        rect(g, "#e8c04a", x + 6, y - 8, 2, 6);
        rect(g, "#e8c04a", x + 22, y - 8, 4, 2);
        rect(g, "#e8c04a", x + 24, y - 8, 2, 6);
        rect(g, "#b8902a", x + 14, y, 4, 6);
        rect(g, "#e8c04a", x + 11, y + 6, 10, 4);
        rect(g, "#fff6cc", x + 12, y - 8, 2, 4);
        if (!state.reduced && Math.sin(t * 2.5 + x) > 0.85) rect(g, "#ffffff", x + 24, y - 14, 2, 2);
        break;
      }

      case "statue":
        rect(g, "rgba(16,40,20,0.3)", x + 4, y + 28, 24, 4);
        rect(g, "#9a958a", x + 4, y + 14, 24, 16);
        rect(g, "#bdb7aa", x + 4, y + 14, 24, 2);
        // Game controller
        rect(g, "#2e3440", x + 2, y - 2, 28, 12);
        rect(g, "#2e3440", x + 2, y + 8, 8, 6);
        rect(g, "#2e3440", x + 22, y + 8, 8, 6);
        rect(g, "#4a5263", x + 2, y - 2, 28, 2);
        rect(g, "#c8b68e", x + 8, y + 2, 2, 6);
        rect(g, "#c8b68e", x + 6, y + 4, 6, 2);
        rect(g, "#ef5350", x + 22, y + 2, 2, 2);
        rect(g, "#66bb6a", x + 24, y + 4, 2, 2);
        rect(g, "#5b9bd5", x + 20, y + 4, 2, 2);
        rect(g, "#ffd43b", x + 22, y + 6, 2, 2);
        break;

      case "board":
        rect(g, "rgba(16,40,20,0.3)", x + 4, y + 28, 24, 4);
        rect(g, "#5e4426", x + 6, y + 14, 4, 16);
        rect(g, "#5e4426", x + 22, y + 14, 4, 16);
        rect(g, "#5e4426", x, y - 6, 32, 24);
        rect(g, "#8a6638", x + 2, y - 4, 28, 20);
        rect(g, "#f4f1e8", x + 4, y - 2, 10, 8);
        rect(g, "#fff3b0", x + 16, y - 2, 11, 7);
        rect(g, "#dfeef5", x + 8, y + 8, 12, 6);
        rect(g, "#ef5350", x + 8, y - 2, 2, 2);
        rect(g, "#5b9bd5", x + 21, y - 2, 2, 2);
        rect(g, "#66bb6a", x + 13, y + 8, 2, 2);
        break;

      case "scoreboard": {
        rect(g, "rgba(16,40,20,0.25)", x + 4, y + 28, 58, 4);
        rect(g, "#5a6170", x + 8, y + 4, 4, 26);
        rect(g, "#5a6170", x + 52, y + 4, 4, 26);
        rect(g, "#3a4352", x, y - 30, 64, 38);
        rect(g, "#151a22", x + 2, y - 28, 60, 34);
        text(g, "SCORE", x + 32, y - 22, 7, "#8d97a8");
        text(g, state.score || "---.-", x + 32, y - 9, 12, "#ffcc4d");
        text(g, "/ 700", x + 32, y + 2, 7, "#c9ced8");
        break;
      }

      case "pole":
        rect(g, "rgba(16,40,20,0.25)", x + 10, y + 28, 12, 4);
        rect(g, "#c8b68e", x + 14, y - 26, 4, 56);
        rect(g, "#e6d7b0", x + 14, y - 26, 2, 56);
        rect(g, "#e6d7b0", x + 12, y - 30, 8, 4);
        break;
    }
  }

  // Banner strung between the two arena poles
  function drawBanner(g, t) {
    const x0 = 25 * TILE + 18, x1 = 33 * TILE + 14;
    const y = 6 * TILE - 24;
    rect(g, "#1b1f27", x0, y, x1 - x0, 16);
    rect(g, "#c8b68e", x0, y, x1 - x0, 2);
    rect(g, "#c8b68e", x0, y + 14, x1 - x0, 2);
    text(g, "HACKATHON ARENA", (x0 + x1) / 2, y + 8, 9, "#f3ead6");
    for (let fx = x0 + 6; fx < x1 - 6; fx += 14) {
      const color = ["#ef5350", "#ffd43b", "#3dd6c6", "#5b9bd5"][((fx - x0) / 14) % 4];
      rect(g, color, fx, y + 16, 6, 2);
      rect(g, color, fx + 2, y + 18, 2, 2);
    }
  }

  // Floating "E" key prompt
  function drawPrompt(g, x, y, t, reduced) {
    const bob = reduced ? 0 : Math.round(Math.sin(t * 5) * 1.5) * 2;
    const px = Math.round(x) - 8, py = Math.round(y) - 20 + bob;
    rect(g, "rgba(0,0,0,0.35)", px + 2, py + 2, 16, 16);
    rect(g, "#1b1f27", px, py, 16, 16);
    rect(g, "#f3ead6", px + 2, py + 2, 12, 12);
    rect(g, "#c8b68e", px + 2, py + 12, 12, 2);
    text(g, "E", px + 8, py + 7, 9, "#1b1f27");
  }

  // Skill gem: a small faceted diamond that bobs above its tile
  const GEM_ROWS = [4, 8, 12, 12, 8, 4];
  function drawGem(g, x, y, color, t, reduced, i) {
    const bob = reduced ? 0 : Math.round(Math.sin(t * 3 + i * 1.7) * 1.5) * 2;
    const top = Math.round(y) - 14 + bob;
    const cx = Math.round(x);
    rect(g, "rgba(10,25,15,0.3)", cx - 4 + (bob ? 0 : -2), Math.round(y) + 2, bob ? 8 : 12, 2);
    GEM_ROWS.forEach((w, r) => rect(g, "#1b1f27", cx - w / 2 - 2, top + r * 2 - (r === 0 ? 2 : 0), w + 4, r === 0 ? 4 : 2));
    rect(g, "#1b1f27", cx - 2, top + 12, 4, 2);
    GEM_ROWS.forEach((w, r) => {
      rect(g, color, cx - w / 2, top + r * 2, w, 2);
      rect(g, r < 2 ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.2)", r < 2 ? cx - w / 2 : cx, top + r * 2, w / 2, 2);
    });
    if (!reduced && Math.sin(t * 2 + i * 2.3) > 0.92) {
      rect(g, "#ffffff", cx + 6, top - 4, 2, 6);
      rect(g, "#ffffff", cx + 4, top - 2, 6, 2);
    }
  }

  // ---------- Collision ----------
  function buildSolids(world) {
    const solid = new Array(COLS * ROWS).fill(0);
    const setRect = (tx, ty, r) => (solid[ty * COLS + tx] = r);

    for (let i = 0; i < COLS * ROWS; i++) if (world.tiles[i] === T.WATER) solid[i] = 1;
    BUILDINGS.forEach((b) => {
      for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) solid[y * COLS + x] = 1;
    });
    PROPS.forEach((p) => {
      const x = p.col * TILE, y = p.row * TILE;
      for (let k = 0; k < (p.w || 1); k++) {
        const pad = p.kind === "pole" ? 12 : p.kind === "signpost" ? 6 : 4;
        setRect(p.col + k, p.row, { x0: x + k * TILE + pad, y0: y + 14, x1: x + (k + 1) * TILE - pad, y1: y + 31 });
      }
    });
    world.trees.forEach((tr) => {
      const x = tr.col * TILE, y = tr.row * TILE;
      setRect(tr.col, tr.row, { x0: x + 9, y0: y + 18, x1: x + 23, y1: y + 31 });
    });
    return solid;
  }

  // True if the box (x0,y0)-(x1,y1) overlaps water, a wall or a prop
  function isBlocked(world, x0, y0, x1, y1) {
    const tx0 = Math.floor(x0 / TILE), tx1 = Math.floor((x1 - 0.01) / TILE);
    const ty0 = Math.floor(y0 / TILE), ty1 = Math.floor((y1 - 0.01) / TILE);
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
        const s = world.solid[ty * COLS + tx];
        if (s === 1) return true;
        if (s && x0 < s.x1 && x1 > s.x0 && y0 < s.y1 && y1 > s.y0) return true;
      }
    }
    return false;
  }

  // ---------- Interaction spots ----------
  // x/y: where the player's feet must be (within r px); ax/ay: where the
  // floating "E" prompt is drawn.
  const PROMPT_TOP = { signpost: 0, kiosk: -2, trophy: -16, statue: -4, board: -8 };

  function buildInteractables() {
    const list = [];
    BUILDINGS.forEach((b) => {
      if (b.id === "lab") return; // the Lab is visited through its kiosks
      const x = (b.door + b.doorW / 2) * TILE;
      const bottom = (b.y + b.h) * TILE;
      list.push({ id: b.id, x, y: bottom + 14, r: 38, ax: x, ay: bottom - (b.wall > 1 ? 40 : 26) - 4 });
    });
    PROPS.forEach((p) => {
      if (!(p.kind in PROMPT_TOP)) return;
      const x = (p.col + 0.5) * TILE;
      list.push({ id: p.id, x, y: (p.row + 1) * TILE + 14, r: 32, ax: x, ay: p.row * TILE + PROMPT_TOP[p.kind] });
    });
    return list;
  }

  // Where the guide arrow points for each quest place
  const PLACE_POINTS = {
    ada: { x: 20 * TILE, y: 7.5 * TILE },
    school: { x: 9 * TILE, y: 20.5 * TILE },
    holberton: { x: 31.5 * TILE, y: 17.5 * TILE },
    seasentry: { x: 24.5 * TILE, y: 24.5 * TILE },
    lab: { x: 6.5 * TILE, y: 13.5 * TILE },
    arena: { x: 29.5 * TILE, y: 8.5 * TILE },
  };

  // ---------- Build the world ----------
  function create(options) {
    const reduced = !!(options && options.reduced);
    const tiles = buildTiles();
    const world = { tiles, depth: waterDepth(tiles), trees: [], flowers: [] };

    // Tiles that must stay clear of trees and flowers
    const busy = new Uint8Array(COLS * ROWS);
    const mark = (x, y) => {
      if (x >= 0 && y >= 0 && x < COLS && y < ROWS) busy[y * COLS + x] = 1;
    };
    BUILDINGS.forEach((b) => {
      for (let y = b.y - 1; y <= b.y + b.h; y++) for (let x = b.x - 1; x <= b.x + b.w; x++) mark(x, y);
    });
    PROPS.forEach((p) => {
      for (let y = p.row - 2; y <= p.row + 1; y++) for (let x = p.col - 1; x <= p.col + (p.w || 1); x++) mark(x, y);
    });
    GEM_SPOTS.forEach(([x, y]) => mark(x, y));
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const type = tiles[y * COLS + x];
        if (type === T.PATH || type === T.FLOOR) {
          mark(x, y);
          mark(x + 1, y); mark(x - 1, y); mark(x, y + 1); mark(x, y - 1);
        }
      }
    }

    for (let y = 1; y < ROWS - 1; y++) {
      for (let x = 1; x < COLS - 1; x++) {
        if (tiles[y * COLS + x] !== T.GRASS || busy[y * COLS + x]) continue;
        if (hash(x, y, 1) < 0.42) world.trees.push({ col: x, row: y, kind: hash(x, y, 3) < 0.3 ? 1 : 0 });
        else if (hash(x, y, 13) < 0.25) world.flowers.push([x, y]);
      }
    }

    world.solid = buildSolids(world);
    world.terrain = drawTerrain(world, reduced);
    world.interactables = buildInteractables();

    // Everything that is y-sorted with the player, by the y of its base
    world.drawables = [
      ...world.trees.map((tr) => ({
        type: "tree", ref: tr, y: (tr.row + 1) * TILE - 2,
        box: [tr.col * TILE - 4, tr.row * TILE - 16, tr.col * TILE + 36, tr.row * TILE + 32],
      })),
      ...BUILDINGS.map((b) => ({
        type: "building", ref: b, y: (b.y + b.h) * TILE,
        box: [b.x * TILE - 4, b.y * TILE - 12, (b.x + b.w) * TILE + 6, (b.y + b.h) * TILE + 6],
      })),
      ...PROPS.map((p) => ({
        type: "prop", ref: p, y: (p.row + 1) * TILE - 1,
        box: [p.col * TILE - 4, p.row * TILE - 34, (p.col + (p.w || 1)) * TILE + 4, (p.row + 1) * TILE + 4],
      })),
      { type: "banner", y: 6 * TILE + 1, box: [25 * TILE, 6 * TILE - 26, 34 * TILE, 6 * TILE] },
    ];

    return world;
  }

  function drawEntity(g, d, t, state) {
    if (d.type === "tree") {
      g.drawImage(TREE_SPRITES[d.ref.kind], d.ref.col * TILE - 4, d.ref.row * TILE - 16);
    } else if (d.type === "building") {
      drawBuilding(g, d.ref, t, state.reduced);
    } else if (d.type === "prop") {
      drawProp(g, d.ref, t, state);
    } else if (d.type === "banner") {
      drawBanner(g, t);
    }
  }

  Island.World = {
    TILE, COLS, ROWS, W, H, T,
    BUILDINGS, PROPS, GEM_SPOTS, GEM_COLORS, SPAWN, PLACE_POINTS,
    hash, rect, blob, text, sprite,
    create, isBlocked, drawWaves, drawEntity, drawPrompt, drawGem,
  };
})();
