import { describe, expect, it } from "vitest";
import { PLAYABLE_FLOORS } from "../src/battle/setup.ts";
import { ARENA_SIZE } from "../src/battle/stage.ts";
import { LIVING } from "../src/scene/living/places.ts";

describe("living arenas", () => {
  it("belong to floors that can be played, with every place on the picture", () => {
    for (const [floor, places] of Object.entries(LIVING)) {
      expect(PLAYABLE_FLOORS).toContain(Number(floor));
      const points = [...[...places.sway, ...places.cloths, ...places.hard, ...places.water, ...places.falls, ...places.rifts].map(([x, y]) => ({ x, y })), ...places.mist, ...places.fires, ...places.glows, ...places.blossoms, ...places.butterflies];
      for (const { x, y } of points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(ARENA_SIZE.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(ARENA_SIZE.height);
      }
    }
  });
});
