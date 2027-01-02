/**
 * Copies the art the web client needs from a local checkout of ai-workspace
 * into apps/client/public/art, which git ignores.
 *
 * This repository is public and the art is not, so image files are never
 * committed here.
 *
 *   npm run art:sync -- ../ai-workspace
 */
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const FILES: Record<string, string> = {
  "base-day.webp": "Map/MAP-01-Game.webp",
  "kaelen-master.webp": "Hero/Kaelen/H01-B_Kaelen-Veyr_Master_v1.webp",
  "kaelen-portrait.webp": "Hero/Kaelen/H01-C_Kaelen-Veyr_Portrait_v1.webp",
  // Heroes made from 3D models: frames rendered by Art/Tools/hero-models.
  "kaelen-walk16.webp": "Hero/Kaelen/Model-v0.1/H01-Walk16.webp",
  "kaelen-idle16.webp": "Hero/Kaelen/Model-v0.1/H01-Idle16.webp",
  "kaelen-idle8.webp": "Hero/Kaelen/Model-v0.1/H01-Idle8.webp",
  "kaelen-acts.webp": "Hero/Kaelen/Model-v0.1/H01-Battle.webp",
  "lyra-walk16.webp": "Hero/Lyra/Model-v0.1/H07-Walk16.webp",
  "lyra-idle16.webp": "Hero/Lyra/Model-v0.1/H07-Idle16.webp",
  "lyra-idle8.webp": "Hero/Lyra/Model-v0.1/H07-Idle8.webp",
  "lyra-acts.webp": "Hero/Lyra/Model-v0.1/H07-Battle.webp",
  "rhea-walk16.webp": "Hero/Rhea/Model-v0.1/H05-Walk16.webp",
  "rhea-idle16.webp": "Hero/Rhea/Model-v0.1/H05-Idle16.webp",
  "rhea-idle8.webp": "Hero/Rhea/Model-v0.1/H05-Idle8.webp",
  "rhea-acts.webp": "Hero/Rhea/Model-v0.1/H05-Battle.webp",
  "sylas-walk16.webp": "Hero/Sylas/Model-v0.1/H06-Walk16.webp",
  "sylas-idle16.webp": "Hero/Sylas/Model-v0.1/H06-Idle16.webp",
  "sylas-idle8.webp": "Hero/Sylas/Model-v0.1/H06-Idle8.webp",
  "sylas-acts.webp": "Hero/Sylas/Model-v0.1/H06-Battle.webp",
  "elyra-walk16.webp": "Hero/Elyra/Model-v0.1/H02-Walk16.webp",
  "elyra-idle16.webp": "Hero/Elyra/Model-v0.1/H02-Idle16.webp",
  "elyra-idle8.webp": "Hero/Elyra/Model-v0.1/H02-Idle8.webp",
  "elyra-acts.webp": "Hero/Elyra/Model-v0.1/H02-Battle.webp",
  "corin-walk16.webp": "Hero/Corin/Model-v0.1/H04-Walk16.webp",
  "corin-idle16.webp": "Hero/Corin/Model-v0.1/H04-Idle16.webp",
  "corin-idle8.webp": "Hero/Corin/Model-v0.1/H04-Idle8.webp",
  "corin-acts.webp": "Hero/Corin/Model-v0.1/H04-Battle.webp",
  "mira-walk16.webp": "Hero/Mira/Model-v0.1/H03-Walk16.webp",
  "mira-idle16.webp": "Hero/Mira/Model-v0.1/H03-Idle16.webp",
  "mira-idle8.webp": "Hero/Mira/Model-v0.1/H03-Idle8.webp",
  "mira-acts.webp": "Hero/Mira/Model-v0.1/H03-Battle.webp",
  "garrick-walk16.webp": "Hero/Garrick/Model-v0.1/H08-Walk16.webp",
  "garrick-idle16.webp": "Hero/Garrick/Model-v0.1/H08-Idle16.webp",
  "garrick-idle8.webp": "Hero/Garrick/Model-v0.1/H08-Idle8.webp",
  "garrick-acts.webp": "Hero/Garrick/Model-v0.1/H08-Battle.webp",
  "seraphine-walk16.webp": "Hero/Seraphine/Model-v0.1/H09-Walk16.webp",
  "seraphine-idle16.webp": "Hero/Seraphine/Model-v0.1/H09-Idle16.webp",
  "seraphine-idle8.webp": "Hero/Seraphine/Model-v0.1/H09-Idle8.webp",
  "seraphine-acts.webp": "Hero/Seraphine/Model-v0.1/H09-Battle.webp",
  "aurel-walk16.webp": "Hero/Aurel/Model-v0.1/H10-Walk16.webp",
  "aurel-idle16.webp": "Hero/Aurel/Model-v0.1/H10-Idle16.webp",
  "aurel-idle8.webp": "Hero/Aurel/Model-v0.1/H10-Idle8.webp",
  "aurel-acts.webp": "Hero/Aurel/Model-v0.1/H10-Battle.webp",
  "aurel-master.webp": "Hero/Aurel/H10-B_Master.webp",
  "aurel-portrait.webp": "Hero/Aurel/H10-C_Portrait.webp",
  "aurel-cutout.webp": "Hero/Aurel/H10-Cutout.webp",
  "lyra-master.webp": "Hero/Lyra/H07-B_Master.webp",
  "lyra-portrait.webp": "Hero/Lyra/H07-C_Portrait.webp",
  "lyra-cutout.webp": "Hero/Lyra/H07-Cutout.webp",
  "elyra-master.webp": "Hero/Elyra/H02-B_Master.webp",
  "elyra-portrait.webp": "Hero/Elyra/H02-C_Portrait.webp",
  "mira-master.webp": "Hero/Mira/H03-B_Master.webp",
  "mira-portrait.webp": "Hero/Mira/H03-C_Portrait.webp",
  "corin-master.webp": "Hero/Corin/H04-B_Master.webp",
  "corin-portrait.webp": "Hero/Corin/H04-C_Portrait.webp",
  "rhea-master.webp": "Hero/Rhea/H05-B_Master.webp",
  "rhea-portrait.webp": "Hero/Rhea/H05-C_Portrait.webp",
  "sylas-master.webp": "Hero/Sylas/H06-B_Master.webp",
  "sylas-portrait.webp": "Hero/Sylas/H06-C_Portrait.webp",
  "sylas-cutout.webp": "Hero/Sylas/H06-Cutout.webp",
  "seraphine-master.webp": "Hero/Seraphine/H09-B_Master.webp",
  "seraphine-portrait.webp": "Hero/Seraphine/H09-C_Portrait.webp",
  "seraphine-cutout.webp": "Hero/Seraphine/H09-Cutout.webp",
  "garrick-master.webp": "Hero/Garrick/H08-B_Master.webp",
  "garrick-portrait.webp": "Hero/Garrick/H08-C_Portrait.webp",
  "kaelen-cutout.webp": "Hero/Kaelen/H01-Cutout.webp",
  "elyra-cutout.webp": "Hero/Elyra/H02-Cutout.webp",
  "mira-cutout.webp": "Hero/Mira/H03-Cutout.webp",
  "corin-cutout.webp": "Hero/Corin/H04-Cutout.webp",
  "rhea-cutout.webp": "Hero/Rhea/H05-Cutout.webp",
  "garrick-cutout.webp": "Hero/Garrick/H08-Cutout.webp",
  "summon-night.webp": "Map/MAP-01-Summon-Night.webp",
  "slime.webp": "Monster/M01-Starshard-Slime/M01.webp",
  "wolf.webp": "Monster/M02-Trail-Wolf/M02.webp",
  "goblin-warrior.webp": "Monster/M03-Goblin-Warrior/M03.webp",
  "goblin-archer.webp": "Monster/M04-Goblin-Archer/M04.webp",
  "goblin-guard.webp": "Monster/M05-Goblin-Guard/M05.webp",
  "goblin-shaman.webp": "Monster/M06-Goblin-Shaman/M06.webp",
  "goblin-chieftain.webp": "Monster/M07-Goblin-Chieftain/M07.webp",
  "venom-sac.webp": "Monster/P1/F07-Venom-Sac-Game.webp",
  "floor-1.webp": "Map/Tower/F01-Game.webp",
  "floor-2.webp": "Map/Tower/F02-Game.webp",
  "floor-3.webp": "Map/Tower/F03-Game.webp",
  "floor-4.webp": "Map/Tower/F04-Game.webp",
  "floor-5.webp": "Map/Tower/F05-Game.webp",
  "floor-6.webp": "Map/Tower/F06-Game.webp",
};

const root = fileURLToPath(new URL("..", import.meta.url));
const source = join(resolve(process.argv[2] ?? join(root, "../ai-workspace")), "valorspire/Art/Concepts");
const target = join(root, "apps/client/public/art");

const missing = Object.values(FILES).filter((f) => !existsSync(join(source, f)));
if (missing.length > 0) {
  console.error(`Art not found under ${source}:\n  ${missing.join("\n  ")}\nPass the path to ai-workspace: npm run art:sync -- <path>`);
  process.exit(1);
}
// Start clean, so files that are no longer used do not end up in the single-file build.
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const [name, from] of Object.entries(FILES)) copyFileSync(join(source, from), join(target, name));
console.log(`Copied ${Object.keys(FILES).length} files to apps/client/public/art`);
