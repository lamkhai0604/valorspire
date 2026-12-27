import type { Hero } from "../generated/prisma/client.ts";

export type HeroStatus = "ready" | "injured" | "busy";

/**
 * A hero on a dispatch shows as busy until the result is revealed, even if it
 * will come back injured, so the status never leaks the outcome early.
 */
export function heroStatus(hero: Pick<Hero, "injuredUntil" | "busyUntil" | "autoBatchId">, now: Date): { status: HeroStatus; until: Date | null } {
  // An Auto Repeat has no known end, and saying more would hint at how it goes.
  if (hero.autoBatchId) return { status: "busy", until: null };
  if (hero.busyUntil && hero.busyUntil > now) return { status: "busy", until: hero.busyUntil };
  if (hero.injuredUntil && hero.injuredUntil > now) return { status: "injured", until: hero.injuredUntil };
  return { status: "ready", until: null };
}

export const secondsUntil = (until: Date | null, now: Date): number =>
  until ? Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 1000)) : 0;
