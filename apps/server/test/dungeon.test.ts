import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { infirmarySeconds } from "../src/rules.ts";
import { TEST_DATABASE_URL, body, client, makeApp, register, type TestApp } from "./helpers.ts";

describe.skipIf(!TEST_DATABASE_URL)("dungeon battles: live and dispatch", () => {
  let t: TestApp;
  let c: ReturnType<typeof client>;
  beforeEach(async () => {
    t = await makeApp();
    c = client(t.app, await register(t.app));
  });
  afterEach(async () => t.close());

  it("a live run pays at once", async () => {
    const { battle } = body(await c.dungeon("easy", "live"));
    expect([battle.status, battle.result?.outcome]).toEqual(["claimed", "win"]);
    expect(battle.reward).toEqual({ gold: 60, ore: 10, shards: 0, firstClear: false, gachaUnlocked: false, souls: [], joined: [], heroes: [] });
    expect((await c.me()).resources).toEqual({ gold: 60, ore: 10 });
    // The squad is back only after the battle's real length, so the reward cannot be repeated by skipping.
    expect((await c.dungeon("easy", "live")).json().error.code).toBe("HERO_UNAVAILABLE");
    t.clock.advance(180);
    expect((await c.dungeon("easy", "live")).statusCode).toBe(201);
  });

  it("a dispatch hides the result, locks the squad and pays once after the timer", async () => {
    const res = await c.dungeon("normal", "dispatch");
    expect(res.statusCode).toBe(201);
    const { battle } = body(res);
    expect(battle.status).toBe("in_progress");
    expect(battle.result).toBeNull();
    expect(battle.secondsRemaining).toBe(900);

    let me = await c.me();
    expect(me.heroes.every((h) => h.status === "busy")).toBe(true);
    expect(me.dispatches).toEqual([expect.objectContaining({ battleId: battle.id, secondsRemaining: 900 })]);
    expect((await c.battle(battle.id)).json().result).toBeNull();
    const early = await c.claim(battle.id);
    expect([early.statusCode, early.json().error.code]).toEqual([409, "NOT_READY"]);
    expect((await c.dungeon("easy", "live")).json().error.code).toBe("HERO_UNAVAILABLE");

    t.clock.advance(900);
    const ready = (await c.battle(battle.id)).json();
    expect([ready.status, ready.result.outcome]).toEqual(["ready", "win"]);
    const claimed = body(await c.claim(battle.id));
    expect(claimed.alreadyClaimed).toBe(false);
    expect(claimed.battle.reward).toEqual({ gold: 150, ore: 30, shards: 0, firstClear: false, gachaUnlocked: false, souls: [], joined: [], heroes: [] });
    const twice = body(await c.claim(battle.id));
    expect(twice.alreadyClaimed).toBe(true);
    me = await c.me();
    expect(me.resources).toEqual({ gold: 150, ore: 30 });
    expect(me.dispatches).toEqual([]);
    expect(me.heroes.every((h) => h.status === "ready")).toBe(true);
  });

  it("claims sent at the same moment pay once", async () => {
    const { battle } = body(await c.dungeon("normal", "dispatch"));
    t.clock.advance(900);
    const results = await Promise.all([c.claim(battle.id), c.claim(battle.id), c.claim(battle.id)]);
    expect(results.filter((r) => body(r).alreadyClaimed === false)).toHaveLength(1);
    expect((await c.me()).resources).toEqual({ gold: 150, ore: 30 });
  });

  it("live and dispatch give the same result for the same seed", async () => {
    t.seeds.push(9001, 9001);
    const live = body(await c.dungeon("normal", "live")).battle;
    const other = client(t.app, await register(t.app));
    const sent = body(await other.dungeon("normal", "dispatch")).battle;
    t.clock.advance(900);
    const revealed = (await other.battle(sent.id)).json();
    expect(revealed.result.hash).toBe(live.result!.hash);
    expect(revealed.result.outcome).toBe(live.result!.outcome);
  });

  it("injuries from a lost dispatch show only after the squad comes back", async () => {
    const { battle } = body(await c.dungeon("hard", "dispatch"));
    expect((await c.me()).heroes.every((h) => h.status === "busy")).toBe(true);
    t.clock.advance(1800);
    const revealed = (await c.battle(battle.id)).json();
    expect(revealed.result.outcome).toBe("loss");
    const me = await c.me();
    const injured = me.heroes.filter((h) => h.status === "injured");
    expect(injured.map((h) => h.id).sort()).toEqual([...revealed.result.injuredHeroIds].sort());
    for (const h of injured) expect(h.secondsRemaining).toBe(infirmarySeconds(1, 1));
    expect(body(await c.claim(battle.id)).battle.reward).toEqual({ gold: 0, ore: 0, shards: 0, firstClear: false, gachaUnlocked: false, souls: [], joined: [], heroes: [] });
  });

  it("nobody else can read or claim a dispatch", async () => {
    const { battle } = body(await c.dungeon("normal", "dispatch"));
    t.clock.advance(900);
    const other = client(t.app, await register(t.app));
    expect((await other.claim(battle.id)).statusCode).toBe(404);
    expect((await other.battle(battle.id)).statusCode).toBe(404);
  });

  it("rejects unknown dungeons, difficulties and modes", async () => {
    expect((await c.call("POST", "/dungeons/D99/easy/battles", { mode: "live" }, { "idempotency-key": "abcdefgh1" })).statusCode).toBe(404);
    expect((await c.call("POST", "/dungeons/D01/insane/battles", { mode: "live" }, { "idempotency-key": "abcdefgh2" })).statusCode).toBe(400);
    expect((await c.call("POST", "/dungeons/D01/easy/battles", { mode: "auto" }, { "idempotency-key": "abcdefgh3" })).statusCode).toBe(400);
  });
});
