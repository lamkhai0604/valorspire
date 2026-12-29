import type { Facing } from "./facing.ts";
import type { Point } from "./geometry.ts";

export type HeroId = "kaelen" | "elyra" | "mira" | "corin" | "rhea" | "garrick" | "sylas" | "seraphine";

export interface HeroArt {
  id: HeroId;
  name: string;
  /** File names under public/art, copied by `npm run art:sync`. */
  sheet: string;
  /** Walk cycle: one row per facing, WALK_FRAMES columns, WALK_CELL px cells, pivots scaled to match. */
  walkSheet: string;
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
const KAELEN = p(256, 440);

/**
 * Every hero that has art, the four starters first. Pivots for Kaelen come from his atlas; the others
 * were measured from their sheets by hand. Corin's SW, W and NW frames
 * will be redrawn (the book is in the wrong hand).
 */
export const HEROES: readonly HeroArt[] = [
  {
    id: "kaelen",
    name: "Kaelen Veyr",
    sheet: "kaelen-idle8.png",
    walkSheet: "kaelen-walk16.webp",
    portrait: "kaelen-portrait.webp",
    scale: 0.2157,
    pivots: { N: KAELEN, NE: KAELEN, E: KAELEN, SE: KAELEN, S: KAELEN, SW: KAELEN, W: KAELEN, NW: KAELEN },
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
    portrait: "rhea-portrait.webp",
    scale: 0.1977,
    pivots: { N: p(256, 474), NE: p(256, 474), E: p(252, 480), SE: p(264, 474), S: p(256, 478), SW: p(250, 480), W: p(258, 480), NW: p(252, 474) },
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
    portrait: "sylas-portrait.webp",
    scale: 0.2,
    pivots: { N: p(256, 470), NE: p(257, 473), E: p(246, 476), SE: p(262, 473), S: p(256, 476), SW: p(248, 476), W: p(264, 477), NW: p(251, 474) },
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
];
