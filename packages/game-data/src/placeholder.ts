/**
 * PLACEHOLDER CONTENT. Not game design.
 *
 * Hero IDs match the owner's hero registry (ai-workspace,
 * valorspire/Art/Concepts/Hero/HERO-REGISTRY.md), and so do their roles. The
 * registry leaves stats and rarity unset, so those stay stand-ins. Every
 * hero uses a kit from kits.ts. H07 and H10 have kits too but wait in UPCOMING_HEROES
 * until their battle art is approved, so they are not in the summon pool yet.
 *
 * Names are role labels on purpose: heroes, story, enemies and balance are
 * owned by the creative and systems leads. This file exists so the engine,
 * server and client can be built and tested before real content lands.
 * Replace the whole file when approved content arrives and bump DATA_VERSION.
 */
import { AUREL, CORIN, ELYRA, GARRICK, KAELEN, LYRA, MIRA, RHEA, SERAPHINE, SYLAS } from "./kits.ts";
import { floorXp } from "./xp.ts";
import type { BehaviorRule, Encounter, Stats, UnitTemplate } from "@valorspire/sim";
import type { DungeonDef, FloorDef, GameData, HeroDef } from "./types.ts";

export const DATA_VERSION = "0.0.14-placeholder";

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
    kit: RHEA, rules: [],
  },
  {
    // Fragile in front of anyone who hits back, so he needs a leader beside him.
    id: "H06", name: "Assassin (placeholder)", role: "assassin", rarity: "rare", damageType: "physical",
    stats: s(225, 25, 9, 0, 8, 9, 1, 150),
    kit: SYLAS, rules: [],
  },
  {
    id: "H08", name: "Tank B (placeholder)", role: "tank", rarity: "common", damageType: "physical",
    stats: s(410, 12, 27, 0, 12, 15, 1, BASE_CRIT),
    kit: GARRICK, rules: [],
  },
  {
    id: "H09", name: "Mage B (placeholder)", role: "mage", rarity: "rare", damageType: "magic",
    stats: s(180, 6, 5, 30, 18, 13, 3, BASE_CRIT),
    kit: SERAPHINE, rules: [],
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
  // Floor 4 and floor 5, COMBAT-VALUES-v0.1 section 6. The plan lists L9 to L14; with today's growth no squad
  // below L8 survives that, so the levels here are lower and tuned for a first win of floor 4 at L2 (the level its first clears give) and of floor 5 at L4 to L5.
  { id: "M05", name: "Goblin Guard", role: "tank", damageType: "physical", stats: s(600, 15, 20, 0, 9, 15, 1), rules: [] },
  {
    // Heals the most hurt goblin once someone is below 70%. The heal is instant, so there is nothing to dispel.
    id: "M06", name: "Goblin Shaman", role: "healer", damageType: "magic", stats: s(320, 4, 6, 17, 11, 14, 3),
    skill: { id: "M06-S", name: "Amber Pod", effect: "heal", damageType: "magic", powerPct: 140, cooldownTicks: 60, target: "lowestHpAlly" },
    rules: [{ when: [{ type: "skillReady" }, { type: "allyHpBelowPct", pct: 70 }], do: { type: "useSkill" } }],
  },
  {
    // The horn calls reinforcements in the art brief. The engine cannot add units mid-wave, so for now it is a blast on the front rank.
    id: "M07", name: "Goblin Chieftain", role: "warrior", damageType: "physical", stats: s(820, 22, 14, 0, 9, 13, 1, 70),
    skill: { id: "M07-S", name: "War Horn", effect: "rankDamage", damageType: "physical", powerPct: 130, cooldownTicks: 100, firstUseTicks: 60, target: "nearest" },
    rules: skillFirst,
  },
  // Stand-ins for the floors and dungeons that have no monsters yet. Raised by half in health and 15% in attack when the hero kits arrived.
  // Floor 5: the rift pours out small, weak creatures so a wave can be large. Shown as a dimmed, purple slime until it has art.
  { id: "E07", name: "Rift Spawn (placeholder)", role: "warrior", damageType: "physical", stats: s(160, 8, 3, 0, 3, 12, 1), rules: [] },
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
  firstClearReward: { gold, shards: 3, souls: { [soulFor]: 1 } },
});

