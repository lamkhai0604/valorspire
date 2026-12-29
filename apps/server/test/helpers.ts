import { placeholderData, type GameData } from "@valorspire/game-data";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { buildApp } from "../src/app.ts";
import { FakeClock } from "../src/clock.ts";
import { createDb, type Db } from "../src/db.ts";

/** Server tests need a migrated PostgreSQL database; they are skipped when this is unset. */
export const TEST_DATABASE_URL = process.env["TEST_DATABASE_URL"];

export interface TestApp {
  app: FastifyInstance;
  db: Db;
  clock: FakeClock;
  /** Seeds handed to battles in order; falls back to 1 when empty. */
  seeds: number[];
  /** The game data the app reads. Tests may mutate it to simulate a content update. */
  data: GameData;
  close(): Promise<void>;
}

export async function makeApp(opts: { authRateLimit?: number; mutableData?: boolean } = {}): Promise<TestApp> {
  const db = createDb(TEST_DATABASE_URL!);
  await db.$executeRawUnsafe(`TRUNCATE "AutoBatch", "FloorClear", "Battle", "Hero", "Session", "Player", "Account" CASCADE`);
  const clock = new FakeClock();
  const seeds: number[] = [];
  const data = opts.mutableData ? structuredClone(placeholderData) : placeholderData;
  const app = await buildApp({
    db,
    clock,
    data,
    seed: () => seeds.shift() ?? 1,
    sessionDays: 30,
    logLevel: "silent",
    authRateLimit: opts.authRateLimit ?? 10_000,
  });
  return {
    app,
    db,
    clock,
    seeds,
    data,
    close: async () => {
      await app.close();
      await db.$disconnect();
    },
  };
}

let keyCounter = 0;
export const newKey = () => `test-key-${Date.now()}-${++keyCounter}`;

export async function register(app: FastifyInstance, email = `player${++keyCounter}@example.test`, password = "correct horse battery") {
  const res = await app.inject({ method: "POST", url: "/auth/register", payload: { email, password } });
  if (res.statusCode !== 201) throw new Error(`register failed: ${res.statusCode} ${res.body}`);
  return (res.json() as { token: string }).token;
}

type Method = "GET" | "POST" | "PUT";
export function client(app: FastifyInstance, token: string) {
  const call = (method: Method, url: string, payload?: unknown, headers: Record<string, string> = {}): Promise<LightMyRequestResponse> =>
    app.inject({ method, url, headers: { authorization: `Bearer ${token}`, ...headers }, ...(payload !== undefined ? { payload: payload as object } : {}) });
  return {
    call,
    me: async () => (await call("GET", "/me")).json() as MeView,
    tower: (floor: number, key = newKey()) => call("POST", `/tower/${floor}/battles`, undefined, { "idempotency-key": key }),
    dungeon: (difficulty: string, mode: "live" | "dispatch", key = newKey()) =>
      call("POST", `/dungeons/D01/${difficulty}/battles`, { mode }, { "idempotency-key": key }),
    claim: (id: string) => call("POST", `/battles/${id}/claim`),
    battle: (id: string) => call("GET", `/battles/${id}`),
  };
}

export interface MeView {
  resources: { gold: number; ore: number };
  tower: { highestFloor: number; nextFloor: number; floors: number };
  gachaUnlocked: boolean;
  summon: { unlocked: boolean; shards: number; ratesPerMille: Record<string, number>; epicWithin: number; wishedHero: string | null; wishable: string[]; freeTen: boolean };
  heroes: Array<{ id: string; templateId: string; squadSlot: number | null; status: string; secondsRemaining: number; level: number; xp: number; xpToNext: number; stars: number; souls: number; levelCap: number; origin: string }>;
  dispatches: Array<{ battleId: string; secondsRemaining: number }>;
}

export interface BattleView {
  id: string;
  status: string;
  readyAt: string;
  secondsRemaining: number;
  result: null | { outcome: string; reason: string; hash: string; injuredHeroIds: string[]; log: unknown[]; header: { seed: number } };
  reward: null | { gold: number; ore: number; shards: number; firstClear: boolean; gachaUnlocked: boolean; souls: Array<{ heroId: string; count: number }>; joined: Array<{ heroId: string; templateId: string; level: number }>; heroes: Array<{ heroId: string; xp: number; from: number; to: number }> };
}

export const body = <T = { battle: BattleView; replayed?: boolean; alreadyClaimed?: boolean }>(res: LightMyRequestResponse): T => res.json() as T;
