# murad-2007ML.github.io

Personal portfolio site, built with plain HTML, CSS and vanilla JavaScript and hosted on GitHub Pages.

Live site: https://murad-2007ML.github.io

## Structure

```
index.html       Home page
about.html       About page
projects.html    Projects page
css/style.css    All styles (layout, navbar, footer, responsive rules)
js/main.js       Mobile menu toggle and footer year
assets/images/   Images used on the site
```

## Editing

- Text marked `[WRITE: ...]` or `[ADD: ...]` is a placeholder to replace.
- The navbar and footer are copied into each page. If you change one, make the
  same change in all three files.
- To add a project, copy an `<article class="card">` block in `projects.html`.

## Running locally

No build step. Open `index.html` in a browser, or serve the folder:

```
python -m http.server
```

then visit http://localhost:8000.

## Deployment

Pushing to `main` publishes the site through GitHub Pages.
