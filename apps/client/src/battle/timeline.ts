import type { BattleResult, KitSlot, StatusId } from "@valorspire/sim";
import type { HeroId } from "../world/heroes.ts";
import { STRIKE_LANES } from "./places.ts";
import type { UnitInfo } from "./setup.ts";

/** What a unit does: one of a hero's four actions, or a monster's strike. */
export type Move = KitSlot | "strike";

/** All times are seconds of battle time (log ticks / ticks per second). One cue is one action, however many it reaches. */
export interface Cue {
  unit: string;
  hero: HeroId | null;
  move: Move;
  /** Skill id from the battle data; null for a monster's ordinary blow. */
  skill: string | null;
  /** The first target; `targets` has all of them, in log order. */
  target: string;
  targets: string[];
  start: number;
  /** When an arrow or spell leaves. Equal to `impact` for a blow at close range. */
  release: number;
  /** The exact moment of the log event. */
  impact: number;
  end: number;
  /** Which place around the target a monster takes, so that several who strike at once do not stand in each other. */
  lane: number;
}

export interface Hit {
  target: string;
  at: number;
  /** guard is damage a guardian took for someone else; block is what a shield took. */
  kind: "damage" | "heal" | "shield" | "block" | "guard" | "poison";
  value: number;
  crit: boolean;
}

export interface StatusSpan {
  status: StatusId;
  src: string;
  skill: string;
  from: number;
  until: number;
}

export interface ShieldState {
  value: number;
  /** Skill that gave the largest part. */
  skill: string;
  until: number;
}

interface Timing {
  windUp: number;
  flight: number;
  recover: number;
}

/** How long each move takes before the release, in flight, and after the impact. Always shorter than the unit's action interval. */
const STRIKE: Timing = { windUp: 0.27, flight: 0, recover: 0.25 };
/** A blow on someone across the field, such as the back rank from the far side, takes longer to reach and to come back from. */
const FAR_STRIKE: Timing = { windUp: 0.4, flight: 0, recover: 0.5 };
const FAR = 650;
/** Monsters that fight from a distance: an ordinary shot, and a skill that rains on a whole rank. */
const SHOT: Timing = { windUp: 0.45, flight: 0.24, recover: 0.3 };
const VOLLEY: Timing = { windUp: 0.5, flight: 0.36, recover: 0.3 };
/** The sac swells long enough to be seen before the venom flies. */
const SPIT: Timing = { windUp: 0.85, flight: 0.3, recover: 0.4 };
const TIMING: Record<HeroId, Record<KitSlot, Timing>> = {
  rhea: {
    attack: { windUp: 0.46, flight: 0, recover: 0.52 },
    a: { windUp: 0.54, flight: 0, recover: 0.62 },
    b: { windUp: 0.54, flight: 0, recover: 0.66 },
    ultimate: { windUp: 1, flight: 0, recover: 0.75 },
  },
  garrick: {
    attack: { windUp: 0.56, flight: 0, recover: 0.6 },
    a: { windUp: 0.5, flight: 0, recover: 0.58 },
    b: { windUp: 0.62, flight: 0, recover: 0.7 },
    ultimate: { windUp: 1.05, flight: 0, recover: 0.85 },
  },
  aurel: {
    attack: { windUp: 0.42, flight: 0.22, recover: 0.36 },
    a: { windUp: 0.5, flight: 0, recover: 0.55 },
    b: { windUp: 0.5, flight: 0, recover: 0.66 },
    ultimate: { windUp: 0.8, flight: 0, recover: 0.85 },
  },
  sylas: {
    attack: { windUp: 0.38, flight: 0, recover: 0.46 },
    a: { windUp: 0.46, flight: 0, recover: 0.52 },
    b: { windUp: 0.46, flight: 0, recover: 0.54 },
    ultimate: { windUp: 0.66, flight: 0, recover: 0.62 },
  },
  lyra: {
    attack: { windUp: 0.4, flight: 0.24, recover: 0.42 },
    a: { windUp: 0.62, flight: 0, recover: 0.62 },
    b: { windUp: 0.54, flight: 0, recover: 0.56 },
    ultimate: { windUp: 0.95, flight: 0, recover: 0.9 },
  },
  seraphine: {
    attack: { windUp: 0.4, flight: 0.2, recover: 0.34 },
    a: { windUp: 0.48, flight: 0.2, recover: 0.4 },
    b: { windUp: 0.5, flight: 0.2, recover: 0.5 },
    ultimate: { windUp: 0.95, flight: 0.08, recover: 0.75 },
  },
  kaelen: {
    attack: { windUp: 0.5, flight: 0, recover: 0.55 },
    a: { windUp: 0.5, flight: 0, recover: 0.5 },
    b: { windUp: 0.5, flight: 0, recover: 0.62 },
    ultimate: { windUp: 0.68, flight: 0, recover: 0.72 },
  },
  elyra: {
    attack: { windUp: 0.42, flight: 0.18, recover: 0.4 },
    a: { windUp: 0.58, flight: 0.13, recover: 0.45 },
    b: { windUp: 0.54, flight: 0.2, recover: 0.45 },
    ultimate: { windUp: 0.72, flight: 0.35, recover: 0.5 },
  },
  mira: {
    attack: { windUp: 0.42, flight: 0.35, recover: 0.4 },
    a: { windUp: 0.56, flight: 0, recover: 0.56 },
    b: { windUp: 0.5, flight: 0, recover: 0.6 },
    ultimate: { windUp: 0.78, flight: 0.4, recover: 0.7 },
  },
  corin: {
    attack: { windUp: 0.42, flight: 0.35, recover: 0.4 },
    a: { windUp: 0.54, flight: 0.32, recover: 0.45 },
    b: { windUp: 0.62, flight: 0.45, recover: 0.42 },
    ultimate: { windUp: 0.86, flight: 0.5, recover: 0.6 },
  },
};

