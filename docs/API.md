# Server API (0.1, provisional)

REST over JSON. All times come from the server clock and are returned in UTC ISO 8601. The client never sends timestamps.

Errors have one shape:

```json
{ "error": { "code": "HERO_UNAVAILABLE", "message": "Some squad heroes are not ready.", "details": { } } }
```

## Authentication

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /auth/register` | `{ email, password }` (password 8-256 chars) | `201 { token, expiresAt }`. Creates the save with the four starter heroes in the squad. |
| `POST /auth/login` | `{ email, password }` | `200 { token, expiresAt }`. Wrong password and unknown email give the same `401 INVALID_CREDENTIALS`. |
| `POST /auth/logout` | none | `204`. Revokes the token. |

Send `Authorization: Bearer <token>` on every other route. Sessions last `SESSION_DAYS` (default 30). Passwords are hashed with scrypt; only a SHA-256 of each token is stored. Sign-in routes allow 10 requests per minute per IP.

## Player

| Method and path | Result |
| --- | --- |
| `GET /me` | Resources, tower progress, `gachaUnlocked`, `summon` (Name Shards, rates, calls until a certain Epic, the wished hero, whether the first ten are still free), heroes with `status` (`ready`, `injured`, `busy`), `secondsRemaining`, `level`, `xp`, `xpToNext` (at the level cap, the size of the reserve), `stars`, `souls`, `levelCap`, `trainingBudget`, `rarity`, `heroClass`, `nextStar` (the next star and its price in Hero Souls, or null at 6 stars), and pending dispatches. An account holds one copy of each hero. |
| `PUT /squad` | Body `{ slots: [{ slot: 0-3, heroId }], formation? }`. Replaces the squad. `formation` is `3-1`, `1-2-1`, `1-3` or `2-2` ([ranks](ENGINE.md#formation)); left out, the current one stays. `GET /me` returns it. A battle or Auto Repeat keeps the formation it started with. Availability is checked when a battle starts. |

## Battles

Every request that starts a battle needs an `Idempotency-Key` header (8-64 letters, digits, `-` or `_`). Sending the same key again returns the original battle with `200` and `replayed: true`; nothing is simulated or paid twice. Reusing a key for a different request gives `409 IDEMPOTENCY_CONFLICT`. After a dropped connection the client should resend with the same key rather than start a new battle.

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /tower/:floor/battles` | none | `201 { battle }`. Tower battles are live. Only the next uncleared floor; a cleared one answers `409 FLOOR_CLEARED` and is repeated through Auto Repeat. |
| `POST /heroes/:id/ascend` | `{ stars }` | Spends Hero Souls to raise a hero to `stars`, one star at a time, and returns the `/me` body. Safe to repeat. |
| `POST /dungeons/:dungeonId/:difficulty/battles` | `{ mode: "live" \| "dispatch" }` | `201 { battle }`. Live pays at once. Dispatch locks the squad until `readyAt` and hides the result until then. |
| `GET /battles/:id` | none | The battle. `result` (outcome, reason, log, hash, injured heroes) is `null` until `readyAt`. |
| `POST /battles/:id/claim` | none | Dispatch only. `409 NOT_READY` before `readyAt`. Pays once; later claims return `alreadyClaimed: true`. |

A battle view:

```json
{
  "id": "…", "kind": "TOWER", "mode": "LIVE", "floor": 1,
  "status": "claimed", "startedAt": "…", "readyAt": "…", "claimedAt": "…", "secondsRemaining": 0,
  "result": { "outcome": "win", "reason": "allEnemiesDown", "ticks": 42, "wavesCleared": 1,
              "injuredHeroIds": [], "header": { "engineVersion": "0.2.0", "seed": 123 }, "hash": "…", "log": [ ] },
  "reward": { "gold": 100, "ore": 0, "shards": 3, "firstClear": true, "gachaUnlocked": false, "heroes": [{ "heroId": "…", "xp": 100, "from": 1, "to": 1 }] }
}
```

Battle rules enforced on the server (provisional, `apps/server/src/rules.ts`):

