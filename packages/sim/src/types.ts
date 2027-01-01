import type { FormationId } from "./formation.ts";
import type { HeroKit, KitSlot } from "./kit.ts";

/**
 * Data contracts for the battle simulator.
 * All numbers are integers. Time is measured in ticks (TICKS_PER_SECOND per second).
 */

export type Role = "tank" | "warrior" | "assassin" | "archer" | "mage" | "healer" | "support";
export type Rarity = "common" | "rare" | "epic";
export type DamageType = "physical" | "magic";
export type Side = "ally" | "enemy";
export type Mode = "normal" | "survival";

export interface Stats {
  hp: number;
  /** Physical attack. */
  atk: number;
  /** Physical defence. */
  def: number;
  /** Magic attack, also drives healing. */
  matk: number;
  /** Magic defence. */
  mdef: number;
  /** Ticks between actions. Not scaled by level or stars. */
  attackIntervalTicks: number;
  /** 1 = melee (only reaches the nearest rank), 2-3 = ranged. */
  range: number;
  /** Critical chance in per-mille (0-1000). Crits deal 150%. */
  critPerMille: number;
}

/**
 * How a unit picks its target.
 * - nearest: lowest slot among reachable enemies
 * - lowestHp / highestAtk: among reachable enemies
 * - backRowFirst: the farthest rank with a living enemy, also for melee units
 * - flank: the last slot of the nearest rank, for ranged units too
 * - lowestHpAlly: living ally with the lowest HP ratio, self included
 * - self
 */
export type TargetPolicy =
  | "nearest"
  | "lowestHp"
  | "highestAtk"
  | "backRowFirst"
  | "flank"
  | "lowestHpAlly"
  | "self";

export interface SkillDef {
  id: string;
  name: string;
  /** damage: one target. rankDamage: every living enemy in the rank `target` points at; a taunt does not redirect it. aoeDamage: every living enemy. heal: one ally. */
  effect: "damage" | "rankDamage" | "aoeDamage" | "heal";
  damageType: DamageType;
  /** Percentage of the relevant attack stat. */
  powerPct: number;
  cooldownTicks: number;
  /** Ticks before the first use, if not a full cooldown. */
  firstUseTicks?: number;
  target: TargetPolicy;
  /** Left on a target that survives the hit. */
  poison?: PoisonDef;
}

/** Magic damage over time: `powerPct` of the caster's magic at the cast, every `everyTicks`, up to and including `ticks`. One poison per unit. */
export interface PoisonDef {
  powerPct: number;
  everyTicks: number;
  ticks: number;
}

/** A monster's shield on itself, announced `warnTicks` before it stands. It costs no action, a stun does not stop it, and it never adds to itself. */
export interface BulwarkDef {
  id: string;
  name: string;
  maxHpPct: number;
  ticks: number;
  warnTicks: number;
  /** From one shield standing to the next. */
  cooldownTicks: number;
  /** From arrival to the first shield standing. */
  firstUseTicks: number;
}

/**
 * A boss with a fixed cycle, counted from its arrival: guard, then open, then a long wind-up that ends in a blow on
 * everyone. Haste, slow and stun do not move the cycle; they only touch the basic attacks between.
 */
export interface BossDef {
  cycleTicks: number;
  /** From the start of each cycle: physical damage is cut by `pct`. Ends for good with the last stage. */
  guard: { ticks: number; pct: number };
  /** The warning starts at `chargeAt` of a cycle and the blow falls at `impactAt`. Between them it does nothing else and cannot be stunned. */
  blow: { id: string; name: string; chargeAt: number; impactAt: number; powerPct: number };
  /** Once, when it survives a hit that leaves it below this share of health. `atkPct` is for basic attacks only. */
  last: { belowPct: number; attackIntervalTicks: number; atkPct: number; blowPct: number };
}

export type Condition =
  | { type: "always" }
  | { type: "skillReady" }
  | { type: "selfHpBelowPct"; pct: number }
  | { type: "allyHpBelowPct"; pct: number }
  | { type: "enemyCountAtLeast"; count: number };

export type Action = { type: "basicAttack" } | { type: "useSkill" };

/**
 * A behaviour rule. Rules are checked in order each time the unit acts; the
 * first rule whose conditions all hold and whose action has a valid target runs.
 * If none runs, the unit makes a basic attack on the nearest reachable enemy.
 */
export interface BehaviorRule {
  when: Condition[];
  do: Action;
  /** Overrides the default target policy (skill.target or "nearest"). */
  target?: TargetPolicy;
}

export interface UnitTemplate {
  id: string;
  name: string;
  role: Role;
  /** Fixed per hero. Left out means common; enemies have none. */
  rarity?: Rarity;
  /** Damage type of the basic attack. */
  damageType: DamageType;
  stats: Stats;
  skill?: SkillDef;
  rules: BehaviorRule[];
  boss?: BossDef;
  bulwark?: BulwarkDef;
  /** Heroes with a full kit. It replaces `skill` and `rules`. */
  kit?: HeroKit;
}

/** Hero slots 0-3. The formation says which rank each one stands in. */
export interface SquadMember {
  templateId: string;
  slot: number;
  level: number;
  stars: number;
  /** Flat stats from gear, added after rarity, stars and level. */
  bonus?: StatBonus;
}

/** Whole numbers, zero or more. */
export type StatBonus = Partial<Record<"hp" | "atk" | "def" | "matk" | "mdef", number>>;

/** Enemy slots: 0-2 front row, 3-5 back row. */
export interface EnemyPlacement {
  templateId: string;
  slot: number;
  level: number;
}

export interface Wave {
  /**
   * Survival only: tick at which the wave spawns. If the field is cleared
   * earlier, the next wave spawns on the following tick instead.
   * The first wave always spawns at tick 0.
   */
  atTick?: number;
  enemies: EnemyPlacement[];
}

