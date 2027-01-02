import { GEAR_LINES, canWear, gearLine, gearScore, placeholderData, type GearLineId, type GearSlot } from "@valorspire/game-data";
import type { Rarity } from "@valorspire/sim";
import type { OwnedGear } from "../battle/save.ts";

export type GearKind = "all" | GearSlot;
export type GearPlace = "anywhere" | "bag" | "worn";

const RARITY: Record<Rarity, number> = { epic: 2, rare: 1, common: 0 };
const LINES = Object.keys(GEAR_LINES) as GearLineId[];

/** What lies on the shelf. With a hero: only what fits, best for that hero first. Without: rarest first, then the most enhanced, in a fixed order. */
export function armory(gear: readonly OwnedGear[], { kind, place, hero }: { kind: GearKind; place: GearPlace; hero: string | null }): OwnedGear[] {
  const template = hero ? placeholderData.heroes[hero] : undefined;
  return gear
    .filter((g) => (kind === "all" || gearLine(g).slot === kind) && (place === "anywhere" || (place === "worn") === (g.wearer !== null)) && (!template || canWear(template.role, g)))
    .sort((a, b) => (template ? gearScore(template, b) - gearScore(template, a) : RARITY[b.rarity] - RARITY[a.rarity] || b.plus - a.plus || LINES.indexOf(a.line) - LINES.indexOf(b.line)) || a.id - b.id);
}
