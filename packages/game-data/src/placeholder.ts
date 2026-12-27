/**
 * PLACEHOLDER CONTENT. Not game design.
 *
 * IDs H01 to H05 match the owner's hero registry (ai-workspace,
 * valorspire/Art/Concepts/Hero/HERO-REGISTRY.md), and so do their roles. The
 * registry leaves stats and rarity unset, so those stay stand-ins. The four
 * starters use the kits in kits.ts.
 *
 * Names are role labels on purpose: heroes, story, enemies and balance are
 * owned by the creative and systems leads. This file exists so the engine,
 * server and client can be built and tested before real content lands.
 * Replace the whole file when approved content arrives and bump DATA_VERSION.
 */
import { CORIN, ELYRA, KAELEN, MIRA } from "./kits.ts";
import { floorXp } from "./xp.ts";
import type { BehaviorRule, Encounter, Stats, UnitTemplate } from "@valorspire/sim";
import type { DungeonDef, FloorDef, GameData, HeroDef } from "./types.ts";

export const DATA_VERSION = "0.0.9-placeholder";

const s = (hp: number, atk: number, def: number, matk: number, mdef: number, interval: number, range: number, crit = 0): Stats => ({
  hp,
  atk,
  def,
  matk,
  mdef,
  attackIntervalTicks: interval,
  range,
  critPerMille: crit,
});

const skillFirst: BehaviorRule[] = [{ when: [{ type: "skillReady" }], do: { type: "useSkill" } }];

/** PROVISIONAL: every hero can crit at least 5% of the time. */
const BASE_CRIT = 50;

const heroList: HeroDef[] = [
  {
    id: "H01", name: "Tank (placeholder)", role: "tank", rarity: "common", damageType: "physical",
    stats: s(420, 14, 30, 0, 20, 14, 1, BASE_CRIT),
    kit: KAELEN, rules: [],
  },
  {
    id: "H02", name: "Archer (placeholder)", role: "archer", rarity: "common", damageType: "physical",
    stats: s(200, 24, 6, 0, 6, 10, 3, 120),
    kit: ELYRA, rules: [],
  },
  {
    id: "H03", name: "Healer (placeholder)", role: "healer", rarity: "common", damageType: "magic",
    stats: s(190, 6, 6, 26, 16, 12, 3, BASE_CRIT),
    kit: MIRA, rules: [],
  },
  {
    id: "H04", name: "Mage (placeholder)", role: "mage", rarity: "common", damageType: "magic",
    stats: s(180, 6, 5, 30, 18, 13, 3, BASE_CRIT),
    kit: CORIN, rules: [],
  },
  {
    id: "H05", name: "Warrior (placeholder)", role: "warrior", rarity: "epic", damageType: "physical",
    stats: s(300, 26, 16, 0, 10, 11, 1, 80),
    // STAND-IN: stronger than her planned Cleave, to keep up with the four kits until she has her own.
    skill: { id: "H05-S", name: "Cleave", effect: "aoeDamage", damageType: "physical", powerPct: 145, cooldownTicks: 70, target: "nearest" },
    rules: [{ when: [{ type: "skillReady" }, { type: "enemyCountAtLeast", count: 2 }], do: { type: "useSkill" } }],
  },
  {
    id: "H06", name: "Assassin (placeholder)", role: "assassin", rarity: "rare", damageType: "physical",
    stats: s(220, 34, 8, 0, 8, 9, 1, 200),
    skill: { id: "H06-S", name: "Backstab", effect: "damage", damageType: "physical", powerPct: 220, cooldownTicks: 60, target: "backRowFirst" },
    rules: [...skillFirst, { when: [], do: { type: "basicAttack" }, target: "backRowFirst" }],
  },
  {
    id: "H07", name: "Tank B (placeholder)", role: "tank", rarity: "epic", damageType: "physical",
    stats: s(520, 16, 36, 0, 28, 14, 1, BASE_CRIT),
    skill: { id: "H07-S", name: "Rally", effect: "heal", damageType: "magic", powerPct: 100, cooldownTicks: 90, target: "self" },
    rules: [{ when: [{ type: "skillReady" }, { type: "selfHpBelowPct", pct: 50 }], do: { type: "useSkill" } }],
  },
  {
    id: "H08", name: "Archer B (placeholder)", role: "archer", rarity: "rare", damageType: "physical",
    stats: s(210, 22, 6, 0, 8, 8, 3, 150),
    skill: { id: "H08-S", name: "Volley", effect: "aoeDamage", damageType: "physical", powerPct: 60, cooldownTicks: 70, target: "nearest" },
    rules: [{ when: [{ type: "skillReady" }, { type: "enemyCountAtLeast", count: 3 }], do: { type: "useSkill" } }],
  },
];

