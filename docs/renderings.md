# Renderings for #15: what to deliver

Decision (from the pre-analysis): pre-rendered video, no 3D viewer, no script library. Only the outer shape of the housing is shown. Rendered by the owner (Fusion or Blender), integrated here.

## Format (applies to every clip)

| Item | Value |
|---|---|
| Video | MP4 (H.264) and WebM (VP9 or AV1), same name, no audio track |
| Size | 1280 x 720 (16:9), neutral background that matches `--bg` of `src/css/tokens.css` (or transparent PNG poster) |
| Length / weight | 4 to 10 s, loopable, at most 600 KB per clip (two formats together at most 1 MB) |
| Poster | one still picture per clip (WebP, 1280 x 720, at most 80 KB); the still frame shown without script, with `prefers-reduced-motion` and before loading |
| Names | `<name>.mp4`, `<name>.webm`, `<name>.webp`, lower case, in `src/assets/renderings/` (not synced from gamiq) |
| Text alternative | written by me in `de.json` and `en.json` from your short description of each clip |

## Clips

| Name | Where | Shows |
|---|---|---|
| `hero` | landing page | one unit, slow turn around the vertical axis (about 8 s loop) |
| `stack` | Hardware | units being stacked, the corners fit into each other |
| `mount` | Hardware | ways to attach it: hanging (side hooks), standing, on the wall |
| `build` | Hardware | build from simple parts: frame, corners, back cover, rubber feet |
| `feet-corners` | Hardware | close-up of the rubber feet and the corner covers |
| `hall` | Hardware | units placed in a hall (court outline from above, units appear at their places) |

The landing page needs only `hero`; the rest can follow clip by clip, each is independent.

## How I integrate them

A `<video>` per clip (muted, `playsinline`, `loop`, `preload="none"`, poster), started only while it is visible, a play/pause button operable by keyboard, a still picture instead when the visitor prefers reduced motion. No external code, no cookies. `npm run check` will list missing files.
