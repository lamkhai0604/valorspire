# Battle simulator contract (engine 0.16.0)

Status: **provisional**. This describes what the code does today so reviewers can check it. Combat rules belong to the systems design review; any rule change bumps `ENGINE_VERSION`.

## Why deterministic

The server runs every battle and stores the result. The client receives the seed and the log and only replays it, so a player cannot change the outcome by editing the client. Live battles and send-and-collect (dispatch) battles call the same function, so the two modes always give the same result for the same seed.

Given the same `BattleInput`, `runBattle` returns an identical result, log and hash on any JavaScript runtime. To keep that true:

- All numbers are integers. Divisions use `Math.floor`.
- Randomness comes only from the seeded generator (mulberry32). The engine never calls `Math.random` or reads the clock.
- Units act in a fixed order (below). Iteration never depends on object key order.

## Time

- 10 ticks per second (`TICKS_PER_SECOND`).
- Every unit has `attackIntervalTicks`. Its action timer starts at that value, counts down once per tick at normal speed (see Speed below), and the unit acts when it reaches zero.
- Skill cooldown counts down once per tick and starts full.

## Order within a tick

1. Survival only: if the field was cleared on the previous tick, the next wave arrives now (one wave). Then every wave whose `atTick` has come spawns, in wave order, so waves sharing a tick arrive together, including on the final tick. Waves scheduled at tick 0 arrive with the first wave.
2. The helper joins if its `joinAtTick` has come.
2b. Healing over time (`regen`) that is due heals, ally by ally in the same order as step 3, before anyone acts. Poison that is due then bites, in the order of step 3.
3. Squad members act in slot order (0, 1, 2, 3), then the helper, then enemies in spawn order.
4. Check the end, loss before win: no ally standing (`alliesDown`); squad down while only the helper stands, only when `requireSquadSurvivor` is set (`squadDown`); all enemies down with no waves left (`allEnemiesDown`).
5. If the battle has not ended and this was the last tick: survival is a win, normal is a timeout (`timeLimit`).

A unit killed earlier in the same tick does not act. Because the end check (4) runs before the clock check (5), killing the last enemy on the final tick is a win, and the last hero falling on the final tick of a survival battle is a loss. Both cases have tests.

## Formation

- Heroes stand in ranks, counted from the enemy. `formation` in the input decides the rank of slots 0-3 (`formation.ts`):

  | Formation | Slots by rank, front to rear |
  | --- | --- |
  | `3-1` | 0 1 2, then 3 |
  | `1-2-1` | 0, then 1 2, then 3 |
  | `1-3` | 0, then 1 2 3 |
  | `2-2` (default) | 0 1, then 2 3 |

- The helper stands in the rearmost rank. Nobody moves up when a rank falls.
- Enemies: slots 0-2 front rank, 3-5 rear rank.
- Melee units (range 1) can only hit the nearest rank that has a living unit. `backRowFirst` picks the farthest one, also for melee units. This is the assassin's role.
- Ranged units (range 2-3) can hit any rank.
- `flank` takes the last slot of the nearest rank. Trail Wolves pounce this way, so floor 2 is the first floor where the formation matters.
- `rankDamage` skills hit everyone alive in the rank their target policy points at, and a taunt does not redirect them. The Goblin Archer's Volley falls on the rearmost rank this way, first after `firstUseTicks` and then once per cooldown.
- Known limit: "nearest" always takes the lowest slot it can reach. Without rear hunters or flankers, every formation plays out the same.

## Helper ally (owner decisions D1/D2)

Floor 5 adds one helping hero beside the four-hero squad. It does not use a squad slot. It joins at `joinAtTick`, stands in the rearmost rank (slot 4) and can be targeted like any ally. Its id and join tick are recorded in the log header.

