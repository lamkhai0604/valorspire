import type { Encounter, SquadMember, UnitTemplate } from "@valorspire/sim";

export interface HeroDef extends UnitTemplate {
  /** Base rarity when pulled. Final rates and pool are an open design decision. */
  baseStars: number;
}

export interface FloorDef {
  floor: number;
  encounter: Encounter;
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
  /** Squad a new account starts with. */
  starterSquad: SquadMember[];
}