/** Moves that carry a hero to the target. */
const CLOSE_MOVES: Partial<Record<HeroId, readonly Move[]>> = { kaelen: ["attack", "a"], rhea: ["attack", "a", "b"], garrick: ["attack", "b"], sylas: ["attack", "a", "b", "ultimate"] };
export const isCloseMove = (cue: Cue): boolean => cue.hero !== null && (CLOSE_MOVES[cue.hero]?.includes(cue.move) ?? false);

/** Monster skills used where the monster stands, though it fights at close range. */
const IN_PLACE: ReadonlySet<string> = new Set(["M07-S", "M08-S"]);
export const isInPlace = (cue: Cue): boolean => cue.hero === null && cue.skill !== null && IN_PLACE.has(cue.skill);

/** The skill whose charge an ally's basic attack sets off. */
const ECHO = "H07-U";

/** Passives answer someone else's action, so they are no action of their own. */
const isPassive = (skill: string): boolean => skill.endsWith("-P");

/** The last entry at or before `t`. */
function latest<T extends { at: number }>(list: readonly T[] | undefined, t: number): T | undefined {
  let found: T | undefined;
  for (const x of list ?? []) {
    if (x.at > t) break;
    found = x;
  }
  return found;
}

/**
 * Turns a battle log into things to show. Wind-ups begin before the log event
 * so that the blow lands on its exact tick. Nothing here changes the outcome.
 */
export class Timeline {
  readonly cues: Cue[] = [];
  readonly hits: Hit[] = [];
  readonly deaths = new Map<string, number>();
  /** Damage passed to a guardian, and passive shields: they have no wind-up of their own. */
  readonly transfers: Array<{ at: number; from: string; to: string }> = [];
  readonly rescues: Array<{ at: number; from: string; to: string }> = [];
  /** Blows struck back by a passive. */
  readonly counters: Array<{ at: number; from: string; to: string }> = [];
  /** Second cuts: part of the same action, so they have no pose of their own. */
  readonly cuts: Array<{ at: number; to: string }> = [];
  /** Extra hits an ally's blow carries for Lyra: hers in the log, but no action of hers. */
  readonly echoes: Array<{ at: number; from: string; to: string }> = [];
  /** Each beat of a poison, and each poison that was cleansed. Damage of its own, with no action behind it. */
  readonly poisons: Array<{ at: number; to: string }> = [];
  readonly cleansed: Array<{ at: number; to: string }> = [];
  /** Survival waves after the first, and the guest hero: when each unit comes onto the field. Everyone else is there from the start. */
  readonly arrivals = new Map<string, number>();
  /** When each wave came, in order. */
  readonly waves: number[] = [];
  readonly duration: number;
  private readonly units: Map<string, UnitInfo>;
  private readonly hp = new Map<string, Array<{ at: number; hp: number }>>();
  private readonly hurt = new Map<string, number[]>();
  private readonly energy = new Map<string, Array<{ at: number; energy: number }>>();
  private readonly statuses = new Map<string, StatusSpan[]>();
  private readonly shields = new Map<string, Array<{ at: number; shields: Array<{ skill: string; value: number; until: number }> }>>();

