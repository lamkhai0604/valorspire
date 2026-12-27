import rateLimit from "@fastify/rate-limit";
import { AUTO_BATCH_SIZES, STAR_STEPS, type GameData } from "@valorspire/game-data";
import { FORMATION_IDS } from "@valorspire/sim";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { ZodError, z } from "zod";
import type { Clock } from "./clock.ts";
import type { Db } from "./db.ts";
import { AppError } from "./errors.ts";
import { IDEMPOTENCY_KEY } from "./rules.ts";
import { AccountService } from "./services/accounts.ts";
import { AutoService } from "./services/auto.ts";
import { BattleService, type SeedSource } from "./services/battles.ts";
import { PlayerService } from "./services/player.ts";
import { SummonService } from "./services/summon.ts";

export interface AppDeps {
  db: Db;
  clock: Clock;
  data: GameData;
  seed: SeedSource;
  sessionDays: number;
  logLevel?: string;
  /** Requests per minute per IP on the sign-in routes. */
  authRateLimit?: number;
}

declare module "fastify" {
  interface FastifyRequest {
    accountId: string;
  }
}

const Credentials = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(256),
});
const Uuid = z.string().uuid();
const FloorParam = z.object({ floor: z.coerce.number().int().min(1).max(1000) });
const DungeonParams = z.object({ dungeonId: z.string().min(1).max(32), difficulty: z.enum(["easy", "normal", "hard"]) });
const DungeonBody = z.object({ mode: z.enum(["live", "dispatch"]) });
const AutoBody = z.object({ battles: z.number().refine((n) => (AUTO_BATCH_SIZES as readonly number[]).includes(n), `battles must be one of ${AUTO_BATCH_SIZES.join(", ")}`) });
const AscendBody = z.object({ stars: z.number().int().min(2).max(STAR_STEPS.length) });
const IdParams = z.object({ id: Uuid });
const AutoBattleParams = z.object({ id: Uuid, index: z.coerce.number().int().min(0).max(Math.max(...AUTO_BATCH_SIZES) - 1) });
const SummonBody = z.object({ count: z.union([z.literal(1), z.literal(10)]) });
const WishBody = z.object({ heroId: z.string().min(1).max(32).nullable() });
const SquadBody = z.object({
  slots: z.array(z.object({ slot: z.number().int().min(0).max(3), heroId: Uuid })).min(1).max(4),
  /** Left out keeps the current one. */
  formation: z.enum(FORMATION_IDS).optional(),
});

function bearer(req: FastifyRequest): string {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) throw new AppError("UNAUTHORIZED", "Sign in first.");
  return h.slice("Bearer ".length).trim();
}

