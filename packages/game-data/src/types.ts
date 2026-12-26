import type { Encounter, HelperSpec, Rarity, SquadMember, UnitTemplate } from "@valorspire/sim";

export interface HeroDef extends UnitTemplate {
  /** Fixed for every copy of this hero (hero progression v0.2 §1). Every hero starts at 1 star. */
  rarity: Rarity;
}

export interface FloorDef {
  floor: number;
  encounter: Encounter;
  /** Owner decision D2: floor 5 adds one helping hero outside the four slots. Which hero, and when it joins, is PROVISIONAL. */
  helper?: HelperSpec;
  /** TRIAL: heroes above this level earn less experience on repeats and losses. */
  xpReferenceLevel: number;
  /** PROVISIONAL reward for the first clear only. */
  firstClearReward: { gold: number };
}

export interface DungeonDifficulty {
  id: "easy" | "normal" | "hard";
  encounter: Encounter;
  /** Send-and-collect timer in seconds. PROVISIONAL. */
  dispatchSeconds: number;
  reward: { gold: number; ore: number };
}

export interface DungeonDef {
  id: string;
  name: string;
  difficulties: DungeonDifficulty[];
}

export interface GameData {
  dataVersion: string;
  /** True while every value is a stand-in waiting for design sign-off. */
  placeholder: boolean;
  heroes: Record<string, HeroDef>;
  enemies: Record<string, UnitTemplate>;
  floors: FloorDef[];
  dungeons: DungeonDef[];
  /**
   * The four heroes a new account owns (hero registry, 2026-12-26: tank,
   * archer, healer, mage; owner decision D2: no recruitment before floor 5 is cleared).
   */
  starterSquad: SquadMember[];
}
