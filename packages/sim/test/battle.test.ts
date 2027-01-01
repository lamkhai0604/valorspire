import { describe, expect, it } from "vitest";
import { BattleInputError, ENGINE_VERSION, runBattle, summarizeForDispatch, type BattleEvent, type BattleInput } from "../src/index.ts";
import { enemyRank } from "../src/formation.ts";
import { input, member, normal, T } from "./fixtures.ts";

const standard = (seed = 1): BattleInput =>
  input(
    [member("brawler", 0), member("brawler", 1), member("archer", 2), member("healer", 3)],
    normal([["grunt", 0], ["grunt", 1], ["grunt", 2], ["archer", 3]]),
    seed,
  );

const targetsOf = (log: BattleEvent[], src: string): string[] =>
  log.flatMap((e) => ((e.type === "attack" || e.type === "skill") && e.src === src ? [e.dst] : []));

describe("determinism", () => {
  it("same input gives the identical result, log and hash", () => {
    const a = runBattle(standard(77));
    const b = runBattle(structuredClone(standard(77)));
    expect(b).toEqual(a);
    expect(b.hash).toBe(a.hash);
  });

  it("different seeds change the battle when crits are possible", () => {
    const hashes = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => runBattle(standard(s)).hash));
    expect(hashes.size).toBeGreaterThan(1);
  });

  it("does not mutate its input", () => {
    const i = standard(5);
    const before = structuredClone(i);
    runBattle(i);
    expect(i).toEqual(before);
  });

  it("records engine version, data version and seed in the header", () => {
    const r = runBattle(standard(9));
    expect(r.header).toEqual({
      engineVersion: ENGINE_VERSION,
      dataVersion: "test",
      seed: 9,
      encounterId: "test-normal",
      mode: "normal",
      formation: "2-2",
      ticksPerSecond: 10,
      helperId: null,
      helperJoinAtTick: null,
      requireSquadSurvivor: false,
    });
  });

  it("golden battle: hash is unchanged for this engine version (bump ENGINE_VERSION if this must change)", () => {
    const r = runBattle(standard(2026));
    expect({ engine: r.header.engineVersion, outcome: r.outcome, ticks: r.ticks, hash: r.hash }).toMatchInlineSnapshot(`
      {
        "engine": "0.16.0",
        "hash": "1527cc6c03bc86",
        "outcome": "win",
        "ticks": 50,
      }
    `);
  });

  it("dispatch and live give the same result", () => {
    const live = runBattle(standard(31));
    const sent = summarizeForDispatch(standard(31));
    expect(sent).toEqual({
      outcome: live.outcome,
      reason: live.reason,
      ticks: live.ticks,
      wavesCleared: live.wavesCleared,
      fallenHeroIds: live.fallenHeroIds,
      hash: live.hash,
    });
  });
});

describe("formation and targeting", () => {
  it("melee enemies hit the front row while it stands", () => {
    const r = runBattle(input([member("wall", 0), member("glass", 2)], normal([["brawler", 0]], 200)));
    expect(new Set(targetsOf(r.log, "E0-0"))).toEqual(new Set(["A0"]));
  });

  it("putting a fragile hero in front instead of behind changes the result", () => {
    const enemies = normal([["brawler", 0], ["brawler", 1]], 600);
    const behind = runBattle(input([member("wall", 1), member("glass", 2)], enemies));
    const infront = runBattle(input([member("glass", 0), member("wall", 1)], enemies));
    expect(behind.fallenHeroIds).not.toContain("glass");
    expect(infront.fallenHeroIds).toContain("glass");
    expect(infront.hash).not.toBe(behind.hash);
  });

  it("melee falls through to the back row once the front row is down", () => {
    const r = runBattle(input([member("pebble", 0), member("wall", 2)], normal([["brawler", 0]], 300)));
    const targets = targetsOf(r.log, "E0-0");
    expect(targets[0]).toBe("A0");
    expect(targets).toContain("A2");
  });

  it("assassins go for the back row", () => {
    const r = runBattle(input([member("wall", 0), member("glass", 2)], normal([["assassin", 0]], 200)));
    expect(targetsOf(r.log, "E0-0")[0]).toBe("A2");
  });

  it("ranged units may hit the back row directly", () => {
    const r = runBattle(
      input([member("archer", 2)], { ...normal([["wall", 0], ["pebble", 3]], 200) }),
    );
    // nearest still prefers the lowest slot, so the archer first hits the front wall
    expect(targetsOf(r.log, "A2")[0]).toBe("E0-0");
  });
});

