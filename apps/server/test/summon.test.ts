import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { EPIC_GUARANTEE, summon as draw, placeholderData } from "@valorspire/game-data";
import { TEST_DATABASE_URL, client, makeApp, newKey, register, type TestApp } from "./helpers.ts";

interface SummonReply {
  summon: { id: string; count: number; cost: number; epicWithin: number; results: Array<{ heroId: string; rarity: string; fresh: boolean }>; welcomeGift: { heroId: string; rarity: string; fresh: boolean } | null };
  replayed: boolean;
}

describe.skipIf(!TEST_DATABASE_URL)("summoning circle", () => {
  let t: TestApp;
  let c: ReturnType<typeof client>;
  beforeAll(async () => void (t = await makeApp()));
  afterAll(async () => t.close());
  beforeEach(async () => {
    t.seeds.length = 0;
    c = client(t.app, await register(t.app));
  });
  const call = (count: number, key = newKey()) => c.call("POST", "/summon/calls", { count }, { "idempotency-key": key });
  const open = (shards: number, more: object = {}) => t.db.player.updateMany({ data: { gachaUnlocked: true, nameShards: shards, ...more } });

  it("stays closed until floor 5 is cleared, and says what it costs", async () => {
    const res = await call(1);
    expect([res.statusCode, res.json().error.code]).toEqual([403, "GACHA_LOCKED"]);
    expect((await c.me()).summon).toMatchObject({ unlocked: false, shards: 0, ratesPerMille: { common: 700, rare: 250, epic: 50 }, wishable: ["H05"] });
  });

  it("the first ten are free and bring a new hero; the next ten cost ten", async () => {
    await open(12);
    const first = (await call(10)).json() as SummonReply;
    expect(first.summon.cost).toBe(0);
    expect(first.summon.results).toHaveLength(10);
    expect(first.summon.results.some((r) => r.fresh) || first.summon.welcomeGift !== null).toBe(true);
    const me = await c.me();
    expect(me.summon).toMatchObject({ shards: 12, freeTen: false });
    // Every call is a new hero or a Soul, and the welcome gift, if any, is one more hero.
    expect(me.heroes.length - 4 + me.heroes.reduce((s, h) => s + h.souls, 0)).toBe(10 + (first.summon.welcomeGift ? 1 : 0));
    expect(me.heroes.find((h) => h.templateId === "H08")).toMatchObject({ level: 1, stars: 1, origin: "GACHA", squadSlot: null });

    expect(((await call(10)).json() as SummonReply).summon.cost).toBe(10);
    expect((await c.me()).summon.shards).toBe(2);
    const poor = await call(10);
    expect([poor.statusCode, poor.json().error]).toEqual([409, expect.objectContaining({ code: "SHARDS_NEEDED", details: { have: 2, need: 10 } })]);
  });

  it("charges and grants once, however often a request is sent, and rejects a reused key", async () => {
    await open(5, { welcomeUsed: true });
    const key = newKey();
    const all = await Promise.all([call(1, key), call(1, key), call(1, key)]);
    const ids = new Set(all.map((r) => (r.json() as SummonReply).summon.id));
    expect(ids.size).toBe(1);
    expect(all.map((r) => r.statusCode).sort()).toEqual([200, 200, 201]);
    const me = await c.me();
    expect(me.summon.shards).toBe(4);
    expect(me.heroes.length - 4 + me.heroes.reduce((s, h) => s + h.souls, 0)).toBe(1);
    expect((await call(10, key)).json().error.code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("two different calls at once cannot spend the same shard", async () => {
    await open(1, { welcomeUsed: true });
    const codes = (await Promise.all([call(1), call(1), call(1)])).map((r) => r.statusCode).sort();
    expect(codes).toEqual([201, 409, 409]);
    expect((await c.me()).summon.shards).toBe(0);
  });

  it("the 40th call without an Epic is one, and it resets the count", async () => {
    await open(3, { welcomeUsed: true, summonPity: 39 });
    expect((await c.me()).summon.epicWithin).toBe(1);
    const r = (await call(1)).json() as SummonReply;
    expect(r.summon).toMatchObject({ epicWithin: 40, results: [{ heroId: "H05", rarity: "epic", fresh: true }] });
  });

  it("stores enough to check a result later", async () => {
    await open(0);
    t.seeds.push(987654);
    const { summon } = (await call(10)).json() as SummonReply;
    const row = await t.db.summon.findUniqueOrThrow({ where: { id: summon.id } });
    const again = draw(placeholderData.heroes, { count: 10, seed: Number(row.seed), pity: row.pityBefore, wish: row.wishedHero, owned: new Set(["H01", "H02", "H03", "H04"]), welcome: true });
    expect(again).toEqual({ results: summon.results, pity: row.pityAfter, welcomeGift: summon.welcomeGift });
  });

  it("the free ten keep every call as drawn and add a welcome gift once when none is new (GD-R01b)", async () => {
    await open(0);
    const accountId = (await t.db.player.findFirstOrThrow({ where: { gachaUnlocked: true }, orderBy: { createdAt: "desc" } })).accountId;
    for (const templateId of ["H05", "H06", "H09"]) await t.db.hero.create({ data: { accountId, templateId, origin: "GACHA" } });
    t.seeds.push(18545);
    const key = newKey();
    const first = await call(10, key);
    const { summon } = first.json() as SummonReply;
    expect(summon.results.some((r) => r.fresh)).toBe(false);
    expect(summon.welcomeGift).toEqual({ heroId: "H08", rarity: "common", fresh: true });
    expect(summon.epicWithin).toBe(EPIC_GUARANTEE - 6);
    const row = await t.db.summon.findUniqueOrThrow({ where: { id: summon.id } });
    expect([row.rules, row.cost, row.pityAfter]).toEqual([3, 0, 6]);
    // The same key returns the stored gift and grants nothing more.
    const replay = (await call(10, key)).json() as SummonReply;
    expect(replay.summon).toEqual(summon);
    const me = await c.me();
    expect(me.heroes.filter((h) => h.templateId === "H08")).toHaveLength(1);
    expect(me.summon.freeTen).toBe(false);
  });

  it("gives the free ten once when two first-ten requests arrive together", async () => {
    await open(10);
    t.seeds.push(268, 269);
    const replies = await Promise.all([call(10), call(10)]);
    const ids = replies.map((r) => (r.json() as SummonReply).summon.id);
    const rows = await t.db.summon.findMany({ where: { id: { in: ids } } });
    expect(rows.map((r) => r.cost).sort()).toEqual([0, 10]);
    expect(replies.map((r) => r.statusCode).sort()).toEqual([201, 201]);
    const gifts = rows.filter((r) => r.welcomeGift !== null);
    expect(gifts.length).toBeLessThanOrEqual(1);
  });

  it("only an Epic can be wished for", async () => {
    expect((await c.call("PUT", "/summon/wish", { heroId: "H05" })).json().summon.wishedHero).toBe("H05");
    expect((await c.call("PUT", "/summon/wish", { heroId: "H08" })).statusCode).toBe(400);
    expect((await c.call("PUT", "/summon/wish", { heroId: null })).json().summon.wishedHero).toBeNull();
  });
});
