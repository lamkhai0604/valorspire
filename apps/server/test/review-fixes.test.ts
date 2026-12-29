/**
 * Regressions for review findings SRV-01, SRV-02 and SRV-03 on PR #2:
 * stored battles and pending payouts must not depend on live game data.
 */
import type { BattleInput } from "@valorspire/sim";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { infirmarySeconds } from "../src/rules.ts";
import { replayStoredBattle } from "../src/services/battles.ts";
import { TEST_DATABASE_URL, body, client, makeApp, newKey, register, type TestApp } from "./helpers.ts";

describe.skipIf(!TEST_DATABASE_URL)("battles survive game data changes", () => {
  let t: TestApp;
  let c: ReturnType<typeof client>;
  beforeEach(async () => {
    t = await makeApp({ mutableData: true });
    c = client(t.app, await register(t.app));
  });
  afterEach(async () => t.close());

  it("SRV-01: floor 5 re-runs from the stored record alone after live data changes", async () => {
    for (let f = 1; f <= 4; f++) await c.tower(f);
    t.clock.advance(infirmarySeconds(3, 1)); // Rest anyone who fell on floor 4.
    await t.db.hero.updateMany({ data: { level: 6 } });
    t.seeds.push(31337);
    const { battle } = body(await c.tower(5));
    expect(battle.result?.outcome).toBe("win");

    // Content update after the battle: encounter, enemies, helper and starter templates all change.
    const f5 = t.data.floors[4]!;
    f5.encounter.timeLimitTicks = 50;
    f5.encounter.waves[0]!.enemies[0]!.level = 99;
    f5.helper = { member: { templateId: "H08", level: 9, stars: 5 }, joinAtTick: 0 };
    for (const e of Object.values(t.data.enemies)) e.stats.hp *= 10;
    for (const h of Object.values(t.data.heroes)) h.stats.atk = 1;

    const row = await t.db.battle.findUniqueOrThrow({ where: { id: battle.id } });
    const stored = row.input as unknown as BattleInput;
    expect(stored.encounter.timeLimitTicks).toBe(1200);
    expect(stored.helper?.member.templateId).toBe("H05");
    expect(Object.keys(stored.enemies).sort()).toEqual(["E07", "M02", "M03", "M04", "M06", "M07"]);
    expect(Object.keys(stored.heroes)).toContain("H05");
    expect(Object.keys(stored.heroes)).toHaveLength(5);

    const replay = replayStoredBattle(row);
    expect(replay.outcome).toBe(row.outcome);
    expect(replay.log).toEqual(row.log);
    expect(replay.hash).toBe(row.hash);
    expect(replay.header).toEqual(row.header);
  });

  it("SRV-02: a dispatch pays the reward fixed at start even if the difficulty's reward changes", async () => {
    const { battle } = body(await c.dungeon("normal", "dispatch"));
    t.data.dungeons[0]!.difficulties[1]!.reward = { gold: 9999, ore: 9999 };
    t.clock.advance(900);
    expect(body(await c.claim(battle.id)).battle.reward).toEqual({ gold: 150, ore: 30, shards: 0, firstClear: false, gachaUnlocked: false, souls: [], joined: [], heroes: [] });
    expect((await c.me()).resources).toEqual({ gold: 150, ore: 30 });
  });

  it("SRV-02: a dispatch still pays once if its difficulty is removed before the claim", async () => {
    const { battle } = body(await c.dungeon("normal", "dispatch"));
    t.data.dungeons[0]!.difficulties.splice(1, 1);
    t.clock.advance(900);
    const results = await Promise.all([c.claim(battle.id), c.claim(battle.id)]);
    expect(results.map((r) => r.statusCode)).toEqual([200, 200]);
    expect(results.filter((r) => body(r).alreadyClaimed === false)).toHaveLength(1);
    expect(body(await c.claim(battle.id)).alreadyClaimed).toBe(true);
    expect((await c.me()).resources).toEqual({ gold: 150, ore: 30 });
  });

  it("SRV-03: the full header is the same on live start, retry and GET", async () => {
    for (let f = 1; f <= 4; f++) await c.tower(f);
    t.clock.advance(infirmarySeconds(3, 1)); // Rest anyone who fell on floor 4.
    const key = newKey();
    const live = body(await c.tower(5, key)).battle;
    const retry = body(await c.tower(5, key)).battle;
    const got = (await c.battle(live.id)).json();
    const header = live.result!.header as unknown as Record<string, unknown>;
    expect(Object.keys(header).sort()).toEqual(
      ["dataVersion", "encounterId", "engineVersion", "formation", "helperId", "helperJoinAtTick", "mode", "requireSquadSurvivor", "seed", "ticksPerSecond"],
    );
    expect(header["helperId"]).toBe("H05");
    expect(retry.result!.header).toEqual(header);
    expect(got.result.header).toEqual(header);
  });

  it("SRV-03: a dispatch hides everything before return, then GET and claim show the same full header", async () => {
    const { battle } = body(await c.dungeon("hard", "dispatch"));
    expect(battle.result).toBeNull();
    expect((await c.battle(battle.id)).json().result).toBeNull();
    t.clock.advance(1800);
    const revealed = (await c.battle(battle.id)).json();
    const claimed = body(await c.claim(battle.id)).battle;
    const row = await t.db.battle.findUniqueOrThrow({ where: { id: battle.id } });
    expect(revealed.result.header).toEqual(row.header);
    expect(claimed.result!.header).toEqual(row.header);
    expect(replayStoredBattle(row).header).toEqual(row.header);
    expect(revealed.result.header.mode).toBe("normal");
  });
});
