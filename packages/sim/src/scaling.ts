import { LEVEL_GROWTH_PCT, RARITY_PCT, STAR_BONUS_PCT } from "./constants.ts";
import type { Rarity, StatBonus, Stats } from "./types.ts";

export interface StatInput {
  /** B: value for this class and stat at level 1, before rarity. */
  base: number;
  rarity: Rarity;
  stars: number;
  level: number;
  /** T + E: permanent training gain plus flat bonuses from gear. */
  flat?: number;
}

/**
 * Hero progression v0.2 §2: raw = B × (r + s) / 100 + L + T + E.
 * Works in whole hundredths and rounds down once at the end, so every machine
 * gets the same integer and replays stay identical.
 */
export function permanentStat({ base, rarity, stars, level, flat = 0 }: StatInput): number {
  const starPct = STAR_BONUS_PCT[stars - 1];
  if (starPct === undefined) throw new RangeError(`stars must be 1-${STAR_BONUS_PCT.length}`);
  const levelGain = base * LEVEL_GROWTH_PCT * (level - 1);
  return Math.floor((base * (RARITY_PCT[rarity] + starPct) + levelGain + flat * 100) / 100);
}

/** Applies the formula to the combat stats that grow. Interval, range and crit chance do not. */
export function scaleStats(base: Stats, level: number, stars: number, rarity: Rarity = "common", bonus: StatBonus = {}): Stats {
  const grow = (stat: keyof StatBonus) => permanentStat({ base: base[stat], rarity, stars, level, flat: bonus[stat] ?? 0 });
  return {
    hp: Math.max(1, grow("hp")),
    atk: grow("atk"),
    def: grow("def"),
    matk: grow("matk"),
    mdef: grow("mdef"),
    attackIntervalTicks: base.attackIntervalTicks,
    range: base.range,
    critPerMille: base.critPerMille,
  };
}
