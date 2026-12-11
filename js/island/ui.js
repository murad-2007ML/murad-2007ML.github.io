/* ==========================================================================
   ui.js — Murad's Island: everything drawn in HTML on top of the canvas
   Dialogue box, toasts, HUD, the Journal and the guide arrow. All text is
   real DOM text, so screen readers can read it.
   ========================================================================== */
(function () {
  "use strict";

  const Island = (window.Island = window.Island || {});
  const TYPE_SPEED = 55; // characters per second
  const TICK_EVERY = 3;  // characters per typewriter tick

  // ---------- Dialogue ----------
  // show(title, lines, onClose): opens the box. advance(): finishes the
  // typewriter, or moves to the next line, or closes after the last one.
  // onType(): called every few letters while the text types out.
  function createDialogue(root, isReduced, onType) {
    const nameEl = root.querySelector(".dialogue-name");
    const textEl = root.querySelector(".dialogue-text");
    const liveEl = root.querySelector(".dialogue-live");
    const nextEl = root.querySelector(".dialogue-next");
    const nextLabel = nextEl.querySelector(".dialogue-next-label");
    const countEl = root.querySelector(".dialogue-count");

    let lines = [];
    let index = 0;
    let shown = 0;
    let onClose = null;

    const dialogue = {
      open: false,

      show(title, newLines, closeCallback) {
        lines = newLines;
        index = 0;
        onClose = closeCallback || null;
        nameEl.textContent = title;
        root.hidden = false;
        dialogue.open = true;
        startLine();
      },

      get typing() {
        return dialogue.open && shown < lines[index].length;
      },

      update(dt) {
        if (!dialogue.typing) return;
        const before = Math.floor(shown / TICK_EVERY);
        shown = Math.min(lines[index].length, shown + dt * TYPE_SPEED);
        if (Math.floor(shown / TICK_EVERY) > before) onType();
        render();
      },

      advance() {
        if (!dialogue.open) return;
        if (dialogue.typing) {
          shown = lines[index].length;
          render();
        } else if (index < lines.length - 1) {
          index++;
          startLine();
        } else {
          dialogue.close();
        }
      },

      close() {
        if (!dialogue.open) return;
        dialogue.open = false;
        root.hidden = true;
        liveEl.textContent = "";
        const cb = onClose;
        onClose = null;
        if (cb) cb();
      },
    };

    function startLine() {
      shown = isReduced() ? lines[index].length : 0;
      // Screen readers get the whole line at once, not letter by letter
      liveEl.textContent = `${nameEl.textContent}: ${lines[index]}`;
      countEl.textContent = lines.length > 1 ? `${index + 1}/${lines.length}` : "";
      render();
    }

    function render() {
      const line = lines[index];
      textEl.textContent = line.slice(0, Math.floor(shown));
      const done = shown >= line.length;
      root.classList.toggle("is-done", done);
      nextLabel.textContent = !done ? "Skip" : index < lines.length - 1 ? "Next" : "Close";
    }

    nextEl.addEventListener("click", (e) => {
      e.stopPropagation();
      dialogue.advance();
    });
    // Tapping anywhere on the box also continues
    root.addEventListener("click", () => dialogue.advance());

    return dialogue;
  }

  // ---------- Toasts ----------
  function createToasts(root) {
    return function toast(message, kind) {
      const el = document.createElement("p");
      el.className = "toast" + (kind ? ` toast--${kind}` : "");
      el.textContent = message;
      root.appendChild(el);
      // Keep at most three on screen
      while (root.children.length > 3) root.firstElementChild.remove();
      setTimeout(() => el.classList.add("is-leaving"), 2200);
      setTimeout(() => el.remove(), 2700);
    };
  }

  // ---------- HUD: quest checklist (top-left) and skill gems (top-right) ----------
  function createHud(data, colors) {
    const countEl = document.getElementById("quest-count");
    const listEl = document.getElementById("quest-list");
    const gemsEl = document.getElementById("gem-slots");
    const gemsLabel = document.getElementById("gem-count");

    listEl.innerHTML = "";
    const placeItems = data.places.map((place) => {
      const li = document.createElement("li");
      li.innerHTML = '<span class="quest-check" aria-hidden="true"></span><span class="quest-name"></span><span class="sr-only quest-state"></span>';
      li.querySelector(".quest-name").textContent = place.name;
      listEl.appendChild(li);
      return { id: place.id, li };
    });

    gemsEl.innerHTML = "";
    const gemItems = data.gems.map((name, i) => {
      const li = document.createElement("li");
      li.className = "gem-slot";
      li.style.setProperty("--gem", colors[i]);
      gemsEl.appendChild(li);
      return { name, li };
    });

    return {
      setPlaces(visited) {
        countEl.textContent = `${visited.size}/${data.places.length}`;
        placeItems.forEach(({ id, li }) => {
          const done = visited.has(id);
          li.classList.toggle("is-done", done);
          li.querySelector(".quest-state").textContent = done ? " (visited)" : " (not visited yet)";
        });
      },
      setGems(found) {
        gemsLabel.textContent = `${found.size}/${data.gems.length}`;
        gemItems.forEach(({ name, li }, i) => {
          const has = found.has(i);
          li.classList.toggle("is-found", has);
          li.title = has ? name : "";
        });
      },
    };
  }

  // ---------- Journal: the readable resume ----------
  const LOCKED = "??? — keep exploring";

  function createJournal(root, data, getProgress) {
    const panel = root.querySelector(".journal-panel");
    const body = root.querySelector(".journal-body");
    const progressEl = root.querySelector(".journal-progress");
    let opener = null;

    function entryItem(entry, open) {
      const li = document.createElement("li");
      if (!open) {
        li.className = "is-locked";
        li.textContent = LOCKED;
        return li;
      }
      const title = document.createElement("strong");
      title.textContent = entry.title;
      li.appendChild(title);
      if (entry.detail) li.append(` — ${entry.detail}`);
      return li;
    }

    function render() {
      const { unlocked, gems, all } = getProgress();
      const gemIndex = (name) => data.gems.indexOf(name);
      const hasSkill = (name) => all || gemIndex(name) < 0 || gems.has(gemIndex(name));
      let found = 0;
      let total = 0;
      body.innerHTML = "";

      data.journal.forEach((section) => {
        const el = document.createElement("section");
        el.className = "journal-section";
        const heading = document.createElement("h3");
        heading.textContent = section.label;
        const count = document.createElement("span");
        count.className = "journal-count";
        heading.appendChild(count);
        el.appendChild(heading);

        let sectionFound = 0;
        let sectionTotal = 0;

        if (section.groups) {
          // Skills: a group shows once one of its gems is found
          section.groups.forEach((group) => {
            const gemNames = group.items.filter((name) => gemIndex(name) >= 0);
            const foundGems = gemNames.filter((name) => gems.has(gemIndex(name)));
            const open = all || foundGems.length > 0;
            sectionTotal += gemNames.length;
            sectionFound += all ? gemNames.length : foundGems.length;

            const wrap = document.createElement("div");
            wrap.className = "journal-group";
            const label = document.createElement("h4");
            label.textContent = open ? group.label : "???";
            wrap.appendChild(label);
            const tags = document.createElement("ul");
            tags.className = "journal-tags";
            if (open) {
              group.items.forEach((name) => {
                const li = document.createElement("li");
                const known = hasSkill(name);
                li.textContent = known ? name : "???";
                if (!known) li.className = "is-locked";
                tags.appendChild(li);
              });
            } else {
              const li = document.createElement("li");
              li.className = "is-locked";
              li.textContent = LOCKED;
              tags.appendChild(li);
            }
            wrap.appendChild(tags);
            el.appendChild(wrap);
          });
        } else {
          const list = document.createElement("ul");
          list.className = "journal-list";
          section.entries.forEach((entry) => {
            const open = all || unlocked.has(entry.id);
            sectionTotal++;
            if (open) sectionFound++;
            list.appendChild(entryItem(entry, open));
          });
          el.appendChild(list);
        }

        count.textContent = `${sectionFound}/${sectionTotal}`;
        found += sectionFound;
        total += sectionTotal;
        body.appendChild(el);
      });

      progressEl.textContent = all || found === total ? "Everything discovered" : `${found} of ${total} discovered`;
    }

    const journal = {
      open: false,

      show() {
        if (journal.open) return;
        opener = document.activeElement;
        render();
        root.hidden = false;
        journal.open = true;
        document.body.classList.add("journal-open");
        body.scrollTop = 0;
        panel.focus();
      },

      hide() {
        if (!journal.open) return;
        root.hidden = true;
        journal.open = false;
        document.body.classList.remove("journal-open");
        if (opener && opener.focus && document.contains(opener)) opener.focus();
        opener = null;
      },

      toggle() {
        if (journal.open) journal.hide();
        else journal.show();
      },

      render,
    };

    root.querySelectorAll("[data-journal-close]").forEach((el) => el.addEventListener("click", () => journal.hide()));

    // Keep Tab inside the panel while it is open
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Tab") return;
      const focusable = [...panel.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });

    return journal;
  }

  // ---------- Guide arrow (drawn on the canvas, in device px) ----------
  // Sits on the screen edge, pointing at a target that is off screen.
  // The top edge keeps clear of the HUD panels.
  function drawGuideArrow(g, tx, ty, w, h, unit, t, reduced) {
    const inset = 26 * unit;
    const top = 84 * unit;
    if (tx > inset && tx < w - inset && ty > top && ty < h - inset) return;

    const cx = w / 2, cy = (top + h - inset) / 2;
    const dx = tx - cx, dy = ty - cy;
    const k = Math.min((w / 2 - inset) / Math.abs(dx || 1e-6), (dy < 0 ? cy - top : h - inset - cy) / Math.abs(dy || 1e-6));
    const angle = Math.atan2(dy, dx);
    const pulse = reduced ? 0 : Math.sin(t * 5) * 3 * unit;

    g.save();
    g.translate(cx + dx * k + Math.cos(angle) * pulse, cy + dy * k + Math.sin(angle) * pulse);
    g.rotate(angle);
    const s = 11 * unit;
    g.beginPath();
    g.moveTo(s, 0);
    g.lineTo(-s * 0.7, -s * 0.75);
    g.lineTo(-s * 0.35, 0);
    g.lineTo(-s * 0.7, s * 0.75);
    g.closePath();
    g.lineJoin = "round";
    g.lineWidth = 3 * unit;
    g.strokeStyle = "rgba(8, 8, 8, 0.85)";
    g.stroke();
    g.fillStyle = "#3dd6c6";
    g.fill();
    g.restore();
  }

  // ---------- Celebration: fireworks and confetti (device px) ----------
  const PARTY = ["#3dd6c6", "#c8b68e", "#ffd43b", "#ef5350", "#5b9bd5", "#ba68c8", "#66bb6a", "#f3ead6"];

  function createCelebration() {
    const parts = [];
    let time = 0;
    let nextBurst = 0;
    let w = 0, h = 0, u = 1;
    const pick = () => PARTY[Math.floor(Math.random() * PARTY.length)];

    function burst() {
      const x = w * (0.2 + Math.random() * 0.6);
      const y = h * (0.15 + Math.random() * 0.35);
      const color = pick();
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * Math.PI * 2;
        const speed = (120 + Math.random() * 110) * u;
        parts.push({ kind: "spark", x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 0, max: 1 + Math.random() * 0.3, color: i % 3 ? color : "#ffffff", size: 3 * u });
      }
    }

    return {
      active: false,

      start(width, height, unit) {
        this.active = true;
        time = 0;
        nextBurst = 0;
        w = width;
        h = height;
        u = unit;
        parts.length = 0;
        for (let i = 0; i < 150; i++) {
          parts.push({
            kind: "confetti",
            x: Math.random() * w,
            y: -Math.random() * h * 0.8,
            vx: (Math.random() - 0.5) * 50 * u,
            vy: (90 + Math.random() * 110) * u,
            rot: Math.random() * Math.PI,
            vr: (Math.random() - 0.5) * 10,
            wobble: Math.random() * 6,
            life: 0,
            max: 6,
            color: pick(),
            size: (5 + Math.random() * 4) * u,
          });
        }
      },

      stop() {
        this.active = false;
        parts.length = 0;
      },

      update(dt) {
        if (!this.active) return;
        time += dt;
        if (time < 2.6 && time >= nextBurst) {
          burst();
          nextBurst = time + 0.4;
        }
        for (let i = parts.length - 1; i >= 0; i--) {
          const p = parts[i];
          p.life += dt;
          if (p.kind === "spark") {
            p.vx *= 1 - 1.6 * dt;
            p.vy = p.vy * (1 - 1.6 * dt) + 140 * u * dt;
          } else {
            p.rot += p.vr * dt;
            p.x += Math.sin(time * 3 + p.wobble) * 30 * u * dt;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.life > p.max || p.y > h + 20 * u) parts.splice(i, 1);
        }
        if (!parts.length && time > 2.6) this.active = false;
      },

      draw(g) {
        if (!this.active) return;
        parts.forEach((p) => {
          g.fillStyle = p.color;
          if (p.kind === "spark") {
            g.globalAlpha = Math.max(0, 1 - p.life / p.max);
            g.fillRect(p.x, p.y, p.size, p.size);
          } else {
            g.globalAlpha = 1;
            g.save();
            g.translate(p.x, p.y);
            g.rotate(p.rot);
            g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
            g.restore();
          }
        });
        g.globalAlpha = 1;
      },
    };
  }

  // ---------- Touch D-pad ----------
  // One element read as 8 directions from where the finger is; sliding
  // between arrows works, and pushing to the rim runs.
  function createDpad(el) {
    const input = { x: 0, y: 0, run: false };
    const arrows = {
      up: el.querySelector(".dpad-up"),
      down: el.querySelector(".dpad-down"),
      left: el.querySelector(".dpad-left"),
      right: el.querySelector(".dpad-right"),
    };
    let pointerId = null;

    function show() {
      arrows.up.classList.toggle("is-on", input.y < 0);
      arrows.down.classList.toggle("is-on", input.y > 0);
      arrows.left.classList.toggle("is-on", input.x < 0);
      arrows.right.classList.toggle("is-on", input.x > 0);
    }

    function read(e) {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      if (dist < r.width * 0.12) {
        input.x = 0;
        input.y = 0;
      } else {
        const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        input.x = Math.round(Math.cos(angle));
        input.y = Math.round(Math.sin(angle));
      }
      input.run = dist > r.width * 0.46;
      show();
    }

    function release(e) {
      if (e.pointerId !== pointerId) return;
      pointerId = null;
      reset();
    }

    function reset() {
      input.x = 0;
      input.y = 0;
      input.run = false;
      show();
    }

    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      pointerId = e.pointerId;
      el.setPointerCapture(pointerId);
      read(e);
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId === pointerId) read(e);
    });
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
    el.addEventListener("contextmenu", (e) => e.preventDefault());

    return { input, reset };
  }

  Island.UI = { createDialogue, createToasts, createHud, createJournal, drawGuideArrow, createCelebration, createDpad };
})();