- A battle needs a full squad of four ready heroes. With no reserves (D2), an injured hero means waiting for the infirmary.
- Fallen heroes are injured for `T0 × (1 + 0.1 × level) × max(20%, 1 − 0.08 × (infirmary level − 1))`, T0 = 120 s, rounded up, minimum 30 s. For a dispatch the injury starts when the squad comes back.
- Tower battles give each squad hero, fallen ones included, `60 + 40 × floor` experience on a first clear, 40% of that on a repeat and 15% on a loss. On repeats and losses a hero above the floor's reference level earns 10% less per extra level, never below 5% (trial values). The next level needs `150 × level`. At the level cap one level's worth is kept in reserve. Dungeons give none yet.
- A first clear also pays gold and Hero Souls: Kaelen on floor 1, Elyra on 2, Mira on 3, Corin on 4, one for each of the four on floor 5, and Elyra on 6. Floor 5 gives 600 experience instead of 260, because its battle is about three times as long.
- Rhea (H05) fights as a guest on floor 5 until it is first cleared. She then joins the player at level 4 and 1 star, and no longer appears as a guest. If the squad already holds Rhea, no guest joins and the first clear keeps the player's Rhea as she is.
- After a live battle the squad is `busy` for the battle's real length, except after a tower first clear. Recovery starts when it is back.
- The first clear of floor 5 sets `gachaUnlocked` (D2).
- On floor 5, if the squad falls but the helper finishes the battle and meets the goal, the battle is won (owner decision, 2026-12-25 Pacific). Fallen squad members still go to the infirmary; the helper never does.
- All battle writes for one account run under a row lock on the player, so concurrent requests cannot double-pay or reuse a busy squad.
- Each battle stores its complete resolved input (seed, data version, every template used, squad, helper, encounter definition), the engine's full log header and the reward fixed at start. Re-running, viewing and claiming a battle never read live game data, so a content update cannot change a stored battle or an outstanding dispatch payout.

## Auto Repeat

Repeats a cleared tower floor 1, 5, 10 or 20 times. Before each battle the squad gathers for 5 seconds. Battles take their real length in combat ticks and go on while the player is away. A single repeat is a batch of 1.

| Method and path | Body | Result |
| --- | --- | --- |
| `GET /tower/:floor/auto` | none | Time range per battle and each hero's experience efficiency and what a win would really add (`xpPerWin`). |
| `POST /tower/:floor/auto` | `{ battles: 1 \| 5 \| 10 \| 20 }` | `201 { auto }`. Needs an `Idempotency-Key`. One batch at a time per account. |
| `POST /auto/:id/stop` | none | While the squad gathers, the batch ends at once. A battle under way still counts. Safe to repeat, and never affects another batch. |
| `POST /auto/:id/acknowledge` | none | `204`. Removes a finished batch from `/me`. |
| `GET /auto/:id/battles/:index` | none | A finished battle in full, or the one under way up to now with `outcome: null`. |

- `/me` returns `auto`: the running batch, or the last one until acknowledged.
- A batch ends when it is complete, after a defeat, after a win in which a hero fell, when every reserve is full, on a manual stop, or when a server update changed the rules it started under (`updated`; finished battles stay paid).
- Results are worked out only when due, inside the account's lock, before any other operation. The stored seed is private. Estimates use finished battles or unrelated sample fights, so they say nothing about the future.
- Squad heroes are `busy` and the squad cannot change while a batch runs. Recovery counts from the end of the battle.

## Recruitment

| Method and path | Result |
| --- | --- |
| `POST /summon/calls` `{count}` | 1 or 10 calls. Needs an `Idempotency-Key`. `403 GACHA_LOCKED` until floor 5 is cleared, `409 SHARDS_NEEDED` without enough Name Shards. `results` lists each hero with its rarity and whether it is `fresh` (a new hero) or gave one Hero Soul. The first ten calls are free. Every call stays exactly as drawn. If none of the ten is a new hero while a Rare or Common hero is missing, `welcomeGift` holds one extra new hero (the first missing Common, else Rare, in pool order), granted once in the same transaction, outside the ten calls and the Epic counter, and stored with the summon so a replay returns it. Otherwise `welcomeGift` is null (summon rules 3; rules 1 and 2 swapped a call and could miss the newcomer). |
| `PUT /summon/wish` `{heroId}` | The Epic to hope for, or null. Every Epic call is this hero. |

## Not built yet

Stat training, earning and spending Hero Souls, infirmary upgrades, buildings, recruitment, the client.
