# Web client

Status: **prototype**. The main base, the battles of floors 1 to 3, and a live view of Auto Repeat, with no server connection. PixiJS 8 and Vite.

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
- Tap a hero, or **Find** in the Heroes panel: choose that hero. The others stroll on their own and make room when needed.
- Drag to pan, wheel or pinch to zoom. The view follows the chosen hero until it is moved by hand.

- **Adventure** or the Tower Gate: enter a floor. Once cleared, fight it again or repeat it 5, 10 or 20 times; every repeat takes its real time. The strip at the top left follows the batch, with Watch, Stop and a summary.
- The Heroes panel shows levels, stars and Hero Souls, and raises a hero when it has enough. Floor 1 gives one Kaelen Soul.
- The round buttons at the top right center the view and hide the interface. A tap or Escape brings it back.

The layout follows the approved UI-01 A for desktop. Actions without a feature are left out, and Summon stays locked until the floor in `SUMMON_OPENS`: after floor 5, the same rule the server enforces. `src/ui/home-config.ts` holds the counters that still need an owner decision. The icons in `src/ui/icons.ts` are placeholders drawn in code.

The interface is HTML buttons, so they work with a keyboard. With reduced motion set in the system, heroes do not stroll or breathe and petals are off.

## Battle

Tower Gate, then **Enter floor**. The simulator runs first and returns its log; the screen only replays that log. `Timeline` places each wind-up so the blow lands on its exact tick, and every pose is a function of battle time, so skipping and changing speed cannot change a result.

- **Prototype shortcut:** `src/battle/setup.ts` runs the simulator in the browser with placeholder data. `src/battle/save.ts` stands in for the server: it keeps levels, gold and the running batch in this browser's storage and applies the rules from `packages/game-data`. In the real game all of this is on the server. A new data or engine version starts the save over, except for the versions listed in `EARLIER`, whose progress is kept.
- **Equipment:** `packages/game-data/src/gear.ts` holds the catalog, prices, drops and class rules, all on trial. `src/screens/equip-screen.ts` is the screen: an armory that puts the items first (`src/ui/armory.ts` filters and sorts them), with a hero as an optional filter. Taking a piece from another hero and salvaging both ask twice. Heroes only shows what is worn and links here. `src/ui/gear-art.ts` draws placeholder icons in code. Gear adds flat stats through `SquadMember.bonus`. Heroes on a batch cannot change gear until it ends. **The server does not store gear yet**, so for now it exists only in this prototype. The "+3 gear" button is for test builds only.
- **Summon:** `packages/game-data/src/summon.ts` draws the result (server and prototype share it). `src/screens/summon-screen.ts` is the lobby and the results, and `src/scene/summon-show.ts` draws the night circle and the breaking mirrors on a 2D canvas. The result is saved before the show starts, so closing the page loses nothing. The show never names a hero before the glass breaks. The "+10 shards" button shows only on the local dev server (`npm run dev`); production builds leave it out.
- 1x shows the battle at 75% of its true pace, so every skill can be read. 2x is 1.5 times the true pace.
- **Moving heroes** (`src/scene/hero-rig.ts`): each hero is drawn from parts on a small canvas on every frame. Kaelen's parts are painted. Garrick changes between seven painted poses. Rhea is her standing picture with the sword arm cut free. The other three are cut from their standing picture, with arms, bow and book drawn in code until painted parts exist.
- **Skill effects** (`src/scene/skill-effects.ts`): built once from the timeline and drawn on two canvases, one under the units and one over them. Marks that stay (shields, stun, taunt, weakening, the compass) follow the state of the log at that moment.
- The blue bar on a party card is energy. At 100 the card glows, and the ultimate is announced with a banner. With reduced motion set, the banner does not slide and the field does not shake.
- Heroes gain experience and level up by the rules in `packages/game-data/src/xp.ts`. When a fight ends, a hero who levelled up gets a column of gold light and "LEVEL UP!" over them (`src/scene/level-up-show.ts`) and the new level on their party card; the result waits a little longer so it can be seen.
- **Big waves:** enemy melee units close most of the gap between their ranks once the lines meet (`ENEMY_DEPTH` in `src/battle/stage.ts`), and a melee monster waiting for its next blow bounces in place, so a wave of ten crowds the front instead of waiting far back. The squad keeps its formation's depth.
- **Result:** after every fight, `src/ui/result-panel.ts` shows who levelled up in one line, the rewards as tiles (first-clear gold, Name Shards, Souls, gear and any hero who joins, or the gear repeats found), and each hero's bar filling from where it started. Before a floor is first cleared the retry button reads "Try again"; repeats and Auto Repeat open only after the first clear. The Auto Repeat summary uses the same line and tiles.
- Watching an Auto Repeat shows the true pace and follows the clock, so it cannot run ahead or change a result.
- Only floors 1 to 6 have art. Other floors are refused.
- Heroes who fall, also in a win, rest at the Infirmary from the end of the battle: `infirmarySeconds` in game-data, shared with the server. They leave the square until then, and a squad with someone resting cannot fight or repeat. A defeat earns nothing.
- The heroes' house (id `inn`) is named Heroes and opens the hero list.
- Short talks play before the first fight on a floor and after its first win (`src/story/scenes.ts`, `story-screen.ts`). Each is shown once; a loss, a repeat or an older save never brings one back, and a talk that was not seen waits through a reload. They change no reward. Only floor 6 has them so far.
- The Venom Sac (M08) and its poison can be shown, but floor 7 stays closed until its arena is redrawn. Its spit swells the sac first; a poisoned hero carries a drop with one pip for every beat still to come, and a cleanse strikes the drop out.
- Roles and IDs follow the hero registry in `ai-workspace`: Kaelen tank (H01), Elyra archer (H02), Mira healer (H03), Corin mage (H04), Rhea warrior (H05) and Garrick tank (H08). Only the main squad walks around the base. Stats are still placeholders.