const enemyList: UnitTemplate[] = [
  // Tower monsters with approved art. PROVISIONAL numbers, set so that a battle is long enough for ultimates (100 energy takes about 11 seconds).
  { id: "M01", name: "Starshard Slime", role: "warrior", damageType: "physical", stats: s(460, 12, 6, 0, 4, 12, 1), rules: [] },
  {
    // Leaps past the leader at the last hero of the front rank, so a fragile second hero there is a risk.
    id: "M02", name: "Trail Wolf", role: "assassin", damageType: "physical", stats: s(480, 28, 4, 0, 4, 10, 1, 50),
    skill: { id: "M02-S", name: "Pounce", effect: "damage", damageType: "physical", powerPct: 220, cooldownTicks: 20, target: "flank" },
    rules: skillFirst,
  },
  // Plain fighters: they screen the archer behind them.
  { id: "M03", name: "Goblin Warrior", role: "warrior", damageType: "physical", stats: s(450, 21, 12, 0, 6, 12, 1, 50), rules: [] },
  {
    // Volley rains on the whole rearmost rank, so three heroes huddled there pay three times.
    id: "M04", name: "Goblin Archer", role: "archer", damageType: "physical", stats: s(380, 22, 5, 0, 5, 12, 3, 60),
    skill: { id: "M04-S", name: "Volley", effect: "rankDamage", damageType: "physical", powerPct: 200, cooldownTicks: 80, firstUseTicks: 40, target: "backRowFirst" },
    rules: skillFirst,
  },
  // Stand-ins for the floors and dungeons that have no monsters yet. Raised by half in health and 15% in attack when the hero kits arrived.
  { id: "E01", name: "Grunt (placeholder)", role: "warrior", damageType: "physical", stats: s(210, 14, 6, 0, 4, 12, 1), rules: [] },
  { id: "E02", name: "Brute (placeholder)", role: "tank", damageType: "physical", stats: s(450, 18, 18, 0, 8, 16, 1), rules: [] },
  { id: "E03", name: "Slinger (placeholder)", role: "archer", damageType: "physical", stats: s(165, 16, 4, 0, 4, 12, 3, 60), rules: [] },
  {
    id: "E04", name: "Hexer (placeholder)", role: "mage", damageType: "magic", stats: s(180, 5, 4, 21, 12, 14, 3),
    skill: { id: "E04-S", name: "Hex", effect: "damage", damageType: "magic", powerPct: 150, cooldownTicks: 60, target: "lowestHp" },
    rules: skillFirst,
  },
  {
    id: "E05", name: "Stalker (placeholder)", role: "assassin", damageType: "physical", stats: s(195, 23, 6, 0, 6, 10, 1, 150),
    rules: [{ when: [], do: { type: "basicAttack" }, target: "backRowFirst" }],
  },
  {
    id: "E06", name: "Mender (placeholder)", role: "healer", damageType: "magic", stats: s(180, 5, 5, 18, 10, 14, 3),
    skill: { id: "E06-S", name: "Patch", effect: "heal", damageType: "magic", powerPct: 140, cooldownTicks: 50, target: "lowestHpAlly" },
    rules: [{ when: [{ type: "skillReady" }, { type: "allyHpBelowPct", pct: 70 }], do: { type: "useSkill" } }],
  },
];

