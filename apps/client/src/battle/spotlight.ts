import type { Cue, Timeline } from "./timeline.ts";

/**
 * Ultimates get the stage to themselves. The battle clock stops just before one lands, its hero performs, and the clock
 * goes on with the blow. Two that fall on the same moment are performed in turn and then land together. The log and the
 * result never change.
 */

/** Battle seconds the camera takes to reach the hero before the move begins. */
export const LEAD = 0.38;
/** The field holds still on the blow for this long. */
const FREEZE = 0.12;
/** How far into the blow it holds, so the numbers and the flash are there to be seen. */
const INTO = 0.045;
/** Just before the blow, when nothing of it has happened yet. */
const BEFORE = 1e-3;

export interface Spotlight {
  cue: Cue;
  /** The hero's own time, in the same scale as the cue. It runs on while the battle clock stands still. */
  at: number;
  /** 0..1 over the whole performance. */
  k: number;
}

export interface Shown {
  t: number;
  spotlight: Spotlight | null;
  /** Seconds watched since a battle moment. Sparks and numbers go by this, so they play out while the clock stands still. */
  since: (moment: number) => number;
}

/** The clock stops once for each of these. */
interface Hold {
  cues: Cue[];
  first: number;
  last: number;
  length: number;
}

const performance = (cue: Cue): number => LEAD + cue.impact - cue.start;

/** Maps watching time to battle time. Any moment can be asked for. */
export class Playback {
  readonly length: number;
  private readonly timeline: Timeline;
  private readonly holds: Hold[] = [];

  constructor(timeline: Timeline) {
    this.timeline = timeline;
    const cues = timeline.cues.filter((c) => c.move === "ultimate" && c.impact <= (timeline.deaths.get(c.unit) ?? Infinity)).sort((a, b) => a.impact - b.impact);
    for (const cue of cues) {
      const hold = this.holds.at(-1);
      if (hold && cue.impact - hold.last <= INTO) {
        hold.cues.push(cue);
        hold.last = cue.impact;
        hold.length += performance(cue);
      } else this.holds.push({ cues: [cue], first: cue.impact, last: cue.impact, length: performance(cue) });
    }
    this.length = timeline.duration + this.holds.reduce((sum, h) => sum + h.length + FREEZE, 0);
  }

  /** Seconds the clock has stood still by the time a battle moment is shown. */
  private heldBy(moment: number): number {
    return this.holds.reduce((sum, h) => sum + (moment >= h.first ? h.length : 0) + (moment > h.last + INTO ? FREEZE : 0), 0);
  }

  at(watched: number): Shown {
    const since = (moment: number) => watched - moment - this.heldBy(moment);
    let added = 0;
    for (const { cues, first, last, length } of this.holds) {
      let here = watched - added - first;
      if (here < 0) return { t: Math.min(first - BEFORE, watched - added), spotlight: null, since };
      for (const cue of cues) {
        const own = performance(cue);
        if (here < own) return { t: first - BEFORE, spotlight: { cue, at: cue.start - LEAD + here, k: here / own }, since };
        here -= own;
      }
      const blow = last + INTO;
      if (first + here < blow + FREEZE) return { t: Math.min(blow, first + here), spotlight: null, since };
      added += length + FREEZE;
    }
    return { t: Math.min(this.timeline.duration, watched - added), spotlight: null, since };
  }
}