## Structure

| Folder | Holds |
| --- | --- |
| `src/world` | Layout, paths, walking, facing, camera and hit testing. No rendering, covered by tests. |
| `src/battle` | Running a floor, the replay timeline, positions and poses. No rendering, covered by tests. |
| `src/screens` | One class per screen, opened and closed by `main.ts`. |
| `src/scene` | PixiJS drawing and pointer input. |
| `src/ui` | HTML layer and all player-facing text (`strings.ts`, English). |

Coordinates are pixels of the expanded MAP-01 (1672 x 941). Heroes are about 85 map pixels tall, measured from the approved four-hero composition, and start where that picture places them.

## Provisional

- Building outlines and paths were traced by hand from the flat map.
- The approved expanded map has the four heroes painted into it. The client uses an interim copy with them painted out; a clean export should replace it.
- The paths behind the infirmary and the Great Hall stop short. Those buildings need their own layers before a hero can walk behind them.
- The walk frames come from the 3D models (`ai-workspace`, `Art/Tools/hero-models/sheets.py`). Boots are placed by the animation and stay on their spot while they carry weight, which only holds at `WALK_CYCLE` map pixels per cycle.
- Foot pivots for Elyra, Mira and Corin were measured by hand.
- Corin's SW, W and NW frames hold the book in the wrong hand and will be replaced.
- Elyra's walk in battle comes from a test sheet whose outfit differs slightly from the approved design.
- The slime has no face yet; the approved study asks for one before animation.

## Floors 4 and 5

