import { UPCOMING_HEROES, placeholderData } from "@valorspire/game-data";
import { scaleStats } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { HERO_FOR_TEMPLATE, fightFloor } from "../src/battle/setup.ts";
import { HERO_PROFILES, shownSkills, shownStats, ultimateName } from "../src/ui/hero-card.ts";

const ids = Object.keys(HERO_FOR_TEMPLATE);

describe("hero card", () => {
  it("shows the health a hero really enters battle with", () => {
    const health = (id: string) => fightFloor(1, 1, [{ templateId: id, slot: 0, level: 7, stars: 2 }]).units.find((u) => u.uid === "A0")!.maxHp;
    ids.forEach((id) => expect(shownStats(id, 7, 2)[0]!.value).toBe(health(id)));
  });

  it("never lowers a stat when a hero gains a star", () => {
    for (const id of ids) shownStats(id, 9, 2).forEach((stat, i) => expect(stat.value).toBeGreaterThanOrEqual(shownStats(id, 9, 1)[i]!.value));
    expect(scaleStats(placeholderData.heroes["H01"]!.stats, 5, 2).hp).toBe(596);
  });

  it("describes every hero from battle data and has a profile for it", () => {
    for (const id of ids) {
      const kit = placeholderData.heroes[id]!.kit!;
      const shown = shownSkills(id);
      expect(shown.map((s) => s.name)).toEqual([kit.ultimate, kit.a, kit.b, kit.attack, kit.passive, kit.talent].map((s) => s.name));
      expect(shown.map((s) => s.group)).toEqual(["active", "active", "active", "active", "passive", "talent"]);
      expect(shown.map((s) => s.text).join(" ")).not.toMatch(/undefined|NaN|\[object/);
      expect(ultimateName(kit.ultimate.id)).toBe(kit.ultimate.name);
      expect(HERO_PROFILES[HERO_FOR_TEMPLATE[id]!].story.length).toBeGreaterThan(0);
    }
    expect(shownSkills("H04")[1]).toMatchObject({ name: "Fire Burst", cooldown: "6 s", text: "Hits every enemy for 85% of magic. Used against two or more." });
  });

  it("already describes Lyra and Aurel from their kits, before they join the roster", () => {
    for (const id of ["H07", "H10"]) {
      const kit = UPCOMING_HEROES[id]!.kit!;
      const shown = shownSkills(id);
      expect(shown.map((s) => s.name)).toEqual([kit.ultimate, kit.a, kit.b, kit.attack, kit.passive, kit.talent].map((s) => s.name));
      expect(shown.map((s) => s.text).join(" ")).not.toMatch(/undefined|NaN|\[object/);
    }
    expect(shownSkills("H07")[0]!.text).toBe("For 6 s, each ally's next basic attack that deals damage adds one hit of 65% of her magic. One extra hit per ally. Skills never add one.");
    expect(shownSkills("H07").at(-1)!.text).toBe("Melody of Courage lasts 1 s longer when at least 3 allies, Lyra included, are standing.");
    expect(shownSkills("H10")[2]!.text).toBe("Heals the most hurt ally for 30% of magic every 1 s for 4 s. Stops if that ally falls.");
    expect(Object.keys(placeholderData.heroes)).not.toContain("H07");
  });
});
