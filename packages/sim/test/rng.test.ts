import { describe, expect, it } from "vitest";
import { Rng, cyrb53 } from "../src/index.ts";

describe("Rng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    expect(Array.from({ length: 100 }, () => a.nextU32())).toEqual(Array.from({ length: 100 }, () => b.nextU32()));
  });

  it("gives different sequences for different seeds", () => {
    const a = new Rng(1);
    const b = new Rng(2);
    expect(Array.from({ length: 10 }, () => a.nextU32())).not.toEqual(Array.from({ length: 10 }, () => b.nextU32()));
  });

  it("matches a recorded sequence so all runtimes agree", () => {
    const r = new Rng(12345);
    expect([r.nextU32(), r.nextU32(), r.nextU32()]).toMatchInlineSnapshot(`
      [
        4207900869,
        1317490944,
        2079646450,
      ]
    `);
  });

  it("keeps int() inside its range", () => {
    const r = new Rng(7);
    for (let i = 0; i < 10_000; i++) {
      const v = r.int(6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });

  it("rejects a bad range", () => {
    expect(() => new Rng(1).int(0)).toThrow(RangeError);
    expect(() => new Rng(1).int(1.5)).toThrow(RangeError);
  });

  it("chance(0) never and chance(1000) always", () => {
    const r = new Rng(9);
    for (let i = 0; i < 1000; i++) {
      expect(r.chance(0)).toBe(false);
      expect(r.chance(1000)).toBe(true);
    }
  });
});

describe("cyrb53", () => {
  it("is stable and sensitive to input", () => {
    expect(cyrb53("valorspire")).toBe(cyrb53("valorspire"));
    expect(cyrb53("valorspire")).not.toBe(cyrb53("valorspirf"));
    expect(cyrb53("valorspire")).toMatchInlineSnapshot(`"02b4a512c5c435"`);
  });
});
