import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hashToken } from "../src/auth/tokens.ts";
import { TEST_DATABASE_URL, client, makeApp, register, type TestApp } from "./helpers.ts";

describe.skipIf(!TEST_DATABASE_URL)("accounts and sessions", () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await makeApp();
  });
  afterEach(async () => t.close());

  it("registering creates a save with the four starter heroes already in the squad (D2)", async () => {
    const token = await register(t.app, "New@Example.test");
    const me = await client(t.app, token).me();
    expect(me.resources).toEqual({ gold: 0, ore: 0 });
    expect(me.tower).toEqual({ highestFloor: 0, nextFloor: 1, floors: 5 });
    expect(me.gachaUnlocked).toBe(false);
    expect(me.heroes.map((h) => [h.squadSlot, h.templateId, h.status, h.origin])).toEqual([
      [0, "H01", "ready", "STARTER"],
      [1, "H02", "ready", "STARTER"],
      [2, "H04", "ready", "STARTER"],
      [3, "H03", "ready", "STARTER"],
    ]);
    // Hero progression v0.2: fixed class and rarity, everyone starts at 1 star.
    const full = (await client(t.app, token).call("GET", "/me")).json().heroes as Array<Record<string, unknown>>;
    expect(full.map((h) => [h["heroClass"], h["rarity"], h["stars"], h["levelCap"], h["trainingBudget"], h["nextStar"]])).toEqual([
      ["tanker", "common", 1, 20, 50, { stars: 2, souls: 1 }],
      ["archer", "common", 1, 20, 50, { stars: 2, souls: 1 }],
      ["mage", "common", 1, 20, 50, { stars: 2, souls: 1 }],
      ["healer", "common", 1, 20, 50, { stars: 2, souls: 1 }],
    ]);
  });

  it("an account can hold only one copy of each hero", async () => {
    await register(t.app);
    const hero = await t.db.hero.findFirstOrThrow({ where: { templateId: "H01" } });
    await expect(t.db.hero.create({ data: { accountId: hero.accountId, templateId: "H01", origin: "GACHA" } })).rejects.toMatchObject({ code: "P2002" });
  });

  it("emails are unique regardless of case", async () => {
    await register(t.app, "dup@example.test");
    const res = await t.app.inject({ method: "POST", url: "/auth/register", payload: { email: "DUP@example.test", password: "another password" } });
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe("EMAIL_TAKEN");
  });

  it("rejects weak input", async () => {
    for (const payload of [{ email: "not-an-email", password: "long enough pw" }, { email: "a@example.test", password: "short" }, {}]) {
      const res = await t.app.inject({ method: "POST", url: "/auth/register", payload });
      expect(res.statusCode).toBe(400);
    }
  });

  it("login gives the same error for a wrong password and an unknown email", async () => {
    await register(t.app, "who@example.test", "the right password");
    const wrong = await t.app.inject({ method: "POST", url: "/auth/login", payload: { email: "who@example.test", password: "the wrong password" } });
    const unknown = await t.app.inject({ method: "POST", url: "/auth/login", payload: { email: "nobody@example.test", password: "the wrong password" } });
    expect([wrong.statusCode, unknown.statusCode]).toEqual([401, 401]);
    expect(wrong.json()).toEqual(unknown.json());
    const ok = await t.app.inject({ method: "POST", url: "/auth/login", payload: { email: "WHO@example.test", password: "the right password" } });
    expect(ok.statusCode).toBe(200);
  });

  it("stores only hashes of passwords and tokens", async () => {
    const token = await register(t.app, "hash@example.test", "plain text secret");
    const account = await t.db.account.findUniqueOrThrow({ where: { email: "hash@example.test" } });
    expect(account.passwordHash).toMatch(/^scrypt\$/);
    expect(account.passwordHash).not.toContain("plain text secret");
    const sessions = await t.db.session.findMany({ where: { accountId: account.id } });
    expect(sessions.map((s) => s.tokenHash)).toEqual([hashToken(token)]);
  });

  it("logout revokes the token", async () => {
    const token = await register(t.app);
    const c = client(t.app, token);
    expect((await c.call("POST", "/auth/logout")).statusCode).toBe(204);
    expect((await c.call("GET", "/me")).statusCode).toBe(401);
  });

  it("sessions expire on the server clock", async () => {
    const token = await register(t.app);
    t.clock.advance(31 * 86_400);
    expect((await client(t.app, token).call("GET", "/me")).statusCode).toBe(401);
  });

  it("protected routes need a valid bearer token", async () => {
    expect((await t.app.inject({ method: "GET", url: "/me" })).statusCode).toBe(401);
    expect((await client(t.app, "made-up-token").call("GET", "/me")).statusCode).toBe(401);
  });

  it("sign-in routes are rate limited", async () => {
    const limited = await makeApp({ authRateLimit: 3 });
    try {
      const codes: number[] = [];
      for (let i = 0; i < 4; i++) {
        codes.push((await limited.app.inject({ method: "POST", url: "/auth/login", payload: { email: "x@example.test", password: "whatever pw" } })).statusCode);
      }
      expect(codes).toEqual([401, 401, 401, 429]);
    } finally {
      await limited.close();
    }
  });
});
