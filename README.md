# murad-2007ML.github.io

Personal portfolio site, built with plain HTML, CSS and vanilla JavaScript and hosted on GitHub Pages.

Live site: https://murad-2007ML.github.io

## Structure

```
index.html          Home page
about.html          About page
projects.html       Projects page
resume.html         Resume page: the "Murad's Island" game
css/style.css       Colours, base type, page layout, navbar, footer
css/components.css  Buttons, pills, cards, skill/link grids, fade-in
css/island.css      The island game (stage, HUD, dialogue, journal, touch controls)
js/main.js          Mobile menu, scroll fade-in, footer year
js/resume-data.js   All resume text used by the game (dialogue + journal)
js/island/          The game: world.js (map, buildings, collisions),
                    player.js (movement, animation), ui.js (dialogue,
                    journal, HUD, touch controls), main.js (game loop)
assets/images/      Images (placeholder SVGs until you add your own)
```

## Editing

- Text marked `[WRITE: ...]` or `[ADD: ...]` is a placeholder to replace.
- The navbar and footer are copied into each page. If you change one, make the
  same change in all three files.
- To add a project, copy an `<article class="project-card">` block in `projects.html`
  and bump its number.
- Home hero portrait: `assets/images/profile-cutout.png` (transparent PNG,
  1086x1158). If you replace it, update the `width`/`height` attributes in
  `index.html` and the headroom factor (space above the hair ÷ image width,
  currently 0.0387) in the `.hero-portrait` `top` rule in `components.css`.
- The hero name size (`--name-size` in `css/components.css`) is tuned to the
  width of "MURAD HUSEYNOV" in Bebas Neue; re-tune it if the name text changes.
- Swap `project-placeholder.svg` for real project images.
- Resume game text lives in `js/resume-data.js`. Where things stand on the
  map (buildings, kiosks, gems) is in `js/island/world.js`.

## Running locally

No build step. Open `index.html` in a browser, or serve the folder:

```
python -m http.server
```

then visit http://localhost:8000.

## Deployment

Pushing to `main` publishes the site through GitHub Pages.
