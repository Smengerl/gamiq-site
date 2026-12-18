# gamiq-site

The public website of GAMiq for interested clubs. Concept, content and design: `docs/design/website.md` in the gamiq repository (#472).
Static pages built with Eleventy; texts in `src/_data/i18n/<lang>.json` (one file per language, the list of files is the list of languages);
design tokens of the phone page, the pictures of the site (panel renders, phone and tablet screenshots, one set per language, `docs/design/site-pictures` with its manifest) and photos are copied from the gamiq repository.

To sync these files, the complete gamiq repository must be checked out alongside this repository at `../gamiq`.
For a checkout elsewhere, set `GAMIQ_REPO` to its path (for example, `GAMIQ_REPO="/path/to/gamiq" npm run sync`).
The checked-in assets can be used without syncing or having a gamiq checkout.

```bash
npm install
npm run sync     # copy tokens and media from ../gamiq (or GAMIQ_REPO=<path>) and record what they came from (src/sync.json); commit the result
npm run serve    # local preview
npm run check    # i18n parity, build, links and anchors, one h1 per page, size budget, heading levels, descriptions
npm run build:preview    # the pictures of shared links (src/preview), after a change of the headline or panel pictures
npm run check:releases   # the live release data this site renders: versions, notes, manuals, chapters, https links (network; runs before a deploy; RELEASES_DATA=<address> checks a local export)
npm test         # what the pages do in a browser (the installed Google Chrome), after npm run check
```

## Is the site current with gamiq?

`src/sync.json` holds the gamiq commit of the last sync and the fingerprints of the pictures (`docs/design/site-pictures`) of the token block that were copied and of the STL files the model was built from (`scripts/lib/gamiq.mjs`). The gamiq repository is private, so this repository's CI cannot read it; gamiq reads this file instead: `python3 -m ship sitecheck` (gate 17 of a release) compares the fingerprints with gamiq's own tree and says when the site has not taken a change yet. Then run `npm run sync` and commit.

## Repository layout

| Path | Contents | Edited by hand? |
|---|---|---|
| `src/home.njk`, `src/page.njk` | Page generators: the landing page and the sub pages, one page per language (and slug) | yes |
| `src/index.html` | Redirect from `/` to `/de/` or `/en/` by browser language | yes |
| `src/_includes/` | Templates: `base.njk` / `base-sub.njk` (page shells), `nav.njk`, `footer.njk`, `court.njk` (one tile of the court), `bg.njk` (fixed background layer: dots, court), `frames.njk` (device frames around the screen pictures: GAMiq housing, phone, tablet), `setup.njk` (schematic of one example set-up), `home-blocks.njk` (all chapters of the landing page) | yes |
| `src/_includes/pages/` | One template per sub page (`hardware`, `imprint`, `licences`, `manual`, `privacy`, `updates`) and `game.njk` for all game type pages | yes |
| `src/_data/i18n/<lang>.json` | All texts, one file per language; the list of files is the list of languages | yes |
| `src/_data/*.js` | Data for the templates: `languages.js` (from the i18n files), `pagelist.js` (sub pages), `build.js` (cache-busting stamp); `games.json` (the game types: slug, panel pictures, roles, set-ups), **written by `npm run sync`** from the manifest of the gamiq repository, where each game type's `game.json` names what the site shows (`docs/dev/game-registry.md` there) | yes |
| `src/js/` | Scripts of the site (besides two small inline scripts in `nav.njk` and `home-blocks.njk`): `chapters.js` (parallax of the background layer, repeats the court tile, chapter dots and snap mode on the landing page, which works without it), `drawing.js` (the Hardware page drawing), `home3d.js` (the 3D unit on the landing page); see the header comments | yes |
| `src/js/scene3d.js` | Bundle of `scripts/scene3d.src.js`, made by `npm run build:scene` | no, generated |
| `src/model/`, `src/drawing/` | The 3D model (`unit.glb`) and the still pictures of the Hardware page, made by `npm run sync` (or `build:model`, `build:stills`) | no, generated |
| `src/css/site.css` | Styles of the site, sections in page order | yes |
| `src/css/tokens.css` | Design tokens of the gamiq repository | no, synced (`npm run sync`) |
| `src/assets/` | `<lang>/panels` (WebP, every pixel of the 64 x 64 matrix as a round dot, made by the sync; cell size and dot size are constants in `scripts/sync-media.mjs`) and `<lang>/phone` (web UI pictures with text, one folder per language; `tablet_*.png` are the page at 820 px, scaled to half size), `photos/`. All but `photos/` from `docs/design/site-pictures` of the gamiq repository (made there by `ui_doc.py site`, named by its `manifest.json`) | no, synced |
| `scripts/` | `sync-tokens.mjs` and `sync-media.mjs` (copy from `../gamiq`), `check-i18n.mjs` and `check-site.mjs` (checks of `npm run check`) | yes |
| `.github/` | Workflows `check.yml` (checks on every push) and `pages.yml` (deployment to GitHub Pages), `dependabot.yml` | yes |
| `eleventy.config.js` | Eleventy settings: input `src`, output `_site`, `src/assets` and `src/css` copied as they are | yes |
| `package.json`, `package-lock.json` | Dependencies (Eleventy, sharp) and scripts; see below | `package-lock.json` never |
| `_site/`, `node_modules/` | Build output and installed packages, not in git | no, generated |
| `LICENSE`, `LICENSE-pictures` | Licence of the code and of the pictures | yes |

**How a page is built:** a language file (`src/_data/i18n/<lang>.json`) is loaded by `src/_data/languages.js`. `src/home.njk` renders `home-blocks.njk` once per language, `src/page.njk` renders one `pages/<slug>.njk` per language and slug of `pagelist.js`. The templates read their texts as `t.<chapter>.<key>`, wrap them in `base.njk` or `base-sub.njk` and write them to `_site/<lang>/...`.
Every `.njk` file starts with a comment that names its task, its inputs and where it is included from; `npm run check` fails for a template without it.

**`package-lock.json` is committed on purpose.** It pins the exact version of every dependency and its integrity hash. `npm ci` in the workflows needs it and fails without it, so the checks and the Pages build use the same versions as a local build (Eleventy, and `sharp` with its binary packages). Without it a new minor version could change the output or break the build without any change here. It is not edited by hand and changes only through `npm install` or `npm update`; Dependabot proposes the updates (`.github/dependabot.yml`), package and lock file together.

## Notes

- New game type: its `site` block in its `game.json` in the gamiq repository, `ui_doc.py site` there, then `npm run sync` here and, in every language file, the texts `games.<slug>` (`card`, `roles`, `page`); the page, the card on the landing page and the entry of the drop-down follow from the data. `npm run check` fails a game type without its texts.
- `src/css/tokens.css` and `src/assets/` are synced, never edited here.
- `src/css/site.css` format: one selector and one declaration per line, a blank line between rules, no line above 120 characters;
  sections in page order, each with a header comment naming the area and the template that uses it; a media query stands directly after the rules it changes.
- Paths are language-neutral below `/<lang>/` (`/de/`, `/en/`); the folder name is `meta.lang` of the language file.
- Licence of the code: GPL-3.0-or-later, see [`LICENSE`](LICENSE). Pictures from the gamiq repository: CC BY-SA 4.0, see [`LICENSE-pictures`](LICENSE-pictures).