const byId = <T extends { id: string }>(list: T[]): Record<string, T> => Object.fromEntries(list.map((x) => [x.id, x]));

const e = (templateId: string, slot: number, level: number) => ({ templateId, slot, level });

const normalFloor = (floor: number, enemies: ReturnType<typeof e>[], gold: number, soulFor: string): FloorDef => ({
  floor,
  encounter: { id: `F${floor}`, mode: "normal", timeLimitTicks: 1800, waves: [{ enemies }] },
  xp: floorXp(floor),
  xpReferenceLevel: floor,
  firstClearReward: { gold, souls: { [soulFor]: 1 } },
});

const floors: FloorDef[] = [
  normalFloor(1, [e("M01", 0, 1), e("M01", 1, 1)], 100, "H01"),
  normalFloor(2, [e("M02", 0, 2), e("M02", 1, 2), e("M01", 3, 1)], 120, "H02"),
  normalFloor(3, [e("M03", 0, 5), e("M03", 1, 5), e("M04", 4, 5)], 140, "H03"),
  normalFloor(4, [e("E02", 1, 9), e("E05", 0, 9), e("E04", 3, 9), e("E03", 5, 9)], 160, "H04"),
  {
    floor: 5,
    encounter: {
      id: "F5",
      mode: "survival",
      timeLimitTicks: 1200,
      waves: [
        { enemies: [e("E01", 0, 9), e("E01", 1, 9), e("E03", 3, 9)] },
        { atTick: 300, enemies: [e("E02", 1, 12), e("E05", 0, 12), e("E04", 4, 12)] },
        { atTick: 700, enemies: [e("E02", 0, 14), e("E02", 2, 14), e("E06", 3, 14), e("E03", 5, 14)] },
      ],
    } satisfies Encounter,
    // Rhea arrives 20 seconds in, and joins the player once the floor is cleared.
    helper: { member: { templateId: "H05", level: 4, stars: 1 }, joinAtTick: 200 },
    // More than the usual 260: the fight lasts about 45 seconds, three times as long as floor 4.
    xp: 600,
    xpReferenceLevel: 5,
    firstClearReward: { gold: 300, souls: { H01: 1, H02: 1, H03: 1, H04: 1 }, joins: { templateId: "H05", level: 4 } },
  },
];

const dungeons: DungeonDef[] = [
  {
    id: "D01",
    name: "Resource dungeon (placeholder)",
    difficulties: [
      {
        id: "easy", dispatchSeconds: 300, reward: { gold: 60, ore: 10 },
        encounter: { id: "D01-easy", mode: "normal", timeLimitTicks: 1800, waves: [{ enemies: [e("E01", 0, 1), e("E03", 3, 1)] }] },
      },
      {
        id: "normal", dispatchSeconds: 900, reward: { gold: 150, ore: 30 },
        encounter: { id: "D01-normal", mode: "normal", timeLimitTicks: 1800, waves: [{ enemies: [e("E02", 1, 6), e("E01", 0, 6), e("E04", 3, 6)] }] },
      },
      {
        id: "hard", dispatchSeconds: 1800, reward: { gold: 320, ore: 70 },
        encounter: {
          id: "D01-hard", mode: "normal", timeLimitTicks: 1800,
          waves: [{ enemies: [e("E02", 1, 14), e("E05", 0, 14), e("E04", 3, 14), e("E06", 4, 14), e("E03", 5, 14)] }],
        },
      },
    ],
  },
];

export const placeholderData: GameData = {
  dataVersion: DATA_VERSION,
  placeholder: true,
  heroes: byId(heroList),
  enemies: byId(enemyList),
  floors,
  dungeons,
  starterSquad: [
    { templateId: "H01", slot: 0, level: 1, stars: 1 },
    // PROVISIONAL places: with one melee hero, the archer holds the second front spot.
    { templateId: "H02", slot: 1, level: 1, stars: 1 },
    { templateId: "H04", slot: 2, level: 1, stars: 1 },
    { templateId: "H03", slot: 3, level: 1, stars: 1 },
  ],
};
