import type { GameData, HeroClass } from "@valorspire/game-data";
import type { Role } from "@valorspire/sim";
import { dummyPasswordHash, hashPassword, verifyPassword } from "../auth/password.ts";
import { hashToken, newSessionToken } from "../auth/tokens.ts";
import type { Clock } from "../clock.ts";
import type { Db } from "../db.ts";
import { AppError } from "../errors.ts";

export interface SessionInfo {
  token: string;
  expiresAt: Date;
  accountId: string;
}

export interface AccountServiceDeps {
  db: Db;
  clock: Clock;
  data: GameData;
  sessionDays: number;
}

/** Starter heroes come with a class matching their placeholder role. */
const ROLE_TO_CLASS: Record<Role, HeroClass> = {
  tank: "tanker",
  warrior: "warrior",
  assassin: "assassin",
  archer: "archer",
  mage: "mage",
  healer: "healer",
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class AccountService {
  private readonly deps: AccountServiceDeps;

  constructor(deps: AccountServiceDeps) {
    this.deps = deps;
  }

  private async createSession(accountId: string): Promise<SessionInfo> {
    const token = newSessionToken();
    const expiresAt = new Date(this.deps.clock.now().getTime() + this.deps.sessionDays * 86_400_000);
    await this.deps.db.session.create({ data: { accountId, tokenHash: hashToken(token), expiresAt } });
    return { token, expiresAt, accountId };
  }

  /** Creates the account, its save and the four starter heroes already placed in the squad (D2). */
  async register(emailRaw: string, password: string): Promise<SessionInfo> {
    const email = normalizeEmail(emailRaw);
    const passwordHash = await hashPassword(password);
    const { db, data } = this.deps;
    const existing = await db.account.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new AppError("EMAIL_TAKEN", "An account with this email already exists.");
    let accountId: string;
    try {
      accountId = await db.$transaction(async (tx) => {
        const account = await tx.account.create({ data: { email, passwordHash } });
        await tx.player.create({ data: { accountId: account.id } });
        await tx.hero.createMany({
          data: data.starterSquad.map((m) => ({
            accountId: account.id,
            templateId: m.templateId,
            origin: "STARTER" as const,
            level: m.level,
            stars: m.stars,
            originStars: m.stars,
            heroClass: ROLE_TO_CLASS[data.heroes[m.templateId]!.role],
            squadSlot: m.slot,
          })),
        });
        return account.id;
      });
    } catch (err) {
      // Two registrations racing for the same email: the unique index decides.
      if ((err as { code?: string }).code === "P2002") throw new AppError("EMAIL_TAKEN", "An account with this email already exists.");
      throw err;
    }
    return this.createSession(accountId);
  }

  async login(emailRaw: string, password: string): Promise<SessionInfo> {
    const account = await this.deps.db.account.findUnique({ where: { email: normalizeEmail(emailRaw) } });
    const ok = await verifyPassword(password, account?.passwordHash ?? (await dummyPasswordHash()));
    if (!account || !ok) throw new AppError("INVALID_CREDENTIALS", "Email or password is incorrect.");
    return this.createSession(account.id);
  }

  async logout(token: string): Promise<void> {
    await this.deps.db.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: this.deps.clock.now() },
    });
  }

  /** Returns the account id for a valid, unexpired, unrevoked token. */
  async authenticate(token: string): Promise<string> {
    const session = await this.deps.db.session.findUnique({ where: { tokenHash: hashToken(token) } });
    if (!session || session.revokedAt || session.expiresAt <= this.deps.clock.now()) {
      throw new AppError("UNAUTHORIZED", "Sign in again.");
    }
    return session.accountId;
  }
}
