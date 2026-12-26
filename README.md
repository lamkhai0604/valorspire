# Valorspire

Valorspire is an auto-battle tower-climbing game for the web. Players build up a home base, gather resources in dungeons and send squads of heroes up a 100-floor tower; the heroes fight on their own.

Design documents, the sprint plan and team roles live in the project workspace (`ai-workspace/valorspire`). This repository holds the game code.

## Status

Pre-production, Sprint 0. Everything here is engineering groundwork:

- `packages/sim` is the deterministic battle simulator. Its rules (stat scaling, damage formula, targeting) are **provisional** until the systems design review signs them off.
- `packages/game-data` holds **placeholder** heroes, enemies, floors and dungeon data so the engine can be tested. Names are role labels only. Real heroes, story and balance come from the design leads and will replace this file.
- `apps/server` is the game server skeleton: accounts, saves, server-run battles, dispatch timers, one-time rewards and infirmary timers. Game rules in `apps/server/src/rules.ts` are **provisional**.
- `apps/client` is the web client (PixiJS). It has one scene so far, the main base, and is not connected to the server yet.

## Layout

```
packages/
  sim/         battle simulator (pure TypeScript, no I/O, runs on server and client)
  game-data/   versioned game content and its validator
apps/
  server/      Fastify + Prisma + PostgreSQL game server
  client/      PixiJS web client (Vite)
scripts/
  bench.ts     simulator throughput check
  sync-art.ts  copies private art into the client
docs/
  ENGINE.md    simulator contract: ticks, ordering, targeting, log format
  API.md       server routes and rules
  CLIENT.md    web client structure, art and limits
```

## Working on it

Requires Node.js 22 or later and PostgreSQL 16 for the server.

```bash
npm ci                         # install
cp apps/server/.env.example apps/server/.env   # then adjust; never commit .env
npm run db:generate            # generate the Prisma client
DATABASE_URL=... npm run db:migrate            # apply migrations
npm run check                  # generate, type check and run all tests
npm run server                 # start the API (reads DATABASE_URL, PORT)
npm run bench                  # rough simulator speed
npm run art:sync -- ../ai-workspace            # copy art into the client (needs access to ai-workspace)
npm run client                 # open the web client at http://127.0.0.1:5173
```

Server tests run only when `TEST_DATABASE_URL` points at a migrated database; CI always sets it.

## Branches

- `main`: released code. Changes arrive only through a reviewed pull request from `dev`.
- `dev`: integration branch. Feature branches (`feat/...`, `fix/...`) open pull requests into `dev`.

Nothing merges without the project owner's approval.