  /** When ultimates are played apart from the battle clock (spotlight.ts), nothing of one shows on that clock before it lands. */
  readonly spotlit: boolean;

  constructor(result: BattleResult, units: readonly UnitInfo[], spotlit = false) {
    this.spotlit = spotlit;
    this.units = new Map(units.map((u) => [u.uid, u]));
    const seconds = (tick: number) => tick / result.header.ticksPerSecond;
    const push = <T>(map: Map<string, T[]>, uid: string, value: T) => {
      const list = map.get(uid);
      if (list) list.push(value);
      else map.set(uid, [value]);
    };
    const setShields = (uid: string, at: number, change: (now: Array<{ skill: string; value: number; until: number }>) => Array<{ skill: string; value: number; until: number }>) => {
      const now = (this.shields.get(uid)?.at(-1)?.shields ?? []).filter((s) => s.value > 0 && s.until > at).map((s) => ({ ...s }));
      push(this.shields, uid, { at, shields: change(now).filter((s) => s.value > 0) });
    };
    const absorb = (uid: string, at: number, absorbed: number | undefined) => {
      if (!absorbed) return;
      this.hits.push({ target: uid, at, kind: "block", value: absorbed, crit: false });
      setShields(uid, at, (now) => {
        let left = absorbed;
        for (const s of now.sort((a, b) => a.until - b.until)) {
          const taken = Math.min(s.value, left);
          s.value -= taken;
          left -= taken;
        }
        return now;
      });
    };
    let open: Cue | null = null;
    const reach = (uid: string) => {
      if (open && !open.targets.includes(uid)) open.targets.push(uid);
    };

    for (const e of result.log) {
      const at = seconds(e.t);
      switch (e.type) {
        case "spawn":
          this.waves.push(at);
          if (at > 0) for (const uid of e.units) this.arrivals.set(uid, at);
          break;
        case "join":
          this.arrivals.set(e.unit, at);
          break;
        case "cast":
          open = this.addCue(e.src, e.slot, e.skill, at);
          push(this.energy, e.src, { at, energy: e.energy });
          break;
        case "attack":
        case "skill":
          // Monsters have no cast event, so their blow is the action.
          if (e.type === "skill" && e.skill === "H06-P") this.cuts.push({ at, to: e.dst });
          else if (e.type === "skill" && e.skill === ECHO) this.echoes.push({ at, from: e.src, to: e.dst });
          else if (e.type === "skill" && isPassive(e.skill)) this.counters.push({ at, from: e.src, to: e.dst });
          else if (!open || open.unit !== e.src || open.impact !== at) open = this.addCue(e.src, "strike", e.type === "skill" ? e.skill : null, at, e.dst);
          if (open?.unit === e.src) reach(e.dst);
          absorb(e.dst, at, e.absorbed);
          if (e.value > 0) this.hits.push({ target: e.dst, at, kind: "damage", value: e.value, crit: e.crit });
          push(this.hp, e.dst, { at, hp: e.hp });
          push(this.hurt, e.dst, at);
          break;
        case "transfer":
          absorb(e.dst, at, e.absorbed);
          if (e.value > 0) this.hits.push({ target: e.dst, at, kind: "guard", value: e.value, crit: false });
          push(this.hp, e.dst, { at, hp: e.hp });
          this.transfers.push({ at, from: e.from, to: e.dst });
          break;
        case "poison":
          absorb(e.dst, at, e.absorbed);
          if (e.value > 0) this.hits.push({ target: e.dst, at, kind: "poison", value: e.value, crit: false });
          push(this.hp, e.dst, { at, hp: e.hp });
          this.poisons.push({ at, to: e.dst });
          break;
        case "heal":
          // A monster's heal is its whole action, like its blow.
          if (this.units.get(e.src)?.look.type === "monster" && (!open || open.unit !== e.src || open.impact !== at)) open = this.addCue(e.src, "strike", e.skill, at);
          // Healing over time comes back later, on its own. It belongs to the cast that began it, not to whoever acted last.
          if (open?.unit === e.src && open.impact === at) reach(e.dst);
          else {
            const began = this.cues.filter((c) => c.unit === e.src && c.skill === e.skill).at(-1);
            if (began && !began.targets.includes(e.dst)) began.targets.push(e.dst);
          }
          if (e.value > 0) this.hits.push({ target: e.dst, at, kind: "heal", value: e.value, crit: false });
          push(this.hp, e.dst, { at, hp: e.hp });
          break;
        case "shield":
          // A passive shield answers someone else's action.
          if (open?.unit === e.src && open.skill === e.skill) reach(e.dst);
          else this.rescues.push({ at, from: e.src, to: e.dst });
          this.hits.push({ target: e.dst, at, kind: "shield", value: e.value, crit: false });
          setShields(e.dst, at, (now) => [...now.filter((s) => s.skill !== e.skill), { skill: e.skill, value: e.total, until: seconds(e.until) }]);
          break;
        case "status":
          // Speed changes touch both sides and are not what the action aims at.
          if ((e.status !== "haste" || e.skill === "H07-B") && e.status !== "slow" && e.status !== "fortify") reach(e.dst);
          this.endStatus(e.dst, e.status, at);
          push(this.statuses, e.dst, { status: e.status, src: e.src, skill: e.skill, from: at, until: seconds(e.until) });
          break;
        case "remove":
          if (e.status === "shield") setShields(e.dst, at, (now) => now.sort((a, b) => a.until - b.until).slice(0, -1));
          else this.endStatus(e.dst, e.status, at);
          if (e.status === "poison") this.cleansed.push({ at, to: e.dst });
          break;
        case "death":
          this.deaths.set(e.unit, at);
          // Taunts and guarding stop with the one who gave them.
          for (const spans of this.statuses.values()) for (const s of spans) if (s.src === e.unit && (s.status === "taunt" || s.status === "guard")) s.until = Math.min(s.until, at);
          break;
      }
    }
    this.keepApart();
    this.hits.sort((a, b) => a.at - b.at);
    for (const cue of this.cues) cue.target = cue.targets[0] ?? cue.unit;
    this.spreadOut();
    this.duration = seconds(result.ticks);
  }

