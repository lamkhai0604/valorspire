import { describe, expect, it } from "vitest";
import { fightFloor } from "../src/battle/setup.ts";
import { Playback } from "../src/battle/spotlight.ts";
import { Timeline } from "../src/battle/timeline.ts";

const squad = (ids: string[], level = 9) => ids.map((templateId, slot) => ({ templateId, slot, level, stars: 1 }));

const fights = [
  { floor: 4, ids: ["H05", "H02", "H04", "H03"] },
  { floor: 5, ids: ["H05", "H02", "H04", "H03"] },
  // Two of the same hero fall on the same tick.
  { floor: 5, ids: ["H02", "H02", "H05", "H05"] },
].map(({ floor, ids }) => {
  const battle = fightFloor(floor, 1, squad(ids), "2-2", false, {});
  const timeline = new Timeline(battle.result, battle.units, true);
  return { timeline, playback: new Playback(timeline) };
});

describe("ultimates on a stage of their own", () => {
  it.each(fights)("moves the battle clock forwards only, from start to finish", ({ timeline, playback }) => {
    let last = -Infinity;
    for (let w = 0; w <= playback.length; w += 1 / 120) {
      const { t } = playback.at(w);
      expect(t).toBeGreaterThanOrEqual(last - 1e-9);
      last = t;
    }
    expect(playback.at(playback.length).t).toBeCloseTo(timeline.duration, 5);
  });

  it.each(fights)("performs every ultimate once, one at a time, before it lands", ({ timeline, playback }) => {
    const seen: string[] = [];
    for (let w = 0; w <= playback.length; w += 1 / 120) {
      const { t, spotlight } = playback.at(w);
      if (!spotlight) continue;
      const id = `${spotlight.cue.unit}@${spotlight.cue.impact}`;
      if (seen.at(-1) !== id) seen.push(id);
      expect(t).toBeLessThan(spotlight.cue.impact);
      expect(spotlight.at).toBeLessThanOrEqual(spotlight.cue.impact + 1e-9);
    }
    const due = timeline.cues.filter((c) => c.move === "ultimate" && c.impact <= (timeline.deaths.get(c.unit) ?? Infinity));
    expect(due.length).toBeGreaterThan(0);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.length).toBe(due.length);
  });

  it("lets sparks run on while the clock stands still", () => {
    const { timeline, playback } = fights[0]!;
    const ultimate = timeline.cues.find((c) => c.move === "ultimate")!;
    let w = 0;
    while (!playback.at(w).spotlight) w += 1 / 60;
    const before = ultimate.impact - 0.2;
    expect(playback.at(w + 0.5).since(before) - playback.at(w).since(before)).toBeCloseTo(0.5, 5);
    expect(playback.at(w + 0.5).t).toBe(playback.at(w).t);
  });

  it("does not show an ultimate's pose before its turn", () => {
    for (const { timeline } of fights) {
      for (const cue of timeline.cues.filter((c) => c.move === "ultimate")) expect(timeline.cueAt(cue.unit, cue.impact - 0.05)?.move).not.toBe("ultimate");
    }
  });
});
