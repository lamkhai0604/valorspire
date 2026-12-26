# Web client

Status: **prototype**. One scene, the main base, with no server connection. PixiJS 8 and Vite.

## Run it

```bash
npm ci
npm run art:sync -- ../ai-workspace   # path to a local checkout of ai-workspace
npm run client                        # http://127.0.0.1:5173
```

When `ai-workspace` sits next to this repository, `npm run play` does both steps and opens the browser.

Without the art step the page explains what is missing instead of starting.

To share a playable copy, run `npm run client:single` after syncing the art. It writes one HTML file to `apps/client/dist-single/valorspire.html` that opens without a server. The file contains the art, so treat it as private.

## Art stays out of this repository

This repository is public and the art is private. `scripts/sync-art.ts` copies the images into `apps/client/public/art`, which git ignores. Do not commit image files here. A build made after syncing contains the art in `dist/`, so treat that folder as private too.

## What the player can do

- Tap a path: the chosen hero walks there. Tap the grass: the hero walks to the nearest point on a path.
- Tap a building or its sign: the hero walks to it and a panel says what the building is for.
- Tap a hero or the party bar: choose that hero. The others stroll on their own and make room when needed.
- Drag to pan, wheel or pinch to zoom. The view follows the chosen hero until it is moved by hand.

Building signs and the party bar are HTML buttons, so they work with a keyboard. With reduced motion set in the system, heroes do not stroll or breathe and petals are off.

## Structure

| Folder | Holds |
| --- | --- |
| `src/world` | Layout, paths, walking, facing, camera and hit testing. No rendering, covered by tests. |
| `src/scene` | PixiJS drawing and pointer input. |
| `src/ui` | HTML layer and all player-facing text (`strings.ts`, English). |

Coordinates are pixels of the expanded MAP-01 (1672 x 941). Heroes are about 85 map pixels tall, measured from the approved four-hero composition, and start where that picture places them.

## Provisional

- Building outlines and paths were traced by hand from the flat map.
- The approved expanded map has the four heroes painted into it. The client uses an interim copy with them painted out; a clean export should replace it.
- The paths behind the infirmary and the Great Hall stop short. Those buildings need their own layers before a hero can walk behind them.
- The walk cycles are interim. A script in `ai-workspace` (`Art/Tools/build_walk_sheets.py`) cuts the legs out of the approved idle sheets and swings them. Drawn frames can replace them in the same layout: 8 rows (facings) by 16 frames, 256 px cells.
- Foot pivots for Elyra, Mira and Corin were measured by hand.
- Corin's SW, W and NW frames hold the book in the wrong hand and will be replaced.
- Hero names are not linked to the combat placeholders in `packages/game-data`.
