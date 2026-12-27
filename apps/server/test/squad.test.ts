import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { replayStoredBattle } from "../src/services/battles.ts";
import { TEST_DATABASE_URL, body, client, makeApp, register, type TestApp } from "./helpers.ts";

describe.skipIf(!TEST_DATABASE_URL)("squad", () => {
  let t: TestApp;
  let c: ReturnType<typeof client>;
  beforeEach(async () => {
    t = await makeApp();
    c = client(t.app, await register(t.app));
  });
  afterEach(async () => t.close());

  it("can be rearranged, and the new order is used in battle", async () => {
    const heroes = (await c.me()).heroes;
    const swapped = heroes.map((h) => ({ slot: 3 - h.squadSlot!, heroId: h.id }));
    const res = await c.call("PUT", "/squad", { slots: swapped });
    expect(res.statusCode).toBe(200);
    const after = res.json().heroes as Array<{ id: string; squadSlot: number }>;
    for (const s of swapped) expect(after.find((h) => h.id === s.heroId)?.squadSlot).toBe(s.slot);
    const { battle } = body(await c.tower(1));
    const row = await t.db.battle.findUniqueOrThrow({ where: { id: battle.id } });
    const stored = row.input as unknown as { squad: Array<{ templateId: string; slot: number }> };
    expect(stored.squad.map((m) => [m.templateId, m.slot]).sort()).toEqual(swapped.map((s) => [s.heroId, s.slot]).sort());
  });

  it("rejects duplicate heroes, duplicate slots and heroes from another account", async () => {
    const [a, b] = (await c.me()).heroes;
    const otherHero = (await client(t.app, await register(t.app)).me()).heroes[0]!;
    for (const slots of [
      [{ slot: 0, heroId: a!.id }, { slot: 1, heroId: a!.id }],
      [{ slot: 0, heroId: a!.id }, { slot: 0, heroId: b!.id }],
      [{ slot: 0, heroId: otherHero.id }],
      [{ slot: 4, heroId: a!.id }],
    ]) {
      expect((await c.call("PUT", "/squad", { slots })).statusCode).toBe(400);
    }
    expect((await c.me()).heroes.map((h) => h.squadSlot)).toEqual([0, 1, 2, 3]);
  });

  it("keeps a formation, fights in it, and leaves it alone when none is sent", async () => {
    const me = async () => (await c.call("GET", "/me")).json() as { formation: string };
    expect((await me()).formation).toBe("2-2");
    const slots = (await c.me()).heroes.map((h) => ({ slot: h.squadSlot!, heroId: h.id }));
    expect((await c.call("PUT", "/squad", { slots, formation: "1-3" })).json().formation).toBe("1-3");
    expect((await c.call("PUT", "/squad", { slots, formation: "4-0" })).statusCode).toBe(400);
    expect((await c.call("PUT", "/squad", { slots })).json().formation).toBe("1-3");
    const { battle } = body(await c.tower(1));
    const row = await t.db.battle.findUniqueOrThrow({ where: { id: battle.id } });
    expect(row.input).toMatchObject({ formation: "1-3" });
    expect(row.header).toMatchObject({ formation: "1-3" });
    expect(replayStoredBattle(row).hash).toBe(row.hash);
  });

  it("a battle needs a full squad", async () => {
    const [a] = (await c.me()).heroes;
    await c.call("PUT", "/squad", { slots: [{ slot: 0, heroId: a!.id }] });
    const res = await c.tower(1);
    expect([res.statusCode, res.json().error.code]).toEqual([400, "SQUAD_INVALID"]);
  });
});
