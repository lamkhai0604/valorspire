import { CRIT_MULTIPLIER_PCT, DAMAGE_SPREAD_PCT, ENGINE_VERSION, HELPER_SLOT, TICKS_PER_SECOND } from "./constants.ts";
import { DEFAULT_FORMATION, enemyRank, heroRank, type FormationId } from "./formation.ts";
import { MAX_ENERGY, type KitAction, type KitCondition, type KitEffect, type KitScale, type KitSlot, type KitTarget } from "./kit.ts";
import { cyrb53 } from "./hash.ts";
import { Rng } from "./rng.ts";
import { scaleStats } from "./scaling.ts";
import type {
  BattleEvent,
  BattleHeader,
  BattleInput,
  BattleResult,
  BehaviorRule,
  BossStage,
  BulwarkDef,
  Condition,
  DamageType,
  EndReason,
  Outcome,
  PoisonDef,
  Side,
  Stats,
  StatusId,
  TargetPolicy,
  UnitSummary,
  UnitTemplate,
} from "./types.ts";
import { validateBattleInput } from "./validate.ts";

interface Shield {
  src: Unit;
  skill: string;
  value: number;
  until: number;
}

/** A timed effect. It holds while the tick is before `until`, so it ends before anyone acts on that tick. */
interface Timed {
  src: Unit;
  pct: number;
  until: number;
  /** The skill that gave it. */
  skill: string;
}

/** Healing over time, worked out when it was given. */
interface Regen {
  src: Unit;
  skill: string;
  amount: number;
  next: number;
  last: number;
  every: number;
}

interface Poison {
  src: Unit;
  skill: string;
  raw: number;
  next: number;
  last: number;
  every: number;
}

interface Boss {
  arrived: number;
  /** Power of the blow being readied, fixed when its warning starts. */
  charge: number | null;
  last: boolean;
}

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
  /** Hundredths of a tick until the next action. Speed 100 takes off 100 per tick. */
  actionTimer: number;
  skillCooldown: number;
  /** The rest is only used in battles with hero kits. */
  energy: number;
  cooldownA: number;
  cooldownB: number;
  passiveReadyAt: number;
  /** Next basic attack within this tick is stronger (after a dispel). */
  empoweredUntil: number;
  /** The quarry already struck by a second cut. */
  cutUntil: number;
  /** Cannot be frozen again before this tick. */
  thawedAt: number;
  shields: Shield[];
  regens: Regen[];
  poison: Poison | null;
  wind: { target: Unit; stacks: number } | null;
  boss: Boss | null;
  arrived: number;
  /** The first light talent was used. */
  firstLightUsed: boolean;
  statuses: Partial<Record<StatusId, Timed>>;
  lastTarget: Unit | null;
  /** Enemies only: index of the wave the unit came with. */
  wave: number;
}

const inRank = (units: Unit[], rank: number): Unit[] => units.filter((u) => u.rank === rank);

const bySlot = (a: Unit, b: Unit): number => a.slot - b.slot;

