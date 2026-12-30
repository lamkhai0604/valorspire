import { beforeEach, describe, expect, it, vi } from "vitest";

// Stands in for a later build whose drop odds, drop pool and repeat materials all changed.
const drift = vi.hoisted(() => ({ on: false }));
vi.mock("@valorspire/game-data", async (load) => {
  const real = await load<typeof import("@valorspire/game-data")>();
  return {
    ...real,
    gearDropRules: (floor: number) => (drift.on ? { chance: 90, rare: 50, epic: 40, algorithm: 1, pool: ["ward", "bastion", "hearth"] } : real.gearDropRules(floor)),
    floorMaterials: (floor: number, kind: "first" | "repeat") => (drift.on && kind === "repeat" ? { resonantString: 4 } : real.floorMaterials(floor, kind)),
  };
});

const { Save } = await import("../src/battle/save.ts");
const KEY = "valorspire.prototype";
const HOUR = 3_600_000;
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const wins = (s: InstanceType<typeof Save>) => s.auto!.state.battles.filter((b) => b.outcome === "win").length;

describe("a batch keeps its loot across a rule change (L39-R01 follow-up)", () => {
  beforeEach(() => void (drift.on = false));

  /** The same batch, settled in one go under today's rules, gives what every resumed run must match. */
  const baseline = () => {
    const save = new Save(memory(), { cleared: [1] });
    save.startAuto(1, 10, 1, 0);
    save.tickAuto(2 * HOUR);
    return { found: save.auto!.found, gear: save.gear, materials: save.materials, wins: wins(save) };
  };

  it("pays the remaining battles with the odds, pool and materials it started with", () => {
    const want = baseline();
    const store = memory();
    const save = new Save(store, { cleared: [1] });
    save.startAuto(1, 10, 1, 0);
    save.tickAuto(90_000);
    const paid = wins(save);
    expect(paid).toBeGreaterThan(0);
    expect(paid).toBeLessThan(10);
    expect(save.auto!.loot!.gear).toMatchObject({ algorithm: 1, pool: expect.arrayContaining(["shield", "ward"]) });

    drift.on = true;
    const later = new Save(store);
    later.tickAuto(2 * HOUR);
    expect(later.auto!.found).toEqual(want.found);
    expect(later.gear).toEqual(want.gear);
    expect(later.materials).toEqual(want.materials);
    // Settling again after another reload pays nothing twice.
    const again = new Save(store);
    again.tickAuto(3 * HOUR);
    expect([again.gear, again.materials]).toEqual([want.gear, want.materials]);
    // The drifted rules do reach a batch started after the change.
    again.dismissAuto();
    again.startAuto(1, 10, 1, 4 * HOUR);
    expect(again.auto!.loot!.gear.pool).toEqual(["ward", "bastion", "hearth"]);
  });

  it("gives a batch from before loot was kept today's rules once, and keeps them after", () => {
    const store = memory();
    const save = new Save(store, { cleared: [1] });
    save.startAuto(1, 10, 1, 0);
    const stored = JSON.parse(store.getItem(KEY)!);
    delete stored.auto.loot;
    store.setItem(KEY, JSON.stringify(stored));

    const old = new Save(store);
    old.tickAuto(90_000);
    const paid = wins(old);
    expect(old.auto!.loot).toMatchObject({ rules: 1, repeat: { starshard: 1 }, gear: { algorithm: 1 } });
    const pinned = JSON.parse(store.getItem(KEY)!).auto.loot;

    drift.on = true;
    const later = new Save(store);
    later.tickAuto(2 * HOUR);
    expect(JSON.parse(store.getItem(KEY)!).auto.loot).toEqual(pinned);
    expect(later.materials).toEqual({ starshard: wins(later) });
    expect(later.auto!.found.every((g) => g.line !== "bastion" && g.line !== "hearth")).toBe(true);
    expect(wins(later)).toBeGreaterThanOrEqual(paid);
  });
});
