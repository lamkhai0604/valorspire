/**
 * TRIAL content: floors 7-10 and heroes H12-H14, as proposed in ai-workspace
 * valorspire/Plan/F06-F10-BALANCE-v0.1.md and H12-H14-SKILLS-v0.1.md. Only tests and
 * the trial scripts use it. The owner approved the kits and numbers on 2027-01-01, but nothing here is in the
 * game yet: the monsters, warnings and arenas still have to be built. Floor 6 is done and lives in placeholder.ts.
 */
import type { Encounter, HeroKit, UnitTemplate } from "@valorspire/sim";
import { placeholderData } from "./placeholder.ts";
import type { HeroDef } from "./types.ts";

const SECOND = 10;

export const TOCK: HeroKit = {
  attack: { id: "H12-ATK", name: "Wrench Strike", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] },
  a: { id: "H12-A", name: "Ratchet Chop", cooldownTicks: 7 * SECOND, energy: 12, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 145 } }] },
  b: { id: "H12-B", name: "Locking Brace", cooldownTicks: 9 * SECOND, energy: 15, target: { pick: "self" }, effects: [{ type: "fortify", pct: 20, ticks: 4 * SECOND }] },
  passive: { id: "H12-P", name: "Winding Mechanism", type: "winding", max: 3, atkPct: 75 },
  ultimate: { id: "H12-U", name: "Unwound Impact", cooldownTicks: 0, energy: 0, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 175 } }] },
  talent: { id: "H12-T", name: "Brass Frame", type: "defence", pct: 8 },
};

export const WREN: HeroKit = {
  attack: { id: "H13-ATK", name: "Lantern Cut", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] },
  a: { id: "H13-A", name: "Lantern Dive", cooldownTicks: 8 * SECOND, energy: 12, target: { pick: "highestMatk" }, effects: [{ type: "dispel" }, { type: "damage", damageType: "physical", scale: { atk: 125 } }] },
  b: { id: "H13-B", name: "Crescent Spin", cooldownTicks: 7 * SECOND, energy: 15, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 135 } }] },
  passive: { id: "H13-P", name: "Sever the Glow", type: "afterDispel", pct: 25, ticks: 6 * SECOND },
  ultimate: { id: "H13-U", name: "Fourfold Eclipse", cooldownTicks: 0, energy: 0, target: { pick: "highestMatk" }, effects: [{ type: "dispel" }, { type: "damage", damageType: "physical", scale: { atk: 220 } }] },
  talent: { id: "H13-T", name: "Keen Antennae", type: "attackCrit", perMille: 30 },
};

export const BORRA: HeroKit = {
  attack: { id: "H14-ATK", name: "Drumbeat", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 75 } }] },
  a: { id: "H14-A", name: "Rallying Beat", cooldownTicks: 10 * SECOND, energy: 12, target: { pick: "allAllies" }, effects: [{ type: "shield", matkPct: 40, ticks: 3 * SECOND }] },
  b: { id: "H14-B", name: "Hold the Line", cooldownTicks: 9 * SECOND, energy: 15, target: { pick: "lowestHpAlly", belowPct: 75 }, effects: [{ type: "shield", matkPct: 90, ticks: 4 * SECOND }] },
  passive: { id: "H14-P", name: "Steady March", type: "lastLine", belowPct: 35, maxHpPct: 6, ticks: 3 * SECOND, cooldownTicks: 18 * SECOND },
  ultimate: { id: "H14-U", name: "Thunder of Resolve", cooldownTicks: 0, energy: 0, target: { pick: "allAllies" }, when: { type: "allyBelow", pct: 80 }, effects: [{ type: "shield", matkPct: 90, ticks: 5 * SECOND }] },
  talent: { id: "H14-T", name: "Stalwart Hide", type: "sturdyShield", pct: 10 },
};

const s = (hp: number, atk: number, def: number, matk: number, mdef: number, attackIntervalTicks: number, range: number, critPerMille = 0) => ({ hp, atk, def, matk, mdef, attackIntervalTicks, range, critPerMille });
const byId = <T extends { id: string }>(list: T[]): Record<string, T> => Object.fromEntries(list.map((x) => [x.id, x]));
const skillFirst: UnitTemplate["rules"] = [{ when: [{ type: "skillReady" }], do: { type: "useSkill" } }];

