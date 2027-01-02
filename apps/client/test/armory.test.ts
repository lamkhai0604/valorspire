import { canWear, gearLine, placeholderData } from "@valorspire/game-data";
import { describe, expect, it } from "vitest";
import type { OwnedGear } from "../src/battle/save.ts";
import { armory } from "../src/ui/armory.ts";

const gear: OwnedGear[] = [
  { id: 1, line: "shield", rarity: "common", plus: 3, wearer: "H01" },
  { id: 2, line: "bow", rarity: "epic", plus: 0, wearer: null },
  { id: 3, line: "shield", rarity: "common", plus: 3, wearer: null },
  { id: 4, line: "harp", rarity: "common", plus: 0, wearer: null },
  { id: 5, line: "ward", rarity: "rare", plus: 1, wearer: "H02" },
];
const ids = (o: Partial<Parameters<typeof armory>[1]>) => armory(gear, { kind: "all", place: "anywhere", hero: null, ...o }).map((g) => g.id);

describe("armory", () => {
  it("shows every piece once, rarest first, and keeps equal pieces apart in a fixed order", () => {
    expect(ids({})).toEqual([2, 5, 1, 3, 4]);
  });

  it("filters by kind and by whether it is worn", () => {
    expect(ids({ kind: "charm" })).toEqual([5]);
    expect(ids({ place: "worn" })).toEqual([5, 1]);
    expect(ids({ place: "bag", kind: "weapon" })).toEqual([2, 3, 4]);
  });

  it("shows only what the chosen hero can wear, also when someone else wears it", () => {
    for (const hero of ["H01", "H02", "H03"]) {
      const shown = armory(gear, { kind: "all", place: "anywhere", hero });
      expect(shown.map((g) => g.id).sort()).toEqual(gear.filter((g) => canWear(placeholderData.heroes[hero]!.role, g)).map((g) => g.id).sort());
    }
    expect(ids({ hero: "H01", kind: "weapon" })).toEqual([1, 3]);
    expect(armory(gear, { kind: "weapon", place: "anywhere", hero: null }).every((g) => gearLine(g).slot === "weapon")).toBe(true);
  });
});
