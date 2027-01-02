import type { HeroId } from "../world/heroes.ts";

/** One sentence, and who says it. */
export interface Line {
  hero: HeroId;
  text: string;
}

export type SceneId = `F${string}.${"before" | "after"}`;

/**
 * Short scenes around the first fight on a floor. The story cast speaks whoever is in the squad.
 * Words from ai-workspace, valorspire/Plan/F06-F09-ENCOUNTER-SCENES-v0.1.md.
 */
const SCENES: Record<SceneId, readonly Line[]> = {
  "F06.before": [
    { hero: "elyra", text: "The footsteps stop here, but the tracks don't." },
    { hero: "corin", text: "There are archers above us." },
    { hero: "kaelen", text: "Keep close until we can see both sides." },
    { hero: "rhea", text: "I'll watch the road behind us." },
  ],
  "F06.after": [
    { hero: "mira", text: "That was an ambush, not a patrol." },
    { hero: "elyra", text: "Their tracks lead into that cavern." },
    { hero: "kaelen", text: "Let's find out what they're protecting." },
  ],
};

export const sceneFor = (floor: number, when: "before" | "after"): SceneId | null => {
  const id: SceneId = `F${String(floor).padStart(2, "0")}.${when}`;
  return id in SCENES ? id : null;
};
export const linesOf = (id: SceneId): readonly Line[] => SCENES[id] ?? [];
export const floorOf = (id: SceneId): number => Number(id.slice(1, 3));

/** Who stands on each side while line `index` is spoken: speakers take the left and the right in turn, and the last one to speak on the other side stays. */
export function cast(lines: readonly Line[], index: number): { left: HeroId | null; right: HeroId | null; speaks: "left" | "right" } {
  const sides = new Map<HeroId, "left" | "right">();
  const now: { left: HeroId | null; right: HeroId | null } = { left: null, right: null };
  let speaks: "left" | "right" = "left";
  for (const { hero } of lines.slice(0, index + 1)) {
    if (!sides.has(hero)) sides.set(hero, sides.size % 2 === 0 ? "left" : "right");
    speaks = sides.get(hero)!;
    now[speaks] = hero;
  }
  return { ...now, speaks };
}