export interface Encounter {
  id: string;
  mode: Mode;
  waves: Wave[];
  /** Normal: running out of time is a timeout loss. Survival: lasting until here is a win. */
  timeLimitTicks: number;
}

/**
 * A helping hero that fights beside the squad without taking one of its four
 * slots (owner decision D1/D2: one extra hero joins on floor 5).
 * It stands in the rearmost rank and is targetable like any ally.
 */
export interface HelperSpec {
  member: Omit<SquadMember, "slot">;
  /** Tick at which the helper joins. 0 = from the start. */
  joinAtTick: number;
  /**
   * Survival only: the helper also joins on the tick this wave (0-based) spawns,
   * if that comes before `joinAtTick`. Owner decision 2026-12-27: on floor 5 the
   * guest arrives with the second wave.
   */
  joinWithWave?: number;
}

export interface BattleInput {
  seed: number;
  /** Version of the game data the templates came from; recorded in the log header. */
  dataVersion: string;
  heroes: Readonly<Record<string, UnitTemplate>>;
  enemies: Readonly<Record<string, UnitTemplate>>;
  squad: SquadMember[];
  /** Defaults to 2-2. */
  formation?: FormationId;
  helper?: HelperSpec;
  encounter: Encounter;
  /**
   * Owner decision (2026-12-25 Pacific): if the squad falls but the helper
   * finishes the battle and meets the floor's goal, it is a win. Defaults to
   * false. Set true for a rule where at least one squad member must stand.
   */
  requireSquadSurvivor?: boolean;
}

export type BattleEvent =
  | { t: number; type: "spawn"; wave: number; units: string[] }
  | { t: number; type: "join"; unit: string; templateId: string }
  /** One action of a hero with a kit, before its hits. `energy` is what the hero has afterwards. */
  | { t: number; type: "cast"; src: string; skill: string; slot: KitSlot; energy: number }
  /** `value` is what reached the target's health. `absorbed` is what its shields took, left out when nothing. */
  | { t: number; type: "attack"; src: string; dst: string; value: number; crit: boolean; hp: number; absorbed?: number }
  | { t: number; type: "skill"; src: string; skill: string; dst: string; value: number; crit: boolean; hp: number; absorbed?: number }
  /** Part of a hit on `from`, taken by the guardian `dst`. */
  | { t: number; type: "transfer"; from: string; dst: string; value: number; hp: number; absorbed?: number }
  /** `total` is everything `dst` has afterwards from this skill. It ends at tick `until`. */
  | { t: number; type: "shield"; src: string; skill: string; dst: string; value: number; total: number; until: number }
  | { t: number; type: "status"; src: string; skill: string; dst: string; status: StatusId; until: number }
  /** A harmful or helpful effect removed before its time. */
  | { t: number; type: "remove"; src: string; dst: string; status: StatusId | "shield" }
  | { t: number; type: "heal"; src: string; skill: string; dst: string; value: number; overheal: number; hp: number }
  /** One beat of a poison. */
  | { t: number; type: "poison"; src: string; skill: string; dst: string; value: number; hp: number; absorbed?: number }
  /** Turns of a spring and the enemy they are for, null when it has run down. */
  | { t: number; type: "wind"; unit: string; target: string | null; stacks: number }
  /** A boss enters a stage of its cycle. `until` is when the stage ends; the blow of a charge falls on that tick. */
  | { t: number; type: "boss"; unit: string; stage: BossStage; until: number | null }
  /** A monster gets its shield ready. It stands on tick `until`, as a `shield` event, if the monster lives. */
  | { t: number; type: "ready"; unit: string; skill: string; until: number }
  /** An effect that did not take hold. */
  | { t: number; type: "resist"; src: string; skill: string; dst: string; status: StatusId }
  | { t: number; type: "death"; unit: string }
  | { t: number; type: "end"; outcome: Outcome; reason: EndReason };

export type StatusId = "stun" | "taunt" | "mark" | "weakenAtk" | "weakenMdef" | "guard" | "fortify" | "haste" | "slow" | "quarry" | "chill" | "empower" | "echo" | "poison";

export type BossStage = "guard" | "open" | "charge" | "last";

export type Outcome = "win" | "loss" | "timeout";

/**
 * allEnemiesDown: last wave cleared. squadDown: every squad member fell
 * (helper ignored). alliesDown: no ally left at all. timeLimit: clock ran out.
 */
export type EndReason = "allEnemiesDown" | "squadDown" | "alliesDown" | "timeLimit";

export interface BattleHeader {
  engineVersion: string;
  dataVersion: string;
  seed: number;
  encounterId: string;
  mode: Mode;
  formation: FormationId;
  ticksPerSecond: number;
  /** Template id of the helper, or null. */
  helperId: string | null;
  helperJoinAtTick: number | null;
  requireSquadSurvivor: boolean;
}

export interface UnitSummary {
  uid: string;
  templateId: string;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface BattleResult {
  header: BattleHeader;
  outcome: Outcome;
  reason: EndReason;
  ticks: number;
  wavesCleared: number;
  /** Squad members in slot order. */
  allies: UnitSummary[];
  /** The helper's final state, or null when there was no helper or it never joined. */
  helper: UnitSummary | null;
  /** Template ids of squad members that fell (helper excluded). The server sends these to the infirmary. */
  fallenHeroIds: string[];
  /**
   * Events in the exact order they happened. Within a tick, array order is the
   * resolution order. Damage and heal events carry the target's HP afterwards.
   */
  log: BattleEvent[];
  /** cyrb53 of header, outcome, reason, ticks and log. */
  hash: string;
}
