/* ==========================================================================
   ui.js — Murad's Island: everything drawn in HTML on top of the canvas
   Dialogue box and toasts. All text is real DOM text, so screen readers
   can read it.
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

  Island.UI = { createDialogue, createToasts };
})();
