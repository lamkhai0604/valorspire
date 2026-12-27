import { FORMATION_IDS } from "@valorspire/sim";
import { describe, expect, it } from "vitest";
import { ALLY_HOMES } from "../src/battle/places.ts";
import { ARENA_SIZE, PLAY_AREA } from "../src/battle/stage.ts";
import { formationCells } from "../src/ui/formation-grid.ts";

const picture = (id: (typeof FORMATION_IDS)[number]) => {
  const cells = formationCells(id);
  return [0, 1, 2].map((row) => [0, 1, 2].map((column) => cells.findIndex((c) => c.row === row && c.column === column)).map((slot) => (slot < 0 ? "." : slot)).join("")).join("/");
};

describe("formation board", () => {
  it("draws each shape with the front rank on the right", () => {
    expect(Object.fromEntries(FORMATION_IDS.map((id) => [id, picture(id)]))).toEqual({ "3-1": "..0/3.1/..2", "1-2-1": ".1./3.0/.2.", "1-3": "1../2.0/3..", "2-2": "2.0/.../3.1" });
  });

  it("stands in the arena in the same order, without heroes on top of each other", () => {
    for (const id of FORMATION_IDS) {
      const cells = formationCells(id);
      const homes = ALLY_HOMES[id];
      homes.forEach((a, i) => {
        expect(a.x).toBeGreaterThan(PLAY_AREA.left);
        expect(a.y).toBeLessThan(ARENA_SIZE.height);
        homes.forEach((b, j) => {
          if (cells[i]!.column > cells[j]!.column) expect(a.x).toBeGreaterThan(b.x);
          if (i !== j) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(120);
        });
      });
    }
  });
});
