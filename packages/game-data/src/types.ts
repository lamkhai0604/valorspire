import type { Encounter, HelperSpec, Rarity, SquadMember, UnitTemplate } from "@valorspire/sim";

export interface HeroDef extends UnitTemplate {
  /** Fixed for every copy of this hero (hero progression v0.2 §1). Every hero starts at 1 star. */
  rarity: Rarity;
}

export interface FirstClearReward {
  gold: number;
  /** Name Shards, the price of a summon. */
  shards: number;
  /** Hero Souls by hero id. */
  souls: Record<string, number>;
  /** A story hero who joins the player for good, at 1 star. */
  joins?: { templateId: string; level: number };
}

export interface FloorDef {
  floor: number;
  encounter: Encounter;
  /** Story guest who fights beside the squad until the floor is first cleared (owner decision, 2026-12-26: Rhea on floor 5). When she arrives is PROVISIONAL. */
  helper?: HelperSpec;
  /** Experience for each squad hero on a first clear; repeats and losses give a share of it. */
  xp: number;
  /** TRIAL: heroes above this level earn less experience on repeats and losses. */
  xpReferenceLevel: number;
  /** Paid once per account, on top of the experience. */
  firstClearReward: FirstClearReward;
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
