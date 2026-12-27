import { placeholderData } from "@valorspire/game-data";
import { scaleStats } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { HERO_FOR_TEMPLATE, fightFloor } from "../src/battle/setup.ts";
import { HERO_PROFILES, shownSkills, shownStats, ultimateName } from "../src/ui/hero-card.ts";

const ids = Object.keys(HERO_FOR_TEMPLATE);

describe("hero card", () => {
  it("shows the health a hero really enters battle with", () => {
    const squad = ids.map((templateId, slot) => ({ templateId, slot, level: 7, stars: 2 }));
    const { units } = fightFloor(1, 1, squad);
    ids.forEach((id, slot) => expect(shownStats(id, 7, 2)[0]!.value).toBe(units.find((u) => u.uid === `A${slot}`)!.maxHp));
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
});
