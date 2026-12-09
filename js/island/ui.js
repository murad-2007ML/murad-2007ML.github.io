/* ==========================================================================
   ui.js — Murad's Island: everything drawn in HTML on top of the canvas
   Dialogue box, toasts, HUD, the Journal and the guide arrow. All text is
   real DOM text, so screen readers can read it.
   ========================================================================== */
(function () {
  "use strict";

  const Island = (window.Island = window.Island || {});
  const TYPE_SPEED = 55; // characters per second

  // ---------- Dialogue ----------
  // show(title, lines, onClose): opens the box. advance(): finishes the
  // typewriter, or moves to the next line, or closes after the last one.
  function createDialogue(root, isReduced) {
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
        shown = Math.min(lines[index].length, shown + dt * TYPE_SPEED);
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
  function drawGuideArrow(g, tx, ty, w, h, unit, t, reduced) {
    const inset = 26 * unit;
    if (tx > inset && tx < w - inset && ty > inset && ty < h - inset) return;

    const cx = w / 2, cy = h / 2;
    const dx = tx - cx, dy = ty - cy;
    const k = Math.min((w / 2 - inset) / Math.abs(dx || 1e-6), (h / 2 - inset) / Math.abs(dy || 1e-6));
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

  Island.UI = { createDialogue, createToasts, createHud, createJournal, drawGuideArrow };
})();
