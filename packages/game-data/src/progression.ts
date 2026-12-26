/**
 * Hero progression contracts from the hero design sketch v0.1 (ai-workspace
 * valorspire/Art/Concepts/Hero/HERO-DESIGN-v0.1.md). Direction approved by
 * Khai; numbers marked PROVISIONAL or ILLUSTRATIVE wait for S3.
 */

/** The six stats shown on a summon card. */
export interface CardStats {
  hp: number;
  atk: number;
  def: number;
  /** Magic power: magic damage and healing. */
  mag: number;
  /** Speed: movement and how often the hero acts. */
  spd: number;
  /** Luck: chance of rare resources. No combat effect planned. */
  luk: number;
}

export const CARD_STAT_KEYS = ["hp", "atk", "def", "mag", "spd", "luk"] as const satisfies readonly (keyof CardStats)[];

/** Seven combat classes. A summoned hero starts with no class; the player chooses. */
export const HERO_CLASSES = ["tanker", "warrior", "mage", "assassin", "healer", "support", "archer"] as const;
export type HeroClass = (typeof HERO_CLASSES)[number];

/** Primary and secondary stat each class leans on (a hint for the player, never a lock). */
export const CLASS_STATS: Readonly<Record<HeroClass, { primary: keyof CardStats; secondary: keyof CardStats }>> = {
  tanker: { primary: "def", secondary: "hp" },
  warrior: { primary: "atk", secondary: "hp" },
  mage: { primary: "mag", secondary: "spd" },
  assassin: { primary: "spd", secondary: "atk" },
  healer: { primary: "mag", secondary: "hp" },
  support: { primary: "spd", secondary: "mag" },
  archer: { primary: "atk", secondary: "spd" },
};

export interface ClassSuggestion {
  heroClass: HeroClass;
  /** The two stats behind the suggestion, so the client can say why in one line. */
  primary: keyof CardStats;
  secondary: keyof CardStats;
  score: number;
}

/**
 * Hero design v0.1 §8: suggest the two best-fitting classes from the six
 * stats and the talent. Advisory only: no class is locked and following or
 * ignoring the suggestion has no reward or penalty.
 * PROVISIONAL weights (primary × 2 + secondary) and tie-break (class order);
 * the design says both are still to be discussed.
 */
export function suggestClasses(card: CardStats, talent?: TalentDef): ClassSuggestion[] {
  const c = talent ? applyTalent(card, talent) : card;
  return HERO_CLASSES.map((heroClass) => {
    const { primary, secondary } = CLASS_STATS[heroClass];
    return { heroClass, primary, secondary, score: 2 * c[primary] + c[secondary] };
  })
    .sort((a, b) => b.score - a.score || HERO_CLASSES.indexOf(a.heroClass) - HERO_CLASSES.indexOf(b.heroClass))
    .slice(0, 2);
}

/** Exactly one innate talent per hero, kept when stars rise. Example set from the sketch; effects ILLUSTRATIVE. */
export interface TalentDef {
  id: string;
  name: string;
  effect: { kind: "statPct"; stat: keyof CardStats; pct: number } | { kind: "miningPct"; pct: number } | { kind: "healingPct"; pct: number };
}

export const EXAMPLE_TALENTS: readonly TalentDef[] = [
  { id: "T-IRON-BONE", name: "Thiết Cốt", effect: { kind: "statPct", stat: "def", pct: 15 } },
  { id: "T-BATTLE-WILL", name: "Chiến Ý", effect: { kind: "statPct", stat: "atk", pct: 15 } },
  { id: "T-DEEP-MANA", name: "Ma Lực Dồi Dào", effect: { kind: "statPct", stat: "mag", pct: 15 } },
  { id: "T-SWIFT", name: "Thần Tốc", effect: { kind: "statPct", stat: "spd", pct: 15 } },
  { id: "T-VITALITY", name: "Sinh Mệnh", effect: { kind: "statPct", stat: "hp", pct: 15 } },
  { id: "T-LUCKY", name: "Con Cưng May Mắn", effect: { kind: "statPct", stat: "luk", pct: 15 } },
  { id: "T-MINER", name: "Thiên Tài Khai Khoáng", effect: { kind: "miningPct", pct: 25 } },
  { id: "T-GOLDEN-HAND", name: "Bàn Tay Vàng", effect: { kind: "healingPct", pct: 20 } },
];

/** Applies a stat talent to the card. Other talents act outside the card. Integer, rounded down. */
export function applyTalent(card: CardStats, talent: TalentDef): CardStats {
  if (talent.effect.kind !== "statPct") return { ...card };
  const { stat, pct } = talent.effect;
  return { ...card, [stat]: Math.floor((card[stat] * (100 + pct)) / 100) };
}

/**
 * Star ascension (Khai's proposal, 2026-12-25 Pacific): minimum hero level to
 * go from the previous star to this one. A hero summoned at 5★ (SSR) skips all four.
 */
export const ASCENSION_MIN_LEVEL: Readonly<Record<2 | 3 | 4 | 5, number>> = { 2: 20, 3: 35, 4: 50, 5: 60 };
export const MAX_CURRENT_STARS = 5;

/** Level gate only; material costs are not decided. With enough level and materials, ascension always succeeds. */
export function canAscend(currentStars: number, level: number): boolean {
  if (!Number.isInteger(currentStars) || currentStars < 1 || currentStars >= MAX_CURRENT_STARS) return false;
  const next = (currentStars + 1) as 2 | 3 | 4 | 5;
  return level >= ASCENSION_MIN_LEVEL[next];
}

/**
 * Option B (Khai, 2026-12-25 Pacific): at equal current stars, a higher
 * original star gives a slightly higher potential ceiling. ILLUSTRATIVE test
 * values for S3; not applied to combat yet and not to all six stats.
 */
export const POTENTIAL_CEILING_PCT_BY_ORIGIN_STARS: readonly number[] = [100, 102, 105, 108, 112];
