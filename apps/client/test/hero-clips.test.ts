import { UPCOMING_HEROES, placeholderData } from "@valorspire/game-data";
import { runBattle } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import type { UnitInfo } from "../src/battle/setup.ts";
import { Timeline } from "../src/battle/timeline.ts";
import { actionFrame, fallFrame, framesOf, loopFrame } from "../src/scene/hero-clips.ts";
import data from "../src/scene/hero-clips.json" with { type: "json" };
import { HEROES } from "../src/world/heroes.ts";

describe("frames of the heroes made from 3D models", () => {
  it("lists every clip inside the sheet, with the blow inside its clip", () => {
    for (const { id } of HEROES) {
      const { clips } = data.heroes[id];
      expect(Object.keys(clips).sort()).toEqual(["a", "attack", "b", "cheer", "fall", "hurt", "idle", "run", "ultimate"]);
      for (const c of Object.values(clips)) {
        expect(c.from + c.count).toBeLessThanOrEqual(framesOf(id).length);
        expect(c.cue).toBeLessThan(c.count);
      }
    }
  });

  it("shows the blow frame exactly at the blow and stays inside the clip", () => {
    for (const { id } of HEROES) {
      for (const move of ["attack", "a", "b", "ultimate"] as const) {
        const c = data.heroes[id].clips[move];
        for (const [cue, length] of [[0.2, 0.5], [0.62, 1.3]] as const) {
          expect(actionFrame(id, { move, age: 0, cue, length })).toBe(c.from);
          expect(actionFrame(id, { move, age: cue - 0.001, cue, length })).toBe(c.from + c.cue - 1);
          expect(actionFrame(id, { move, age: cue, cue, length })).toBe(c.from + c.cue);
          expect(actionFrame(id, { move, age: length + 1, cue, length })).toBe(c.from + c.count - 1);
        }
      }
      expect(fallFrame(id, 1)).toBe(data.heroes[id].clips.fall.from + data.heroes[id].clips.fall.count - 1);
      expect(loopFrame(id, "run", -10)).toBeGreaterThanOrEqual(data.heroes[id].clips.run.from);
    }
  });
});

describe("Lyra in the timeline, before she joins the roster", () => {
  const heroes = { ...placeholderData.heroes, H07: UPCOMING_HEROES.H07! };
  const looks = { H01: "kaelen", H05: "rhea", H06: "sylas", H07: "lyra" } as const;
  const squad = (Object.keys(looks) as Array<keyof typeof looks>).map((templateId, slot) => ({ templateId, slot, level: 5, stars: 1 }));
  const floor = placeholderData.floors.find((f) => f.floor === 4)!;
  const units: UnitInfo[] = squad.map((m) => ({ uid: `A${m.slot}`, side: "ally", slot: m.slot, home: { x: 0, y: 0 }, level: 5, maxHp: 100, melee: m.templateId !== "H07", look: { type: "hero", hero: looks[m.templateId], wears: [] } }));
  for (const [w, wave] of floor.encounter.waves.entries()) for (const e of wave.enemies) units.push({ uid: `E${w}-${e.slot}`, side: "enemy", slot: e.slot, home: { x: 900, y: 0 }, level: 1, maxHp: 100, melee: true, look: { type: "monster", monster: "slime" } });

  it("draws the hits her ultimate adds to allies as echoes, never as an action of hers", () => {
    let echoes = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const result = runBattle({ seed, dataVersion: placeholderData.dataVersion, heroes, enemies: placeholderData.enemies, squad, encounter: floor.encounter });
      const timeline = new Timeline(result, units);
      const casts = result.log.filter((e) => e.type === "cast" && e.src === "A3").length;
      expect(timeline.cues.filter((c) => c.unit === "A3").length).toBe(casts);
      echoes += timeline.echoes.length;
      for (const c of timeline.cues.filter((x) => x.skill === "H07-A" || x.skill === "H07-U")) expect(c.targets.length).toBeGreaterThan(0);
    }
    expect(echoes).toBeGreaterThan(0);
  });
});

describe("Aurel in the timeline, before he joins the roster", () => {
  it("gives healing over time to the cast that began it, and to nobody else's action", () => {
    const heroes = { ...placeholderData.heroes, H10: UPCOMING_HEROES.H10! };
    const looks = { H01: "kaelen", H02: "elyra", H04: "corin", H10: "aurel" } as const;
    const squad = (Object.keys(looks) as Array<keyof typeof looks>).map((templateId, slot) => ({ templateId, slot, level: 5, stars: 1 }));
    const floor = placeholderData.floors.find((f) => f.floor === 4)!;
    const units: UnitInfo[] = squad.map((m) => ({ uid: `A${m.slot}`, side: "ally", slot: m.slot, home: { x: 0, y: 0 }, level: 5, maxHp: 100, melee: m.templateId === "H01", look: { type: "hero", hero: looks[m.templateId], wears: [] } }));
    for (const [w, wave] of floor.encounter.waves.entries()) for (const e of wave.enemies) units.push({ uid: `E${w}-${e.slot}`, side: "enemy", slot: e.slot, home: { x: 900, y: 0 }, level: 1, maxHp: 100, melee: true, look: { type: "monster", monster: "slime" } });
    let guided = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const timeline = new Timeline(runBattle({ seed, dataVersion: placeholderData.dataVersion, heroes, enemies: placeholderData.enemies, squad, encounter: floor.encounter }), units);
      for (const c of timeline.cues) {
        if (c.skill === "H10-B" && c.targets.length > 0) guided += 1;
        // The attacks of the others only ever land on enemies.
        if (c.move === "attack") expect(c.targets.every((uid) => uid.startsWith("E"))).toBe(true);
      }
    }
    expect(guided).toBeGreaterThan(0);
  });
});
