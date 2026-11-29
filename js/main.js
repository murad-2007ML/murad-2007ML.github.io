// Shared behaviour for every page.
// Loaded without `defer` so the no-js class is removed before first paint
// (avoids content flashing visible, then hiding, then fading in).

// JS is running, so drop the no-JS fallback styles
document.documentElement.classList.remove("no-js");

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Called from the hero <img onerror>: missing cutout PNG → profile.jpg
// (shown in grayscale via .is-fallback); if that is missing too, hide it.
// Defined globally so it exists before the image starts loading.
function heroPortraitFallback(img) {
  if (!img.classList.contains("is-fallback")) {
    img.classList.add("is-fallback");
    img.src = "assets/images/profile.jpg";
  } else {
    img.onerror = null;
    img.classList.add("is-missing");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initMobileMenu();
  initHero();
  initScrollReveal();
  setFooterYear();
});

function initMobileMenu() {
  const toggle = document.querySelector(".nav-toggle");
  const links = document.getElementById("nav-links");
  if (!toggle || !links) return;

  const close = () => {
    links.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
  };

  toggle.addEventListener("click", () => {
    const isOpen = links.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(isOpen));
  });

  // Close after picking a link, or with Escape
  links.querySelectorAll("a").forEach((a) => a.addEventListener("click", close));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
}

// ---------- Home hero ----------
function initHero() {
  const hero = document.querySelector(".hero");
  if (!hero) return;

  initHeroName(hero);
  initRoleTicker(hero);
  initHeroScroll(hero);
}

// Wraps each letter of BOTH name layers in a <span class="char"> with the
// same --i index, so the solid and outline letters animate in lockstep.
function initHeroName(hero) {
  const layers = hero.querySelectorAll(".hero-name");
  const reveal = () => layers.forEach((layer) => layer.classList.add("is-ready"));

  try {
    layers.forEach((layer) => {
      let i = 0;
      layer.querySelectorAll(".hero-name-word").forEach((word) => {
        const text = word.textContent;
        word.textContent = "";
        for (const ch of text) {
          const span = document.createElement("span");
          span.className = "char";
          span.style.setProperty("--i", i++);
          span.textContent = ch;
          word.appendChild(span);
        }
      });
    });
  } catch (err) {
    reveal(); // never leave the name hidden
    return;
  }

  if (prefersReducedMotion || !document.fonts) {
    reveal();
    return;
  }

  // Start the animation once Bebas Neue is in, so letters don't change
  // shape mid-rise — but wait at most 1.5s on slow connections.
  const timeout = new Promise((resolve) => setTimeout(resolve, 1500));
  Promise.race([document.fonts.load('1em "Bebas Neue"'), timeout]).then(reveal, reveal);
}

// Cross-fades the "Currently" roles every 3 seconds
function initRoleTicker(hero) {
  const items = hero.querySelectorAll(".role-ticker-item");
  if (prefersReducedMotion || items.length < 2) return;

  let current = 0;
  setInterval(() => {
    items[current].classList.remove("is-active");
    current = (current + 1) % items.length;
    items[current].classList.add("is-active");
  }, 3000);
}

// Dims the sticky hero to ~35% while the intro slides over it, and gives the
// transparent navbar a background once the intro reaches it.
function initHeroScroll(hero) {
  const stage = hero.querySelector(".hero-stage");
  const header = document.querySelector(".site-header");

  // Scroll events already fire once per frame, so no rAF throttle is needed
  const update = () => {
    const heroHeight = hero.offsetHeight;
    const y = window.scrollY;

    if (!prefersReducedMotion && stage) {
      const progress = Math.min(Math.max(y / heroHeight, 0), 1);
      stage.style.opacity = String(1 - 0.65 * progress);
    }
    if (header) {
      header.classList.toggle("is-solid", y > heroHeight - header.offsetHeight);
    }
  };

  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
  update();
}

// ---------- Scroll reveal ----------
// Fades in every .reveal element as it scrolls into view.
// Visitors who prefer reduced motion see everything immediately.
function initScrollReveal() {
  const items = document.querySelectorAll(".reveal");
  if (!items.length) return;

  if (prefersReducedMotion || !("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("is-visible"));
    return;
  }

  // Small stagger for siblings that enter together (e.g. grid cards)
  items.forEach((el) => {
    const siblings = [...el.parentElement.children].filter((c) => c.classList.contains("reveal"));
    const index = siblings.indexOf(el);
    if (index > 0) el.style.setProperty("--reveal-delay", `${Math.min(index, 5) * 80}ms`);
  });

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );

  items.forEach((el) => observer.observe(el));
}

function setFooterYear() {
  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();
}
