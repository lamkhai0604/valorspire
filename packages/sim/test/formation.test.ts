import { describe, expect, it } from "vitest";
import { DEFAULT_FORMATION, FORMATIONS, FORMATION_IDS, formationRanks, runBattle, type FormationId } from "../src/index.ts";
import { T, input, member, normal } from "./fixtures.ts";

const names = ["pebble", "archer", "glass", "healer"];
const squad = names.map((id, slot) => member(id, slot));
/** The order in which one unkillable enemy brings the squad down. */
const fallOrder = (formation: FormationId, enemy: string, helper = false) => {
  const base = input(squad, normal([[enemy, 0]]));
  const r = runBattle({ ...base, formation, enemies: { ...base.enemies, brute: { ...T.brute, stats: { ...T.brute.stats, hp: 1_000_000 } }, flanker: { ...T.brute, id: "flanker", stats: { ...T.brute.stats, hp: 1_000_000 }, rules: [{ when: [], do: { type: "basicAttack" }, target: "flank" }] }, hunter: { ...T.assassin, id: "hunter", stats: { ...T.assassin.stats, hp: 1_000_000, atk: 500 } } }, ...(helper ? { helper: { member: { templateId: "pebble", level: 1, stars: 1 }, joinAtTick: 0 } } : {}) });
  return r.log.flatMap((e) => (e.type === "death" ? [e.unit] : []));
};

describe("formations", () => {
  it("lists every slot once, front rank first", () => {
    expect(FORMATION_IDS.map((id) => [id, formationRanks(id)])).toEqual([
      ["3-1", [[0, 1, 2], [3]]],
      ["1-2-1", [[0], [1, 2], [3]]],
      ["1-3", [[0], [1, 2, 3]]],
      ["2-2", [[0, 1], [2, 3]]],
    ]);
    for (const id of FORMATION_IDS) expect(FORMATIONS[id]).toHaveLength(4);
  });

  it("melee works through the ranks from the front", () => {
    for (const id of FORMATION_IDS) expect(fallOrder(id, "brute")).toEqual(["A0", "A1", "A2", "A3"]);
  });

  it("a rear hunter works through the ranks from the back", () => {
    expect(fallOrder("3-1", "hunter")).toEqual(["A3", "A0", "A1", "A2"]);
    expect(fallOrder("1-2-1", "hunter")).toEqual(["A3", "A1", "A2", "A0"]);
    expect(fallOrder("1-3", "hunter")).toEqual(["A1", "A2", "A3", "A0"]);
    expect(fallOrder("2-2", "hunter")).toEqual(["A2", "A3", "A0", "A1"]);
  });

  it("a flanker takes the last hero of the nearest rank", () => {
    expect(fallOrder("3-1", "flanker")).toEqual(["A2", "A1", "A0", "A3"]);
    expect(fallOrder("1-2-1", "flanker")).toEqual(["A0", "A2", "A1", "A3"]);
    expect(fallOrder("1-3", "flanker")).toEqual(["A0", "A3", "A2", "A1"]);
    expect(fallOrder("2-2", "flanker")).toEqual(["A1", "A0", "A3", "A2"]);
  });

  it("the helper stands in the rearmost rank", () => {
    for (const id of FORMATION_IDS) expect(fallOrder(id, "hunter", true).indexOf("H")).toBe(formationRanks(id).at(-1)!.length);
  });

  it("is recorded, defaults to 2-2 and rejects unknown shapes", () => {
    const base = input(squad, normal([["grunt", 0]]));
    expect(runBattle(base).header.formation).toBe(DEFAULT_FORMATION);
    expect(runBattle(base).hash).toBe(runBattle({ ...base, formation: "2-2" }).hash);
    expect(runBattle({ ...base, formation: "1-3" }).header.formation).toBe("1-3");
    for (const bad of ["4-0", "toString", null]) expect(() => runBattle({ ...base, formation: bad as FormationId })).toThrow(/formation/);
  });
});

describe("an attack on a whole rank", () => {
  const volley = (formation: FormationId) => {
    const archer = { ...T.brute, id: "archer", stats: { ...T.brute.stats, hp: 1_000_000, atk: 1, range: 3, attackIntervalTicks: 10 }, skill: { id: "V", name: "Volley", effect: "rankDamage" as const, damageType: "physical" as const, powerPct: 1, cooldownTicks: 80, firstUseTicks: 40, target: "backRowFirst" as const }, rules: [{ when: [{ type: "skillReady" as const }], do: { type: "useSkill" as const } }] };
    const r = runBattle({ ...input(squad, normal([["brute", 0]])), formation, enemies: { archer }, encounter: { id: "v", mode: "normal", timeLimitTicks: 60, waves: [{ enemies: [{ templateId: "archer", slot: 3, level: 1 }] }] } });
    return r.log.flatMap((e) => (e.type === "skill" && e.skill === "V" ? [[e.t, e.dst] as const] : []));
  };
  it("reaches everyone in the rearmost rank, and first after its own delay", () => {
    expect(volley("1-3")).toEqual([[40, "A1"], [40, "A2"], [40, "A3"]]);
    expect(volley("2-2")).toEqual([[40, "A2"], [40, "A3"]]);
    expect(volley("3-1")).toEqual([[40, "A3"]]);
  });
});