describe("skills", () => {
  it("aoe hits every living enemy", () => {
    const r = runBattle(input([member("wall", 0), member("bomber", 2)], normal([["wall", 0], ["wall", 1], ["wall", 4]], 100)));
    const nova = r.log.filter((e) => e.type === "skill" && e.skill === "nova");
    expect(new Set(nova.map((e) => (e.type === "skill" ? e.dst : "")))).toEqual(new Set(["E0-0", "E0-1", "E0-4"]));
  });

  it("healing never pushes HP above max", () => {
    const r = runBattle(input([member("wall", 0), member("healer", 3)], normal([["wall", 0]], 200)));
    const heals = r.log.filter((e) => e.type === "heal");
    expect(heals.length).toBeGreaterThan(0);
    for (const h of heals) if (h.type === "heal") expect(h.value).toBeGreaterThanOrEqual(0);
    for (const a of r.allies) expect(a.hp).toBeLessThanOrEqual(a.maxHp);
  });

  it("heals the most hurt ally and reports overheal", () => {
    const r = runBattle(input([member("brawler", 0), member("healer", 3)], normal([["brawler", 0]], 300)));
    const firstHeal = r.log.find((e) => e.type === "heal");
    expect(firstHeal).toBeDefined();
    if (firstHeal?.type === "heal") {
      expect(firstHeal.dst).toBe("A0");
      expect(firstHeal.value + firstHeal.overheal).toBe(40);
    }
  });
});