Owner decision (2026-12-25 Pacific): if every squad member falls but the helper finishes the battle and meets the floor's goal (clears the waves, or lasts until the time limit in survival), it is a win. This is the default. A squad wiped out before the helper joins is a loss, because no ally is standing at that moment. `requireSquadSurvivor: true` keeps the stricter rule (squad down is a loss) available if a floor ever needs it.

The helper never appears in `fallenHeroIds`, so it is never sent to the infirmary.

## Hero kits

A template with a `kit` (`packages/sim/src/kit.ts`) uses it instead of `skill` and `rules`. Every hero has one, in `packages/game-data/src/kits.ts`. Enemies use the behaviour rules below.

A kit has a basic attack, skills A and B, an ultimate, a passive and a talent. On its turn a hero uses the first of these that has a valid target and whose condition holds: ultimate at 100 energy, A, B, basic attack. Two rules are special:

- Mira keeps her ultimate when one ally in danger is the only reason for it and Mend alone would bring that ally above 70% health.
- A stunned unit loses its action. The action does not come back later.

**Energy.** Each action gives a fixed amount once, however many targets it reaches. The limit is 100 and the ultimate spends all of it. Being hit gives none, and energy starts at 0 in every battle.

**Shields.** Damage goes to shields first, the one that ends soonest before the others. The same skill keeps the larger value and starts its time again; different skills add up.

**Effects.** `stun`, `taunt`, `mark`, `weakenAtk` and `weakenMdef` are harmful and can be cleansed. `slow` is harmful too. `guard`, `haste` and `fortify` are helpful. An effect of the same kind replaces the old one. `until` is the first tick on which it no longer counts. A taunt redirects attacks on one target, from any rank, while the taunter lives; it does not change attacks that hit everyone.

**Speed.** A unit has 100 speed, plus `haste` and minus `slow`, between 50 and 150. Each tick takes its speed in hundredths off the wait for the next action. What is left over counts towards the action after it, so 15% faster gives 15% more actions over time. Skill cooldowns, waves and effect times do not change. At speed 100 nothing differs from earlier engines.

**Fortify** lowers the damage its owner takes from hits. It counts before shields.

**Striking back.** Garrick's Counterblow answers a hit from a melee unit while he holds a shield. It costs no action, a stun stops it, and it cannot answer another counter.

**Guard.** The guardian takes a share of what the target still suffers after shields. That damage can meet the guardian's own shields, but it is never passed on again.

**Dispel** removes the shield with the most time left, the only helpful effect that can be removed so far. **Cleanse** removes the harmful effect with the most time left.

