import { runBattle } from "./engine.ts";
import type { BattleInput, EndReason, Outcome } from "./types.ts";

/**
 * Dispatch ("send and collect") runs exactly the same simulation as a live
 * battle; the client simply does not replay the log. This keeps both modes
 * giving the same result for the same seed.
 */
export interface DispatchSummary {
  outcome: Outcome;
  reason: EndReason;
  ticks: number;
  wavesCleared: number;
  fallenHeroIds: string[];
  hash: string;
}

export function summarizeForDispatch(input: BattleInput): DispatchSummary {
  const r = runBattle(input);
  return { outcome: r.outcome, reason: r.reason, ticks: r.ticks, wavesCleared: r.wavesCleared, fallenHeroIds: r.fallenHeroIds, hash: r.hash };
}
