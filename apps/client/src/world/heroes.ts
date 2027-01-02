import type { Facing } from "./facing.ts";
import type { Point } from "./geometry.ts";

export type HeroId = "kaelen" | "elyra" | "mira" | "corin" | "rhea" | "garrick" | "sylas" | "seraphine" | "lyra" | "aurel";

export interface HeroArt {
  id: HeroId;
  name: string;
  /** File names under public/art, copied by `npm run art:sync`. */
  sheet: string;
  /** Walk cycle: one row per facing, WALK_FRAMES columns, WALK_CELL px cells, pivots scaled to match. */
  walkSheet: string;
  /** A standing loop, laid out like the walk sheet. */
  idleSheet: string;
  portrait: string;
  /** Height next to the other heroes, 1 when left out. */
  stature?: number;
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
/** Map pixels covered by one full cycle (two steps). The planted boot moves back exactly this fast in the frames, so it stays on its spot. */
export const WALK_CYCLE = 56;

/** Frame of the walk cycle after `travelled` map pixels. Tied to distance, so feet keep pace with the ground at any speed. */
export const walkFrame = (travelled: number): number => Math.floor((travelled / WALK_CYCLE) * WALK_FRAMES) % WALK_FRAMES;

/** Hair to boots in map pixels, measured from the approved expanded plaza. */
export const HERO_HEIGHT = 85;

const p = (x: number, y: number): Point => ({ x, y });
/** Model frames share one camera, so every facing stands on the same spot and one scale fits them all. */
const MODEL_SPOT = p(256, 440);
const MODEL_PIVOTS: Record<Facing, Point> = { N: MODEL_SPOT, NE: MODEL_SPOT, E: MODEL_SPOT, SE: MODEL_SPOT, S: MODEL_SPOT, SW: MODEL_SPOT, W: MODEL_SPOT, NW: MODEL_SPOT };
const MODEL_SCALE = 0.262;
const DWARF = 0.9;
/** Standing frames per second. Sixteen frames make one slow breath. */
const IDLE_FPS = 9;
export const idleFrame = (seconds: number): number => Math.floor(seconds * IDLE_FPS) % WALK_FRAMES;

/** Every hero that has art, the four starters first. All are shown from frames of a 3D model. */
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
    idleSheet: "elyra-idle16.webp",
    portrait: "elyra-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(645, 392),
    startFacing: "SE",
  },
  {
    id: "mira",
    name: "Mira Venn",
    sheet: "mira-idle8.webp",
    walkSheet: "mira-walk16.webp",
    idleSheet: "mira-idle16.webp",
    portrait: "mira-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(1035, 473),
    startFacing: "SE",
  },
  {
    id: "corin",
    name: "Corin Vale",
    sheet: "corin-idle8.webp",
    walkSheet: "corin-walk16.webp",
    idleSheet: "corin-idle16.webp",
    portrait: "corin-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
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
    id: "garrick",
    name: "Garrick Ironroot",
    sheet: "garrick-idle8.webp",
    walkSheet: "garrick-walk16.webp",
    idleSheet: "garrick-idle16.webp",
    portrait: "garrick-portrait.webp",
    stature: DWARF,
    scale: MODEL_SCALE * DWARF,
    pivots: MODEL_PIVOTS,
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
    idleSheet: "seraphine-idle16.webp",
    portrait: "seraphine-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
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
  {
    id: "aurel",
    name: "Aurel Dawncrest",
    sheet: "aurel-idle8.webp",
    walkSheet: "aurel-walk16.webp",
    idleSheet: "aurel-idle16.webp",
    portrait: "aurel-portrait.webp",
    scale: MODEL_SCALE,
    pivots: MODEL_PIVOTS,
    start: p(1035, 473),
    startFacing: "SE",
  },
];
