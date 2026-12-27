import { CRIT_MULTIPLIER_PCT, DAMAGE_SPREAD_PCT, ENGINE_VERSION, HELPER_SLOT, TICKS_PER_SECOND } from "./constants.ts";
import { DEFAULT_FORMATION, enemyRank, heroRank, type FormationId } from "./formation.ts";
import { cyrb53 } from "./hash.ts";
import { Rng } from "./rng.ts";
import { scaleStats } from "./scaling.ts";
import type {
  BattleEvent,
  BattleHeader,
  BattleInput,
  BattleResult,
  BehaviorRule,
  Condition,
  DamageType,
  EndReason,
  Outcome,
  Side,
  Stats,
  TargetPolicy,
  UnitSummary,
  UnitTemplate,
} from "./types.ts";
import { validateBattleInput } from "./validate.ts";

interface Unit {
  uid: string;
  side: Side;
  slot: number;
  /** 0 = nearest the other side. Fixed for the whole battle; nobody steps up when a hero falls. */
  rank: number;
  template: UnitTemplate;
  stats: Stats;
  maxHp: number;
  hp: number;
  alive: boolean;
  actionTimer: number;
  skillCooldown: number;
  /** Enemies only: index of the wave the unit came with. */
  wave: number;
}

const inRank = (units: Unit[], rank: number): Unit[] => units.filter((u) => u.rank === rank);

const bySlot = (a: Unit, b: Unit): number => a.slot - b.slot;

/** Ratio in per-mille so comparisons stay integer. */
const hpPerMille = (u: Unit): number => Math.floor((u.hp * 1000) / u.maxHp);

class Battle {
  private readonly rng: Rng;
  private readonly log: BattleEvent[] = [];
  /** Squad members in slot order, then the helper once it joins. */
  private readonly allies: Unit[] = [];
  private readonly squadSize: number;
  private helper: Unit | null = null;
  private readonly requireSquadSurvivor: boolean;
  private readonly formation: FormationId;
  private enemies: Unit[] = [];
  private tick = 0;
  private nextWave = 0;
  private wavesCleared = 0;
  private pendingEarlySpawn = false;

  private readonly input: BattleInput;

  constructor(input: BattleInput) {
    this.input = input;
    this.rng = new Rng(input.seed);
    this.formation = input.formation ?? DEFAULT_FORMATION;
    this.requireSquadSurvivor = input.requireSquadSurvivor ?? false;
    const squad = [...input.squad].sort((a, b) => a.slot - b.slot);
    for (const m of squad) {
      const template = input.heroes[m.templateId]!;
      this.allies.push(this.makeUnit(`A${m.slot}`, "ally", m.slot, template, scaleStats(template.stats, m.level, m.stars, template.rarity)));
    }
    this.squadSize = this.allies.length;
  }

  private helperDue(): boolean {
    const h = this.input.helper;
    return h !== undefined && this.helper === null && h.joinAtTick <= this.tick;
  }

  private joinHelper(): void {
    const spec = this.input.helper!;
    const template = this.input.heroes[spec.member.templateId]!;
    const unit = this.makeUnit("H", "ally", HELPER_SLOT, template, scaleStats(template.stats, spec.member.level, spec.member.stars, template.rarity));
    this.helper = unit;
    this.allies.push(unit);
    this.log.push({ t: this.tick, type: "join", unit: unit.uid, templateId: template.id });
  }

  private squadAlive(): number {
    let n = 0;
    for (let i = 0; i < this.squadSize; i++) if (this.allies[i]!.alive) n += 1;
    return n;
  }

  private makeUnit(uid: string, side: Side, slot: number, template: UnitTemplate, stats: Stats): Unit {
    return {
      uid,
      side,
      slot,
      rank: side === "ally" ? heroRank(this.formation, slot) : enemyRank(slot),
      template,
      stats,
      maxHp: stats.hp,
      hp: stats.hp,
      alive: true,
      actionTimer: stats.attackIntervalTicks,
      skillCooldown: template.skill?.cooldownTicks ?? 0,
      wave: -1,
    };
  }

  private spawnWave(): void {
    const index = this.nextWave;
    const wave = this.input.encounter.waves[index]!;
    this.nextWave += 1;
    const units: string[] = [];
    for (const e of [...wave.enemies].sort((a, b) => a.slot - b.slot)) {
      const template = this.input.enemies[e.templateId]!;
      const uid = `E${index}-${e.slot}`;
      const unit = this.makeUnit(uid, "enemy", e.slot, template, scaleStats(template.stats, e.level, 1));
      unit.wave = index;
      this.enemies.push(unit);
      units.push(uid);
    }
    this.log.push({ t: this.tick, type: "spawn", wave: index, units });
  }

  private living(side: Side): Unit[] {
    return (side === "ally" ? this.allies : this.enemies).filter((u) => u.alive);
  }

  private opponentsOf(u: Unit): Side {
    return u.side === "ally" ? "enemy" : "ally";
  }

