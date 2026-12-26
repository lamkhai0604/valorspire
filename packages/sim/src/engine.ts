import { CRIT_MULTIPLIER_PCT, ENGINE_VERSION, TICKS_PER_SECOND } from "./constants.ts";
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
  Outcome,
  Side,
  Stats,
  TargetPolicy,
  UnitTemplate,
} from "./types.ts";
import { validateBattleInput } from "./validate.ts";

interface Unit {
  uid: string;
  side: Side;
  slot: number;
  template: UnitTemplate;
  stats: Stats;
  maxHp: number;
  hp: number;
  alive: boolean;
  actionTimer: number;
  skillCooldown: number;
}

const isFrontRow = (u: Unit): boolean => (u.side === "ally" ? u.slot < 2 : u.slot < 3);

const bySlot = (a: Unit, b: Unit): number => a.slot - b.slot;

/** Ratio in per-mille so comparisons stay integer. */
const hpPerMille = (u: Unit): number => Math.floor((u.hp * 1000) / u.maxHp);

class Battle {
  private readonly rng: Rng;
  private readonly log: BattleEvent[] = [];
  private readonly allies: Unit[] = [];
  private enemies: Unit[] = [];
  private tick = 0;
  private nextWave = 0;
  private wavesCleared = 0;
  private pendingEarlySpawn = false;

  private readonly input: BattleInput;

  constructor(input: BattleInput) {
    this.input = input;
    this.rng = new Rng(input.seed);
    const squad = [...input.squad].sort((a, b) => a.slot - b.slot);
    for (const m of squad) {
      const template = input.heroes[m.templateId]!;
      this.allies.push(this.makeUnit(`A${m.slot}`, "ally", m.slot, template, scaleStats(template.stats, m.level, m.stars)));
    }
  }

  private makeUnit(uid: string, side: Side, slot: number, template: UnitTemplate, stats: Stats): Unit {
    return {
      uid,
      side,
      slot,
      template,
      stats,
      maxHp: stats.hp,
      hp: stats.hp,
      alive: true,
      actionTimer: stats.attackIntervalTicks,
      skillCooldown: template.skill?.cooldownTicks ?? 0,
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
      this.enemies.push(this.makeUnit(uid, "enemy", e.slot, template, scaleStats(template.stats, e.level, 1)));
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

  /** Enemies this unit may hit. Melee units must hit the front row while it stands. */
  private reachable(u: Unit, policy: TargetPolicy): Unit[] {
    const foes = this.living(this.opponentsOf(u)).sort(bySlot);
    if (policy === "backRowFirst") {
      const back = foes.filter((f) => !isFrontRow(f));
      return back.length > 0 ? back : foes;
    }
    if (u.stats.range <= 1) {
      const front = foes.filter(isFrontRow);
      if (front.length > 0) return front;
    }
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
    // Always roll so the RNG sequence does not depend on crit stats.
    const crit = this.rng.chance(attacker.stats.critPerMille);
    if (crit) value = Math.floor((value * CRIT_MULTIPLIER_PCT) / 100);
    return { value: Math.max(1, value), crit };
  }

  private applyDamage(target: Unit, value: number): void {
    target.hp = Math.max(0, target.hp - value);
    if (target.hp === 0 && target.alive) {
      target.alive = false;
      this.log.push({ t: this.tick, type: "death", unit: target.uid });
    }
  }

  private basicAttack(u: Unit, policy: TargetPolicy): boolean {
    const target = this.pickTarget(u, policy);
    if (!target || target.side === u.side) return false;
    const { value, crit } = this.computeDamage(u, target, u.template.damageType, 100);
    this.log.push({ t: this.tick, type: "attack", src: u.uid, dst: target.uid, value, crit });
    this.applyDamage(target, value);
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
      this.log.push({ t: this.tick, type: "heal", src: u.uid, skill: skill.id, dst: target.uid, value, overheal: amount - value });
    } else {
      const targets =
        skill.effect === "aoeDamage"
          ? this.living(this.opponentsOf(u)).sort(bySlot)
          : [this.pickTarget(u, policy)].filter((t): t is Unit => t !== undefined && t.side !== u.side);
      if (targets.length === 0) return false;
      for (const target of targets) {
        const { value, crit } = this.computeDamage(u, target, skill.damageType, skill.powerPct);
        this.log.push({ t: this.tick, type: "skill", src: u.uid, skill: skill.id, dst: target.uid, value, crit });
        this.applyDamage(target, value);
      }
    }
    u.skillCooldown = skill.cooldownTicks;
    return true;
  }

  private waveDueNow(): boolean {
    const wave = this.input.encounter.waves[this.nextWave];
    return wave !== undefined && wave.atTick !== undefined && wave.atTick <= this.tick;
  }

  run(): BattleResult {
    const { encounter } = this.input;
    this.spawnWave();
    let outcome: Outcome | undefined;

    while (outcome === undefined) {
      if (this.tick >= encounter.timeLimitTicks) {
        outcome = encounter.mode === "survival" ? "win" : "timeout";
        break;
      }
      this.tick += 1;

      if (encounter.mode === "survival" && (this.pendingEarlySpawn || this.waveDueNow())) {
        this.pendingEarlySpawn = false;
        this.spawnWave();
      }

      // Fixed order: allies by slot, then enemies by spawn order. This is part of the engine contract.
      for (const u of [...this.allies, ...this.enemies]) {
        if (!u.alive) continue;
        if (u.skillCooldown > 0) u.skillCooldown -= 1;
        u.actionTimer -= 1;
        if (u.actionTimer > 0) continue;
        u.actionTimer = u.stats.attackIntervalTicks;
        this.act(u);
      }

      if (this.living("ally").length === 0) {
        outcome = "loss";
      } else if (this.living("enemy").length === 0) {
        if (this.nextWave >= encounter.waves.length) {
          outcome = "win";
        } else {
          // Field cleared early: the next wave arrives on the next tick.
          this.pendingEarlySpawn = true;
        }
      }
    }

    this.wavesCleared = this.living("enemy").length === 0 ? this.nextWave : this.nextWave - 1;
    this.log.push({ t: this.tick, type: "end", outcome });

    const header: BattleHeader = {
      engineVersion: ENGINE_VERSION,
      dataVersion: this.input.dataVersion,
      seed: this.input.seed,
      encounterId: encounter.id,
      mode: encounter.mode,
      ticksPerSecond: TICKS_PER_SECOND,
    };
    const hash = cyrb53(JSON.stringify({ header, outcome, ticks: this.tick, log: this.log }));
    return {
      header,
      outcome,
      ticks: this.tick,
      wavesCleared: this.wavesCleared,
      allies: this.allies.map((u) => ({ uid: u.uid, templateId: u.template.id, hp: u.hp, maxHp: u.maxHp, alive: u.alive })),
      fallenHeroIds: this.allies.filter((u) => !u.alive).map((u) => u.template.id),
      log: this.log,
      hash,
    };
  }
}

export function runBattle(input: BattleInput): BattleResult {
  validateBattleInput(input);
  return new Battle(input).run();
}
