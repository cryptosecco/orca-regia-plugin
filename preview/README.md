# Regia · Orca style preview (MO-19)

A reviewable preview of the styling direction from MO-18/MO-19. It uses Orca's typography, spacing,
neutral surfaces and status colours while keeping every Regia view, click, setting, data source and
permission exactly as it is.

It does **not** install, replace, disable or update the installed Regia plugin. The preview runs the
real `panel/regia.js`, `panel/viste.js` and `panel/regia.css`, plus the proposed
`panel/regia.orca.css`, against the plugin's own invented demo data (`demo/demo.mjs`). A small
stand-in Orca host answers only the calls the panel already makes.

## Run it

From the repository root:

```sh
bun preview/build.ts
python3 -m http.server 8765 --bind 127.0.0.1
```

Open <http://127.0.0.1:8765/preview/>.

The preview bar switches view and theme. URL parameters are equivalent:

- `?view=panoramica|coda|flussi|ufficio|incroci`
- `?theme=dark|light`
- `?clean=1` hides the preview bar, as in the screenshots below.

`bun` is only needed to regenerate `preview/data.js`. The preview itself is plain HTML, CSS and ES
modules and needs no build step or package install.

## What changed

| Concern | Before | Preview |
|---|---|---|
| Type | monospace body and terminal-style labels | Orca's system sans (`-apple-system`, `Segoe UI`, `Geist`), mono kept for technical values and logs |
| Surfaces | green-black panel, mint accent | neutral Orca surfaces (`#0a0a0a` / `#171717` / `#262626` dark, `#fff` / `#f5f5f5` / `#e5e5e5` light) |
| Spacing | tight terminal rows and heavy borders | 8/12/16/24 rhythm, 1px borders, 6/10px radii |
| Status | custom mint/amber/blue/red | Orca success, warning, destructive and info colours; same four meanings |
| Decoration | fake window dots, green glow, bicromia mascots, scanlines | removed paint only; photos, marks and animation timing stay |

All of it lives in `panel/regia.orca.css`, loaded after `panel/regia.css` from `panel/index.html`.
Removing the new `<link>` returns the old look without touching markup or behaviour.

## Screenshots

| | |
|---|---|
| ![Overview, dark](shots/overview-dark.webp) | ![Queue, dark](shots/queue-dark.webp) |
| ![Office, dark](shots/office-dark.webp) | ![Flows, dark](shots/flows-dark.webp) |
| ![Overlaps, dark](shots/overlaps-dark.webp) | ![Overview, light](shots/overview-light.webp) |
| ![Queue, light](shots/queue-light.webp) | ![Overview, narrow](shots/narrow-overview-dark.webp) |

The screenshots are a fresh generated snapshot; the Queue's relative dates are fixed at build time
while the header and state-file age are refreshed by the stand-in host on page load.

## Checks

```sh
orca plugin validate . --json   # ok: true
orca plugin test . --json       # 35 passed, 0 failed
```

The existing tests cover the picture and behaviour (queue, titles, settings, reading, notifications,
choices, marks, Office, sandbox, permissions). No test was changed for this preview. The stylesheet is
paint only, so a visual check is the remaining review step: `preview/shots/` and the local preview
above.
