/**
 * MAP-01 expanded layout in map pixels (1672 x 941), approved by the owner on
 * 2026-12-25. PROVISIONAL: traced by hand from a flat image.
 */
import type { Facing } from "./facing.ts";
import type { Point } from "./geometry.ts";

export const MAP_SIZE = { width: 1672, height: 941 } as const;

export type BuildingId = "great_hall" | "inn" | "infirmary" | "training_hall" | "tower_gate" | "summon";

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
      [1142, 310], [1172, 270], [1197, 245], [1229, 228], [1254, 202], [1342, 182], [1400, 265], [1435, 265], [1478, 290], [1505, 325], [1510, 415], [1400, 470], [1300, 492], [1145, 455], [1150, 430],
    ),
    sign: { x: 1262, y: 196 },
    stand: "hall_foot",
    face: "NE",
  },
  {
    id: "inn",
    outline: poly(
      [118, 435], [165, 405], [170, 375], [190, 372], [192, 395], [275, 370], [322, 420], [372, 460], [388, 510], [340, 550], [300, 560], [240, 552], [140, 545], [132, 465],
    ),
    sign: { x: 235, y: 366 },
    stand: "inn_front",
    face: "NW",
  },
  {
    id: "infirmary",
    outline: poly(
      [340, 245], [370, 222], [385, 195], [420, 175], [500, 195], [530, 232], [530, 300], [470, 330], [430, 335], [340, 305],
    ),
    sign: { x: 440, y: 172 },
    stand: "infirmary_foot",
    face: "NW",
  },
  {
    id: "training_hall",
    outline: poly(
      [430, 675], [650, 583], [690, 595], [820, 688], [820, 720], [735, 755], [645, 808], [490, 750], [440, 725],
    ),
    sign: { x: 545, y: 606 },
    stand: "training_side",
    face: "W",
  },
  {
    id: "tower_gate",
    outline: poly(
      [762, 130], [845, 92], [925, 130], [918, 290], [748, 290], [748, 215],
    ),
    sign: { x: 845, y: 92 },
    stand: "tower_foot",
    face: "N",
  },
  {
    id: "summon",
    outline: poly(
      [1155, 590], [1180, 590], [1225, 570], [1252, 570], [1290, 595], [1335, 618], [1370, 625], [1360, 740], [1325, 765], [1240, 735], [1210, 772], [1150, 758], [1165, 725], [1110, 735], [1110, 660], [1155, 640],
    ),
    sign: { x: 1238, y: 566 },
    stand: "summon_foot",
    face: "NE",
  },
];

/**
 * Walk network. Two paths stop short on purpose: the one behind the infirmary
 * and the one behind the Great Hall. The flat map cannot draw a building in
 * front of a hero.
 */
export const NODES = {
  plaza: { x: 810, y: 490 },
  tower_foot: { x: 832, y: 318 },
  hall_foot: { x: 1180, y: 488 },
  hall_corner: { x: 1290, y: 512 },
  bell: { x: 1420, y: 545 },
  inn_front: { x: 425, y: 550 },
  bridge_in: { x: 268, y: 640 },
  bridge: { x: 185, y: 700 },
  infirmary_foot: { x: 555, y: 328 },
  training_side: { x: 870, y: 652 },
  south_path: { x: 935, y: 740 },
  south_stairs: { x: 965, y: 822 },
  summon_foot: { x: 1168, y: 782 },
  west_fork: { x: 560, y: 420 },
  west_low: { x: 430, y: 378 },
  west_mid: { x: 310, y: 325 },
  west_bend: { x: 257, y: 278 },
  west_arch: { x: 268, y: 242 },
  north_fork: { x: 735, y: 335 },
  north_mid: { x: 660, y: 276 },
  north_walk: { x: 565, y: 229 },
  east_fork: { x: 935, y: 335 },
  east_mid: { x: 1010, y: 283 },
  east_walk: { x: 1120, y: 244 },
} as const satisfies Record<string, Point>;

export type NodeId = keyof typeof NODES;

export const EDGES: ReadonlyArray<readonly [NodeId, NodeId]> = [
  ["plaza", "tower_foot"],
  ["plaza", "hall_foot"],
  ["hall_foot", "hall_corner"],
  ["hall_corner", "bell"],
  ["plaza", "inn_front"],
  ["inn_front", "bridge_in"],
  ["bridge_in", "bridge"],
  ["plaza", "infirmary_foot"],
  ["plaza", "training_side"],
  ["training_side", "south_path"],
  ["south_path", "south_stairs"],
  ["south_path", "summon_foot"],
  ["plaza", "west_fork"],
  ["west_fork", "west_low"],
  ["west_low", "west_mid"],
  ["west_mid", "west_bend"],
  ["west_bend", "west_arch"],
  ["plaza", "north_fork"],
  ["north_fork", "north_mid"],
  ["north_mid", "north_walk"],
  ["tower_foot", "east_fork"],
  ["plaza", "east_fork"],
  ["east_fork", "east_mid"],
  ["east_mid", "east_walk"],
];
