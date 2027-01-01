/**
 * Win rates of trial floors 6-10 (packages/game-data/src/trial.ts) at their planned level and gear.
 * The gear is what the first clears of floors 1-5 give, with the enhancements the plan allows.
 *
 *   node --experimental-strip-types scripts/trial-floors.ts [H01,H02,H04,H03]
 */
import { canWear, gearBonus, placeholderData as d, UPCOMING_HEROES, type GearItem, type GearLineId, type HeroDef } from "@valorspire/game-data";
import { runBattle, type Role } from "@valorspire/sim";
import { TRIAL_ENEMIES, TRIAL_FLOORS, TRIAL_HEROES } from "../packages/game-data/src/trial.ts";

const heroes: Record<string, HeroDef> = { ...d.heroes, ...UPCOMING_HEROES, ...TRIAL_HEROES };
const enemies = { ...d.enemies, ...TRIAL_ENEMIES };
const squad = (process.argv[2] ?? "H01,H02,H04,H03").split(",");
/** Level, enhancements on weapons, enhancements on armour. */
const PLAN: Record<number, [number, number, number]> = { 6: [5, 0, 0], 7: [6, 0, 0], 8: [7, 1, 0], 9: [8, 1, 0], 10: [9, 2, 1] };
const WEAPON: Record<Role, GearLineId> = { tank: "shield", warrior: "greatsword", archer: "bow", assassin: "daggers", healer: "staff", mage: "tome", support: "harp" };

/** One set of pieces for any squad: plate and ward in front, vigor on the archer, the robe on the healer. */
function gearFor(weapon: number, armor: number): Record<string, GearItem[]> {
  const role = (id: string) => heroes[id]!.role;
  const first = (...roles: Role[]) => roles.map((r) => squad.find((id) => role(id) === r)).find(Boolean);
  const front = first("tank", "warrior") ?? squad[0];
  const vigor = first("archer", "warrior", "assassin") ?? squad[1];
  const cloth = first("healer", "support", "mage");
  return Object.fromEntries(squad.map((id) => {
    const items: GearItem[] = [{ line: WEAPON[role(id)], rarity: "common", plus: weapon }];
    const plate: GearItem = { line: "plate", rarity: "common", plus: armor };
    if (id === front) items.push(...(canWear(role(id), plate) ? [plate] : []), { line: "ward", rarity: "epic", plus: 0 });
    else if (id === vigor) items.push({ line: "vigor", rarity: "rare", plus: 0 });
    if (id === cloth) items.push({ line: "robe", rarity: "rare", plus: armor });
    return [id, items];
  }));
}

for (const [floor, [level, weapon, armor]] of Object.entries(PLAN)) {
  const worn = gearFor(weapon, armor);
  for (const shift of [-1, 0, 1]) {
    for (const [label, from] of [["tuning seeds", 1], ["fresh seeds ", 5001]] as const) {
      if (shift !== 0 && from === 1) continue;
      const times: number[] = [];
      let clean = 0;
      for (let seed = from; seed < from + 500; seed++) {
        const r = runBattle({ seed, dataVersion: "trial", heroes, enemies, encounter: TRIAL_FLOORS[Number(floor)]!, squad: squad.map((templateId, slot) => ({ templateId, slot, level: level + shift, stars: 1, bonus: gearBonus(worn[templateId]!) })) });
        if (r.outcome !== "win") continue;
        times.push(r.ticks / 10);
        if (r.fallenHeroIds.length === 0) clean++;
      }
      times.sort((a, b) => a - b);
      const at = (q: number) => (times[Math.floor(times.length * q)] ?? 0).toFixed(1);
      console.log(`F${floor} L${level + shift} ${label}: wins ${(times.length / 5).toFixed(1)}%  no one fell ${(clean / 5).toFixed(1)}%  time ${at(0.5)} s, slow ${at(0.9)} s`);
    }
  }
}
