import { placeholderData as d } from "@valorspire/game-data";
import { runBattle, type BattleInput } from "@valorspire/sim";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { infirmarySeconds } from "../src/rules.ts";
import { TEST_DATABASE_URL, body, client, makeApp, newKey, register, type TestApp } from "./helpers.ts";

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
    expect(battle.reward).toEqual({ gold: 100, ore: 0, firstClear: true, gachaUnlocked: false, xp: 100, levelUps: [] });
    const again = body(await c.tower(1));
    expect(again.battle.reward).toEqual({ gold: 0, ore: 0, firstClear: false, gachaUnlocked: false, xp: 30, levelUps: [] });
    const me = await c.me();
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
    expect(battle.reward?.xp).toBe(140);
    expect(battle.reward?.levelUps).toHaveLength(4);
    expect(battle.reward?.levelUps[0]).toMatchObject({ from: 1, to: 2 });
    await c.tower(2, key);
    expect(await heroes()).toEqual(Array(4).fill([2, 90, 300]));
  });

  it("experience stops at the level cap of the hero's stars", async () => {
    await t.db.hero.updateMany({ data: { level: 20 } });
    expect(body(await c.tower(1)).battle.reward).toMatchObject({ xp: 100, levelUps: [] });
    expect((await c.me()).heroes.map((h) => [h.level, h.xp, h.xpToNext])).toEqual(Array(4).fill([20, 0, null]));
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
    expect(results.map((r) => r.statusCode)).toEqual([201, 201, 201]);
    const firsts = results.filter((r) => body(r).battle.reward?.firstClear);
    expect(firsts).toHaveLength(1);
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
    const loss = body(await c.tower(5)).battle;
    expect(loss.result?.outcome).toBe("loss");
    expect(loss.reward).toEqual({ gold: 0, ore: 0, firstClear: false, gachaUnlocked: false, xp: 65, levelUps: [] });
    const injured = loss.result!.injuredHeroIds;
    expect(injured.length).toBeGreaterThan(0);

    const me = await c.me();
    const wait = infirmarySeconds(3, 1); // Floors 1-4 bring the squad to level 3.
    for (const h of me.heroes) {
      expect(h.status).toBe(injured.includes(h.id) ? "injured" : "ready");
      if (injured.includes(h.id)) expect(h.secondsRemaining).toBe(wait);
    }
    const blocked = await c.tower(5);
    expect(blocked.statusCode).toBe(409);
    expect(blocked.json().error.code).toBe("HERO_UNAVAILABLE");
    expect((await c.call("POST", "/gacha/pulls")).json().error.code).toBe("GACHA_LOCKED");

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
    expect(win.reward).toEqual({ gold: 300, ore: 0, firstClear: true, gachaUnlocked: true, xp: 260, levelUps: [] });
    const me = await c.me();
    expect(me.gachaUnlocked).toBe(true);
    expect(me.tower.highestFloor).toBe(5);
    const pull = await c.call("POST", "/gacha/pulls");
    expect([pull.statusCode, pull.json().error.code]).toEqual([501, "NOT_IMPLEMENTED"]);
  });

  it("battles are private to their account", async () => {
    const { battle } = body(await c.tower(1));
    const other = client(t.app, await register(t.app));
    expect((await other.battle(battle.id)).statusCode).toBe(404);
    expect((await other.battle("not-a-uuid")).statusCode).toBe(404);
  });
});
