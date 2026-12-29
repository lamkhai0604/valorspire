/**
 * Win rates of the starter squad on each floor, for tuning placeholder numbers.
 * All four heroes share one level, 1 star, no gear, 200 seeds per row.
 *
 *   npm run sweep -- 4 5
 */
import { placeholderData as d } from "@valorspire/game-data";
import { runBattle, type BattleInput } from "@valorspire/sim";

const SEEDS = 200;
const floors = process.argv.slice(2).map(Number).filter((n) => d.floors[n - 1]);

for (const floor of floors.length ? floors : d.floors.map((f) => f.floor)) {
  const f = d.floors[floor - 1]!;
  for (const guest of f.helper ? [true, false] : [false]) {
    for (const level of [1, 2, 3, 4, 5, 6]) {
      let wins = 0;
      let clean = 0;
      let guestOnly = 0;
      let ticks = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        const input: BattleInput = { seed, dataVersion: d.dataVersion, heroes: d.heroes, enemies: d.enemies, squad: d.starterSquad.map((m) => ({ ...m, level, stars: 1 })), encounter: f.encounter };
        if (guest && f.helper) input.helper = f.helper;
        const r = runBattle(input);
        ticks += r.ticks;
        if (r.outcome !== "win") continue;
        wins++;
        if (r.fallenHeroIds.length === 0) clean++;
        if (r.fallenHeroIds.length === d.starterSquad.length) guestOnly++;
      }
      const pct = (n: number) => `${((n / SEEDS) * 100).toFixed(1)}%`.padStart(6);
      console.log(`F${floor}${f.helper ? (guest ? " with guest" : " no guest  ") : ""} L${level}: wins ${pct(wins)}  no one fell ${pct(clean)}${f.helper ? `  won by guest alone ${pct(guestOnly)}` : ""}  average ${(ticks / SEEDS / 10).toFixed(1)} s`);
    }
  }
}
