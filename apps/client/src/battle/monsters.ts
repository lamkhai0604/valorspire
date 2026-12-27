import { BATTLE_HERO_HEIGHT } from "./sizes.ts";

export type MonsterId = "slime" | "wolf" | "goblinWarrior" | "goblinArcher";

interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
  /** The point on the ground, in sheet pixels. For a leap it may be the middle of the body, see `leapCentre`. */
  pivot: { x: number; y: number };
}

/** How a monster looks and moves. Each approved sheet has three poses: standing, about to strike and in the air. */
export interface MonsterArt {
  name: string;
  file: string;
  sheet: { width: number; height: number };
  frames: Record<"stand" | "crouch" | "leap", Frame>;
  /** Arena pixels per sheet pixel. */
  scale: number;
  /** Arena pixels from the ground to the health bar and to the middle of the body. */
  bar: number;
  centre: number;
  shadow: number;
  /** Distance to the target when a blow lands. */
  reach: number;
  /** Offsets that keep two attackers on one target apart, for even and odd slots. */
  lanes: readonly [number, number];
  /** Bounds taken to reach the front line, and their height. */
  bounds: { count: number; lift: number };
  strikeLift: number;
  /** Extra height that makes up for a leap pivot in the middle of the body. */
  leapCentre: number;
  /** Jelly wobbles; animals only breathe. */
  wobble: number;
  /** What its blow leaves on the target. */
  mark: "none" | "claws" | "slash";
  /** Runs on two legs instead of leaping. */
  runs: boolean;
}

export const MONSTERS: Record<MonsterId, MonsterArt> = {
  slime: {
    name: "Starshard Slime",
    file: "slime.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 100, y: 300, width: 530, height: 440, pivot: { x: 365, y: 706 } },
      crouch: { x: 730, y: 365, width: 590, height: 375, pivot: { x: 1027, y: 706 } },
      leap: { x: 1400, y: 145, width: 520, height: 485, pivot: { x: 1630, y: 420 } },
    },
    // M01 is approved at 45% of Kaelen's height.
    scale: (BATTLE_HERO_HEIGHT * 0.45) / 395,
    bar: 96,
    centre: 38,
    shadow: 48,
    reach: 62,
    lanes: [-14, 22],
    bounds: { count: 2, lift: 46 },
    strikeLift: 70,
    leapCentre: 46,
    wobble: 0.04,
    mark: "none",
    runs: false,
  },
  wolf: {
    name: "Trail Wolf",
    file: "wolf.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 80, y: 306, width: 622, height: 384, pivot: { x: 420, y: 655 } },
      crouch: { x: 730, y: 290, width: 602, height: 404, pivot: { x: 1000, y: 660 } },
      leap: { x: 1364, y: 196, width: 654, height: 470, pivot: { x: 1700, y: 640 } },
    },
    // M02 is approved at 70% of Kaelen with its head up. This sheet has the head low, so the body length of the approved lineup sets the size.
    scale: 0.255,
    bar: 116,
    centre: 46,
    shadow: 62,
    reach: 98,
    lanes: [-34, 40],
    bounds: { count: 2, lift: 24 },
    strikeLift: 50,
    leapCentre: 0,
    wobble: 0.01,
    mark: "claws",
    runs: false,
  },
  goblinWarrior: {
    name: "Goblin Warrior",
    file: "goblin-warrior.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 66, y: 136, width: 574, height: 660, pivot: { x: 400, y: 772 } },
      crouch: { x: 718, y: 82, width: 552, height: 712, pivot: { x: 1026, y: 768 } },
      leap: { x: 1304, y: 168, width: 688, height: 618, pivot: { x: 1690, y: 764 } },
    },
    // M03 and M04 are approved at 80% of Kaelen, without the raised blade.
    scale: (BATTLE_HERO_HEIGHT * 0.8) / 608,
    bar: 148,
    centre: 60,
    shadow: 46,
    reach: 92,
    lanes: [-20, 30],
    bounds: { count: 4, lift: 9 },
    strikeLift: 14,
    leapCentre: 0,
    wobble: 0.012,
    mark: "slash",
    runs: true,
  },
  goblinArcher: {
    name: "Goblin Archer",
    file: "goblin-archer.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 130, y: 90, width: 526, height: 752, pivot: { x: 322, y: 816 } },
      crouch: { x: 664, y: 50, width: 634, height: 792, pivot: { x: 1046, y: 816 } },
      leap: { x: 1392, y: 54, width: 586, height: 788, pivot: { x: 1728, y: 816 } },
    },
    scale: (BATTLE_HERO_HEIGHT * 0.8) / 712,
    bar: 152,
    centre: 60,
    shadow: 44,
    reach: 0,
    lanes: [0, 0],
    bounds: { count: 1, lift: 0 },
    strikeLift: 0,
    leapCentre: 0,
    wobble: 0.012,
    mark: "none",
    runs: true,
  },
};

/** Enemy templates that have art. Floors with any other enemy cannot be shown yet. */
export const MONSTER_FOR_TEMPLATE: Record<string, MonsterId> = { M01: "slime", M02: "wolf", M03: "goblinWarrior", M04: "goblinArcher" };