Floor 4, Rootbound Shrine, brings the Goblin Guard and the Goblin Shaman, whose heal is shown as its own action. Floor 5, Astral Court, is survival: a shadow opens a rift before the fight, the rift releases waves of 5, 7 and 10, and Rhea joins as a guest with the second wave until the floor's first clear. A save that already has Rhea in its lineup (older builds opened Summon after floor 3) fights with that Rhea from the start, and no guest joins. After a win the shadow says one line and fades. The shadow, the rift and the Rift Spawn (the slime, repainted in the rift's colours when it loads) are placeholders drawn in code until they have art; their settings are in `src/battle/rift.ts` and `src/scene/rift-show.ts`. Units that arrive later, from the rift or with a wave, walk on at the time of their log event, and a wave's arrival never changes what the log decided. Each wave counts its slots from 0, so `src/battle/places.ts` gives a newcomer another place when its own is still held, and monsters that strike one hero together each take their own lane around it.

The home base and the arenas move: wind in the painted plants and over planted grass, running water, light through the windows, falling petals and leaves, banners, torches, lanterns and the rift. `src/scene/living/places.ts` says where on the picture each of these is, by floor; a floor that is not listed stays a still picture. It needs WebGL and adds no art files. A device that cannot hold 24 frames a second for a few seconds goes back to the still pictures until the page is loaded again.


## Floor materials (loot rules 1, prototype only)

Every floor pays a material with its first clear and with each repeated win; a loss or a stopped battle pays none. Floors 1 to 5 give Starshard, Hide, Iron Scrap, Amber Resin and Rift Glass (3 on the first clear, 1 per repeat). Floor 6 gives Iron Scrap (4 and 2). Floors 7 to 10 are in the data (`packages/game-data/src/loot.ts`) but not playable yet. The tower panel lists the first-clear materials, and the Auto Repeat picker shows what each win brings and the gear chance. Results and the Auto Repeat summary show them as tiles. The Equip screen lists what the player holds and says that the forge comes later.

Six alternative Common weapon lines (Bastion Guard, Sentinel Blade, Longwatch Bow, Duskwatch Daggers, Hearth Staff, Wardbound Tome) and their forge recipes (3 materials, 2 Ore, 100 gold) are data and tested, but the prototype has no Ore and no forge screen yet. Repeat drops never include them, so floor 1 to 5 drops are unchanged. Older saves get the materials their cleared floors paid.

A batch keeps what each win pays from the moment it starts: the loot rules version, the repeat materials, the gear odds, the gear drop way (`algorithm`, now 1) and the ordered drop pool. A later change to any of these reaches only batches started after it, so a batch settled across a reload pays exactly what it would have paid in one go. Drop pool 1 is frozen in `gear.ts`; a new pool is a new constant. A batch saved before loot was kept takes the rules of the moment it is next settled, once, and keeps them. A batch kept under a drop way this build does not know stops with an error rather than paying by a guess. Long panels such as the tower panel scroll, show a shade at the edge with more to read, and scroll with the arrow keys once focused.

Nothing here is on the server yet: server inventory comes with the parity work.

## Gear looks (appearance rules 1, pilot)

Kaelen's shield changes how he looks in battle. Each rarity of the shield line has a look (`packages/game-data/src/appearance.ts`): Militia Shield adds an iron boss, Oathkeeper Shield a wider bronze rim with engraved rings and a bronze boss, and Bulwark of Names a glowing star crest whose points reach past the rim. They are placeholder looks drawn in code on top of the painted shield part (`scene/shield-looks.ts`), so no new art file is committed, and they use the shield's own transform, so they move with every pose, including Shield Bash. A battle and an Auto Repeat batch fix the squad's looks when they start, so changing gear later never changes them, and looks are not part of the engine input, so a battle result is the same with or without them. The Equip screen shows the hero now and with the chosen piece instead, or, for the worn piece, now and taken off, large and at battle size. A batch keeps the appearance rules its looks were made under; looks from other rules, or a batch with none stored, show the painted art. This is a fallback, not a record of every past look: an old batch shows Kaelen's painted shield, not the tier he wore. Looks are only shown. A shield tier that fails to draw is left out (Kaelen carries the painted shield), and a preview that fails to load or draw shows a note, so neither can stop a battle or change its result. Other gear and other heroes keep their painted art until painted layers exist.
