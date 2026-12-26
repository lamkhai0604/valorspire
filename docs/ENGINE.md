# Battle simulator contract (engine 0.1.0)

Status: **provisional**. This describes what the code does today so reviewers can check it. Combat rules belong to the systems design review; any rule change bumps `ENGINE_VERSION`.

## Why deterministic

The server runs every battle and stores the result. The client receives the seed and the log and only replays it, so a player cannot change the outcome by editing the client. Live battles and send-and-collect (dispatch) battles call the same function, so the two modes always give the same result for the same seed.

Given the same `BattleInput`, `runBattle` returns an identical result, log and hash on any JavaScript runtime. To keep that true:

- All numbers are integers. Divisions use `Math.floor`.
- Randomness comes only from the seeded generator (mulberry32). The engine never calls `Math.random` or reads the clock.
- Units act in a fixed order (below). Iteration never depends on object key order.

## Time

- 10 ticks per second (`TICKS_PER_SECOND`).
- Every unit has `attackIntervalTicks`. Its action timer starts at that value, counts down once per tick, and the unit acts when it reaches zero.
- Skill cooldown counts down once per tick and starts full.

## Order within a tick

1. Survival only: spawn the next wave if its `atTick` has come, or if the field was cleared on the previous tick.
2. Allies act in slot order (0, 1, 2, 3), then enemies in spawn order.
3. Check the end: all allies down is a loss; all enemies down with no waves left is a win.

A unit killed earlier in the same tick does not act.

## Formation

- Heroes: slots 0-1 front row, 2-3 back row.
- Enemies: slots 0-2 front row, 3-5 back row.
- Melee units (range 1) can only hit the front row while any front-row unit is alive.
- Ranged units (range 2-3) can hit any row.
- `backRowFirst` targets the back row when it has anyone alive, ignoring the melee rule. This is the assassin's role.

## Behaviour rules

Each unit has an ordered list of rules. When it acts, the first rule whose conditions all hold and whose action finds a valid target runs. If no rule runs, the unit makes a basic attack on the nearest reachable enemy.

Conditions: `always`, `skillReady`, `selfHpBelowPct`, `allyHpBelowPct`, `enemyCountAtLeast`.
Actions: `basicAttack`, `useSkill`.
Target policies: `nearest`, `lowestHp`, `highestAtk`, `backRowFirst`, `lowestHpAlly`, `self`.

Ties break by the lowest slot.

## Numbers (provisional)

- Stat scaling: `floor(base × starMultiplier × (100 + (level − 1) × 8) / 10000)`, star multipliers 100 / 115 / 130 / 150 / 175 %. Interval, range and crit chance are not scaled.
- Damage: `floor(floor(attack × power% / 100) × 100 / (100 + defence))`, minimum 1. Physical uses atk/def, magic uses matk/mdef.
- Crit: rolled on every hit so the random sequence does not depend on crit stats; a crit deals 150%.
- Heal: `floor(matk × power% / 100)`, capped at missing HP. The log records the overheal.

## Modes

- Normal: one wave. Running out of time is `timeout`, which counts as not cleared.
- Survival: several waves. A wave spawns at its `atTick`, or on the next tick if the field is cleared first. Lasting until the time limit, or clearing every wave, is a win.

## Result

`BattleResult` holds the header (engine version, data version, seed, encounter, mode, tick rate), the outcome, ticks used, waves cleared, each hero's final HP, the ids of fallen heroes (for the infirmary), the event log and a `cyrb53` hash of header, outcome, ticks and log.

Log events: `spawn`, `attack`, `skill`, `heal`, `death`, `end`.

## Input validation

`runBattle` rejects bad input with `BattleInputError` before simulating: seed outside 32 bits, squad size outside 1-4, duplicate or out-of-range slots, level outside 1-100, stars outside 1-5, unknown templates, empty or out-of-order waves, a normal encounter with more than one wave, a time limit outside 1-36000 ticks, and rules that use a skill the unit does not have.

## Performance

`npm run bench` on the floor 5 placeholder: about 0.17 ms per battle (2,000 battles, Node 22, cloud container). A server core can simulate thousands of battles per second.
