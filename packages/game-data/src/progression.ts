import type { Role } from "@valorspire/sim";

/**
 * Hero progression contracts from hero progression v0.2 (ai-workspace
 * valorspire/Plan/HERO-PROGRESSION-v0.2.md) and the owner decisions of
 * 2026-12-26. Card stats and talents still come from the v0.1 sketch.
 * Numbers marked PROVISIONAL or ILLUSTRATIVE wait for balance work.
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

/** Seven combat classes. Each hero has one, and it never changes (owner decision, 2026-12-26). */
export type HeroClass = "tanker" | "warrior" | "mage" | "assassin" | "healer" | "support" | "archer";

/** The simulator's role for each class. Support has no role yet, and support heroes are deferred. */
export const ROLE_TO_CLASS: Readonly<Record<Role, HeroClass>> = {
  tank: "tanker",
  warrior: "warrior",
  assassin: "assassin",
  archer: "archer",
  mage: "mage",
  healer: "healer",
};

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

/** What one star asks for and gives (hero progression v0.2 §3). */
export interface StarStep {
  stars: number;
  /** Hero Souls spent to reach this star from the one before. One duplicate gives one Soul. */
  souls: number;
  levelCap: number;
  /** Total training points a hero may hold at this star. */
  trainingBudget: number;
}

/** Souls for 2 and 3 stars come from the owner. Everything else is PROVISIONAL. */
export const STAR_STEPS: readonly StarStep[] = [
  { stars: 1, souls: 0, levelCap: 20, trainingBudget: 50 },
  { stars: 2, souls: 1, levelCap: 30, trainingBudget: 80 },
  { stars: 3, souls: 3, levelCap: 40, trainingBudget: 110 },
  { stars: 4, souls: 5, levelCap: 60, trainingBudget: 140 },
  { stars: 5, souls: 8, levelCap: 80, trainingBudget: 170 },
  { stars: 6, souls: 12, levelCap: 100, trainingBudget: 200 },
];

function starStep(stars: number): StarStep {
  const step = STAR_STEPS[stars - 1];
  if (!step) throw new RangeError(`stars must be 1-${STAR_STEPS.length}`);
  return step;
}

export const levelCap = (stars: number): number => starStep(stars).levelCap;
export const trainingBudget = (stars: number): number => starStep(stars).trainingBudget;

/** The next star and its price, or null at the top. */
export function nextStar(stars: number): StarStep | null {
  starStep(stars);
  return STAR_STEPS[stars] ?? null;
}

/** Copies needed in total to reach a star, counting the first one that gives the hero. */
export const totalCopies = (stars: number): number => 1 + STAR_STEPS.slice(0, starStep(stars).stars).reduce((sum, s) => sum + s.souls, 0);
