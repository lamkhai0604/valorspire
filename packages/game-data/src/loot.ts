import type { GearLineId } from "./gear.ts";

/**
 * Floor materials, P1 brief §4 (ai-workspace valorspire/Plan/P1-SKILLS-EQUIPMENT-LOOT-APPEARANCE-v0.1.md).
 * Names and amounts are TRIAL values. Materials are earned in the game only and are never sold.
 * Floors 6-10 are data only until their encounters are built.
 */
export const LOOT_RULES = 1;

export const MATERIAL_IDS = ["starshard", "hide", "ironScrap", "amberResin", "riftGlass", "wardenSeal"] as const;
export type MaterialId = (typeof MATERIAL_IDS)[number];
export type MaterialBag = Partial<Record<MaterialId, number>>;

export const MATERIALS: Readonly<Record<MaterialId, { name: string; use: string }>> = {
  starshard: { name: "Starshard", use: "Charms" },
  hide: { name: "Hide", use: "Coats, bows and daggers" },
  ironScrap: { name: "Iron Scrap", use: "Shields, blades and plate" },
  amberResin: { name: "Amber Resin", use: "Robes, staves and tomes" },
  riftGlass: { name: "Rift Glass", use: "Charms and catalysts" },
  wardenSeal: { name: "Warden Seal", use: "Unlocks a look, once" },
};

export interface FloorMaterials {
  /** Given once, with the first clear and on top of its other rewards. */
  first: MaterialBag;
  /** Given for each repeated win. A loss or a stopped battle gives nothing. */
  repeat: MaterialBag;
}

export const FLOOR_MATERIALS: Readonly<Record<number, FloorMaterials>> = {
  1: { first: { starshard: 3 }, repeat: { starshard: 1 } },
  2: { first: { hide: 3 }, repeat: { hide: 1 } },
  3: { first: { ironScrap: 3 }, repeat: { ironScrap: 1 } },
  4: { first: { amberResin: 3 }, repeat: { amberResin: 1 } },
  5: { first: { riftGlass: 3 }, repeat: { riftGlass: 1 } },
  6: { first: { ironScrap: 4 }, repeat: { ironScrap: 2 } },
  7: { first: { amberResin: 4 }, repeat: { amberResin: 2 } },
  8: { first: { ironScrap: 4 }, repeat: { ironScrap: 2 } },
  9: { first: { hide: 4 }, repeat: { hide: 2 } },
  // The seal is a one-time milestone, never a repeat currency.
  10: { first: { riftGlass: 4, wardenSeal: 1 }, repeat: { riftGlass: 2 } },
};

/** What a floor gives. A floor without a row is a data mistake, so it throws instead of giving nothing by default. */
export function floorMaterials(floor: number, kind: keyof FloorMaterials): MaterialBag {
  const row = FLOOR_MATERIALS[floor];
  if (!row) throw new Error(`floor ${floor} has no material row`);
  return row[kind];
}

/** Adds bags together, whole numbers only. */
export function addMaterials(...bags: readonly MaterialBag[]): MaterialBag {
  const sum: MaterialBag = {};
  for (const bag of bags) for (const id of MATERIAL_IDS) if (bag[id]) sum[id] = (sum[id] ?? 0) + bag[id]!;
  return sum;
}

/** Bag for `n` repeated wins. */
export const repeatMaterials = (floor: number, wins: number): MaterialBag => addMaterials(...Array.from({ length: wins }, () => floorMaterials(floor, "repeat")));

/**
 * Forge recipes for the alternative Common lines (P1 brief §4, trial). Deterministic: no roll, and no
 * equipped piece is used up. Rare and Epic pieces of these lines are not forged.
 */
export interface ForgeRecipe {
  line: GearLineId;
  material: MaterialId;
  count: number;
  ore: number;
  gold: number;
}
export const FORGE_OPENS_AFTER_FLOOR = 5;
const recipe = (line: GearLineId, material: MaterialId): ForgeRecipe => ({ line, material, count: 3, ore: 2, gold: 100 });
export const FORGE_RECIPES: readonly ForgeRecipe[] = [
  recipe("bastion", "ironScrap"),
  recipe("sentinel", "ironScrap"),
  recipe("longwatch", "hide"),
  recipe("duskwatch", "hide"),
  recipe("hearth", "amberResin"),
  recipe("wardbound", "amberResin"),
  // Lyra's Resonance Harp joins once the support role and the harp line are on dev (PR #38).
];

export interface Wallet {
  gold: number;
  ore: number;
  materials: MaterialBag;
}

/** Whether a wallet pays for a recipe. */
export const canForge = (w: Wallet, r: ForgeRecipe): boolean => w.gold >= r.gold && w.ore >= r.ore && (w.materials[r.material] ?? 0) >= r.count;

/** The wallet after paying. Throws when it cannot pay, so a caller never forges for free. */
export function payForge(w: Wallet, r: ForgeRecipe): Wallet {
  if (!canForge(w, r)) throw new Error(`cannot pay for ${r.line}`);
  return { gold: w.gold - r.gold, ore: w.ore - r.ore, materials: { ...w.materials, [r.material]: w.materials[r.material]! - r.count } };
}
