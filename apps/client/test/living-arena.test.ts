import { describe, expect, it } from "vitest";
import { PLAYABLE_FLOORS } from "../src/battle/setup.ts";
import { ARENA_SIZE } from "../src/battle/stage.ts";
import { LIVING, LIVING_BASE } from "../src/scene/living/places.ts";

describe("living arenas", () => {
  it("belong to floors that can be played, with every place on the picture, the base included", () => {
    for (const floor of Object.keys(LIVING)) expect(PLAYABLE_FLOORS).toContain(Number(floor));
    for (const places of [...Object.values(LIVING), LIVING_BASE]) {
      const points = [...[...places.sway, ...places.cloths, ...places.hard, ...places.water, ...places.falls, ...places.rifts].map(([x, y]) => ({ x, y })), ...places.mist, ...(places.smoke ?? []), ...places.fires, ...places.glows, ...places.blossoms, ...places.butterflies];
      for (const { x, y } of points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(ARENA_SIZE.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(ARENA_SIZE.height);
      }
    }
  });
});
