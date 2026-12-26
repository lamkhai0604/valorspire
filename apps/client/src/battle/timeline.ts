import type { BattleResult } from "@valorspire/sim";
import type { UnitInfo } from "./setup.ts";

/** All times are seconds of battle time (log ticks / ticks per second). */
export interface Cue {
  unit: string;
  target: string;
  style: "strike" | "shot" | "cast";
  start: number;
  /** When an arrow or spell leaves. Equal to `impact` for a strike. */
  release: number;
  /** The exact moment of the log event. */
  impact: number;
  end: number;
}

export interface Hit {
  target: string;
  at: number;
  value: number;
  crit: boolean;
  heal: boolean;
  hpAfter: number;
}

/** How long each style takes before the release, in flight, and after the impact. */
const TIMING: Record<Cue["style"], { windUp: number; flight: number; recover: number }> = {
  strike: { windUp: 0.27, flight: 0, recover: 0.25 },
  shot: { windUp: 0.42, flight: 0.1, recover: 0.18 },
  cast: { windUp: 0.3, flight: 0.14, recover: 0.16 },
};

/**
 * Turns a battle log into things to show. Wind-ups begin before the log event
 * so that the blow lands on its exact tick. Nothing here changes the outcome.
 */
export class Timeline {
  readonly cues: Cue[] = [];
  readonly hits: Hit[] = [];
  readonly deaths = new Map<string, number>();
  readonly duration: number;
  private readonly units: Map<string, UnitInfo>;

  constructor(result: BattleResult, units: readonly UnitInfo[]) {
    this.units = new Map(units.map((u) => [u.uid, u]));
    const seconds = (tick: number) => tick / result.header.ticksPerSecond;
    for (const e of result.log) {
      if (e.type === "death") this.deaths.set(e.unit, seconds(e.t));
      if (e.type !== "attack" && e.type !== "skill" && e.type !== "heal") continue;
      const impact = seconds(e.t);
      const style = this.styleOf(e.src);
      const { windUp, flight, recover } = TIMING[style];
      const release = impact - flight;
      this.cues.push({ unit: e.src, target: e.dst, style, start: release - windUp, release, impact, end: impact + recover });
      this.hits.push({ target: e.dst, at: impact, value: e.value, crit: e.type !== "heal" && e.crit, heal: e.type === "heal", hpAfter: e.hp });
    }
    this.duration = seconds(result.ticks);
  }

  private styleOf(uid: string): Cue["style"] {
    const unit = this.units.get(uid);
    if (!unit) throw new Error(`log names an unknown unit ${uid}`);
    if (unit.melee) return "strike";
    return unit.look.type === "hero" && unit.look.hero === "elyra" ? "shot" : "cast";
  }

  /** What a unit is doing at `t`. A unit that dies stops, even in the middle of a wind-up. */
  cueAt(uid: string, t: number): Cue | null {
    if (t >= (this.deaths.get(uid) ?? Infinity)) return null;
    return this.cues.find((c) => c.unit === uid && t >= c.start && t < c.end) ?? null;
  }

  hpAt(uid: string, t: number): number {
    let hp = this.units.get(uid)?.maxHp ?? 0;
    for (const h of this.hits) if (h.target === uid && h.at <= t) hp = h.hpAfter;
    return hp;
  }

  /** Seconds since this unit was last hurt, or Infinity. */
  sinceHurt(uid: string, t: number): number {
    let last = -Infinity;
    for (const h of this.hits) if (h.target === uid && !h.heal && h.at <= t) last = h.at;
    return t - last;
  }
}
