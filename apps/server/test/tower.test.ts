import { placeholderData as d } from "@valorspire/game-data";
import { runBattle, type BattleInput } from "@valorspire/sim";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { infirmarySeconds } from "../src/rules.ts";
import { TEST_DATABASE_URL, body, client, makeApp, newKey, register, type TestApp } from "./helpers.ts";

/** At the level floors 1-4 give, floor 5 is lost about half the time. This seed is one of those. */
const LOSING_SEED = 2;

describe.skipIf(!TEST_DATABASE_URL)("tower battles", () => {
  let t: TestApp;
  let c: ReturnType<typeof client>;
  beforeEach(async () => {
    t = await makeApp();
    c = client(t.app, await register(t.app));
  });
  afterEach(async () => t.close());

  const clearTo = async (floor: number) => {
    for (let f = 1; f <= floor; f++) {
      expect(body(await c.tower(f)).battle.result?.outcome).toBe("win");
      // The tank can fall on floor 4, so the party rests before the next floor.
      t.clock.advance(infirmarySeconds(3, 1));
    }
  };

  it("needs an idempotency key", async () => {
    const res = await c.call("POST", "/tower/1/battles");
    expect(res.statusCode).toBe(400);
  });

  it("floors open in order", async () => {
    const locked = await c.tower(2);
    expect(locked.statusCode).toBe(403);
    expect(locked.json().error.code).toBe("FLOOR_LOCKED");
    expect((await c.tower(99)).statusCode).toBe(404);
  });

  it("first clear pays once and returns the full replay", async () => {
    const res = await c.tower(1);
    expect(res.statusCode).toBe(201);
    const { battle } = body(res);
    expect(battle.status).toBe("claimed");
    expect(battle.result?.outcome).toBe("win");
    expect(battle.result?.log.length).toBeGreaterThan(0);
    expect(battle.reward).toEqual({ gold: 100, ore: 0, shards: 3, firstClear: true, gachaUnlocked: false, souls: [{ heroId: expect.any(String), count: 1 }], joined: [], heroes: Array(4).fill({ heroId: expect.any(String), xp: 100, from: 1, to: 1 }) });
    const again = await c.tower(1);
    expect([again.statusCode, again.json().error.code]).toEqual([409, "FLOOR_CLEARED"]);
    const me = await c.me();
    expect(me.heroes.map((h) => [h.templateId, h.souls])).toEqual([["H01", 1], ["H02", 0], ["H04", 0], ["H03", 0]]);
    expect(me.heroes.every((h) => h.status === "ready")).toBe(true);
    expect(me.resources.gold).toBe(100);
    expect(me.tower.highestFloor).toBe(1);
  });

  it("experience levels the whole squad and is granted once per battle", async () => {
    const heroes = async () => (await c.me()).heroes.map((h) => [h.level, h.xp, h.xpToNext]);
    expect(await heroes()).toEqual(Array(4).fill([1, 0, 150]));
    await c.tower(1);
    expect(await heroes()).toEqual(Array(4).fill([1, 100, 150]));
    const key = newKey();
    const { battle } = body(await c.tower(2, key));
    expect(battle.reward?.heroes).toEqual(Array(4).fill({ heroId: expect.any(String), xp: 140, from: 1, to: 2 }));
    await c.tower(2, key);
    expect(await heroes()).toEqual(Array(4).fill([2, 90, 300]));
  });

  it("experience at the level cap fills one level of reserve and no more", async () => {
    await t.db.hero.updateMany({ data: { level: 20, xp: 2950 } });
    expect(body(await c.tower(1)).battle.reward?.heroes.map((h) => h.xp)).toEqual([50, 50, 50, 50]);
    expect((await c.me()).heroes.map((h) => [h.level, h.xp])).toEqual(Array(4).fill([20, 3000]));
    expect(body(await c.tower(2)).battle.reward?.heroes.map((h) => h.xp)).toEqual([0, 0, 0, 0]);
  });

  it("a loss does not use up the first clear", async () => {
    await clearTo(4);
    t.seeds.push(LOSING_SEED);
    expect(body(await c.tower(5)).battle.result?.outcome).toBe("loss");
    t.clock.advance(3600);
    await t.db.hero.updateMany({ data: { level: 6 } });
    expect(body(await c.tower(5)).battle.reward).toMatchObject({ firstClear: true, heroes: Array(4).fill(expect.objectContaining({ xp: 600 })) });
  });

  it("resending the same request returns the same battle without paying again", async () => {
    const key = newKey();
    const first = body(await c.tower(1, key));
    const resent = await c.tower(1, key);
    expect(resent.statusCode).toBe(200);
    expect(body(resent).replayed).toBe(true);
    expect(body(resent).battle.id).toBe(first.battle.id);
    expect((await c.me()).resources.gold).toBe(100);
    expect(await t.db.battle.count()).toBe(1);
  });

  it("a key reused for a different request is refused", async () => {
    const key = newKey();
    await c.tower(1, key);
    const res = await c.tower(2, key);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("two first clears at the same moment pay once", async () => {
    const results = await Promise.all([c.tower(1), c.tower(1), c.tower(1)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409, 409]);
    expect((await c.me()).heroes.reduce((sum, h) => sum + h.souls, 0)).toBe(1);
    expect((await c.me()).resources.gold).toBe(100);
    expect(await t.db.floorClear.count()).toBe(1);
  });

  it("the same key sent twice at once creates one battle", async () => {
    const key = newKey();
    const [a, b] = await Promise.all([c.tower(1, key), c.tower(1, key)]);
    expect(body(a).battle.id).toBe(body(b).battle.id);
    expect(await t.db.battle.count()).toBe(1);
  });

  it("the stored input re-runs to the same battle (server and simulator agree)", async () => {
    t.seeds.push(424242);
    const { battle } = body(await c.tower(1));
    const row = await t.db.battle.findUniqueOrThrow({ where: { id: battle.id } });
    const stored = row.input as unknown as Pick<BattleInput, "squad" | "heroes" | "helper">;
    const replay = runBattle({
      seed: Number(row.seed),
      dataVersion: row.dataVersion,
      heroes: { ...d.heroes, ...stored.heroes },
      enemies: d.enemies,
      squad: stored.squad,
      encounter: d.floors[0]!.encounter,
    });
    expect(replay.hash).toBe(row.hash);
    expect(battle.result?.header.seed).toBe(424242);
  });

  it("first session: floors 1-4, a loss on floor 5, infirmary wait, gacha stays locked (D2)", async () => {
    await clearTo(4);
    t.seeds.push(LOSING_SEED);
    const loss = body(await c.tower(5)).battle;
    expect(loss.result?.outcome).toBe("loss");
    expect(loss.reward).toEqual({ gold: 0, ore: 0, shards: 0, firstClear: false, gachaUnlocked: false, souls: [], joined: [], heroes: Array(4).fill({ heroId: expect.any(String), xp: 90, from: 3, to: 3 }) });
    const injured = loss.result!.injuredHeroIds;
    expect(injured.length).toBeGreaterThan(0);

    // The squad comes back after the battle's real length, and recovery starts then.
    expect((await c.me()).heroes.every((h) => h.status === "busy")).toBe(true);
    expect((await c.tower(5)).json().error.code).toBe("HERO_UNAVAILABLE");
    t.clock.advance((loss.result as unknown as { ticks: number }).ticks / 10);

    const me = await c.me();
    const wait = infirmarySeconds(3, 1); // Floors 1-4 bring the squad to level 3.
    for (const h of me.heroes) {
      expect(h.status).toBe(injured.includes(h.id) ? "injured" : "ready");
      if (injured.includes(h.id)) expect(h.secondsRemaining).toBe(wait);
    }
    const blocked = await c.tower(5);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error.code).toBe("HERO_UNAVAILABLE");
    expect((await c.call("POST", "/summon/calls", { count: 1 }, { "idempotency-key": newKey() })).json().error.code).toBe("GACHA_LOCKED");

    t.clock.advance(wait - 1);
    expect((await c.tower(5)).statusCode).toBe(409);
    t.clock.advance(1);
    expect((await c.me()).heroes.every((h) => h.status === "ready")).toBe(true);
  });

  it("clearing floor 5 for the first time unlocks recruitment", async () => {
    await clearTo(4);
    // Training is not built yet; raise levels directly to stand in for it.
    await t.db.hero.updateMany({ data: { level: 6 } });
    const win = body(await c.tower(5)).battle;
    expect(win.result?.outcome).toBe("win");
    expect(win.reward).toEqual({
      gold: 300, ore: 0, shards: 8, firstClear: true, gachaUnlocked: true,
      souls: Array(4).fill({ heroId: expect.any(String), count: 1 }),
      joined: [{ heroId: expect.any(String), templateId: "H05", level: 4 }],
      heroes: Array(4).fill({ heroId: expect.any(String), xp: 600, from: 6, to: 6 }),
    });
    const me = await c.me();
    const rhea = me.heroes.find((h) => h.templateId === "H05")!;
    expect(rhea).toMatchObject({ level: 4, xp: 0, stars: 1, souls: 0, squadSlot: null, origin: "HELPER", status: "ready" });
    expect(me.heroes.filter((h) => h.templateId !== "H05").map((h) => h.souls)).toEqual([2, 2, 2, 2]);
    expect(me.gachaUnlocked).toBe(true);
    expect(me.tower.highestFloor).toBe(5);
    // Four floors at 3 Name Shards and floor 5 at 8.
    expect(me.summon).toMatchObject({ unlocked: true, shards: 20, freeTen: true, epicWithin: 40 });
  });

  it("a squad that already has Rhea fights floor 5 without a second Rhea and keeps her as she is", async () => {
    // Not reachable through the API today (Summon opens after floor 5), but a migrated or seeded account can hold her.
    await t.db.player.updateMany({ data: { highestFloor: 4 } });
    await t.db.hero.updateMany({ data: { level: 6 } });
    const accountId = (await t.db.player.findFirstOrThrow()).accountId;
    await t.db.hero.updateMany({ where: { templateId: "H02" }, data: { squadSlot: null } });
    const before = await t.db.hero.create({ data: { accountId, templateId: "H05", origin: "GACHA", level: 6, stars: 2, souls: 3, squadSlot: 1 } });
    const { battle } = body(await c.tower(5));
    const row = await t.db.battle.findUniqueOrThrow({ where: { id: battle.id } });
    const input = row.input as unknown as BattleInput;
    expect(input.helper).toBeUndefined();
    expect((battle.result?.log as Array<{ type: string }>).some((e) => e.type === "join")).toBe(false);
    if (battle.result?.outcome === "win") expect(battle.reward?.joined).toEqual([]);
    const rheas = (await c.me()).heroes.filter((h) => h.templateId === "H05");
    expect(rheas).toHaveLength(1);
    expect(rheas[0]).toMatchObject({ id: before.id, stars: 2, souls: 3, squadSlot: 1, origin: "GACHA" });
  });

  describe("ascension", () => {
    const hero = async (templateId: string) => (await c.me()).heroes.find((h) => h.templateId === templateId)!;
    const ascend = (id: string, stars: number) => c.call("POST", `/heroes/${id}/ascend`, { stars });

    it("spends Souls once, raises the cap and uses the reserve, however often it is sent", async () => {
      await t.db.hero.updateMany({ where: { templateId: "H01" }, data: { level: 20, xp: 3000, souls: 2 } });
      const { id } = await hero("H01");
      const results = await Promise.all([ascend(id, 2), ascend(id, 2), ascend(id, 2)]);
      expect(results.map((r) => r.statusCode)).toEqual([200, 200, 200]);
      expect(await hero("H01")).toMatchObject({ stars: 2, souls: 1, level: 21, xp: 0, levelCap: 30 });
    });

    it("needs enough Souls, one star at a time, and the player's own hero", async () => {
      const { id } = await hero("H01");
      expect((await ascend(id, 2)).json().error.code).toBe("SOULS_NEEDED");
      await t.db.hero.updateMany({ data: { souls: 50 } });
      expect((await ascend(id, 3)).statusCode).toBe(400);
      expect((await ascend(id, 7)).statusCode).toBe(400);
      const other = client(t.app, await register(t.app));
      expect((await other.call("POST", `/heroes/${id}/ascend`, { stars: 2 })).statusCode).toBe(404);
      expect(await hero("H01")).toMatchObject({ stars: 1, souls: 50 });
    });

    it("waits for a running Auto Repeat", async () => {
      await c.tower(1);
      const { id } = await hero("H01");
      await c.call("POST", "/tower/1/auto", { battles: 5 }, { "idempotency-key": newKey() });
      expect((await ascend(id, 2)).json().error.code).toBe("AUTO_ACTIVE");
      t.clock.advance(3600);
      expect((await ascend(id, 2)).statusCode).toBe(200);
      expect(await hero("H01")).toMatchObject({ stars: 2, souls: 0 });
    });
  });

  it("battles are private to their account", async () => {
    const { battle } = body(await c.tower(1));
    const other = client(t.app, await register(t.app));
    expect((await other.battle(battle.id)).statusCode).toBe(404);
    expect((await other.battle("not-a-uuid")).statusCode).toBe(404);
  });
});
