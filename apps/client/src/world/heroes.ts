import type { Facing } from "./facing.ts";
import type { Point } from "./geometry.ts";

export type HeroId = "kaelen" | "elyra" | "mira" | "corin" | "rhea" | "garrick" | "sylas" | "seraphine" | "lyra";

/** Heroes shown from frames of a 3D model. The others still use their painted sheets. */
export const MODEL_HEROES = ["kaelen", "lyra", "rhea", "sylas"] as const satisfies readonly HeroId[];
export type ModelHero = (typeof MODEL_HEROES)[number];
export type PaintedHero = Exclude<HeroId, ModelHero>;
export const isModelHero = (id: HeroId): id is ModelHero => (MODEL_HEROES as readonly HeroId[]).includes(id);

export interface HeroArt {
  id: HeroId;
  name: string;
  /** File names under public/art, copied by `npm run art:sync`. */
  sheet: string;
  /** Walk cycle: one row per facing, WALK_FRAMES columns, WALK_CELL px cells, pivots scaled to match. */
  walkSheet: string;
  /** Model heroes only: a standing loop, laid out like the walk sheet. */
  idleSheet?: string;
  portrait: string;
  /** Map pixels per sheet pixel. Chosen so every body is HERO_HEIGHT tall. */
  scale: number;
  /** Ground contact between the boots in each 512 px cell. */
  pivots: Record<Facing, Point>;
  /** Starting spot, from the approved four-hero composition. Moved onto the nearest path. */
  start: Point;
  startFacing: Facing;
}

export const CELL = 512;
export const WALK_CELL = 256;
export const WALK_FRAMES = 16;
/** Map pixels covered by one full cycle (two steps). */
export const WALK_CYCLE = 50;

/** Frame of the walk cycle after `travelled` map pixels. Tied to distance, so feet keep pace with the ground at any speed. */
export const walkFrame = (travelled: number): number => Math.floor((travelled / WALK_CYCLE) * WALK_FRAMES) % WALK_FRAMES;

/** Hair to boots in map pixels, measured from the approved expanded plaza. */
export const HERO_HEIGHT = 85;

const p = (x: number, y: number): Point => ({ x, y });
/** Model frames share one camera, so every facing stands on the same spot and one scale fits them all. */
const MODEL_SPOT = p(256, 440);
const MODEL_PIVOTS: Record<Facing, Point> = { N: MODEL_SPOT, NE: MODEL_SPOT, E: MODEL_SPOT, SE: MODEL_SPOT, S: MODEL_SPOT, SW: MODEL_SPOT, W: MODEL_SPOT, NW: MODEL_SPOT };
const MODEL_SCALE = 0.262;
/** Standing frames per second. Sixteen frames make one slow breath. */
const IDLE_FPS = 9;
export const idleFrame = (seconds: number): number => Math.floor(seconds * IDLE_FPS) % WALK_FRAMES;

/**
 * Every hero that has art, the four starters first. The painted pivots
 * were measured from their sheets by hand. Corin's SW, W and NW frames
 * will be redrawn (the book is in the wrong hand).
 */
export const HEROES: readonly HeroArt[] = [
  {
    id: "kaelen",
    name: "Kaelen Veyr",
    sheet: "kaelen-idle8.webp",
    walkSheet: "kaelen-walk16.webp",
    idleSheet: "kaelen-idle16.webp",
    portrait: "kaelen-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(540, 540),
    startFacing: "SE",
  },
  {
    id: "elyra",
    name: "Elyra Sylven",
    sheet: "elyra-idle8.webp",
    walkSheet: "elyra-walk16.webp",
    portrait: "elyra-portrait.webp",
    scale: 0.1997,
    pivots: { N: p(260, 470), NE: p(260, 459), E: p(265, 468), SE: p(263, 457), S: p(258, 470), SW: p(253, 463), W: p(243, 473), NW: p(257, 466) },
    start: p(645, 392),
    startFacing: "SE",
  },
  {
    id: "mira",
    name: "Mira Venn",
    sheet: "mira-idle8.webp",
    walkSheet: "mira-walk16.webp",
    portrait: "mira-portrait.webp",
    scale: 0.2015,
    pivots: { N: p(253, 472), NE: p(252, 464), E: p(262, 470), SE: p(260, 466), S: p(258, 474), SW: p(256, 468), W: p(250, 474), NW: p(255, 466) },
    start: p(1035, 473),
    startFacing: "SE",
  },
  {
    id: "corin",
    name: "Corin Vale",
    sheet: "corin-idle8.webp",
    walkSheet: "corin-walk16.webp",
    portrait: "corin-portrait.webp",
    scale: 0.1997,
    pivots: { N: p(260, 470), NE: p(260, 459), E: p(265, 470), SE: p(263, 457), S: p(258, 470), SW: p(253, 463), W: p(243, 474), NW: p(257, 467) },
    start: p(898, 636),
    startFacing: "SE",
  },
  {
    id: "rhea",
    name: "Rhea Voss",
    sheet: "rhea-idle8.webp",
    walkSheet: "rhea-walk16.webp",
    idleSheet: "rhea-idle16.webp",
    portrait: "rhea-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(645, 392),
    startFacing: "SE",
  },
  {
    // A dwarf: 88% of the others.
    id: "garrick",
    name: "Garrick Ironroot",
    sheet: "garrick-idle8.webp",
    walkSheet: "garrick-walk16.webp",
    portrait: "garrick-portrait.webp",
    scale: 0.1848,
    pivots: { N: p(258, 430), NE: p(258, 424), E: p(242, 432), SE: p(262, 432), S: p(258, 432), SW: p(238, 436), W: p(264, 438), NW: p(238, 432) },
    start: p(540, 540),
    startFacing: "SE",
  },
  {
    id: "sylas",
    name: "Sylas Nightveil",
    sheet: "sylas-idle8.webp",
    walkSheet: "sylas-walk16.webp",
    idleSheet: "sylas-idle16.webp",
    portrait: "sylas-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(645, 392),
    startFacing: "SE",
  },
  {
    id: "seraphine",
    name: "Seraphine Vale",
    sheet: "seraphine-idle8.webp",
    walkSheet: "seraphine-walk16.webp",
    portrait: "seraphine-portrait.webp",
    scale: 0.199,
    pivots: { N: p(256, 465), NE: p(262, 467), E: p(262, 469), SE: p(262, 465), S: p(258, 468), SW: p(252, 467), W: p(248, 469), NW: p(250, 468) },
    start: p(898, 636),
    startFacing: "SE",
  },
  {
    id: "lyra",
    name: "Lyra Bellwyn",
    sheet: "lyra-idle8.webp",
    walkSheet: "lyra-walk16.webp",
    idleSheet: "lyra-idle16.webp",
    portrait: "lyra-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(1035, 473),
    startFacing: "SE",
  },
];