const floors: FloorDef[] = [
  normalFloor(1, [e("M01", 0, 1), e("M01", 1, 1)], 100, "H01"),
  normalFloor(2, [e("M02", 0, 2), e("M02", 1, 2), e("M01", 3, 1)], 120, "H02"),
  normalFloor(3, [e("M03", 0, 5), e("M03", 1, 5), e("M04", 4, 5)], 140, "H03"),
  normalFloor(4, [e("M05", 0, 5), e("M05", 1, 5), e("M06", 3, 5), e("M04", 4, 5)], 160, "H04"),
  {
    floor: 5,
    encounter: {
      id: "F5",
      mode: "survival",
      timeLimitTicks: 1200,
      waves: [
        // Owner decision 2026-12-27: a shadow opens a rift and it releases three waves of 5, 7 and 10.
        { enemies: [e("M03", 0, 2), e("M03", 1, 2), e("E07", 2, 2), e("E07", 3, 2), e("E07", 4, 2)] },
        { atTick: 300, enemies: [e("E07", 0, 3), e("E07", 1, 3), e("E07", 2, 3), e("E07", 6, 3), e("M03", 7, 3), e("M02", 3, 3), e("M04", 4, 3)] },
        {
          atTick: 700,
          // Slots 0-2 and 6-7 are the front rank, 3-5 and 8-9 the rear.
          enemies: [e("M07", 0, 4), e("E07", 1, 4), e("E07", 2, 4), e("E07", 6, 4), e("E07", 7, 4), e("E07", 3, 4), e("E07", 4, 4), e("E07", 5, 4), e("M04", 8, 4), e("M06", 9, 4)],
        },
      ],
    } satisfies Encounter,
    // Rhea arrives with the second wave, which the squad cannot hold alone (owner decision 2026-12-27), and joins the player once the floor is cleared.
    helper: { member: { templateId: "H05", level: 4, stars: 1 }, joinAtTick: 300, joinWithWave: 1 },
    // More than the usual 260: the fight lasts about 45 seconds, three times as long as floor 4.
    xp: 600,
    xpReferenceLevel: 5,
    firstClearReward: { gold: 300, shards: 8, souls: { H01: 1, H02: 1, H03: 1, H04: 1 }, joins: { templateId: "H05", level: 4 } },
  },
  // Owner approval 2027-01-01: the encounter of simulation round 3 and the first-clear rewards of plan v0.1 (ai-workspace).
  // The levels of M03 and M04 rise instead of their numbers, which floors 3-5 share.
  normalFloor(6, [e("M03", 0, 12), e("M03", 1, 5), e("M04", 3, 9), e("M04", 4, 8)], 180, "H02"),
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

/**
 * Lyra (H07) and Aurel (H10): full kits, kept out of `heroes` until their battle art
 * is approved. Adding them to `heroes` puts them in the summon pool and changes the
 * summon rates (Lyra is a second Epic), so it is an owner decision of its own.
 * PLACEHOLDER stats, like every hero here.
 */
export const UPCOMING_HEROES: Readonly<Record<string, HeroDef>> = byId([
  {
    id: "H07", name: "Support (placeholder)", role: "support", rarity: "epic", damageType: "magic",
    stats: s(230, 6, 8, 28, 18, 12, 3, BASE_CRIT),
    kit: LYRA, rules: [],
  },
  {
    id: "H10", name: "Healer B (placeholder)", role: "healer", rarity: "common", damageType: "magic",
    stats: s(200, 6, 7, 24, 16, 12, 3, BASE_CRIT),
    kit: AUREL, rules: [],
  },
]);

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
