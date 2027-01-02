/**
 * Win rates of trial floors 6-10 (packages/game-data/src/trial.ts) at their planned level and gear.
 * The gear is what the first clears of floors 1-5 give, with the enhancements the plan allows.
 *
 *   node --experimental-strip-types scripts/trial-floors.ts [squad] [--from N] [--count N] [--floors 6,7]
 *
 * squad defaults to H01,H02,H04,H03. Seeds run from --from (default 5001) for --count battles
 * (default 500) at one level below, the planned level and one level above. Each line prints the
 * seed range and the raw counts, so a reported table can be reproduced exactly. Seeds 1-500 and
 * 5001-5500 were used in rounds 1 and 2, 7001-7300 for tuning in round 3, 8001-8500 as its holdout.
 */
import { canWear, gearBonus, placeholderData as d, UPCOMING_HEROES, type GearItem, type GearLineId, type HeroDef } from "@valorspire/game-data";
import { runBattle, type Role } from "@valorspire/sim";
import { TRIAL_ENEMIES, TRIAL_FLOORS, TRIAL_HEROES } from "../packages/game-data/src/trial.ts";

const heroes: Record<string, HeroDef> = { ...d.heroes, ...UPCOMING_HEROES, ...TRIAL_HEROES };
const enemies = { ...d.enemies, ...TRIAL_ENEMIES };
const args = process.argv.slice(2);
const option = (name: string, fallback: string) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 && args[at + 1] ? args[at + 1]! : fallback;
};
const squad = (args[0] && !args[0].startsWith("--") ? args[0] : "H01,H02,H04,H03").split(",");
const from = Number(option("from", "5001"));
const count = Number(option("count", "500"));
const floors = option("floors", "6,7,8,9,10").split(",").map(Number);
if (!Number.isInteger(from) || !Number.isInteger(count) || count <= 0) throw new Error("--from and --count must be whole numbers");
console.log(`squad ${squad.join(",")}, seeds ${from}-${from + count - 1}`);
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
  if (!floors.includes(Number(floor))) continue;
  const worn = gearFor(weapon, armor);
  for (const shift of [-1, 0, 1]) {
    {
      const times: number[] = [];
      let clean = 0;
      for (let seed = from; seed < from + count; seed++) {
        const r = runBattle({ seed, dataVersion: "trial", heroes, enemies, encounter: TRIAL_FLOORS[Number(floor)]!, squad: squad.map((templateId, slot) => ({ templateId, slot, level: level + shift, stars: 1, bonus: gearBonus(worn[templateId]!) })) });
        if (r.outcome !== "win") continue;
        times.push(r.ticks / 10);
        if (r.fallenHeroIds.length === 0) clean++;
      }
      times.sort((a, b) => a - b);
      const at = (q: number) => (times[Math.floor(times.length * q)] ?? 0).toFixed(1);
      const pct = (n: number) => ((100 * n) / count).toFixed(1);
      console.log(`F${floor} L${level + shift}: wins ${times.length}/${count} (${pct(times.length)}%)  no one fell ${clean}/${count} (${pct(clean)}%)  time ${at(0.5)} s, slow ${at(0.9)} s`);
    }
  }
}