**The Last Line** (Kaelen's passive) is checked after every hit on the squad. It costs no action, and a stun does not stop it.

## Behaviour rules

Each unit without a kit has an ordered list of rules. When it acts, the first rule whose conditions all hold and whose action finds a valid target runs. If no rule runs, the unit makes a basic attack on the nearest reachable enemy.

Conditions: `always`, `skillReady`, `selfHpBelowPct`, `allyHpBelowPct`, `enemyCountAtLeast`.
Actions: `basicAttack`, `useSkill`.
Target policies: `nearest`, `lowestHp`, `highestAtk`, `backRowFirst`, `lowestHpAlly`, `self`.

Ties break by the lowest slot.

## Numbers (provisional)

- Stat scaling follows hero progression v0.2: `floor(base × (rarity + stars + (level − 1) × 8) / 100)`.
  - Rarity is 100 / 115 / 130 for common / rare / epic. Enemies count as common.
  - Stars add 0 / 10 / 20 / 30 / 40 / 50 for 1 to 6 stars.
  - The gain of 8 per level is **provisional**; the design has not set it.
  - `SquadMember.bonus` adds flat stats from gear after rarity, stars and level. Without it, battles are the same as in engine 0.11.
- Interval, range and crit chance are not scaled.
- Damage: `floor(floor(attack × power% / 100) × 100 / (100 + defence))`, minimum 1. Physical uses atk/def, magic uses matk/mdef.
- Spread: each hit then deals 90% to 110% of that, in whole percent steps with equal chance, rounded to nearest.
- Crit: a crit deals 150% after the spread. Spread and crit are both rolled on every hit, in that order, so the random sequence does not depend on stats.
- Healing has no spread and no crit.
- Heal: `floor(matk × power% / 100)`, capped at missing HP. The log records the overheal.

## Modes

- Normal: one wave. Running out of time is `timeout`, which counts as not cleared.
- Survival: several waves. A wave spawns at its `atTick`, or on the next tick if the field is cleared first. Lasting until the time limit, or clearing every wave, is a win.
- `wavesCleared` counts spawned waves whose own enemies are all dead, so overlapping waves that die out of order are counted correctly.

## Result

`BattleResult` holds the header (engine version, data version, seed, encounter, mode, tick rate, helper id and join tick, `requireSquadSurvivor`), the outcome and end reason, ticks used, waves cleared, each squad member's final HP, the helper's final HP, the ids of fallen squad members (for the infirmary), the event log and a `cyrb53` hash of header, outcome, reason, ticks and log.

Log events, in resolution order (array order within a tick is the order things happened):

| Event | Fields |
| --- | --- |
| `spawn` | tick, wave index, unit ids |
| `join` | tick, helper unit id, template id |
| `cast` | tick, source, skill id, slot (`attack`, `a`, `b`, `ultimate`), energy afterwards. Heroes with kits only; comes before everything the action does |
| `attack` | tick, source, target, damage, crit, target HP afterwards, `absorbed` by shields if any |
| `skill` | tick, source, skill id, target, damage, crit, target HP afterwards, `absorbed` if any (one event per target for area skills) |
| `heal` | tick, source, skill id, target, amount, overheal, target HP afterwards |
| `transfer` | tick, unit hit, guardian, damage the guardian takes, guardian HP afterwards, `absorbed` if any |
| `shield` | tick, source, skill id, target, amount given, amount this skill now holds, end tick |
| `status` | tick, source, skill id, target, effect, end tick |
| `remove` | tick, source, target, effect removed (or `shield`) |
| `death` | tick, unit id; always directly after the hit that caused it |
| `end` | tick, outcome, reason |

## Input validation

`runBattle` rejects bad input with `BattleInputError` before simulating: seed outside 32 bits, squad size outside 1-4, duplicate or out-of-range slots, level outside 1-100, stars outside 1-6, an unknown rarity, unknown templates, empty or out-of-order waves, a normal encounter with more than one wave, a time limit outside 1-36000 ticks, and rules that use a skill the unit does not have, and a helper with an unknown template or a join tick outside the time limit.

## Performance

`npm run bench` on the floor 5 placeholder: about 0.4 ms per battle (2,000 battles, Node 22, cloud container). A server core can simulate about two thousand of battles per second.

## Quarry, chill and wounded targets (0.14)

- **Quarry:** a mark only its owner can use. An action with `preferQuarry` goes to the owner's living quarry wherever it stands, `quarry` replaces the damage numbers against it, `secondCut` adds one hit for each new quarry, and the `wary` talent lowers what the owner takes from it.
- **Chill:** does nothing alone. With the `frostBud` passive, a second chill is used up together with the first and stuns. The same target cannot freeze again before `cooldownTicks` have passed; until then a chill only renews its time. The `chilled` talent looks at the target before the new chill. There is no stun immunity yet.
- **Wounded:** `wounded` replaces the damage numbers against a target that is below `belowPct` before the hit.

## Support and healing over time (0.15)

Added for Lyra (H07) and Aurel (H10). The eight earlier kits use none of these, and their battle logs are identical to 0.14.0 (8,640 battles over every floor and dungeon compared before the version bump).

- **Empower:** `empower` raises the target's attack and magic by `pct` while it lasts. The `encore` talent adds `ticks` to skill A's empower when at least `minAllies` allies, the caster included, stand at the cast.
- **Haste on one ally:** `haste` uses the same speed status as Rhea's tempo, on one target. The newer one replaces the older.
- **Strongest other ally:** the target pick `strongestOtherAlly` takes another living ally with the highest attack or magic (whichever is larger), the lower slot on a tie, and finds nobody when the caster stands alone, so the action is skipped.
- **Echo:** `echo` gives each target one charge, worked out at the cast from the caster's magic. The charged hero's next basic attack that deals damage adds one magic hit from the echo's caster, to the struck enemy or, if that attack killed it, the nearest enemy left. The charge is used then, and a `remove` event with status `echo` says so, so a replay never shows a spent charge as still waiting. Skills never use or add one, the extra hit gives nobody energy, and it cannot start another echo.
- **Healing over time:** `regen` snapshots the heal at the cast and heals every `everyTicks` from one interval after the cast up to and including `ticks`. The same skill from the same caster starts again; others run side by side. A fallen target gets no more ticks; the healer falling does not stop it. A tick on a full-health target logs a heal of 0 with the rest as overheal.
- **Ally below:** the condition `allyBelow` holds when any living ally is below `pct` of its health.
- **Resonance:** after the ultimate of another unit on the same side resolves (an enemy's ultimate never triggers an ally's resonance), a hero with this passive shields the most hurt ally for `matkPct` of its own magic. Its own ultimate never triggers it, and the cooldown is shared by every trigger.
- **Steady hands:** skill A on an ally who was below `belowPct` before the heal adds a second heal of `matkPct`, then waits `cooldownTicks`.
- **First light:** the first skill A heal of each battle adds `matkPct` to that heal.

- **Auto Repeat across the upgrade:** a batch planned under rules `0.14.0/3` keeps running under 0.15, because its plan carries only 0.14 templates and those fight identically (`autoRulesFit`). Batches from older rules still end as `updated` after their last paid battle.

## Poison, bosses and the winding passive (0.16)

Only trial content uses these (`packages/game-data/src/trial.ts`), so no battle of floors 1-5 changed.

- **Poison:** `skill.poison` is left on a target that survives the hit. The power is fixed from the caster's magic at the cast. It bites every `everyTicks`, from one interval after the cast up to and including `ticks`, against the target's magic defence at that moment. Shields absorb it and `fortify` lowers it; marks, guards, spread and crits do not apply, and it sets off no passive. One poison per unit: the same source starts it again, another source only replaces one that is not stronger. It outlives its caster. It counts as a harmful effect, so a cleanse can remove it with the beats still to come; on a tick when both happen the beat comes first. Event `poison`.
- **Boss cycle:** `boss` on a template. Each cycle, counted from arrival, is a guard (physical damage cut by `guard.pct`), an open stage, and a charge from `chargeAt` to `impactAt` that ends in one physical hit on every living opponent, which never crits. During the charge the boss does nothing else, its action timer stands still and a stun is refused (event `resist`). Haste, slow and stun never move the cycle. Once it survives damage below `last.belowPct`, the guard ends for good, its interval becomes `last.attackIntervalTicks` and its basic attacks deal `last.atkPct`; a charge already under way keeps its time and power. Event `boss` marks each stage and when it ends.
- **Winding:** passive `winding`. A basic attack or skill A on the same living enemy adds one turn, up to `max`, also when shields took the whole hit. Striking another enemy, also with the ultimate, the enemy's death or the hero's own death clears it. The ultimate adds `atkPct` of attack per turn when it strikes that same enemy, and spends them all. Event `wind`.
- **Monster shield:** `bulwark` on a template. Every `cooldownTicks` from `firstUseTicks` after arrival, the monster shields itself for a share of its health. The event `ready` comes `warnTicks` earlier and names the tick on which the `shield` event follows. It costs no action, a stun does not stop it, and a new one replaces what is left of the last. It is an ordinary shield, so a dispel removes it.
