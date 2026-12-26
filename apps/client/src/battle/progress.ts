import { floorXp, gainXp, placeholderData, towerXp, xpToNext, type HeroXp } from "@valorspire/game-data";
import type { BattleResult } from "@valorspire/sim";

export interface HeroGain {
  templateId: string;
  gained: number;
  before: HeroXp;
  after: HeroXp;
  /** Experience the hero now needs for the next level. */
  needed: number;
}

/**
 * PROTOTYPE ONLY: hero levels for this visit, held in memory. The server keeps
 * the real ones and applies the same rules from game-data.
 */
export class Progress {
  private readonly heroes = new Map<string, HeroXp>(placeholderData.starterSquad.map((m) => [m.templateId, { level: m.level, xp: 0 }]));
  private readonly cleared = new Set<number>();

  levelOf(templateId: string): number {
    return this.heroes.get(templateId)?.level ?? 1;
  }

  /** Records a finished battle and returns what each hero gained, in squad order. */
  settle(floor: number, outcome: BattleResult["outcome"]): HeroGain[] {
    const won = outcome === "win";
    const share = !won ? "loss" : this.cleared.has(floor) ? "repeatClear" : "firstClear";
    const { xpReferenceLevel } = placeholderData.floors[floor - 1]!;
    if (won) this.cleared.add(floor);
    return placeholderData.starterSquad.map(({ templateId, stars }) => {
      const before = this.heroes.get(templateId)!;
      const { level, xp, credited } = gainXp(before, towerXp(floorXp(floor), share, before.level, xpReferenceLevel), stars);
      const after = { level, xp };
      this.heroes.set(templateId, after);
      return { templateId, gained: credited, before, after, needed: xpToNext(after.level) };
    });
  }
}
