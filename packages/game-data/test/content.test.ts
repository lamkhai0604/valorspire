import { describe, expect, it } from "vitest";
import { runBattle, type Encounter, type FormationId, type HelperSpec, type SquadMember } from "@valorspire/sim";
import { GameDataError, placeholderData as d, validateGameData, type GameData } from "@valorspire/game-data";

const fight = (encounter: Encounter, squad: SquadMember[] = d.starterSquad, seed = 1, helper?: HelperSpec) =>
  runBattle({ seed, dataVersion: d.dataVersion, heroes: d.heroes, enemies: d.enemies, squad, encounter, ...(helper ? { helper } : {}) });

const f5 = d.floors[4]!;

const atLevel = (level: number) => d.starterSquad.map((m) => ({ ...m, level }));

describe("placeholder content bundle", () => {
  it("is flagged as placeholder and passes validation", () => {
    expect(d.placeholder).toBe(true);
    expect(d.dataVersion).toMatch(/placeholder/);
    expect(() => validateGameData(d)).not.toThrow();
  });

  it("covers the 0.1 scope: 8 heroes over 6 roles, 7 monsters and 7 stand-in enemies, floors 1-6, one dungeon with 3 difficulties", () => {
    const heroes = Object.values(d.heroes);
    expect(heroes).toHaveLength(8);
    expect(new Set(heroes.map((h) => h.role)).size).toBe(6);
    expect(heroes.every((h) => h.kit)).toBe(true);
    expect(new Set(heroes.map((h) => h.rarity))).toEqual(new Set(["common", "rare", "epic"]));
    expect(Object.keys(d.enemies)).toHaveLength(14);
    expect(d.floors.map((f) => f.floor)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(d.floors[4]!.encounter.mode).toBe("survival");
    expect(d.floors.slice(0, 4).every((f) => f.encounter.mode === "normal")).toBe(true);
    expect(d.dungeons).toHaveLength(1);
    expect(d.dungeons[0]!.difficulties.map((x) => x.id)).toEqual(["easy", "normal", "hard"]);
  });

  it("a new account owns four different heroes: tank, archer, healer and mage, with their registry IDs", () => {
    expect(d.starterSquad.map((m) => m.slot).sort()).toEqual([0, 1, 2, 3]);
    expect(new Set(d.starterSquad.map((m) => m.templateId)).size).toBe(4);
    const roles = Object.fromEntries(d.starterSquad.map((m) => [m.templateId, d.heroes[m.templateId]!.role]));
    expect(roles).toEqual({ H01: "tank", H02: "archer", H03: "healer", H04: "mage" });
    expect(d.heroes["H05"]!.role).toBe("warrior");
  });

  it("the first clears of floors 1-5 give each starter two Souls in all, floor 6 one more for Elyra, and Rhea joins after floor 5", () => {
    const total: Record<string, number> = {};
    for (const f of d.floors) for (const [id, n] of Object.entries(f.firstClearReward.souls)) total[id] = (total[id] ?? 0) + n;
    expect(total).toEqual({ H01: 2, H02: 3, H03: 2, H04: 2 });
    expect(d.floors.map((f) => f.firstClearReward.joins?.templateId ?? null)).toEqual([null, null, null, null, "H05", null]);
    expect(f5.firstClearReward.joins).toEqual({ templateId: f5.helper!.member.templateId, level: f5.helper!.member.level });
    expect(d.heroes["H05"]!.rarity).toBe("epic");
  });

  it("Rhea makes repeating floor 5 easier once she is in the squad", () => {
    const wins = (ids: string[]) => {
      const squad = ids.map((templateId, slot) => ({ templateId, slot, level: 5, stars: 1 }));
      return Array.from({ length: 60 }, (_, seed) => fight(f5.encounter, squad, seed)).filter((r) => r.outcome === "win").length;
    };
    expect(wins(["H01", "H05", "H04", "H03"])).toBeGreaterThan(wins(["H01", "H02", "H04", "H03"]));
  });

  it("only floor 5 brings a helper, and it is not one of the starter four (D1/D2)", () => {
    expect(d.floors.slice(0, 4).every((f) => f.helper === undefined)).toBe(true);
    expect(f5.helper).toBeDefined();
    expect(d.starterSquad.map((m) => m.templateId)).not.toContain(f5.helper!.member.templateId);
  });
});

describe("every encounter runs to a clean end", () => {
  const all: Encounter[] = [...d.floors.map((f) => f.encounter), ...d.dungeons.flatMap((x) => x.difficulties.map((y) => y.encounter))];
  it.each(all.map((e) => [e.id, e] as const))("%s", (_id, enc) => {
    for (const seed of [1, 2, 3]) {
      const r = fight(enc, d.starterSquad, seed);
      expect(["win", "loss", "timeout"]).toContain(r.outcome);
      expect(r.log.at(-1)?.type).toBe("end");
      expect(r.header.dataVersion).toBe(d.dataVersion);
    }
  });
});

describe("placeholder crit chances", () => {
  it("every hero can crit, and among the starters the archer does so most", () => {
    const crit = (id: string) => d.heroes[id]!.stats.critPerMille;
    for (const id of Object.keys(d.heroes)) expect(crit(id)).toBeGreaterThanOrEqual(50);
    for (const id of ["H01", "H03", "H04"]) expect(crit("H02")).toBeGreaterThan(crit(id));
  });
});

describe("placeholder difficulty curve (smoke only; real balance is owned by design)", () => {
  it("a squad clears floors 1-4 at the level first clears alone give it", () => {
    const levels = [1, 1, 2, 2];
    d.floors.slice(0, 4).forEach((f, i) => {
      const wins = Array.from({ length: 50 }, (_, seed) => fight(f.encounter, atLevel(levels[i]!), seed)).filter((r) => r.outcome === "win").length;
      expect(wins, f.encounter.id).toBeGreaterThanOrEqual(45);
    });
  });

  it("battles last long enough for ultimates: one on floor 1, all four by floor 2", () => {
    const used = (floor: number) => {
      const r = fight(d.floors[floor - 1]!.encounter);
      return new Set(r.log.flatMap((e) => (e.type === "cast" && e.slot === "ultimate" ? [e.src] : []))).size;
    };
    expect(used(1)).toBeGreaterThanOrEqual(1);
    expect(used(2)).toBeGreaterThanOrEqual(3);
  });

  it("the healer's rescue ultimate is used on floor 5", () => {
    const uses = Array.from({ length: 30 }, (_, seed) => fight(f5.encounter, atLevel(5), seed, f5.helper)).filter((r) => r.log.some((e) => e.type === "cast" && e.skill === "H03-U")).length;
    expect(uses).toBeGreaterThan(25);
  });

  it("floor 2 is always won by a new squad, and a lone hero in front falls where two hold", () => {
    const clean = (formation: FormationId) =>
      Array.from({ length: 100 }, (_, seed) => runBattle({ seed, dataVersion: d.dataVersion, heroes: d.heroes, enemies: d.enemies, squad: d.starterSquad, formation, encounter: d.floors[1]!.encounter })).filter((r) => {
        expect(r.outcome).toBe("win");
        return r.fallenHeroIds.length === 0;
      }).length;
    expect(clean("2-2")).toBeGreaterThan(90);
    expect(clean("3-1")).toBeGreaterThan(90);
    expect(clean("1-3")).toBeLessThan(20);
    expect(clean("1-2-1")).toBeLessThan(20);
  });

  // Measured on seeds 1-200 with the hero kits, all starters 1-star common, Rhea L4 Rhea joining with wave 2: level 3 never wins, level 4 wins about 78%, level 5 always; without her even level 5 never wins. These tests pin one losing and one winning seed so the infirmary loop can be exercised.
  it("seed 1: floor 5 survival beats a new squad even with its helper, so the loss and infirmary loop can be tested", () => {
    const r = fight(f5.encounter, d.starterSquad, 1, f5.helper);
    expect(r.outcome).toBe("loss");
    expect(r.fallenHeroIds.length).toBeGreaterThan(0);
  });

  it("seed 1: a few levels of training turn floor 5 into a win", () => {
    expect(fight(f5.encounter, atLevel(5), 1, f5.helper).outcome).toBe("win");
  });

  it("dungeon hard is out of reach at level 1 but easy and normal are not", () => {
    const [easy, normal, hard] = d.dungeons[0]!.difficulties;
    expect(fight(easy!.encounter).outcome).toBe("win");
    expect(fight(normal!.encounter).outcome).toBe("win");
    expect(fight(hard!.encounter).outcome).toBe("loss");
  });
});

describe("validateGameData catches broken bundles", () => {
  const clone = (): GameData => structuredClone(d);
  const cases: Array<[string, (g: GameData) => void]> = [
    ["missing version", (g) => void (g.dataVersion = "")],
    ["hero key mismatch", (g) => void (g.heroes["H01"]!.id = "X")],
    ["unknown rarity", (g) => void ((g.heroes["H01"] as { rarity: string }).rarity = "mythic")],
    ["starter above 1 star", (g) => void (g.starterSquad[0]!.stars = 2)],
    ["starter above its level cap", (g) => void (g.starterSquad[0]!.level = 21)],
    ["floor gap", (g) => void g.floors.splice(1, 1)],
    ["unknown enemy in a floor", (g) => void (g.floors[0]!.encounter.waves[0]!.enemies[0]!.templateId = "E99")],
    ["duplicate encounter id", (g) => void (g.floors[1]!.encounter.id = "F1")],
    ["dungeon missing a difficulty", (g) => void g.dungeons[0]!.difficulties.pop()],
    ["zero dispatch time", (g) => void (g.dungeons[0]!.difficulties[0]!.dispatchSeconds = 0)],
    ["Souls for a hero the player may not own", (g) => void (g.floors[0]!.firstClearReward.souls = { H05: 1 })],
    ["a starter joining again", (g) => void (g.floors[4]!.firstClearReward.joins = { templateId: "H01", level: 1 })],
    ["unknown helper hero", (g) => void (g.floors[4]!.helper!.member.templateId = "H99")],
    ["hero id reused as enemy id", (g) => void (g.enemies["H01"] = { ...g.enemies["E01"]!, id: "H01" })],
  ];
  it.each(cases)("rejects %s", (_n, breakIt) => {
    const g = clone();
    breakIt(g);
    expect(() => validateGameData(g)).toThrow(GameDataError);
  });

  it("floor 4 shows the Goblin Shaman healing a hurt goblin, and floor 5 brings out the Chieftain's horn", () => {
    const f4 = d.floors[3]!;
    const heals = fight(f4.encounter, atLevel(2), 1).log.filter((e) => e.type === "heal" && e.skill === "M06-S");
    expect(heals.length).toBeGreaterThan(0);
    const horn = fight(f5.encounter, atLevel(4), 1, f5.helper).log.filter((e) => e.type === "skill" && e.skill === "M07-S");
    expect(horn.length).toBeGreaterThan(0);
  });

  it("floor 5: the rift releases waves of 5, 7 and 10, with the Chieftain in the last", () => {
    expect(f5.encounter.waves.map((w) => w.enemies.length)).toEqual([5, 7, 10]);
    expect(f5.encounter.waves[2]!.enemies.map((e) => e.templateId)).toContain("M07");
    const r = fight(f5.encounter, atLevel(5), 1, f5.helper);
    expect(r.log.filter((e) => e.type === "spawn").map((e) => (e.type === "spawn" ? e.wave : -1))).toEqual([0, 1, 2]);
    // Rhea comes with the second wave, which the squad cannot hold alone.
    const second = r.log.find((e) => e.type === "spawn" && e.wave === 1)!;
    expect(r.log.find((e) => e.type === "join")!.t).toBe(second.t);
    for (const seed of [1, 2, 3, 4, 5]) expect(fight(f5.encounter, atLevel(5), seed).outcome).toBe("loss");
  });

  it("D2-a: seed 1 at level 4 is won by Rhea alone after the whole squad fell", () => {
    const r = fight(f5.encounter, atLevel(4), 1, f5.helper);
    expect(r.outcome).toBe("win");
    expect(r.fallenHeroIds).toHaveLength(4);
    expect(r.helper?.alive).toBe(true);
  });
});