/** Ratio in per-mille so comparisons stay integer. */
const hpPerMille = (u: Unit): number => Math.floor((u.hp * 1000) / u.maxHp);
/** Exact, for the thresholds of hero kits. */
const below = (u: Unit, pct: number): boolean => u.hp * 100 < u.maxHp * pct;
/** Lowest share of health first; the earlier unit wins a tie. */
const mostHurt = (units: Unit[]): Unit | undefined => units.reduce<Unit | undefined>((best, u) => (!best || u.hp * best.maxHp < best.hp * u.maxHp ? u : best), undefined);
const percent = (value: number, pct: number): number => Math.floor((value * pct + 50) / 100);
const HARMFUL = ["stun", "taunt", "mark", "weakenAtk", "weakenMdef", "slow", "quarry", "chill", "poison"] as const satisfies readonly StatusId[];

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
      this.allies.push(this.makeUnit(`A${m.slot}`, "ally", m.slot, template, scaleStats(template.stats, m.level, m.stars, template.rarity, m.bonus)));
    }
    this.squadSize = this.allies.length;
  }

  private helperDue(): boolean {
    const h = this.input.helper;
    return h !== undefined && this.helper === null && (h.joinAtTick <= this.tick || (h.joinWithWave !== undefined && this.nextWave > h.joinWithWave));
  }

  private joinHelper(): void {
    const spec = this.input.helper!;
    const template = this.input.heroes[spec.member.templateId]!;
    const unit = this.makeUnit("H", "ally", HELPER_SLOT, template, scaleStats(template.stats, spec.member.level, spec.member.stars, template.rarity, spec.member.bonus));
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
      actionTimer: stats.attackIntervalTicks * 100,
      skillCooldown: template.skill?.firstUseTicks ?? template.skill?.cooldownTicks ?? 0,
      energy: 0,
      cooldownA: 0,
      cooldownB: 0,
      passiveReadyAt: 0,
      empoweredUntil: 0,
      cutUntil: 0,
      thawedAt: 0,
      shields: [],
      regens: [],
      poison: null,
      wind: null,
      boss: template.boss ? { arrived: this.tick, charge: null, last: false } : null,
      arrived: this.tick,
      firstLightUsed: false,
      statuses: {},
      lastTarget: null,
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
    for (const u of this.enemies) if (u.wave === index && u.boss && u.template.boss!.guard.ticks > 0) this.stage(u, "guard", this.tick + u.template.boss!.guard.ticks);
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
    // A taunt redirects every single-target attack, whatever rank the taunter stands in.
    const taunt = policy === "lowestHpAlly" ? undefined : this.status(u, "taunt");
    if (taunt?.src.alive) return taunt.src;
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

  /** Everyone alive in the rank a policy points at: the farthest one for backRowFirst, else the nearest. */
  private rankOf(u: Unit, policy: TargetPolicy): Unit[] {
    const foes = this.living(this.opponentsOf(u)).sort(bySlot);
    const ranks = foes.map((f) => f.rank);
    return inRank(foes, policy === "backRowFirst" ? Math.max(...ranks) : Math.min(...ranks));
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
    if (u.template.kit) return this.kitTurn(u);
    for (const rule of u.template.rules) {
      if (this.tryRule(u, rule)) return;
    }
    this.basicAttack(u, "nearest");
  }

  /** The effect if it still holds. */
  private status(u: Unit, id: StatusId): Timed | undefined {
    const found = u.statuses[id];
    return found && this.tick < found.until ? found : undefined;
  }

  private statOf(u: Unit, stat: "atk" | "def" | "matk" | "mdef"): number {
    let value = u.stats[stat];
    const talent = u.template.kit?.talent;
    if (stat === "def" && talent?.type === "defence") value = percent(value, 100 + talent.pct);
    if (stat === "atk" && talent?.type === "frontAttack" && u.rank === 0) value = percent(value, 100 + talent.pct);
    const empower = stat === "atk" || stat === "matk" ? this.status(u, "empower") : undefined;
    if (empower) value = percent(value, 100 + empower.pct);
    const weaken = stat === "atk" ? this.status(u, "weakenAtk") : stat === "mdef" ? this.status(u, "weakenMdef") : undefined;
    return weaken ? percent(value, 100 - weaken.pct) : value;
  }

  private speedOf(u: Unit): number {
    return Math.min(150, Math.max(50, 100 + (this.status(u, "haste")?.pct ?? 0) - (this.status(u, "slow")?.pct ?? 0)));
  }

  private computeDamage(attacker: Unit, target: Unit, type: DamageType, powerPct: number): { value: number; crit: boolean } {
    const attack = this.statOf(attacker, type === "physical" ? "atk" : "matk");
    return this.rollDamage(attacker, target, type, Math.floor((attack * powerPct) / 100), 0);
  }

  private rollDamage(attacker: Unit, target: Unit, type: DamageType, raw: number, extraCrit: number): { value: number; crit: boolean } {
    const { passive, talent } = attacker.template.kit ?? {};
    let defence = this.statOf(target, type === "physical" ? "def" : "mdef");
    if (type === "magic" && talent?.type === "pierceMagic") defence = percent(defence, 100 - talent.pct);
    let value = Math.floor((raw * 100) / (100 + defence));
    // Every hit takes two rolls, spread then crit, so the random sequence does not depend on stats.
    const roll = 100 - DAMAGE_SPREAD_PCT + this.rng.int(2 * DAMAGE_SPREAD_PCT + 1);
    value = Math.floor((value * roll + 50) / 100); // Rounded to nearest, so the average does not drift down.
    const crit = this.rng.chance(Math.min(1000, attacker.stats.critPerMille + extraCrit));
    if (crit) value = Math.floor((value * CRIT_MULTIPLIER_PCT) / 100);
    const mark = this.status(target, "mark");
    if (mark) value = percent(value, 100 + mark.pct);
    if (passive?.type === "finisher" && below(target, passive.belowPct)) value = percent(value, 100 + passive.pct);
    if (talent?.type === "chilled" && this.status(target, "chill")) value = percent(value, 100 + talent.pct);
    const wary = target.template.kit?.talent;
    if (wary?.type === "wary" && this.status(attacker, "quarry")?.src === target) value = percent(value, 100 - wary.pct);
    const fortify = this.status(target, "fortify");
    if (fortify) value = percent(value, 100 - fortify.pct);
    if (type === "physical" && this.guarding(target)) value = percent(value, 100 - target.template.boss!.guard.pct);
    return { value: Math.max(1, value), crit };
  }

  /** Shields first, the one that ends soonest before the others. Returns what got through. */
  private absorb(target: Unit, value: number): { through: number; absorbed: number } {
    target.shields = target.shields.filter((s) => s.value > 0 && this.tick < s.until).sort((a, b) => a.until - b.until || a.src.slot - b.src.slot);
    let through = value;
    for (const shield of target.shields) {
      const taken = Math.min(shield.value, through);
      shield.value -= taken;
      through -= taken;
    }
    return { through, absorbed: value - through };
  }

  /**
   * Lowers HP through shields and a guardian. The caller's event is logged first,
   * then the guardian's share, then any deaths, so deaths follow the hit.
   */
  private hit(u: Unit, target: Unit, value: number, crit: boolean, skill: string | null): void {
    const shielded = target.shields.some((s) => s.value > 0 && this.tick < s.until);
    const { through, absorbed } = this.absorb(target, value);
    const guard = this.status(target, "guard");
    const guardian = guard && guard.src !== target && guard.src.alive ? guard.src : null;
    const share = guardian ? percent(through, guard!.pct) : 0;
    const own = through - share;
    target.hp = Math.max(0, target.hp - own);
    const extra = absorbed > 0 ? { absorbed } : {};
    const common = { src: u.uid, dst: target.uid, value: own, crit, hp: target.hp, ...extra };
    if (skill === null) this.log.push({ t: this.tick, type: "attack", ...common });
    else this.log.push({ t: this.tick, type: "skill", src: u.uid, skill, dst: target.uid, value: own, crit, hp: target.hp, ...extra });
    if (guardian && share > 0) {
      const moved = this.absorb(guardian, share);
      guardian.hp = Math.max(0, guardian.hp - moved.through);
      this.log.push({ t: this.tick, type: "transfer", from: target.uid, dst: guardian.uid, value: moved.through, hp: guardian.hp, ...(moved.absorbed > 0 ? { absorbed: moved.absorbed } : {}) });
    }
    u.lastTarget = target;
    this.settleDeath(target);
    if (guardian) this.settleDeath(guardian);
    this.lastDuty(target);
    this.lastStand(target);
    if (guardian) this.lastStand(guardian);
    if (target.side === "ally") this.lastLine();
    if (shielded) this.counter(target, u);
  }

  private settleDeath(target: Unit): void {
    if (target.hp === 0 && target.alive) {
      target.alive = false;
      this.log.push({ t: this.tick, type: "death", unit: target.uid });
      target.poison = null;
      for (const u of [...this.allies, ...this.enemies]) if (u.wind && (u.wind.target === target || u === target)) this.unwind(u);
    }
  }

  private basicAttack(u: Unit, policy: TargetPolicy): boolean {
    const target = this.pickTarget(u, policy);
    if (!target || target.side === u.side) return false;
    const { value, crit } = this.computeDamage(u, target, u.template.damageType, u.boss?.last ? u.template.boss!.last.atkPct : 100);
    this.hit(u, target, value, crit, null);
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
          : skill.effect === "rankDamage"
            ? this.rankOf(u, policy)
            : [this.pickTarget(u, policy)].filter((t): t is Unit => t !== undefined && t.side !== u.side);
      if (targets.length === 0) return false;
      for (const target of targets) {
        const { value, crit } = this.computeDamage(u, target, skill.damageType, skill.powerPct);
        this.hit(u, target, value, crit, skill.id);
        if (skill.poison && target.alive) this.envenom(u, target, skill.id, skill.poison);
      }
    }
    u.skillCooldown = skill.cooldownTicks;
    return true;
  }

  // Hero kits

  /** Ultimate, then skill A, then B, then the basic attack: the first one that can be used. */
  private kitTurn(u: Unit): void {
    const kit = u.template.kit!;
    const ultimateReady = u.energy >= MAX_ENERGY;
    if (ultimateReady && !this.healFirst(u) && this.use(u, "ultimate", kit.ultimate)) return;
    if (u.cooldownA === 0 && this.use(u, "a", kit.a)) {
      u.cooldownA = kit.a.cooldownTicks;
      return;
    }
    if (u.cooldownB === 0 && this.use(u, "b", kit.b)) {
      u.cooldownB = kit.b.cooldownTicks;
      return;
    }
    this.use(u, "attack", kit.attack);
  }

  /**
   * A rescue ultimate waits when its only reason is one ally in danger and
   * skill A alone is sure to bring that ally back to safety.
   */
  private healFirst(u: Unit): boolean {
    const kit = u.template.kit!;
    const when = kit.ultimate.when;
    if (when?.type !== "rescue" || u.cooldownA > 0) return false;
    const allies = this.living(u.side);
    if (allies.filter((a) => below(a, when.twoPct)).length >= 2 || this.harmed(allies) >= 2) return false;
    const heal = kit.a.effects.find((e) => e.type === "heal");
    const target = mostHurt(allies);
    if (!heal || !target) return false;
    return !below({ ...target, hp: Math.min(target.maxHp, target.hp + this.healAmount(u, heal.matkPct)) }, when.twoPct);
  }

  private harmed(units: Unit[]): number {
    return units.filter((a) => HARMFUL.some((id) => this.status(a, id))).length;
  }

  private kitConditionHolds(u: Unit, c: KitCondition): boolean {
    const foes = this.living(this.opponentsOf(u));
    switch (c.type) {
      case "enemiesAtLeast":
        return foes.length >= c.count;
      case "tauntUseful":
        return foes.length >= 2 || foes.some((f) => f.template.skill?.target === "backRowFirst" || f.template.rules.some((r) => r.target === "backRowFirst"));
      case "rescue": {
        const allies = this.living(u.side);
        return allies.filter((a) => below(a, c.twoPct)).length >= 2 || allies.some((a) => below(a, c.onePct)) || this.harmed(allies) >= 2;
      }
      case "allyBelow":
        return this.living(u.side).some((a) => below(a, c.pct));
    }
  }

  private kitTargets(u: Unit, { pick, preferMarkedBelowPct, preferQuarry, belowPct }: KitTarget): Unit[] {
    const allies = this.living(u.side).sort(bySlot);
    const foes = this.living(this.opponentsOf(u)).sort(bySlot);
    if (pick === "allAllies") return allies;
    if (pick === "allEnemies") return foes;
    if (pick === "self") return [u];
    if (pick === "nearestRank") return foes.length === 0 ? [] : this.rankOf(u, "nearest");
    if (pick === "lowestHpAlly") {
      const ally = mostHurt(allies);
      return ally && (belowPct === undefined || below(ally, belowPct)) ? [ally] : [];
    }
    if (pick === "strongestOtherAlly") {
      const power = (a: Unit) => Math.max(this.statOf(a, "atk"), this.statOf(a, "matk"));
      const best = allies.filter((a) => a !== u).reduce<Unit | undefined>((top, a) => (!top || power(a) > power(top) ? a : top), undefined);
      return best ? [best] : [];
    }
    if (preferMarkedBelowPct !== undefined) {
      const marked = foes.find((f) => this.status(f, "mark") && (preferMarkedBelowPct >= 100 || below(f, preferMarkedBelowPct)));
      if (marked) return [marked];
    }
    if (preferQuarry) {
      const quarry = foes.find((f) => this.status(f, "quarry")?.src === u);
      if (quarry) return [quarry];
    }
    const most = (value: (f: Unit) => number) => foes.reduce<Unit | undefined>((best, f) => (!best || value(f) > value(best) ? f : best), undefined);
    let target: Unit | undefined;
    switch (pick) {
      case "nearest":
        target = this.reachable(u, "nearest")[0];
        break;
      case "threat": {
        const pool = this.reachable(u, "nearest");
        target = pool.find((f) => f.lastTarget?.alive && below(f.lastTarget, 35)) ?? pool[0];
        break;
      }
      case "lowestHp":
        target = most((f) => -f.hp);
        break;
      case "mostHurt":
        target = mostHurt(foes);
        break;
      case "rearMostHurt":
        target = foes.length === 0 ? undefined : mostHurt(this.rankOf(u, "backRowFirst"));
        break;
      case "mostChilled":
        target = foes.find((f) => this.status(f, "chill")) ?? foes[0];
        break;
      case "highestAtk":
        target = most((f) => this.statOf(f, "atk"));
        break;
      case "highestMatk":
        target = most((f) => this.statOf(f, "matk"));
        break;
      case "highestMaxHp":
        target = most((f) => f.maxHp);
        break;
    }
    return target ? [target] : [];
  }

  private use(u: Unit, slot: KitSlot, action: KitAction): boolean {
    if (action.when && !this.kitConditionHolds(u, action.when)) return false;
    const targets = this.kitTargets(u, action.target);
    if (targets.length === 0) return false;
    u.energy = slot === "ultimate" ? u.energy - MAX_ENERGY : Math.min(MAX_ENERGY, u.energy + action.energy);
    this.log.push({ t: this.tick, type: "cast", src: u.uid, skill: action.id, slot, energy: u.energy });
    // Counted once, so the first kill of an area hit does not change the others.
    const alone = this.living(this.opponentsOf(u)).length === 1;
    const { passive, talent } = u.template.kit!;
    const encore = slot === "a" && talent.type === "encore" && this.living(u.side).length >= talent.minAllies ? talent.ticks : 0;
    const steady = slot === "a" && passive.type === "steadyHands" && this.tick >= u.passiveReadyAt && below(targets[0]!, passive.belowPct);
    for (const target of targets) {
      for (const effect of action.effects) if (target.alive) this.apply(u, target, slot, action, effect, alone, encore);
    }
    if (steady && passive.type === "steadyHands" && targets[0]!.alive) {
      u.passiveReadyAt = this.tick + passive.cooldownTicks;
      this.restore(u, targets[0]!, passive.id, passive.matkPct);
    }
    for (const effect of action.effects) {
      if (effect.type === "fortify") this.inflict(u, u, action.id, "fortify", effect.pct, effect.ticks);
      if (effect.type === "tempo") {
        for (const ally of this.living(u.side)) this.inflict(u, ally, action.id, "haste", effect.pct, effect.ticks);
        for (const foe of this.living(this.opponentsOf(u))) this.inflict(u, foe, action.id, "slow", effect.pct, effect.ticks);
      }
    }
    if (slot === "a") this.secondHeal(u, targets[0]!);
    if (slot === "ultimate") this.resonance(u);
    return true;
  }

  private apply(u: Unit, target: Unit, slot: KitSlot, action: KitAction, effect: KitEffect, alone: boolean, encore = 0): void {
    switch (effect.type) {
      case "damage": {
        const { talent, passive } = u.template.kit!;
        const quarry = this.status(target, "quarry");
        const hunted = effect.quarry && quarry?.src === u;
        let raw = this.scaled(u, hunted ? effect.quarry! : effect.wounded && below(target, effect.wounded.belowPct) ? effect.wounded.scale : alone && effect.solo ? effect.solo : effect.scale);
        if (slot === "attack" && passive.type === "afterDispel" && this.tick < u.empoweredUntil) {
          raw = percent(raw, 100 + passive.pct);
          u.empoweredUntil = 0;
        }
        if (passive.type === "winding") {
          if (slot === "ultimate" && u.wind?.target === target) {
            raw += this.scaled(u, { atk: passive.atkPct * u.wind.stacks });
            this.unwind(u);
          } else if (u.wind && u.wind.target !== target) this.unwind(u);
        }
        const { value, crit } = this.rollDamage(u, target, effect.damageType, raw, slot === "attack" && talent.type === "attackCrit" ? talent.perMille : 0);
        this.hit(u, target, value, crit, slot === "attack" ? null : action.id);
        if (passive.type === "winding" && (slot === "attack" || slot === "a") && target.alive && u.alive && (u.wind?.stacks ?? 0) < passive.max) {
          u.wind = { target, stacks: (u.wind?.stacks ?? 0) + 1 };
          this.log.push({ t: this.tick, type: "wind", unit: u.uid, target: target.uid, stacks: u.wind.stacks });
        }
        if (slot === "attack") this.echo(u, target);
        if (hunted && passive.type === "secondCut" && slot === "b" && target.alive && u.cutUntil !== quarry!.until) {
          u.cutUntil = quarry!.until;
          const again = this.rollDamage(u, target, effect.damageType, this.scaled(u, { atk: passive.atkPct }), 0);
          this.hit(u, target, again.value, again.crit, passive.id);
        }
        return;
      }
      case "heal": {
        const talent = u.template.kit!.talent;
        const first = slot === "a" && talent.type === "firstLight" && !u.firstLightUsed;
        if (first) u.firstLightUsed = true;
        return this.restore(u, target, action.id, effect.matkPct + (first ? talent.matkPct : 0));
      }
      case "empower":
        return this.inflict(u, target, action.id, "empower", effect.pct, effect.ticks + encore);
      case "haste":
        return this.inflict(u, target, action.id, "haste", effect.pct, effect.ticks);
      case "echo":
        // The pct of the status holds the raw hit, worked out now from the caster's magic.
        return this.inflict(u, target, action.id, "echo", this.scaled(u, { matk: effect.matkPct }), effect.ticks);
      case "regen":
        return this.regen(u, target, action.id, this.healAmount(u, effect.matkPct), effect.everyTicks, effect.ticks);
      case "shield":
        return this.shield(u, target, action.id, percent(u.maxHp, effect.maxHpPct ?? 0) + percent(this.statOf(u, "matk"), effect.matkPct ?? 0), effect.ticks);
      case "cleanse":
        return this.cleanse(u, target);
      case "dispel":
        return this.dispel(u, target);
      case "fortify":
      case "tempo":
        return; // Applied once per use, not per target.
      case "quarry":
        return this.inflict(u, target, action.id, "quarry", 0, effect.ticks);
      case "chill":
        return this.chill(u, target, action.id, effect.ticks);
      case "stun":
      case "taunt":
        return this.inflict(u, target, action.id, effect.type, 0, effect.ticks);
      case "mark":
      case "guard":
        return this.inflict(u, target, action.id, effect.type, effect.pct, effect.ticks);
      case "weaken":
        return this.inflict(u, target, action.id, effect.stat === "atk" ? "weakenAtk" : "weakenMdef", effect.pct, effect.ticks);
    }
  }

  private scaled(u: Unit, scale: KitScale): number {
    const sum = this.statOf(u, "atk") * (scale.atk ?? 0) + this.statOf(u, "def") * (scale.def ?? 0) + this.statOf(u, "matk") * (scale.matk ?? 0);
    return Math.floor((sum + 50) / 100);
  }

  private healAmount(u: Unit, matkPct: number): number {
    const talent = u.template.kit?.talent;
    return percent(percent(this.statOf(u, "matk"), matkPct), 100 + (talent?.type === "healing" ? talent.pct : 0));
  }

  private restore(u: Unit, target: Unit, skill: string, matkPct: number): void {
    const amount = this.healAmount(u, matkPct);
    const value = Math.min(amount, target.maxHp - target.hp);
    target.hp += value;
    this.log.push({ t: this.tick, type: "heal", src: u.uid, skill, dst: target.uid, value, overheal: amount - value, hp: target.hp });
  }

  /** The same skill keeps the larger shield and starts its time again. Different skills add up. */
  private shield(u: Unit, target: Unit, skill: string, given: number, ticks: number): void {
    const talent = target.template.kit?.talent;
    const value = talent?.type === "sturdyShield" ? percent(given, 100 + talent.pct) : given;
    const until = this.tick + ticks;
    const old = target.shields.find((s) => s.src === u && s.skill === skill && this.tick < s.until);
    const total = Math.max(value, old?.value ?? 0);
    target.shields = [...target.shields.filter((s) => s !== old), { src: u, skill, value: total, until }];
    this.log.push({ t: this.tick, type: "shield", src: u.uid, skill, dst: target.uid, value, total, until });
  }

  private unwind(u: Unit): void {
    u.wind = null;
    this.log.push({ t: this.tick, type: "wind", unit: u.uid, target: null, stacks: 0 });
  }

  // Poison

  /** One poison per unit. The same source starts it again; another source only when it is at least as strong. */
  private envenom(u: Unit, target: Unit, skill: string, { powerPct, everyTicks, ticks }: PoisonDef): void {
    const raw = Math.floor((this.statOf(u, "matk") * powerPct) / 100);
    if (target.poison && target.poison.src !== u && target.poison.raw > raw) return;
    target.poison = { src: u, skill, raw, next: this.tick + everyTicks, last: this.tick + ticks, every: everyTicks };
    this.inflict(u, target, skill, "poison", 0, ticks);
  }

  /** With the heals over time, before anyone acts, so a cleanse on the same tick comes after the beat. It never crits, and sets off no passive. */
  private tickPoisons(): void {
    for (const u of [...this.allies, ...this.enemies]) {
      const p = u.poison;
      if (!u.alive || !p || p.next > this.tick) continue;
      const fortify = this.status(u, "fortify");
      const value = Math.floor((p.raw * 100) / (100 + this.statOf(u, "mdef")));
      const { through, absorbed } = this.absorb(u, Math.max(1, fortify ? percent(value, 100 - fortify.pct) : value));
      u.hp = Math.max(0, u.hp - through);
      this.log.push({ t: this.tick, type: "poison", src: p.src.uid, skill: p.skill, dst: u.uid, value: through, hp: u.hp, ...(absorbed > 0 ? { absorbed } : {}) });
      p.next += p.every;
      if (p.next > p.last) u.poison = null;
      this.settleDeath(u);
      this.lastDuty(u);
    }
  }

  // Monster shields

  private bulwark(u: Unit, { id, maxHpPct, ticks, warnTicks, cooldownTicks, firstUseTicks }: BulwarkDef): void {
    const since = this.tick - u.arrived - firstUseTicks;
    const beat = ((since % cooldownTicks) + cooldownTicks) % cooldownTicks;
    if (since >= 0 && beat === 0) this.shield(u, u, id, percent(u.maxHp, maxHpPct), ticks);
    else if (since >= -warnTicks && beat === cooldownTicks - warnTicks) this.log.push({ t: this.tick, type: "ready", unit: u.uid, skill: id, until: this.tick + warnTicks });
  }

  // Bosses

  private stage(u: Unit, stage: BossStage, until: number | null): void {
    this.log.push({ t: this.tick, type: "boss", unit: u.uid, stage, until });
  }

  private guarding(u: Unit): boolean {
    return u.boss !== null && !u.boss.last && (this.tick - u.boss.arrived) % u.template.boss!.cycleTicks < u.template.boss!.guard.ticks;
  }

  /** Moves the cycle on. True when the boss is readying or striking its blow, so it does nothing else this tick. */
  private bossTurn(u: Unit): boolean {
    const boss = u.boss!;
    const { cycleTicks, guard, blow, last } = u.template.boss!;
    const at = (this.tick - boss.arrived) % cycleTicks;
    if (!boss.last && guard.ticks > 0) {
      if (at === 0) this.stage(u, "guard", this.tick + guard.ticks);
      else if (at === guard.ticks) this.stage(u, "open", null);
    }
    if (at === blow.chargeAt) {
      boss.charge = boss.last ? last.blowPct : blow.powerPct;
      this.stage(u, "charge", this.tick + blow.impactAt - blow.chargeAt);
    }
    if (boss.charge === null) return false;
    if (at === blow.impactAt) {
      const power = boss.charge;
      boss.charge = null;
      for (const target of this.living(this.opponentsOf(u)).sort(bySlot)) {
        // A counter may fell the boss halfway through.
        if (!u.alive || !target.alive) continue;
        // It never crits. The roll is still taken, like for every hit.
        const { value } = this.rollDamage(u, target, "physical", Math.floor((this.statOf(u, "atk") * power) / 100), -1000);
        this.hit(u, target, value, false, blow.id);
      }
    }
    return true;
  }

  /** The last stage, once, after damage it survived. A blow already being readied keeps its time and power. */
  private lastDuty(u: Unit): void {
    const last = u.template.boss?.last;
    if (!last || !u.alive || u.boss!.last || !below(u, last.belowPct)) return;
    u.boss!.last = true;
    u.stats = { ...u.stats, attackIntervalTicks: last.attackIntervalTicks };
    this.stage(u, "last", null);
  }

  private inflict(u: Unit, target: Unit, skill: string, status: StatusId, pct: number, ticks: number): void {
    if (status === "stun" && target.boss && target.boss.charge !== null) {
      this.log.push({ t: this.tick, type: "resist", src: u.uid, skill, dst: target.uid, status });
      return;
    }
    const until = this.tick + ticks;
    target.statuses[status] = { src: u, pct, until, skill };
    this.log.push({ t: this.tick, type: "status", src: u.uid, skill, dst: target.uid, status, until });
  }

  /** One chill waits. A second one freezes the target, unless it was frozen a moment ago; then the first only lasts longer. */
  private chill(u: Unit, target: Unit, skill: string, ticks: number): void {
    const passive = u.template.kit!.passive;
    if (passive.type !== "frostBud" || !this.status(target, "chill") || this.tick < target.thawedAt) return this.inflict(u, target, skill, "chill", 0, ticks);
    delete target.statuses.chill;
    this.log.push({ t: this.tick, type: "remove", src: u.uid, dst: target.uid, status: "chill" });
    target.thawedAt = this.tick + passive.cooldownTicks;
    this.inflict(u, target, passive.id, "stun", 0, passive.stunTicks);
  }

  /** Removes the harmful effect with the most time left. */
  private cleanse(u: Unit, target: Unit): void {
    const found = HARMFUL.filter((id) => this.status(target, id)).sort((a, b) => target.statuses[b]!.until - target.statuses[a]!.until)[0];
    if (!found) return;
    delete target.statuses[found];
    if (found === "poison") target.poison = null;
    this.log.push({ t: this.tick, type: "remove", src: u.uid, dst: target.uid, status: found });
  }

  /** Removes the shield with the most time left. Shields are the only removable helpful effect so far. */
  private dispel(u: Unit, target: Unit): void {
    const found = target.shields.filter((s) => s.value > 0 && this.tick < s.until).sort((a, b) => b.until - a.until)[0];
    if (!found) return;
    target.shields = target.shields.filter((s) => s !== found);
    this.log.push({ t: this.tick, type: "remove", src: u.uid, dst: target.uid, status: "shield" });
    const { passive } = u.template.kit!;
    if (passive.type === "afterDispel") u.empoweredUntil = this.tick + passive.ticks;
  }

  private secondHeal(u: Unit, first: Unit): void {
    const { passive } = u.template.kit!;
    if (passive.type !== "secondHeal" || this.tick < u.passiveReadyAt) return;
    const other = mostHurt(this.living(u.side).filter((a) => a !== first && a.hp < a.maxHp).sort(bySlot));
    if (!other) return;
    u.passiveReadyAt = this.tick + passive.cooldownTicks;
    this.restore(u, other, passive.id, passive.matkPct);
  }

  /** The first damaging basic attack under an echo adds one magic hit from the echo's caster, to the struck enemy or, if it fell, the nearest one. */
  private echo(u: Unit, target: Unit): void {
    const echo = this.status(u, "echo");
    if (!echo) return;
    // Logged as removed, so a replay never shows a spent charge as still waiting.
    delete u.statuses.echo;
    this.log.push({ t: this.tick, type: "remove", src: echo.src.uid, dst: u.uid, status: "echo" });
    const victim = target.alive ? target : this.kitTargets(u, { pick: "nearest" })[0];
    if (!victim) return;
    const { value, crit } = this.rollDamage(echo.src, victim, "magic", echo.pct, 0);
    this.hit(echo.src, victim, value, crit, echo.skill);
  }

  /** The same skill from the same caster starts again; others run side by side. */
  private regen(u: Unit, target: Unit, skill: string, amount: number, every: number, ticks: number): void {
    target.regens = [...target.regens.filter((r) => r.src !== u || r.skill !== skill), { src: u, skill, amount, next: this.tick + every, last: this.tick + ticks, every }];
  }

  /** At the start of a tick, before anyone acts, in the fixed unit order. */
  private tickRegens(): void {
    for (const u of this.allies) {
      if (!u.alive || u.regens.length === 0) continue;
      for (const r of u.regens) {
        if (r.next > this.tick) continue;
        const value = Math.min(r.amount, u.maxHp - u.hp);
        u.hp += value;
        this.log.push({ t: this.tick, type: "heal", src: r.src.uid, skill: r.skill, dst: u.uid, value, overheal: r.amount - value, hp: u.hp });
        r.next += r.every;
      }
      u.regens = u.regens.filter((r) => r.next <= r.last);
    }
  }

  /** After the ultimate of another unit on the same side. Runs once per hero with the passive, in slot order. */
  private resonance(caster: Unit): void {
    for (const u of caster.side === "ally" ? this.allies : this.enemies) {
      const passive = u.template.kit?.passive;
      if (u === caster || !u.alive || passive?.type !== "resonance" || this.tick < u.passiveReadyAt) continue;
      const target = mostHurt(this.living(u.side).sort(bySlot));
      if (!target) continue;
      u.passiveReadyAt = this.tick + passive.cooldownTicks;
      this.shield(u, target, passive.id, percent(this.statOf(u, "matk"), passive.matkPct), passive.ticks);
    }
  }

  /** Once per battle, after damage the hero survived. */
  private lastStand(u: Unit): void {
    const passive = u.template.kit?.passive;
    if (passive?.type !== "lastStand" || !u.alive || u.passiveReadyAt > 0 || !below(u, passive.belowPct)) return;
    u.passiveReadyAt = Number.MAX_SAFE_INTEGER;
    this.shield(u, u, passive.id, percent(u.maxHp, passive.maxHpPct), passive.ticks);
  }

  /** A shielded hero answers a blow struck at close range. It costs no action and never answers another counter. */
  private counter(u: Unit, attacker: Unit): void {
    const passive = u.template.kit?.passive;
    if (passive?.type !== "counter" || !u.alive || !attacker.alive || attacker.side === u.side || attacker.stats.range > 1 || this.tick < u.passiveReadyAt || this.status(u, "stun")) return;
    u.passiveReadyAt = this.tick + passive.cooldownTicks;
    const { value, crit } = this.rollDamage(u, attacker, "physical", percent(this.statOf(u, "def"), passive.defPct), 0);
    this.hit(u, attacker, value, crit, passive.id);
  }

  /** Runs after every hit on the squad. It costs no action, and a stun does not stop it. */
  private lastLine(): void {
    for (const u of this.allies) {
      const passive = u.template.kit?.passive;
      if (!u.alive || passive?.type !== "lastLine" || this.tick < u.passiveReadyAt) continue;
      const target = mostHurt(this.living("ally").filter((a) => a !== u && below(a, passive.belowPct)).sort(bySlot));
      if (!target) continue;
      u.passiveReadyAt = this.tick + passive.cooldownTicks;
      this.shield(u, target, passive.id, percent(u.maxHp, passive.maxHpPct), passive.ticks);
    }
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
      this.tickRegens();
      this.tickPoisons();

      // Fixed order: squad by slot, helper, then enemies by spawn order. This is part of the engine contract.
      for (const u of [...this.allies, ...this.enemies]) {
        if (!u.alive) continue;
        if (u.skillCooldown > 0) u.skillCooldown -= 1;
        if (u.cooldownA > 0) u.cooldownA -= 1;
        if (u.cooldownB > 0) u.cooldownB -= 1;
        if (u.template.bulwark) this.bulwark(u, u.template.bulwark);
        if (u.boss && this.bossTurn(u)) continue;
        u.actionTimer -= this.speedOf(u);
        if (u.actionTimer > 0) continue;
        // What is left over counts towards the next action, so a small bonus is never lost to rounding.
        u.actionTimer += u.stats.attackIntervalTicks * 100;
        // A stunned unit loses the action; it does not get it back later.
        if (this.status(u, "stun")) continue;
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