export const TRIAL_HEROES: Readonly<Record<string, HeroDef>> = byId<HeroDef>([
  { id: "H12", name: "Tock", role: "warrior", rarity: "common", damageType: "physical", stats: s(330, 27, 17, 0, 9, 12, 1, 70), kit: TOCK, rules: [] },
  { id: "H13", name: "Wren", role: "assassin", rarity: "rare", damageType: "physical", stats: s(210, 24, 8, 0, 10, 10, 1, 110), kit: WREN, rules: [] },
  { id: "H14", name: "Borra", role: "support", rarity: "rare", damageType: "magic", stats: s(245, 5, 10, 24, 15, 13, 3, 50), kit: BORRA, rules: [] },
]);

export const TRIAL_ENEMIES: Readonly<Record<string, UnitTemplate>> = byId<UnitTemplate>([
  {
    id: "M08", name: "Venom Sac", role: "warrior", damageType: "magic", stats: s(1300, 8, 9, 24, 13, 14, 1, 200),
    skill: { id: "M08-S", name: "Venom Spit", effect: "damage", damageType: "magic", powerPct: 70, cooldownTicks: 80, firstUseTicks: 40, target: "nearest", poison: { powerPct: 70, everyTicks: 10, ticks: 50 } },
    rules: skillFirst,
  },
  {
    id: "M09", name: "Shield Patrol", role: "tank", damageType: "physical", stats: s(950, 36, 38, 0, 9, 16, 1, 350),
    skill: { id: "M09-S", name: "Shield Bash", effect: "damage", damageType: "physical", powerPct: 140, cooldownTicks: 100, firstUseTicks: 50, target: "nearest" },
    // Raised at 6 s, because Wren dives at 1, 9 and 17 s: from 4 s the shield ran out on the very tick of her second dive.
    bulwark: { id: "M09-B", name: "Raise Shield", maxHpPct: 15, ticks: 5 * SECOND, warnTicks: SECOND, cooldownTicks: 12 * SECOND, firstUseTicks: 6 * SECOND },
    rules: skillFirst,
  },
  {
    id: "M10", name: "Axe Patrol", role: "warrior", damageType: "physical", stats: s(950, 35, 30, 0, 8, 13, 1, 300),
    skill: { id: "M10-S", name: "Cleaving Axe", effect: "rankDamage", damageType: "physical", powerPct: 125, cooldownTicks: 90, firstUseTicks: 60, target: "nearest" },
    rules: skillFirst,
  },
  {
    id: "M11", name: "Bridge Crossbow", role: "archer", damageType: "physical", stats: s(1200, 47, 9, 0, 7, 15, 3, 250),
    skill: { id: "M11-S", name: "Loaded Bolt", effect: "damage", damageType: "physical", powerPct: 185, cooldownTicks: 110, firstUseTicks: 50, target: "backRowFirst" },
    rules: skillFirst,
  },
  {
    id: "M12", name: "Bridge Warden", role: "tank", damageType: "physical", stats: s(4200, 45, 28, 0, 15, 16, 1, 200), rules: [],
    boss: {
      cycleTicks: 120,
      guard: { ticks: 50, pct: 25 },
      blow: { id: "M12-E", name: "Earthbreaker", chargeAt: 80, impactAt: 110, powerPct: 270 },
      last: { belowPct: 30, attackIntervalTicks: 13, atkPct: 150, blowPct: 300 },
    },
  },
]);

const e = (templateId: string, slot: number, level: number) => ({ templateId, slot, level });
const floor = (n: number, enemies: ReturnType<typeof e>[]): Encounter => ({ id: `F${n}`, mode: "normal", timeLimitTicks: 1800, waves: [{ enemies }] });

/**
 * Tuned from the proposal, which was won every time, to 75-85% for the starter squad at the planned
 * level and gear: L5, L6, L7, L8 and L9. Floor 7 is easier on purpose (about 95%), so that Garrick can stand in for Kaelen. Levels of M03-M05 rise because their own numbers must not change.
 * M08-M12 may land critical hits. That is what keeps one hero level from deciding a battle by itself.
 */
export const TRIAL_FLOORS: Readonly<Record<number, Encounter>> = {
  6: placeholderData.floors[5]!.encounter,
  7: floor(7, [e("M08", 0, 7), e("M03", 1, 14), e("M04", 3, 12)]),
  8: floor(8, [e("M09", 0, 8), e("M10", 1, 8), e("M04", 3, 10)]),
  9: floor(9, [e("M03", 0, 9), e("M05", 1, 13), e("M11", 3, 8), e("M04", 4, 12)]),
  10: floor(10, [e("M12", 0, 10)]),
};
