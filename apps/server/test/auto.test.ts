import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { infirmarySeconds } from "../src/rules.ts";
import { TEST_DATABASE_URL, client, makeApp, newKey, register, type TestApp } from "./helpers.ts";

interface AutoView {
  id: string;
  floor: number;
  requested: number;
  completed: number;
  status: "running" | "stopping" | "ended";
  stopReason: string | null;
  startedAt: string;
  endedAt: string | null;
  elapsedSeconds: number;
  current: { index: number; startedAt: string } | null;
  estimate: { secondsRemaining: number; finishAt: string } | null;
  heroes: Array<{ heroId: string; xp: number; from: number; to: number }>;
  battles: Array<{ index: number; outcome: string; ticks: number; fallenHeroIds: string[] }>;
}

describe.skipIf(!TEST_DATABASE_URL)("tower Auto Repeat", () => {
  let t: TestApp;
  let c: ReturnType<typeof client>;
  beforeEach(async () => {
    t = await makeApp();
    c = client(t.app, await register(t.app));
  });
  afterEach(async () => t.close());

  const start = (floor: number, battles: number, key = newKey()) => c.call("POST", `/tower/${floor}/auto`, { battles }, { "idempotency-key": key });
  const auto = async () => (await c.call("GET", "/me")).json().auto as AutoView | null;
  const code = (res: { json(): { error: { code: string } } }) => res.json().error.code;
  const stop = (id: string) => c.call("POST", `/auto/${id}/stop`);
  /** Marks floors as cleared without fighting, and sets every hero's level. */
  const prepare = async (highestFloor: number, hero: { level: number; xp?: number }) => {
    await t.db.player.updateMany({ data: { highestFloor } });
    await t.db.hero.updateMany({ data: { xp: 0, ...hero } });
  };

  it("needs a cleared floor and one of the offered sizes", async () => {
    expect(code(await start(1, 5))).toBe("FLOOR_LOCKED");
    await prepare(1, { level: 1 });
    for (const bad of [21, 0, 3, 2.5, -5]) expect((await start(1, bad)).statusCode).toBe(400);
    expect((await start(1, 20)).statusCode).toBe(201);
  });

  it("pays each battle when its last tick has passed, also while the player is away", async () => {
    await prepare(1, { level: 1 });
    expect((await start(1, 5)).statusCode).toBe(201);
    const running = (await auto())!;
    expect(running).toMatchObject({ status: "running", completed: 0, current: { index: 0 }, heroes: Array(4).fill(expect.objectContaining({ xp: 0 })) });
    expect((await c.me()).heroes.every((h) => h.status === "busy")).toBe(true);

    t.clock.advance(3600);
    const ended = (await auto())!;
    expect(ended).toMatchObject({ status: "ended", stopReason: "completed", completed: 5, current: null, estimate: null });
    const ticks = ended.battles.reduce((sum, b) => sum + b.ticks, 0);
    expect(new Date(ended.endedAt!).getTime() - new Date(ended.startedAt).getTime()).toBe((5 * 50 + ticks) * 100); // 5 seconds to gather before each battle.
    const me = await c.me();
    expect(me.heroes.every((h) => h.status === "ready")).toBe(true);
    expect(me.heroes.map((h) => [h.level, h.xp])).toEqual(Array(4).fill([2, 46])); // 4 × 40, then 36 one level over.
  });

  it("gives the same batch whether it is watched closely or not at all", async () => {
    await prepare(4, { level: 3 });
    const outcome = async (steps: number) => {
      await t.db.hero.updateMany({ data: { level: 3, xp: 0, injuredUntil: null } });
      t.seeds.push(4242);
      await start(4, 10);
      for (let i = 0; i < steps; i++) {
        // Long enough for all ten battles, so each run ends before the next one starts.
        t.clock.advance(480 / steps);
        await auto();
      }
      const { id, battles, heroes, stopReason, elapsedSeconds } = (await auto())!;
      await c.call("POST", `/auto/${id}/acknowledge`);
      return { battles, heroes, stopReason, elapsedSeconds };
    };
    expect(await outcome(60)).toEqual(await outcome(1));
  });

  it("a retried start returns the same batch, and two starts at once make one", async () => {
    await prepare(1, { level: 1 });
    const key = newKey();
    const results = await Promise.all([start(1, 5, key), start(1, 5, key), start(1, 5), start(1, 10)]);
    expect(await t.db.autoBatch.count()).toBe(1);
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(1);
    const winner = results.find((r) => r.statusCode === 201)!.json().auto.id;
    for (const r of results.filter((x) => x.statusCode === 200)) expect(r.json().auto.id).toBe(winner);
    for (const r of results.filter((x) => x.statusCode === 409)) expect(["AUTO_ACTIVE"]).toContain(code(r));
  });

  it("refuses a key reused for another size", async () => {
    await prepare(1, { level: 1 });
    const key = newKey();
    await start(1, 5, key);
    expect(code(await start(1, 10, key))).toBe("IDEMPOTENCY_CONFLICT");
  });

  it("many checks at the same moment pay each battle once", async () => {
    await prepare(1, { level: 1 });
    await start(1, 5);
    t.clock.advance(3600);
    await Promise.all(Array.from({ length: 6 }, () => c.call("GET", "/me")));
    expect((await c.me()).heroes.map((h) => [h.level, h.xp])).toEqual(Array(4).fill([2, 46]));
  });

  it("locks the squad while it runs", async () => {
    await prepare(1, { level: 1 });
    await start(1, 20);
    expect(code(await c.tower(2))).toBe("HERO_UNAVAILABLE");
    expect(code(await c.dungeon("easy", "dispatch"))).toBe("HERO_UNAVAILABLE");
    const slots = (await c.me()).heroes.map((h) => ({ slot: 3 - h.squadSlot!, heroId: h.id }));
    expect(code(await c.call("PUT", "/squad", { slots }))).toBe("AUTO_ACTIVE");
    t.clock.advance(3600);
    expect((await c.call("PUT", "/squad", { slots })).statusCode).toBe(200);
  });

  it("a manual stop finishes the battle under way, then frees the squad, and can be repeated", async () => {
    await prepare(1, { level: 1 });
    const { id } = (await start(1, 20)).json().auto;
    t.clock.advance(6); // 5 seconds to gather, then battle 1.
    expect((await stop(id)).json().auto).toMatchObject({ status: "stopping", completed: 0 });
    expect((await stop(id)).json().auto).toMatchObject({ status: "stopping", completed: 0 });
    expect((await c.me()).heroes.every((h) => h.status === "busy")).toBe(true);
    t.clock.advance(60);
    expect(await auto()).toMatchObject({ status: "ended", stopReason: "manual", completed: 1 });
    expect((await stop(id)).json().auto).toMatchObject({ status: "ended", stopReason: "manual", completed: 1 });
    expect((await stop("00000000-0000-4000-8000-000000000000")).statusCode).toBe(404);
  });

  it("a stop while the squad gathers ends the batch at once, without a battle", async () => {
    await prepare(1, { level: 1 });
    const { id } = (await start(1, 1)).json().auto;
    t.clock.advance(3);
    expect((await stop(id)).json().auto).toMatchObject({ status: "ended", stopReason: "manual", completed: 0, elapsedSeconds: 3 });
    expect((await c.me()).heroes.map((h) => [h.status, h.xp])).toEqual(Array(4).fill(["ready", 0]));
  });

  it("each hero loses experience by its own level on repeats", async () => {
    await prepare(1, { level: 1 });
    await t.db.hero.updateMany({ where: { templateId: "H01" }, data: { level: 6 } });
    await start(1, 1);
    t.clock.advance(60);
    expect((await auto())!.heroes.map((h) => h.xp)).toEqual([20, 40, 40, 40]);
  });

  it("Rhea fights in repeats only as the player's own hero", async () => {
    await prepare(5, { level: 6 });
    await start(5, 1);
    const row = await t.db.autoBatch.findFirstOrThrow();
    const { plan } = row.plan as unknown as { plan: { battle: { helper?: unknown } } };
    expect(plan.battle.helper).toBeUndefined();
  });

  it("a late stop for a finished batch never touches the next one", async () => {
    await prepare(1, { level: 1 });
    const a = (await start(1, 1)).json().auto.id;
    t.clock.advance(60);
    const [, started] = await Promise.all([stop(a), start(1, 20), stop(a)]);
    const b = started.json().auto.id;
    expect((await stop(a)).json().auto).toMatchObject({ id: a, status: "ended", stopReason: "completed" });
    expect(await auto()).toMatchObject({ id: b, status: "running" });
  });

  it("ends a batch that a rule change overtook, and frees the squad", async () => {
    await prepare(1, { level: 1 });
    const { id } = (await start(1, 20)).json().auto;
    t.clock.advance(12);
    const paid = (await auto())!.completed;
    const row = await t.db.autoBatch.findUniqueOrThrow({ where: { id } });
    const stored = row.plan as { plan: object };
    await t.db.autoBatch.update({ where: { id }, data: { plan: { ...stored, plan: { ...stored.plan, rules: "old" } } } });
    t.clock.advance(3600);
    expect(await auto()).toMatchObject({ status: "ended", stopReason: "updated", completed: paid });
    expect((await c.me()).heroes.every((h) => h.status === "ready")).toBe(true);
    expect((await c.call("GET", `/auto/${id}/battles/0`)).statusCode).toBe(404);
  });

  it("stops when someone falls in a win, and recovery counts from that moment", async () => {
    await prepare(4, { level: 2 });
    t.seeds.push(2); // On this seed Kaelen falls in the first battle, which is still won.
    await start(4, 20);
    const wait = infirmarySeconds(2, 1);
    t.clock.advance(100); // The battle lasts about 30 s; the player comes back later.
    const ended = (await auto())!;
    expect(ended).toMatchObject({ status: "ended", stopReason: "casualty", completed: 1 });
    const passed = 100 - ended.elapsedSeconds;
    const fallen = (await c.me()).heroes.find((h) => h.id === ended.battles[0]!.fallenHeroIds[0])!;
    expect(fallen.status).toBe("injured");
    expect(fallen.secondsRemaining).toBe(Math.ceil(wait - passed));
  });

  it("stops at a defeat and pays the smaller share", async () => {
    await prepare(5, { level: 1 });
    await start(5, 20);
    t.clock.advance(3600);
    expect(await auto()).toMatchObject({ stopReason: "defeat", completed: 1, heroes: Array(4).fill(expect.objectContaining({ xp: 90 })) });
  });

  it("does not start when every reserve is full", async () => {
    await prepare(1, { level: 20, xp: 3000 });
    expect(code(await start(1, 5))).toBe("RESERVES_FULL");
    // One point of room in one hero is enough, and the preview shows exactly that.
    await t.db.hero.updateMany({ where: { templateId: "H02" }, data: { xp: 2999 } });
    const preview = (await c.call("GET", "/tower/1/auto")).json();
    expect(preview.heroes.map((h: { xpPerWin: number }) => h.xpPerWin)).toEqual([0, 1, 0, 0]);
    expect((await start(1, 5)).statusCode).toBe(201);
  });

  it("never shows a result before it is due", async () => {
    await prepare(5, { level: 1 });
    const texts: string[] = [];
    // Two different futures must look the same from outside until the first battle ends.
    for (const seed of [11, 12]) {
      t.seeds.push(seed);
      const res = await start(5, 20);
      texts.push(JSON.stringify(res.json().auto.estimate.secondsRemaining));
      const { id } = res.json().auto;
      expect(res.body).not.toMatch(/seed|outcome":"(win|loss|timeout)/);
      expect((await c.call("GET", `/auto/${id}/battles/0`)).json()).toMatchObject({ live: true, ticks: 0, outcome: null });
      t.clock.advance(10);
      const live = (await c.call("GET", `/auto/${id}/battles/0`)).json();
      expect(live).toMatchObject({ live: true, outcome: null });
      expect(Math.max(...live.log.map((e: { t: number }) => e.t))).toBeLessThanOrEqual(50);
      expect(live.log.some((e: { type: string }) => e.type === "end")).toBe(false);
      expect((await c.call("GET", `/auto/${id}/battles/1`)).statusCode).toBe(409);
      t.clock.advance(3600);
      await auto();
      const done = (await c.call("GET", `/auto/${id}/battles/0`)).json();
      expect(done).toMatchObject({ live: false, outcome: "loss" });
      await t.db.hero.updateMany({ data: { level: 1, xp: 0, injuredUntil: null } });
    }
    expect(texts[0]).toBe(texts[1]);
  });

  it("previews time and experience, and keeps the summary until it is acknowledged", async () => {
    await prepare(1, { level: 6 });
    const preview = (await c.call("GET", "/tower/1/auto")).json();
    expect(preview.heroes.map((h: { xpEfficiencyPct: number }) => h.xpEfficiencyPct)).toEqual([50, 50, 50, 50]);
    expect(preview.secondsPerBattle.min).toBeGreaterThan(0);
    expect(preview.secondsPerBattle.max).toBeGreaterThanOrEqual(preview.secondsPerBattle.min);
    const { id } = (await start(1, 1)).json().auto;
    expect((await c.call("POST", `/auto/${id}/acknowledge`)).statusCode).toBe(404);
    t.clock.advance(600);
    expect((await auto())?.id).toBe(id);
    expect((await c.call("POST", `/auto/${id}/acknowledge`)).statusCode).toBe(204);
    expect(await auto()).toBeNull();
  });

  it("is private to its account", async () => {
    await prepare(1, { level: 1 });
    const { id } = (await start(1, 1)).json().auto;
    const other = client(t.app, await register(t.app));
    expect((await other.call("GET", `/auto/${id}/battles/0`)).statusCode).toBe(404);
    expect((await other.call("POST", `/auto/${id}/stop`)).statusCode).toBe(404);
  });
});
