import type { GearDrop } from "./gear.ts";

/**
 * Gear that changes how a hero looks (P1 brief §5). Looks are drawing data only: stats come from the gear,
 * and a look never changes a battle. Pilot: Kaelen's shield in three tiers. Everything else keeps the
 * hero's own painted art.
 */
export const APPEARANCE_RULES = 1;

export const APPEARANCE_IDS = ["shield-common", "shield-rare", "shield-epic"] as const;
export type AppearanceId = (typeof APPEARANCE_IDS)[number];

/** The look one piece of gear has, if any hero can show it. */
export function appearanceOf(item: GearDrop): AppearanceId | null {
  return item.line === "shield" ? `shield-${item.rarity}` : null;
}

/** Which heroes' battle art has a layer for each look. A hero not listed keeps its painted art. */
export const APPEARANCE_FITS: Readonly<Record<AppearanceId, readonly string[]>> = {
  "shield-common": ["H01"],
  "shield-rare": ["H01"],
  "shield-epic": ["H01"],
};

/** What a hero shows with the gear it wears, in a fixed order. */
export function heroAppearance(templateId: string, worn: readonly GearDrop[]): AppearanceId[] {
  return APPEARANCE_IDS.filter((id) => worn.some((item) => appearanceOf(item) === id) && APPEARANCE_FITS[id].includes(templateId));
}
