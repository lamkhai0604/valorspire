import { placeholderData, validateGameData } from "@valorspire/game-data";
import { buildApp } from "./app.ts";
import { systemClock } from "./clock.ts";
import { loadConfig } from "./config.ts";
import { createDb } from "./db.ts";
import { cryptoSeed } from "./services/battles.ts";

const config = loadConfig();
validateGameData(placeholderData);
const db = createDb(config.DATABASE_URL);
const app = await buildApp({ db, clock: systemClock, data: placeholderData, seed: cryptoSeed, sessionDays: config.SESSION_DAYS, logLevel: config.LOG_LEVEL });

const shutdown = async () => {
  await app.close();
  await db.$disconnect();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await app.listen({ port: config.PORT, host: config.HOST });
