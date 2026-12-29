import { Rng, type Rarity } from "@valorspire/sim";
import type { HeroDef } from "./types.ts";

/**
 * Summon v0.1 (ai-workspace valorspire/Plan/SUMMON-v0.1.md). Every number is a
 * TRIAL value until ChatGPT has reviewed it. The same code draws on the server
 * and in the prototype, and one seed always gives the same calls.
 */
export const SUMMON_RULES = 1;
/** Chance per call, in per mille. */
export const SUMMON_RATES: Readonly<Record<Rarity, number>> = { common: 700, rare: 250, epic: 50 };
/** An Epic comes by this call at the latest, counted from the last one. */
export const EPIC_GUARANTEE = 40;
export const SHARDS_PER_CALL = 1;
export const SUMMON_SIZES = [1, 10] as const;
export type SummonSize = (typeof SUMMON_SIZES)[number];

const TIERS: readonly Rarity[] = ["common", "rare", "epic"];
type Pool = Readonly<Record<string, Pick<HeroDef, "id" | "rarity">>>;

export const heroesOf = (pool: Pool, rarity: Rarity): string[] => Object.values(pool).filter((h) => h.rarity === rarity).map((h) => h.id).sort();

/** What the player is shown. A rarity nobody has yet gives its share to the one below. */
export function summonRates(pool: Pool): Record<Rarity, number> {
  const rates = { ...SUMMON_RATES };
  for (let i = TIERS.length - 1; i > 0; i--) {
    const tier = TIERS[i]!;
    if (heroesOf(pool, tier).length > 0) continue;
    rates[TIERS[i - 1]!] += rates[tier];
    rates[tier] = 0;
  }
  return rates;
}

export interface SummonRequest {
  count: SummonSize;
  seed: number;
  /** Calls since the last Epic. */
  pity: number;
  /** The Epic the player wants. Any Epic call is this hero. */
  wish: string | null;
  owned: ReadonlySet<string>;
  /** The player's first ten calls hold at least one hero they do not have, if there is one below Epic. */
  welcome?: boolean;
}

export interface SummonedHero {
  heroId: string;
  rarity: Rarity;
  /** A new hero. Otherwise the call gives one Hero Soul. */
  fresh: boolean;
}

export function summon(pool: Pool, request: SummonRequest): { results: SummonedHero[]; pity: number } {
  const rng = new Rng(request.seed);
  const rates = summonRates(pool);
  const has = (tier: Rarity) => heroesOf(pool, tier).length > 0;
  let { pity } = request;
  const tiers: Rarity[] = [];
  for (let i = 0; i < request.count; i++) {
    pity += 1;
    const roll = rng.int(1000);
    let tier: Rarity = roll < rates.epic ? "epic" : roll < rates.epic + rates.rare ? "rare" : "common";
    if (pity >= EPIC_GUARANTEE && has("epic")) tier = "epic";
    // Ten calls together hold a Rare or better, once there are Rare heroes.
    if (tier === "common" && i === 9 && has("rare") && tiers.every((t) => t === "common")) tier = "rare";
    if (tier === "epic") pity = 0;
    tiers.push(tier);
  }
  const drawn = tiers.map((tier) => {
    const heroes = heroesOf(pool, tier);
    const pick = heroes[rng.int(heroes.length)]!;
    return tier === "epic" && request.wish !== null && heroes.includes(request.wish) ? request.wish : pick;
  });
  if (request.welcome && drawn.every((id) => request.owned.has(id))) {
    const unknown = [...heroesOf(pool, "rare"), ...heroesOf(pool, "common")].filter((id) => !request.owned.has(id));
    const newcomer = unknown[0];
    const place = newcomer ? tiers.lastIndexOf(pool[newcomer]!.rarity) : -1;
    if (newcomer && place >= 0) drawn[place] = newcomer;
  }
  const known = new Set(request.owned);
  const results = drawn.map((heroId, i) => {
    const fresh = !known.has(heroId);
    known.add(heroId);
    return { heroId, rarity: tiers[i]!, fresh };
  });
  return { results, pity };
}
