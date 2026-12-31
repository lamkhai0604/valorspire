import { describe, expect, it } from "vitest";
import { APPEARANCE_IDS, GEAR_LINES, appearanceOf, heroAppearance, type GearDrop } from "../src/index.ts";

describe("gear looks (appearance rules 1)", () => {
  it("gives Kaelen's shield one look per rarity and every other line none", () => {
    expect((["common", "rare", "epic"] as const).map((rarity) => appearanceOf({ line: "shield", rarity }))).toEqual(["shield-common", "shield-rare", "shield-epic"]);
    for (const line of Object.keys(GEAR_LINES) as Array<keyof typeof GEAR_LINES>) if (line !== "shield") expect(appearanceOf({ line, rarity: "epic" })).toBeNull();
  });

  it("shows a look only on a hero whose art has the layer, so others keep their painted art", () => {
    const worn: GearDrop[] = [{ line: "shield", rarity: "epic" }, { line: "plate", rarity: "rare" }];
    expect(heroAppearance("H01", worn)).toEqual(["shield-epic"]);
    expect(heroAppearance("H08", worn)).toEqual([]);
    expect(heroAppearance("H01", [])).toEqual([]);
    expect(APPEARANCE_IDS).toHaveLength(3);
  });
});
