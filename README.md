# murad-2007ML.github.io

Personal portfolio site, built with plain HTML, CSS and vanilla JavaScript and hosted on GitHub Pages.

Live site: https://murad-2007ML.github.io

## Structure

```
index.html          Home page
about.html          About page
projects.html       Projects page
css/style.css       Colours, base type, page layout, navbar, footer
css/components.css  Buttons, pills, cards, skill/link grids, fade-in
js/main.js          Mobile menu, scroll fade-in, footer year
assets/images/      Images (placeholder SVGs until you add your own)
```

## Editing

- Text marked `[WRITE: ...]` or `[ADD: ...]` is a placeholder to replace.
- The navbar and footer are copied into each page. If you change one, make the
  same change in all three files.
- To add a project, copy an `<article class="project-card">` block in `projects.html`
  and bump its number.
- Home portrait: put your photo at `assets/images/profile.jpg` (shown in
  grayscale automatically; an empty frame shows until the file exists).
- Swap `project-placeholder.svg` for real project images.
- Skill level badges: add `level--advanced` or `level--intermediate` to the
  `.level` span to colour it.

## Running locally

No build step. Open `index.html` in a browser, or serve the folder:

```
python -m http.server
```

then visit http://localhost:8000.

## Deployment

Pushing to `main` publishes the site through GitHub Pages.
