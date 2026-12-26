/**
 * MAP-01 v2 layout in map pixels (1672 x 941), from the art integration review
 * (ai-workspace: Art/Concepts/Map/MAP-01-v2-interaction.json).
 * PROVISIONAL: traced by hand from a flat image.
 */
import type { Facing } from "./facing.ts";
import type { Point } from "./geometry.ts";

export const MAP_SIZE = { width: 1672, height: 941 } as const;

export type BuildingId = "great_hall" | "inn" | "infirmary" | "training_hall" | "tower_gate";

export interface Building {
  id: BuildingId;
  /** Clickable outline. */
  outline: Point[];
  /** Where the name sign hangs. */
  sign: Point;
  /** Walk node a hero goes to when the building is chosen. */
  stand: NodeId;
  /** Which way that hero turns on arrival, towards the building. */
  face: Facing;
}

const poly = (...xy: Array<[number, number]>): Point[] => xy.map(([x, y]) => ({ x, y }));

export const BUILDINGS: readonly Building[] = [
  {
    id: "great_hall",
    outline: poly(
      [995, 335], [1037, 275], [1065, 262], [1105, 235], [1138, 200], [1235, 182], [1305, 285], [1335, 278], [1360, 285], [1415, 355],
      [1420, 440], [1320, 500], [1290, 520], [1175, 555], [1015, 515], [1015, 490], [1060, 460], [1030, 440], [1000, 440],
    ),
    sign: { x: 1190, y: 190 },
    stand: "hall_foot",
    face: "NE",
  },
  {
    id: "inn",
    outline: poly(
      [160, 455], [215, 415], [230, 375], [250, 378], [290, 400], [350, 380], [400, 440], [465, 490], [475, 560], [435, 575], [395, 600],
      [340, 595], [200, 595], [180, 545], [180, 480],
    ),
    sign: { x: 300, y: 372 },
    stand: "inn_front",
    face: "NW",
  },
  {
    id: "infirmary",
    outline: poly([392, 270], [425, 250], [445, 215], [500, 205], [570, 230], [600, 265], [602, 345], [520, 385], [490, 385], [400, 350]),
    sign: { x: 505, y: 202 },
    stand: "infirmary_foot",
    face: "NW",
  },
  {
    id: "training_hall",
    outline: poly([515, 680], [695, 597], [740, 600], [835, 680], [872, 710], [870, 755], [715, 815], [565, 755]),
    sign: { x: 640, y: 640 },
    stand: "training_side",
    face: "SW",
  },
  {
    id: "tower_gate",
    outline: poly([765, 150], [848, 112], [930, 150], [930, 235], [912, 312], [757, 312], [757, 245]),
    sign: { x: 848, y: 112 },
    stand: "tower_foot",
    face: "N",
  },
];

/**
 * Walk network. The path to the east expansion is left out on purpose: it runs
 * behind the Great Hall, which the flat map cannot draw in front of a hero.
 */
export const NODES = {
  plaza: { x: 795, y: 540 },
  tower_foot: { x: 845, y: 335 },
  hall_foot: { x: 1060, y: 548 },
  inn_front: { x: 500, y: 580 },
  infirmary_foot: { x: 612, y: 380 },
  training_side: { x: 805, y: 618 },
  bridge: { x: 265, y: 700 },
  bridge_in: { x: 345, y: 645 },
  south_path: { x: 945, y: 705 },
  south_stairs: { x: 1040, y: 825 },
  west_mid: { x: 455, y: 428 },
  west_bend: { x: 335, y: 335 },
  west_arch: { x: 325, y: 280 },
} as const satisfies Record<string, Point>;

export type NodeId = keyof typeof NODES;

export const EDGES: ReadonlyArray<readonly [NodeId, NodeId]> = [
  ["plaza", "tower_foot"],
  ["plaza", "hall_foot"],
  ["plaza", "inn_front"],
  ["inn_front", "bridge_in"],
  ["bridge_in", "bridge"],
  ["plaza", "infirmary_foot"],
  ["plaza", "training_side"],
  ["training_side", "south_path"],
  ["south_path", "south_stairs"],
  ["plaza", "west_mid"],
  ["west_mid", "west_bend"],
  ["west_bend", "west_arch"],
];
