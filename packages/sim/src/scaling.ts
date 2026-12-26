import { LEVEL_GROWTH_PCT, STAR_MULTIPLIER_PCT } from "./constants.ts";
import type { Stats } from "./types.ts";

/** PROVISIONAL: integer stat scaling by level and stars. */
export function scaleStats(base: Stats, level: number, stars: number): Stats {
  const starPct = STAR_MULTIPLIER_PCT[stars - 1] ?? 100;
  const levelPct = 100 + (level - 1) * LEVEL_GROWTH_PCT;
  const scale = (v: number) => Math.floor((v * starPct * levelPct) / 10_000);
  return {
    hp: Math.max(1, scale(base.hp)),
    atk: scale(base.atk),
    def: scale(base.def),
    matk: scale(base.matk),
    mdef: scale(base.mdef),
    attackIntervalTicks: base.attackIntervalTicks,
    range: base.range,
    critPerMille: base.critPerMille,
  };
}
