# Valorspire

Valorspire is an auto-battle tower-climbing game for the web. Players build up a home base, gather resources in dungeons and send squads of heroes up a 100-floor tower; the heroes fight on their own.

Design documents, the sprint plan and team roles live in the project workspace (`ai-workspace/valorspire`). This repository holds the game code.

## Status

Pre-production, Sprint 0. Everything here is engineering groundwork:

- `packages/sim` is the deterministic battle simulator. Its rules (stat scaling, damage formula, targeting) are **provisional** until the systems design review signs them off.
- `packages/game-data` holds **placeholder** heroes, enemies, floors and dungeon data so the engine can be tested. Names are role labels only. Real heroes, story and balance come from the design leads and will replace this file.

## Layout

```
packages/
  sim/         battle simulator (pure TypeScript, no I/O, runs on server and client)
  game-data/   versioned game content and its validator
scripts/
  bench.ts     simulator throughput check
docs/
  ENGINE.md    simulator contract: ticks, ordering, targeting, log format
```

## Working on it

Requires Node.js 22 or later.

```bash
npm ci            # install
npm run check     # type check and run all tests
npm run bench     # rough simulator speed
```

## Branches

- `main`: released code. Changes arrive only through a reviewed pull request from `dev`.
- `dev`: integration branch. Feature branches (`feat/...`, `fix/...`) open pull requests into `dev`.

Nothing merges without the project owner's approval.
