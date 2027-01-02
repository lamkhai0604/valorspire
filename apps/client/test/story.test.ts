import { describe, expect, it } from "vitest";
import { Save, type Store } from "../src/battle/save.ts";
import { PLAYABLE_FLOORS } from "../src/battle/setup.ts";
import { cast, linesOf, sceneFor } from "../src/story/scenes.ts";

const memory = (): Store => {
  const kept = new Map<string, string>();
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => void kept.set(key, value) };
};
const upToFive = { cleared: [1, 2, 3, 4, 5] };

describe("story scenes", () => {
  it("keeps to the agreed length and only names floors that can be played", () => {
    for (const floor of PLAYABLE_FLOORS) {
      for (const [when, most] of [["before", 6], ["after", 4]] as const) {
        const id = sceneFor(floor, when);
        if (id) expect(linesOf(id).length).toBeLessThanOrEqual(most);
      }
    }
    expect(linesOf("F06.before")).toHaveLength(4);
    expect(sceneFor(1, "before")).toBeNull();
  });

  it("puts speakers left and right in turn and keeps the last one on the other side", () => {
    const lines = linesOf("F06.before");
    expect(lines.map((_, i) => cast(lines, i))).toEqual([
      { left: "elyra", right: null, speaks: "left" },
      { left: "elyra", right: "corin", speaks: "right" },
      { left: "kaelen", right: "corin", speaks: "left" },
      { left: "kaelen", right: "rhea", speaks: "right" },
    ]);
  });

  it("shows the talk before the fight once, and not again after a loss", () => {
    const store = memory();
    const save = new Save(store, upToFive);
    expect(save.sceneBefore(6)).toBe("F06.before");
    save.sceneSeen("F06.before");
    save.settle(6, "loss");
    expect(save.sceneBefore(6)).toBeNull();
    expect(save.sceneDue).toBeNull();
    expect(new Save(store).sceneBefore(6)).toBeNull();
  });

  it("owes the talk after the first win until it is seen, also through a reload, and never after a repeat", () => {
    const store = memory();
    const save = new Save(store, upToFive);
    const { first } = save.settle(6, "win");
    expect(first).not.toBeNull();
    const reloaded = new Save(store);
    expect(reloaded.sceneDue).toBe("F06.after");
    const { gold, shards } = reloaded;
    reloaded.sceneSeen("F06.after");
    expect([reloaded.sceneDue, reloaded.gold, reloaded.shards]).toEqual([null, gold, shards]);
    reloaded.settle(6, "win");
    expect(reloaded.sceneDue).toBeNull();
  });

  it("does not tell old stories to a save that had already cleared the floor", () => {
    const save = new Save(memory(), { cleared: [1, 2, 3, 4, 5, 6] });
    expect([save.sceneBefore(6), save.sceneDue]).toEqual([null, null]);
  });
});
