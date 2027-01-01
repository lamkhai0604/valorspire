/**
 * Plays floors 1-10 from a new account with the real experience, gold, gear and infirmary rules, and the starter
 * squad only. Floors 6-10 are trial content. First clears of floors 6-10 give what
 * ai-workspace valorspire/Plan/F06-F10-FIRST-CLEAR-REWARDS-v0.1.md proposes; the owner has not approved it.
 *
 *   node --experimental-strip-types scripts/trial-journey.ts [saves] [eager|planned]
 *
 * eager: tries the next floor at once, and after a loss repeats the last floor until the squad gains a level.
 * planned: first repeats the last floor until it has the planned level.
 */
import { canWear, enhanceCost, gainXp, gearBonus, placeholderData as d, towerXp, floorXp, type GearItem, type GearLineId, type HeroXp, type TowerResult } from "@valorspire/game-data";
import { runBattle } from "@valorspire/sim";
import { TRIAL_ENEMIES, TRIAL_FLOORS } from "../packages/game-data/src/trial.ts";

const saves = Number(process.argv[2] ?? 200);
const policy = process.argv[3] ?? "planned";
const SQUAD = ["H01", "H02", "H04", "H03"];
const PLAN: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9 };
const GOLD: Record<number, number> = { 6: 180, 7: 200, 8: 220, 9: 240, 10: 300 };
/** Who wears what the first clears give (FIRST_CLEAR_GEAR). Pieces nobody in the squad uses, and the ones repeated wins drop by chance, are left out. */
const GIFTS: Record<number, [string, GearLineId, GearItem["rarity"]][]> = {
  1: [["H01", "shield", "common"], ["H02", "bow", "common"]], 2: [["H03", "staff", "common"], ["H04", "tome", "common"]],
  3: [["H01", "plate", "common"], ["H02", "vigor", "rare"]], 4: [["H03", "robe", "rare"]], 5: [["H01", "ward", "epic"]],
  6: [["H02", "coat", "common"]], 8: [["H04", "focus", "common"]], 9: [["H04", "robe", "common"]],
};
const enemies = { ...d.enemies, ...TRIAL_ENEMIES };
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const at = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * q))] ?? 0;

const table: Record<number, { losses: number[]; repeats: number[]; level: number[]; bed: number[]; fight: number[] }> = {};
for (let f = 1; f <= 10; f++) table[f] = { losses: [], repeats: [], level: [], bed: [], fight: [] };
let stuck = 0;

for (let save = 1; save <= saves; save++) {
  let seed = save * 10_007;
  let gold = 0;
  const heroes: Record<string, HeroXp> = Object.fromEntries(SQUAD.map((id) => [id, { level: 1, xp: 0 }]));
  const gear: Record<string, GearItem[]> = Object.fromEntries(SQUAD.map((id) => [id, []]));
  const give = (list: [string, GearLineId, GearItem["rarity"]][]) => list.forEach(([id, line, rarity]) => canWear(d.heroes[id]!.role, { line, rarity }) && gear[id]!.push({ line, rarity, plus: 0 }));
  const level = () => Math.min(...SQUAD.map((id) => heroes[id]!.level));
  const fight = (floor: number, first: boolean) => {
    const def = d.floors[floor - 1];
    const r = runBattle({
      seed: seed++, dataVersion: "journey", heroes: d.heroes, enemies, encounter: def?.encounter ?? TRIAL_FLOORS[floor]!,
      squad: SQUAD.map((templateId, slot) => ({ templateId, slot, level: heroes[templateId]!.level, stars: 1, bonus: gearBonus(gear[templateId]!) })),
      ...(def?.helper && first ? { helper: def.helper } : {}),
    });
    const result: TowerResult = r.outcome !== "win" ? "loss" : first ? "firstClear" : "repeatClear";
    for (const id of SQUAD) heroes[id] = gainXp(heroes[id]!, towerXp(def?.xp ?? floorXp(floor), result, heroes[id]!.level, def?.xpReferenceLevel ?? floor), 1);
    table[Math.min(10, first ? floor : floor + 1)]!.fight.push(r.ticks / 10);
    // The infirmary at its first level, 120 seconds and more with the hero's level (apps/server/src/rules.ts).
    return { won: r.outcome === "win", fallen: r.fallenHeroIds.length };
  };
  /** Spends gold on the cheapest next step, weapons first, no piece above +2. */
  const forge = () => {
    for (;;) {
      const open = Object.values(gear).flat().filter((g) => g.plus < 2 && g.rarity === "common").sort((a, b) => enhanceCost(a) - enhanceCost(b))[0];
      if (!open || enhanceCost(open) > gold) return;
      gold -= enhanceCost(open);
      open.plus += 1;
    }
  };
  for (let floor = 1; floor <= 10; floor++) {
    let losses = 0, repeats = 0, bed = 0;
    const train = (goal: number) => {
      while (level() < goal && repeats < 200) {
        const r = fight(Math.max(1, floor - 1), false);
        bed += r.fallen;
        if (r.won) repeats++;
      }
    };
    if (policy === "planned" && floor > 1) train(PLAN[floor]!);
    forge();
    for (;;) {
      const r = fight(floor, true);
      bed += r.fallen;
      if (r.won) break;
      losses++;
      if (losses > 100) break;
      if (floor > 1) train(policy === "planned" ? level() : level() + 1);
    }
    if (losses > 100) { stuck++; break; }
    gold += d.floors[floor - 1]?.firstClearReward?.gold ?? GOLD[floor]!;
    give(GIFTS[floor] ?? []);
    const row = table[floor]!;
    row.losses.push(losses); row.repeats.push(repeats); row.level.push(level()); row.bed.push(bed);
  }
}
console.log(`${saves} new accounts, ${policy}; stuck: ${stuck}`);
console.log("floor  losses avg/p90   repeat wins before it avg/p90/max   squad level after   heroes sent to the infirmary");
for (let f = 1; f <= 10; f++) {
  const r = table[f]!;
  console.log(`F${f}`.padEnd(6), `${mean(r.losses).toFixed(1)} / ${at(r.losses, 0.9)}`.padEnd(17), `${mean(r.repeats).toFixed(1)} / ${at(r.repeats, 0.9)} / ${Math.max(0, ...r.repeats)}`.padEnd(32), mean(r.level).toFixed(1).padEnd(19), mean(r.bed).toFixed(1));
}
