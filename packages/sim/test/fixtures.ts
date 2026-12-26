/**
 * Synthetic templates for engine tests only. Not game content.
 */
import type { BattleInput, Encounter, SquadMember, Stats, UnitTemplate } from "../src/index.ts";

export const stats = (over: Partial<Stats> = {}): Stats => ({
  hp: 100,
  atk: 10,
  def: 0,
  matk: 0,
  mdef: 0,
  attackIntervalTicks: 10,
  range: 1,
  critPerMille: 0,
  ...over,
});

export const unit = (id: string, over: Partial<UnitTemplate> = {}): UnitTemplate => ({
  id,
  name: id,
  role: "warrior",
  damageType: "physical",
  stats: stats(),
  rules: [],
  ...over,
});

export const T = {
  brawler: unit("brawler"),
  wall: unit("wall", { role: "tank", stats: stats({ hp: 1_000_000, atk: 0, def: 0 }) }),
  glass: unit("glass", { role: "mage", stats: stats({ hp: 30, atk: 5, range: 3 }) }),
  archer: unit("archer", { role: "archer", stats: stats({ hp: 80, atk: 12, range: 3, critPerMille: 500 }) }),
  assassin: unit("assassin", {
    role: "assassin",
    stats: stats({ hp: 90, atk: 15 }),
    rules: [{ when: [], do: { type: "basicAttack" }, target: "backRowFirst" }],
  }),
  healer: unit("healer", {
    role: "healer",
    damageType: "magic",
    stats: stats({ hp: 80, atk: 2, matk: 40, range: 3 }),
    skill: { id: "mend", name: "Mend", effect: "heal", damageType: "magic", powerPct: 100, cooldownTicks: 20, target: "lowestHpAlly" },
    rules: [{ when: [{ type: "skillReady" }], do: { type: "useSkill" } }],
  }),
  bomber: unit("bomber", {
    role: "mage",
    damageType: "magic",
    stats: stats({ hp: 80, matk: 30, range: 3 }),
    skill: { id: "nova", name: "Nova", effect: "aoeDamage", damageType: "magic", powerPct: 100, cooldownTicks: 30, target: "nearest" },
    rules: [{ when: [{ type: "skillReady" }, { type: "enemyCountAtLeast", count: 2 }], do: { type: "useSkill" } }],
  }),
  grunt: unit("grunt", { stats: stats({ hp: 60, atk: 8 }) }),
  brute: unit("brute", { stats: stats({ hp: 5000, atk: 500 }) }),
  pebble: unit("pebble", { stats: stats({ hp: 1, atk: 1 }) }),
} satisfies Record<string, UnitTemplate>;

export const lib = (...ts: UnitTemplate[]): Record<string, UnitTemplate> => Object.fromEntries(ts.map((t) => [t.id, t]));

export const member = (templateId: string, slot: number, level = 1, stars = 1): SquadMember => ({ templateId, slot, level, stars });

export const normal = (enemies: Array<[string, number]>, timeLimitTicks = 3000): Encounter => ({
  id: "test-normal",
  mode: "normal",
  timeLimitTicks,
  waves: [{ enemies: enemies.map(([templateId, slot]) => ({ templateId, slot, level: 1 })) }],
});

export const input = (squad: SquadMember[], encounter: Encounter, seed = 1): BattleInput => ({
  seed,
  dataVersion: "test",
  heroes: lib(...Object.values(T)),
  enemies: lib(...Object.values(T)),
  squad,
  encounter,
});
