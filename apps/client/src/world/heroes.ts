import type { Facing } from "./facing.ts";
import type { NodeId } from "./base-map.ts";
import type { Point } from "./geometry.ts";

export type HeroId = "kaelen" | "elyra" | "mira" | "corin";

export interface HeroArt {
  id: HeroId;
  name: string;
  /** File names under public/art, copied by `npm run art:sync`. */
  sheet: string;
  portrait: string;
  /** Map pixels per sheet pixel. Chosen so every hero's body is about 116 map px tall (H01-F approved scale). */
  scale: number;
  /** Ground contact between the boots in each 512 px cell. */
  pivots: Record<Facing, Point>;
  start: NodeId;
  startFacing: Facing;
}

export const CELL = 512;

const p = (x: number, y: number): Point => ({ x, y });
const KAELEN = p(256, 440);

/**
 * The four starting heroes. Pivots for Kaelen come from his atlas; the others
 * were measured from their sheets by hand. Corin's SW, W and NW frames
 * will be redrawn (the book is in the wrong hand).
 */
export const HEROES: readonly HeroArt[] = [
  {
    id: "kaelen",
    name: "Kaelen Veyr",
    sheet: "kaelen-idle8.png",
    portrait: "kaelen-portrait.webp",
    scale: 0.2944,
    pivots: { N: KAELEN, NE: KAELEN, E: KAELEN, SE: KAELEN, S: KAELEN, SW: KAELEN, W: KAELEN, NW: KAELEN },
    start: "plaza",
    startFacing: "S",
  },
  {
    id: "elyra",
    name: "Elyra Sylven",
    sheet: "elyra-idle8.webp",
    portrait: "elyra-portrait.webp",
    scale: 0.2725,
    pivots: { N: p(260, 470), NE: p(260, 459), E: p(265, 468), SE: p(263, 457), S: p(258, 470), SW: p(253, 463), W: p(243, 473), NW: p(257, 466) },
    start: "tower_foot",
    startFacing: "SE",
  },
  {
    id: "mira",
    name: "Mira Venn",
    sheet: "mira-idle8.webp",
    portrait: "mira-portrait.webp",
    scale: 0.275,
    pivots: { N: p(253, 472), NE: p(252, 464), E: p(262, 470), SE: p(260, 466), S: p(258, 474), SW: p(256, 468), W: p(250, 474), NW: p(255, 466) },
    start: "infirmary_foot",
    startFacing: "SE",
  },
  {
    id: "corin",
    name: "Corin Vale",
    sheet: "corin-idle8.webp",
    portrait: "corin-portrait.webp",
    scale: 0.2725,
    pivots: { N: p(260, 470), NE: p(260, 459), E: p(265, 470), SE: p(263, 457), S: p(258, 470), SW: p(253, 463), W: p(243, 474), NW: p(257, 467) },
    start: "inn_front",
    startFacing: "SE",
  },
];