  /** A hastened hero, or one with an ultimate ready, acts before the last move has settled. Only the time between the two blows is shared out, the blows never move. */
  private keepApart(): void {
    const last = new Map<string, Cue>();
    for (const cue of this.cues) {
      if (this.isApart(cue)) {
        // Its wind-up takes no battle time, so the move before it only has to be over by the blow.
        const before = last.get(cue.unit);
        if (before) before.end = Math.max(before.impact, Math.min(before.end, cue.impact));
        last.set(cue.unit, cue);
        continue;
      }
      const before = last.get(cue.unit);
      if (before && cue.start < before.end) {
        // Both moves give way in proportion: one settles sooner, the other winds up faster.
        const recover = before.end - before.impact;
        const share = recover / (recover + cue.release - cue.start);
        before.end = before.impact + Math.max(0.06, (cue.release - before.impact) * share);
        cue.start = Math.min(before.end, cue.release - 0.05);
      }
      last.set(cue.unit, cue);
    }
  }

  /** Monsters on one target at the same time each take the nearest place no one else has. */
  private spreadOut(): void {
    const strikes = this.cues.filter((c) => c.hero === null && !isInPlace(c) && this.units.get(c.unit)!.melee).sort((a, b) => a.start - b.start);
    strikes.forEach((cue, i) => {
      const taken = new Set(strikes.slice(0, i).filter((c) => c.target === cue.target && c.end > cue.start).map((c) => c.lane));
      const home = this.units.get(cue.unit)!.home.y - this.units.get(cue.target)!.home.y;
      const open = STRIKE_LANES.map((_, lane) => lane).filter((lane) => !taken.has(lane));
      // The front row fills first; within a row, the place on its own side.
      cue.lane = open.sort((a, b) => Math.floor(a / 3) - Math.floor(b / 3) || Math.abs(STRIKE_LANES[a]!.down - home) - Math.abs(STRIKE_LANES[b]!.down - home))[0] ?? 0;
    });
  }

