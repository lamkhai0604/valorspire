/**
 * Rough simulator throughput check: runs the placeholder floor 5 battle many
 * times and prints the average cost. Not part of CI.
 */
import { runBattle } from "../packages/sim/src/index.ts";
import { placeholderData as d } from "../packages/game-data/src/index.ts";

const runs = Number(process.argv[2] ?? 2000);
const encounter = d.floors[4]!.encounter;
const squad = d.starterSquad.map((m) => ({ ...m, level: 3 }));
const start = performance.now();
let events = 0;
for (let seed = 0; seed < runs; seed++) {
  events += runBattle({ seed, dataVersion: d.dataVersion, heroes: d.heroes, enemies: d.enemies, squad, encounter }).log.length;
}
const ms = performance.now() - start;
console.log(`${runs} battles of ${encounter.id} in ${ms.toFixed(0)} ms: ${(ms / runs).toFixed(3)} ms per battle, ${Math.round(events / runs)} log events each`);