  /** Enemies this unit may hit. Melee units only reach the nearest rank that still has someone standing. */
  private reachable(u: Unit, policy: TargetPolicy): Unit[] {
    const foes = this.living(this.opponentsOf(u)).sort(bySlot);
    if (policy === "backRowFirst") return inRank(foes, Math.max(...foes.map((f) => f.rank)));
    if (u.stats.range <= 1 || policy === "flank") return inRank(foes, Math.min(...foes.map((f) => f.rank)));
    return foes;
  }

  private pickTarget(u: Unit, policy: TargetPolicy): Unit | undefined {
    if (policy === "self") return u;
    if (policy === "lowestHpAlly") {
      const allies = this.living(u.side).sort(bySlot);
      return allies.reduce<Unit | undefined>((best, a) => (!best || hpPerMille(a) < hpPerMille(best) ? a : best), undefined);
    }
    const pool = this.reachable(u, policy);
    switch (policy) {
      case "lowestHp":
        return pool.reduce<Unit | undefined>((best, f) => (!best || f.hp < best.hp ? f : best), undefined);
      case "highestAtk":
        return pool.reduce<Unit | undefined>((best, f) => (!best || f.stats.atk > best.stats.atk ? f : best), undefined);
      case "nearest":
      case "backRowFirst":
        return pool[0];
      case "flank":
        return pool.at(-1);
    }
  }

  private conditionHolds(u: Unit, c: Condition): boolean {
    switch (c.type) {
      case "always":
        return true;
      case "skillReady":
        return u.template.skill !== undefined && u.skillCooldown === 0;
      case "selfHpBelowPct":
        return hpPerMille(u) < c.pct * 10;
      case "allyHpBelowPct":
        return this.living(u.side).some((a) => hpPerMille(a) < c.pct * 10);
      case "enemyCountAtLeast":
        return this.living(this.opponentsOf(u)).length >= c.count;
    }
  }

  private tryRule(u: Unit, rule: BehaviorRule): boolean {
    if (!rule.when.every((c) => this.conditionHolds(u, c))) return false;
    if (rule.do.type === "useSkill") {
      const skill = u.template.skill;
      if (!skill || u.skillCooldown > 0) return false;
      return this.useSkill(u, rule.target ?? skill.target);
    }
    return this.basicAttack(u, rule.target ?? "nearest");
  }

  private act(u: Unit): void {
    for (const rule of u.template.rules) {
      if (this.tryRule(u, rule)) return;
    }
    this.basicAttack(u, "nearest");
  }

  private computeDamage(attacker: Unit, target: Unit, type: DamageType, powerPct: number): { value: number; crit: boolean } {
    const attack = type === "physical" ? attacker.stats.atk : attacker.stats.matk;
    const defence = type === "physical" ? target.stats.def : target.stats.mdef;
    let value = Math.floor((Math.floor((attack * powerPct) / 100) * 100) / (100 + defence));
    // Every hit takes two rolls, spread then crit, so the random sequence does not depend on stats.
    const roll = 100 - DAMAGE_SPREAD_PCT + this.rng.int(2 * DAMAGE_SPREAD_PCT + 1);
    value = Math.floor((value * roll + 50) / 100); // Rounded to nearest, so the average does not drift down.
    const crit = this.rng.chance(attacker.stats.critPerMille);
    if (crit) value = Math.floor((value * CRIT_MULTIPLIER_PCT) / 100);
    return { value: Math.max(1, value), crit };
  }

  /** Lowers HP. The caller logs the hit, then calls settleDeath so the death follows the hit in the log. */
  private applyDamage(target: Unit, value: number): number {
    target.hp = Math.max(0, target.hp - value);
    return target.hp;
  }

  private settleDeath(target: Unit): void {
    if (target.hp === 0 && target.alive) {
      target.alive = false;
      this.log.push({ t: this.tick, type: "death", unit: target.uid });
    }
  }

  private basicAttack(u: Unit, policy: TargetPolicy): boolean {
    const target = this.pickTarget(u, policy);
    if (!target || target.side === u.side) return false;
    const { value, crit } = this.computeDamage(u, target, u.template.damageType, 100);
    const hp = this.applyDamage(target, value);
    this.log.push({ t: this.tick, type: "attack", src: u.uid, dst: target.uid, value, crit, hp });
    this.settleDeath(target);
    return true;
  }

  private useSkill(u: Unit, policy: TargetPolicy): boolean {
    const skill = u.template.skill!;
    if (skill.effect === "heal") {
      const target = this.pickTarget(u, policy === "nearest" ? "lowestHpAlly" : policy);
      if (!target || target.side !== u.side) return false;
      const amount = Math.floor((u.stats.matk * skill.powerPct) / 100);
      const value = Math.min(amount, target.maxHp - target.hp);
      target.hp += value;
      this.log.push({ t: this.tick, type: "heal", src: u.uid, skill: skill.id, dst: target.uid, value, overheal: amount - value, hp: target.hp });
    } else {
      const targets =
        skill.effect === "aoeDamage"
          ? this.living(this.opponentsOf(u)).sort(bySlot)
          : [this.pickTarget(u, policy)].filter((t): t is Unit => t !== undefined && t.side !== u.side);
      if (targets.length === 0) return false;
      for (const target of targets) {
        const { value, crit } = this.computeDamage(u, target, skill.damageType, skill.powerPct);
        const hp = this.applyDamage(target, value);
        this.log.push({ t: this.tick, type: "skill", src: u.uid, skill: skill.id, dst: target.uid, value, crit, hp });
        this.settleDeath(target);
      }
    }
    u.skillCooldown = skill.cooldownTicks;
    return true;
  }