  private isApart(cue: Cue): boolean {
    return this.spotlit && cue.move === "ultimate";
  }

  private endStatus(uid: string, status: StatusId, at: number): void {
    for (const s of this.statuses.get(uid) ?? []) if (s.status === status) s.until = Math.min(s.until, at);
  }

  private addCue(uid: string, move: Move, skill: string | null, impact: number, target?: string): Cue {
    const unit = this.units.get(uid);
    if (!unit) throw new Error(`log names an unknown unit ${uid}`);
    const hero = unit.look.type === "hero" ? unit.look.hero : null;
    const aim = target === undefined ? undefined : this.units.get(target);
    const far = aim !== undefined && Math.abs(aim.home.x - unit.home.x) > FAR;
    const { windUp, flight, recover } = hero && move !== "strike" ? TIMING[hero][move] : skill === "M08-S" ? SPIT : skill && IN_PLACE.has(skill) ? VOLLEY : unit.melee ? (far ? FAR_STRIKE : STRIKE) : skill ? VOLLEY : SHOT;
    const release = impact - flight;
    const cue: Cue = { unit: uid, hero, move, skill, target: uid, targets: [], start: release - windUp, release, impact, end: impact + recover, lane: 0 };
    this.cues.push(cue);
    return cue;
  }

  /** Seconds into the battle at which a unit comes onto the field. */
  arrivalOf(uid: string): number {
    return this.arrivals.get(uid) ?? 0;
  }

  /** What a unit is doing at `t`. A unit that dies stops, even in the middle of a wind-up. */
  cueAt(uid: string, t: number): Cue | null {
    if (t >= (this.deaths.get(uid) ?? Infinity)) return null;
    return this.cues.find((c) => c.unit === uid && t >= (this.isApart(c) ? c.impact : c.start) && t < c.end) ?? null;
  }

  hpAt(uid: string, t: number): number {
    return latest(this.hp.get(uid), t)?.hp ?? this.units.get(uid)?.maxHp ?? 0;
  }

  energyAt(uid: string, t: number): number {
    return latest(this.energy.get(uid), t)?.energy ?? 0;
  }

  shieldAt(uid: string, t: number): ShieldState | null {
    if (t >= (this.deaths.get(uid) ?? Infinity)) return null;
    const live = (latest(this.shields.get(uid), t)?.shields ?? []).filter((s) => s.until > t);
    if (live.length === 0) return null;
    const main = live.reduce((a, b) => (b.value > a.value ? b : a));
    return { value: live.reduce((sum, s) => sum + s.value, 0), skill: main.skill, until: main.until };
  }

  statusAt(uid: string, status: StatusId, t: number): StatusSpan | null {
    if (t >= (this.deaths.get(uid) ?? Infinity)) return null;
    return this.statuses.get(uid)?.find((s) => s.status === status && s.from <= t && t < s.until) ?? null;
  }

  /** Seconds since this unit was last hurt, or Infinity. */
  sinceHurt(uid: string, t: number): number {
    let last = -Infinity;
    for (const at of this.hurt.get(uid) ?? []) {
      if (at > t) break;
      last = at;
    }
    return t - last;
  }
}

/** The ultimate being announced at `t`, and how far its banner is (0..1). When two overlap, the first keeps the first half of its time. */
export function bannerAt(timeline: Timeline, t: number): { cue: Cue; k: number } | null {
  let found: { cue: Cue; k: number } | null = null;
  for (const cue of timeline.cues) {
    if (cue.move !== "ultimate" || t >= (timeline.deaths.get(cue.unit) ?? Infinity)) continue;
    const from = cue.start - 0.1;
    const k = (t - from) / (cue.impact + 0.12 - from);
    if (k >= 0 && k < 1 && (!found || found.k >= 0.5)) found = { cue, k };
  }
  return found;
}