describe("outcomes", () => {
  it("dead units are never targeted again", () => {
    const r = runBattle(standard(3));
    const deadAt = new Map<string, number>();
    for (const e of r.log) {
      if (e.type === "death") deadAt.set(e.unit, e.t);
      if ((e.type === "attack" || e.type === "skill" || e.type === "heal") && deadAt.has(e.dst)) {
        throw new Error(`${e.dst} was targeted after dying`);
      }
    }
    expect(deadAt.size).toBeGreaterThan(0);
  });

  it("losing sends every fallen hero to the result", () => {
    const r = runBattle(input([member("brawler", 0), member("archer", 2)], normal([["brute", 0]])));
    expect(r.outcome).toBe("loss");
    expect([...r.fallenHeroIds].sort()).toEqual(["archer", "brawler"]);
    expect(r.allies.every((a) => !a.alive && a.hp === 0)).toBe(true);
  });

  it("normal battle that runs out of time is a timeout", () => {
    const r = runBattle(input([member("wall", 0)], normal([["wall", 0]], 50)));
    expect(r.outcome).toBe("timeout");
    expect(r.ticks).toBe(50);
    expect(r.log.at(-1)).toEqual({ t: 50, type: "end", outcome: "timeout", reason: "timeLimit" });
  });

  it("survival: outlasting the timer is a win", () => {
    const r = runBattle(
      input([member("wall", 0)], {
        id: "s",
        mode: "survival",
        timeLimitTicks: 100,
        waves: [{ enemies: [{ templateId: "wall", slot: 0, level: 1 }] }],
      }),
    );
    expect(r.outcome).toBe("win");
    expect(r.ticks).toBe(100);
    expect(r.wavesCleared).toBe(0);
  });

  it("survival: waves spawn on schedule and early when the field is cleared", () => {
    const r = runBattle(
      input([member("brawler", 0), member("archer", 2)], {
        id: "s",
        mode: "survival",
        timeLimitTicks: 2000,
        waves: [
          { enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
          { atTick: 1500, enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
          { atTick: 1800, enemies: [{ templateId: "pebble", slot: 1, level: 1 }] },
        ],
      }),
    );
    const spawns = r.log.filter((e) => e.type === "spawn");
    expect(spawns.map((s) => s.wave)).toEqual([0, 1, 2]);
    expect(spawns[0]!.t).toBe(0);
    expect(spawns[1]!.t).toBeLessThan(1500);
    expect(r.outcome).toBe("win");
    expect(r.wavesCleared).toBe(3);
  });

  it("survival: being wiped out is a loss", () => {
    const r = runBattle(
      input([member("brawler", 0)], {
        id: "s",
        mode: "survival",
        timeLimitTicks: 1000,
        waves: [{ enemies: [{ templateId: "brute", slot: 0, level: 1 }] }],
      }),
    );
    expect(r.outcome).toBe("loss");
  });

  it("level and stars make a hero stronger", () => {
    const foe = normal([["brawler", 0]]);
    foe.waves[0]!.enemies[0]!.level = 3;
    const weak = runBattle(input([member("brawler", 0, 1, 1)], foe));
    const strong = runBattle(input([member("brawler", 0, 10, 5)], foe));
    expect(weak.outcome).not.toBe("win");
    expect(strong.outcome).toBe("win");
  });
});

describe("damage spread and crits", () => {
  const swings = (critPerMille: number) => {
    const hits: Array<{ value: number; crit: boolean }> = [];
    for (let seed = 0; seed < 40; seed++) {
      const i = input([member("brawler", 0)], { ...normal([["wall", 0]]), timeLimitTicks: 1000 }, seed);
      i.heroes = { ...i.heroes, brawler: { ...T.brawler, stats: { ...T.brawler.stats, atk: 200, critPerMille } } };
      for (const e of runBattle(i).log) if (e.type === "attack" && e.src === "A0") hits.push(e);
    }
    return hits;
  };

  it("keeps every hit within 10% of the formula, reaches both ends and averages out", () => {
    const values = swings(0).map((h) => h.value);
    expect(Math.min(...values)).toBe(180);
    expect(Math.max(...values)).toBe(220);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(Math.abs(mean - 200)).toBeLessThan(1);
  });

  it("crits deal 150% on top of the spread, about as often as the stat says", () => {
    const hits = swings(50);
    const crits = hits.filter((h) => h.crit);
    for (const c of crits) expect(c.value).toBeGreaterThanOrEqual(270);
    for (const c of crits) expect(c.value).toBeLessThanOrEqual(330);
    expect(crits.length / hits.length).toBeGreaterThan(0.035);
    expect(crits.length / hits.length).toBeLessThan(0.065);
  });
});

describe("survival waves (review SIM-01, SIM-02)", () => {
  // Reviewer's reproduction: one grunt against brutes; nobody dies within 3 ticks.
  const overlapping = (limit: number) =>
    input([member("grunt", 0)], {
      id: "s",
      mode: "survival",
      timeLimitTicks: limit,
      waves: [0, 2, 2].map((at, i) => ({ ...(i > 0 ? { atTick: at } : {}), enemies: [{ templateId: "brute", slot: 0, level: 1 }] })),
    });

  it.each([3, 2])("limit %i: no wave counts as cleared while its enemies live", (limit) => {
    const r = runBattle(overlapping(limit));
    expect(r.log.some((e) => e.type === "death")).toBe(false);
    expect(r.wavesCleared).toBe(0);
  });

  it.each([3, 2])("limit %i: waves sharing a tick spawn together, also on the final tick", (limit) => {
    const r = runBattle(overlapping(limit));
    expect(r.log.filter((e) => e.type === "spawn").map((e) => e.t)).toEqual([0, 2, 2]);
    expect(runBattle(overlapping(limit))).toEqual(r);
  });

  it("waves scheduled at tick 0 arrive with the first wave", () => {
    const i = overlapping(5);
    i.encounter.waves[1]!.atTick = 0;
    const r = runBattle(i);
    expect(r.log.filter((e) => e.type === "spawn").map((e) => [e.t, e.wave])).toEqual([[0, 0], [0, 1], [2, 2]]);
  });

  it("counts only waves whose own enemies are dead when overlapping waves die out of order", () => {
    // Wave 0 is a wall in the back row that a melee brawler cannot reach while the front row stands;
    // wave 1 (a pebble in the front row) arrives on top of it and dies first.
    const r = runBattle(
      input([member("brawler", 0)], {
        id: "s",
        mode: "survival",
        timeLimitTicks: 100,
        waves: [
          { enemies: [{ templateId: "wall", slot: 3, level: 1 }] },
          { atTick: 5, enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
        ],
      }),
    );
    const deaths = r.log.filter((e) => e.type === "death").map((e) => (e.type === "death" ? e.unit : ""));
    expect(deaths).toEqual(["E1-0"]);
    expect(r.wavesCleared).toBe(1);
    expect(r.outcome).toBe("win");
  });

  it("the early-spawn rule still brings one wave on the next tick after a clear", () => {
    const r = runBattle(
      input([member("brawler", 0)], {
        id: "s",
        mode: "survival",
        timeLimitTicks: 500,
        waves: [
          { enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
          { atTick: 400, enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
          { atTick: 450, enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
        ],
      }),
    );
    const spawns = r.log.filter((e) => e.type === "spawn").map((e) => e.t);
    expect(spawns).toEqual([0, 11, 21]);
    expect(r.wavesCleared).toBe(3);
  });
});

describe("last tick", () => {
  // pebble: 1 HP, acts every 10 ticks. wall: huge HP, 0 attack (still deals the minimum 1).
  it("normal: killing the last enemy on the final tick is a win, not a timeout", () => {
    const r = runBattle(input([member("brawler", 0)], normal([["pebble", 0]], 10)));
    expect([r.outcome, r.reason, r.ticks]).toEqual(["win", "allEnemiesDown", 10]);
    expect(runBattle(input([member("brawler", 0)], normal([["pebble", 0]], 9))).outcome).toBe("timeout");
  });

  it("survival: the last hero falling on the final tick is a loss, not a win", () => {
    const enc = { id: "s", mode: "survival" as const, timeLimitTicks: 10, waves: [{ enemies: [{ templateId: "wall", slot: 0, level: 1 }] }] };
    const r = runBattle(input([member("pebble", 0)], enc));
    expect([r.outcome, r.reason, r.ticks]).toEqual(["loss", "alliesDown", 10]);
    const longer = runBattle(input([member("wall", 0)], enc));
    expect([longer.outcome, longer.reason]).toEqual(["win", "timeLimit"]);
  });
});

describe("helper ally (floor 5)", () => {
  const withHelper = (joinAtTick: number, require?: boolean): BattleInput => {
    const i = input([member("pebble", 0)], normal([["brawler", 0]], 600));
    i.helper = { member: { templateId: "wall", level: 1, stars: 1 }, joinAtTick };
    if (require !== undefined) i.requireSquadSurvivor = require;
    return i;
  };

  it("joins at its tick, stands in the back row and is recorded in the header", () => {
    const r = runBattle(withHelper(5));
    const join = r.log.find((e) => e.type === "join");
    expect(join).toEqual({ t: 5, type: "join", unit: "H", templateId: "wall" });
    expect(r.header.helperId).toBe("wall");
    expect(r.header.helperJoinAtTick).toBe(5);
    // the melee enemy still has to hit the front-row pebble first
    expect(targetsOf(r.log, "E0-0")[0]).toBe("A0");
  });

  it("owner decision: when the squad falls, the helper fights on and its win counts", () => {
    const i = input([member("pebble", 0)], normal([["grunt", 0]], 600));
    i.helper = { member: { templateId: "archer", level: 1, stars: 1 }, joinAtTick: 0 };
    const r = runBattle(i);
    expect(r.allies[0]!.alive).toBe(false);
    expect([r.outcome, r.reason]).toEqual(["win", "allEnemiesDown"]);
    expect(r.helper?.alive).toBe(true);
    expect(r.fallenHeroIds).toEqual(["pebble"]);
  });

  it("owner decision applies to survival too: the helper outlasting the timer is a win", () => {
    const i = input([member("pebble", 0)], { id: "s", mode: "survival", timeLimitTicks: 200, waves: [{ enemies: [{ templateId: "brawler", slot: 0, level: 1 }] }] });
    i.helper = { member: { templateId: "wall", level: 1, stars: 1 }, joinAtTick: 0 };
    const r = runBattle(i);
    expect(r.fallenHeroIds).toEqual(["pebble"]);
    expect([r.outcome, r.reason]).toEqual(["win", "timeLimit"]);
  });

  it("a squad wiped out before the helper arrives is a loss", () => {
    const i = input([member("pebble", 0)], normal([["grunt", 0]], 600));
    i.helper = { member: { templateId: "brute", level: 1, stars: 1 }, joinAtTick: 15 };
    expect([runBattle(i).outcome, runBattle(i).reason]).toEqual(["loss", "alliesDown"]);
  });

  it("losing the squad and the helper is still a loss", () => {
    const i = input([member("pebble", 0)], normal([["brute", 0]]));
    i.helper = { member: { templateId: "pebble", level: 1, stars: 1 }, joinAtTick: 0 };
    expect(runBattle(i).reason).toBe("alliesDown");
  });

  it("requireSquadSurvivor true keeps the stricter rule available", () => {
    const r = runBattle(withHelper(0, true));
    expect([r.outcome, r.reason]).toEqual(["loss", "squadDown"]);
    expect(r.helper?.alive).toBe(true);
    expect(r.header.requireSquadSurvivor).toBe(true);
  });

  it("is never sent to the infirmary list", () => {
    const i = input([member("brawler", 0)], normal([["brute", 0]]));
    i.helper = { member: { templateId: "archer", level: 1, stars: 1 }, joinAtTick: 0 };
    const r = runBattle(i);
    expect(r.outcome).toBe("loss");
    expect(r.helper?.alive).toBe(false);
    expect(r.fallenHeroIds).toEqual(["brawler"]);
  });

  it("owner decision 2026-12-27: a helper can arrive with a later wave, even when that wave comes early", () => {
    const i = input([member("brawler", 0)], {
      id: "s",
      mode: "survival",
      timeLimitTicks: 500,
      waves: [
        { enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
        { atTick: 400, enemies: [{ templateId: "pebble", slot: 0, level: 1 }] },
      ],
    });
    i.helper = { member: { templateId: "wall", level: 1, stars: 1 }, joinAtTick: 400, joinWithWave: 1 };
    const r = runBattle(i);
    const spawn = r.log.find((e) => e.type === "spawn" && e.wave === 1)!;
    const join = r.log.find((e) => e.type === "join")!;
    expect(spawn.t).toBe(11);
    expect(join.t).toBe(spawn.t);
    // In the log the wave comes first, so the helper sees it arrive.
    expect(r.log.indexOf(join)).toBeGreaterThan(r.log.indexOf(spawn));
  });

  it("rejects joinWithWave outside survival or past the last wave", () => {
    const a = withHelper(0);
    a.helper!.joinWithWave = 0;
    expect(() => runBattle(a)).toThrow(BattleInputError);
    const b = input([member("brawler", 0)], { id: "s", mode: "survival", timeLimitTicks: 100, waves: [{ enemies: [{ templateId: "pebble", slot: 0, level: 1 }] }] });
    b.helper = { member: { templateId: "wall", level: 1, stars: 1 }, joinAtTick: 50, joinWithWave: 1 };
    expect(() => runBattle(b)).toThrow(BattleInputError);
  });

  it("rejects an unknown helper or one that joins after the time limit", () => {
    const a = withHelper(0);
    a.helper!.member.templateId = "nobody";
    expect(() => runBattle(a)).toThrow(BattleInputError);
    const b = withHelper(601);
    expect(() => runBattle(b)).toThrow(BattleInputError);
  });
});

describe("log detail", () => {
  it("each hit and heal records the target's HP afterwards, consistent with the values", () => {
    const r = runBattle(standard(11));
    const hp = new Map<string, number>();
    for (const a of r.allies) hp.set(a.uid, a.maxHp);
    for (const e of r.log) {
      if (e.type === "attack" || e.type === "skill") {
        const before = hp.get(e.dst);
        if (before !== undefined) expect(e.hp).toBe(Math.max(0, before - e.value));
        hp.set(e.dst, e.hp);
      } else if (e.type === "heal") {
        expect(e.hp).toBe(hp.get(e.dst)! + e.value);
        hp.set(e.dst, e.hp);
      }
    }
    for (const a of r.allies) expect(hp.get(a.uid)).toBe(a.hp);
  });

  it("a death comes right after the hit that caused it", () => {
    const r = runBattle(standard(4));
    r.log.forEach((e, i) => {
      if (e.type === "death") {
        const prev = r.log[i - 1]!;
        expect(prev.type === "attack" || prev.type === "skill").toBe(true);
        if (prev.type === "attack" || prev.type === "skill") expect([prev.dst, prev.hp]).toEqual([e.unit, 0]);
      }
    });
  });
});

describe("input validation", () => {
  const ok = () => standard(1);
  const bad: Array<[string, (i: BattleInput) => void]> = [
    ["negative seed", (i) => void (i.seed = -1)],
    ["fractional seed", (i) => void (i.seed = 1.5)],
    ["seed above 32 bits", (i) => void (i.seed = 2 ** 32)],
    ["empty squad", (i) => void (i.squad = [])],
    ["five heroes", (i) => void i.squad.push(member("brawler", 3))],
    ["duplicate slot", (i) => void (i.squad[1]!.slot = 0)],
    ["slot out of range", (i) => void (i.squad[0]!.slot = 4)],
    ["level 0", (i) => void (i.squad[0]!.level = 0)],
    ["seven stars", (i) => void (i.squad[0]!.stars = 7)],
    ["unknown rarity", (i) => void (i.heroes = { ...i.heroes, brawler: { ...i.heroes["brawler"]!, rarity: "mythic" as "epic" } })],
    ["unknown hero", (i) => void (i.squad[0]!.templateId = "nobody")],
    ["unknown enemy", (i) => void (i.encounter.waves[0]!.enemies[0]!.templateId = "nobody")],
    ["no waves", (i) => void (i.encounter.waves = [])],
    ["two waves in normal mode", (i) => void i.encounter.waves.push(i.encounter.waves[0]!)],
    ["zero time limit", (i) => void (i.encounter.timeLimitTicks = 0)],
    ["enemy slot 10", (i) => void (i.encounter.waves[0]!.enemies[0]!.slot = 10)],
    ["missing data version", (i) => void (i.dataVersion = "")],
  ];
  it.each(bad)("rejects %s", (_name, breakIt) => {
    const i = ok();
    breakIt(i);
    expect(() => runBattle(i)).toThrow(BattleInputError);
  });

  it("rejects a template whose rule uses a missing skill", () => {
    const i = ok();
    i.heroes = { ...i.heroes, brawler: { ...T.brawler, rules: [{ when: [], do: { type: "useSkill" } }] } };
    expect(() => runBattle(i)).toThrow(/does not have/);
  });

  it("accepts the standard fixture", () => {
    expect(() => runBattle(ok())).not.toThrow();
  });
});

describe("large survival waves", () => {
  it("a wave can hold ten enemies; slots 6-7 stand in front and 8-9 behind", () => {
    const enemies = Array.from({ length: 10 }, (_, slot) => ({ templateId: "wall", slot, level: 1 }));
    const r = runBattle(input([member("archer", 0)], { id: "s", mode: "survival", timeLimitTicks: 30, waves: [{ enemies }] }));
    expect(r.log.find((e) => e.type === "spawn")).toMatchObject({ wave: 0, units: enemies.map((e) => `E0-${e.slot}`) });
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(enemyRank)).toEqual([0, 0, 0, 1, 1, 1, 0, 0, 1, 1]);
  });
});