function idempotencyKey(req: FastifyRequest): string {
  const key = req.headers["idempotency-key"];
  if (typeof key !== "string" || !IDEMPOTENCY_KEY.test(key)) {
    throw new AppError("BAD_REQUEST", "Send an Idempotency-Key header of 8-64 letters, digits, - or _.");
  }
  return key;
}

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: deps.logLevel ?? "info" }, bodyLimit: 16 * 1024 });
  const accounts = new AccountService(deps);
  const players = new PlayerService(deps);
  const battles = new BattleService(deps);
  const autos = new AutoService(deps);
  const summons = new SummonService(deps);

  await app.register(rateLimit, { global: false });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof AppError) {
      return reply.status(err.status).send({ error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
    }
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: { code: "BAD_REQUEST", message: "Invalid request.", details: { issues: err.issues.map((i) => ({ path: i.path, message: i.message })) } } });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) {
      return reply.status(status).send({ error: { code: status === 429 ? "RATE_LIMITED" : "BAD_REQUEST", message: (err as Error).message } });
    }
    req.log.error({ err }, "unhandled error");
    return reply.status(500).send({ error: { code: "INTERNAL", message: "Something went wrong." } });
  });

  const authLimit = { config: { rateLimit: { max: deps.authRateLimit ?? 10, timeWindow: "1 minute" } } };
  const authed = {
    preHandler: async (req: FastifyRequest) => {
      req.accountId = await accounts.authenticate(bearer(req));
    },
  };

  app.get("/health", async () => ({ ok: true }));

  app.post("/auth/register", authLimit, async (req, reply) => {
    const body = Credentials.parse(req.body);
    const s = await accounts.register(body.email, body.password);
    return reply.status(201).send({ token: s.token, expiresAt: s.expiresAt.toISOString() });
  });

  app.post("/auth/login", authLimit, async (req) => {
    const body = Credentials.parse(req.body);
    const s = await accounts.login(body.email, body.password);
    return { token: s.token, expiresAt: s.expiresAt.toISOString() };
  });

  app.post("/auth/logout", authed, async (req, reply) => {
    await accounts.logout(bearer(req));
    return reply.status(204).send();
  });

  app.get("/me", authed, async (req) => players.state(req.accountId));

  app.post("/heroes/:id/ascend", authed, async (req) => players.ascend(req.accountId, IdParams.parse(req.params).id, AscendBody.parse(req.body ?? {}).stars));

  app.put("/squad", authed, async (req) => {
    const body = SquadBody.parse(req.body);
    return players.setSquad(req.accountId, body.slots, body.formation);
  });

  app.post("/tower/:floor/battles", authed, async (req, reply) => {
    const { floor } = FloorParam.parse(req.params);
    const r = await battles.startTower(req.accountId, floor, idempotencyKey(req));
    return reply.status(r.replayed ? 200 : 201).send(r);
  });

  app.get("/tower/:floor/auto", authed, async (req) => autos.preview(req.accountId, FloorParam.parse(req.params).floor));

  app.post("/tower/:floor/auto", authed, async (req, reply) => {
    const { floor } = FloorParam.parse(req.params);
    const { battles: requested } = AutoBody.parse(req.body ?? {});
    const r = await autos.start(req.accountId, floor, requested, idempotencyKey(req));
    return reply.status(r.replayed ? 200 : 201).send(r);
  });

  app.post("/auto/:id/stop", authed, async (req) => autos.stop(req.accountId, IdParams.parse(req.params).id));

  app.post("/auto/:id/acknowledge", authed, async (req, reply) => {
    await autos.acknowledge(req.accountId, IdParams.parse(req.params).id);
    return reply.status(204).send();
  });

  app.get("/auto/:id/battles/:index", authed, async (req) => {
    const { id, index } = AutoBattleParams.parse(req.params);
    return autos.watch(req.accountId, id, index);
  });

  app.post("/dungeons/:dungeonId/:difficulty/battles", authed, async (req, reply) => {
    const { dungeonId, difficulty } = DungeonParams.parse(req.params);
    const { mode } = DungeonBody.parse(req.body ?? {});
    const r = await battles.startDungeon(req.accountId, dungeonId, difficulty, mode === "live" ? "LIVE" : "DISPATCH", idempotencyKey(req));
    return reply.status(r.replayed ? 200 : 201).send(r);
  });

  app.get("/battles/:id", authed, async (req) => {
    const id = Uuid.safeParse((req.params as { id?: string }).id);
    if (!id.success) throw new AppError("NOT_FOUND", "Battle not found.");
    return battles.get(req.accountId, id.data);
  });

  app.post("/battles/:id/claim", authed, async (req) => {
    const id = Uuid.safeParse((req.params as { id?: string }).id);
    if (!id.success) throw new AppError("NOT_FOUND", "Battle not found.");
    return battles.claim(req.accountId, id.data);
  });

  app.post("/summon/calls", authed, async (req, reply) => {
    const { count } = SummonBody.parse(req.body ?? {});
    const r = await summons.call(req.accountId, count, idempotencyKey(req));
    return reply.status(r.replayed ? 200 : 201).send(r);
  });

  app.put("/summon/wish", authed, async (req) => {
    await summons.wish(req.accountId, WishBody.parse(req.body ?? {}).heroId);
    return players.state(req.accountId);
  });

  return app;
}