  /**
   * Survival spawning at the start of a tick, before anyone acts:
   * 1. if the field was cleared on the previous tick, the next wave arrives now (one wave);
   * 2. then every wave whose atTick has come, in wave order, so waves sharing a tick arrive together.
   */
  private spawnDueWaves(): void {
    if (this.pendingEarlySpawn) {
      this.pendingEarlySpawn = false;
      if (this.nextWave < this.input.encounter.waves.length) this.spawnWave();
    }
    while (this.waveDueNow()) this.spawnWave();
  }

  /** A wave counts as cleared when it has spawned and all of its own enemies are dead. */
  private countClearedWaves(): number {
    let cleared = 0;
    for (let w = 0; w < this.nextWave; w++) {
      if (this.enemies.every((u) => u.wave !== w || !u.alive)) cleared += 1;
    }
    return cleared;
  }

  private waveDueNow(): boolean {
    const wave = this.input.encounter.waves[this.nextWave];
    return wave !== undefined && wave.atTick !== undefined && wave.atTick <= this.tick;
  }

  /** Loss is checked before win. With the current rules both cannot happen in the same tick. */
  private endOfTick(): { outcome: Outcome; reason: EndReason } | undefined {
    if (this.living("ally").length === 0) return { outcome: "loss", reason: "alliesDown" };
    if (this.requireSquadSurvivor && this.squadAlive() === 0) return { outcome: "loss", reason: "squadDown" };
    if (this.living("enemy").length === 0) {
      if (this.nextWave >= this.input.encounter.waves.length) return { outcome: "win", reason: "allEnemiesDown" };
      // Field cleared early: the next wave arrives on the next tick.
      this.pendingEarlySpawn = true;
    }
    return undefined;
  }

  run(): BattleResult {
    const { encounter } = this.input;
    this.spawnWave();
    if (encounter.mode === "survival") this.spawnDueWaves();
    if (this.helperDue()) this.joinHelper();
    let end: { outcome: Outcome; reason: EndReason } | undefined;

    while (end === undefined) {
      if (this.tick >= encounter.timeLimitTicks) {
        end = { outcome: encounter.mode === "survival" ? "win" : "timeout", reason: "timeLimit" };
        break;
      }
      this.tick += 1;

      if (encounter.mode === "survival") this.spawnDueWaves();
      if (this.helperDue()) this.joinHelper();

      // Fixed order: squad by slot, helper, then enemies by spawn order. This is part of the engine contract.
      for (const u of [...this.allies, ...this.enemies]) {
        if (!u.alive) continue;
        if (u.skillCooldown > 0) u.skillCooldown -= 1;
        u.actionTimer -= 1;
        if (u.actionTimer > 0) continue;
        u.actionTimer = u.stats.attackIntervalTicks;
        this.act(u);
      }

      end = this.endOfTick();
    }

    this.wavesCleared = this.countClearedWaves();
    this.log.push({ t: this.tick, type: "end", outcome: end.outcome, reason: end.reason });

    const header: BattleHeader = {
      engineVersion: ENGINE_VERSION,
      dataVersion: this.input.dataVersion,
      seed: this.input.seed,
      encounterId: encounter.id,
      mode: encounter.mode,
      formation: this.formation,
      ticksPerSecond: TICKS_PER_SECOND,
      helperId: this.input.helper?.member.templateId ?? null,
      helperJoinAtTick: this.input.helper?.joinAtTick ?? null,
      requireSquadSurvivor: this.requireSquadSurvivor,
    };
    const summary = (u: Unit): UnitSummary => ({ uid: u.uid, templateId: u.template.id, hp: u.hp, maxHp: u.maxHp, alive: u.alive });
    const squad = this.allies.slice(0, this.squadSize);
    const hash = cyrb53(JSON.stringify({ header, outcome: end.outcome, reason: end.reason, ticks: this.tick, log: this.log }));
    return {
      header,
      outcome: end.outcome,
      reason: end.reason,
      ticks: this.tick,
      wavesCleared: this.wavesCleared,
      allies: squad.map(summary),
      helper: this.helper ? summary(this.helper) : null,
      fallenHeroIds: squad.filter((u) => !u.alive).map((u) => u.template.id),
      log: this.log,
      hash,
    };
  }
}

export function runBattle(input: BattleInput): BattleResult {
  validateBattleInput(input);
  return new Battle(input).run();
}
