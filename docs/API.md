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
| `GET /me` | Resources, tower progress, `gachaUnlocked`, heroes with `status` (`ready`, `injured`, `busy`), `secondsRemaining`, `level`, `xp`, `xpToNext` (null at the level cap), `stars`, `levelCap`, `trainingBudget`, `rarity`, `heroClass`, `nextStar` (the next star and its price in Hero Souls, or null at 6 stars), and pending dispatches. An account holds one copy of each hero. |
| `PUT /squad` | Body `{ slots: [{ slot: 0-3, heroId }] }`. Replaces the squad. Availability is checked when a battle starts. |

## Battles

Every request that starts a battle needs an `Idempotency-Key` header (8-64 letters, digits, `-` or `_`). Sending the same key again returns the original battle with `200` and `replayed: true`; nothing is simulated or paid twice. Reusing a key for a different request gives `409 IDEMPOTENCY_CONFLICT`. After a dropped connection the client should resend with the same key rather than start a new battle.

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /tower/:floor/battles` | none | `201 { battle }`. Tower battles are live. The floor must be at most one above the highest cleared. First clear pays once. |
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
  "reward": { "gold": 100, "ore": 0, "firstClear": true, "gachaUnlocked": false, "xp": 100, "levelUps": [] }
}
```

Battle rules enforced on the server (provisional, `apps/server/src/rules.ts`):

- A battle needs a full squad of four ready heroes. With no reserves (D2), an injured hero means waiting for the infirmary.
- Fallen heroes are injured for `T0 × (1 + 0.1 × level) × max(20%, 1 − 0.08 × (infirmary level − 1))`, T0 = 120 s, rounded up, minimum 30 s. For a dispatch the injury starts when the squad comes back.
- Tower battles give each squad hero, fallen ones included, `60 + 40 × floor` experience on a first clear, 30% of that on a repeat and 25% on a loss. The next level needs `150 × level`. Experience past the level cap is not kept. Dungeons give none yet.
- The first clear of floor 5 sets `gachaUnlocked` (D2).
- On floor 5, if the squad falls but the helper finishes the battle and meets the goal, the battle is won (owner decision, 2026-12-25 Pacific). Fallen squad members still go to the infirmary; the helper never does.
- All battle writes for one account run under a row lock on the player, so concurrent requests cannot double-pay or reuse a busy squad.
- Each battle stores its complete resolved input (seed, data version, every template used, squad, helper, encounter definition), the engine's full log header and the reward fixed at start. Re-running, viewing and claiming a battle never read live game data, so a content update cannot change a stored battle or an outstanding dispatch payout.

## Recruitment

| Method and path | Result |
| --- | --- |
| `POST /gacha/pulls` | `403 GACHA_LOCKED` until floor 5 is cleared, then `501 NOT_IMPLEMENTED` until rates, pity and duplicate rules are decided. |

## Not built yet

Stat training, earning and spending Hero Souls, infirmary upgrades, buildings, recruitment, the client.
