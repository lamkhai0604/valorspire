import { BATTLE_HERO_HEIGHT } from "./sizes.ts";

export type MonsterId = "slime" | "wolf" | "goblinWarrior" | "goblinArcher" | "goblinGuard" | "goblinShaman" | "goblinChieftain" | "riftSpawn" | "venomSac";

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
  /** Bounds taken to reach the front line, and their height. */
  bounds: { count: number; lift: number };
  strikeLift: number;
  /** Extra height that makes up for a leap pivot in the middle of the body. */
  leapCentre: number;
  /** Jelly wobbles; animals only breathe. */
  wobble: number;
  /** What its blow leaves on the target. */
  mark: "none" | "claws" | "slash" | "venom";
  /** Runs on two legs instead of leaping. */
  runs: boolean;
  /** Creeps in its standing pose, because its strike pose already holds the blow. */
  crawls?: boolean;
  /** Repainted in the rift's colours when it loads, for a creature that borrows another's sheet. */
  riftborn?: boolean;
}

const ART: Record<Exclude<MonsterId, "riftSpawn">, MonsterArt> = {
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
    bounds: { count: 1, lift: 0 },
    strikeLift: 0,
    leapCentre: 0,
    wobble: 0.012,
    mark: "none",
    runs: true,
  },
  // Heights from the monster brief: the Guard is as tall as Kaelen, the Shaman 85%, the Chieftain 130% with his crest.
  goblinGuard: {
    name: "Goblin Guard",
    file: "goblin-guard.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 86, y: 94, width: 588, height: 727, pivot: { x: 375, y: 772 } },
      crouch: { x: 769, y: 197, width: 520, height: 611, pivot: { x: 1105, y: 768 } },
      leap: { x: 1324, y: 66, width: 685, height: 728, pivot: { x: 1755, y: 768 } },
    },
    scale: BATTLE_HERO_HEIGHT / 640,
    bar: 182,
    centre: 74,
    shadow: 56,
    reach: 104,
    bounds: { count: 4, lift: 6 },
    strikeLift: 8,
    leapCentre: 0,
    wobble: 0.008,
    mark: "slash",
    runs: true,
  },
  goblinShaman: {
    name: "Goblin Shaman",
    file: "goblin-shaman.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 57, y: 121, width: 519, height: 714, pivot: { x: 415, y: 800 } },
      crouch: { x: 692, y: 45, width: 542, height: 791, pivot: { x: 1000, y: 802 } },
      leap: { x: 1294, y: 256, width: 693, height: 579, pivot: { x: 1765, y: 802 } },
    },
    scale: (BATTLE_HERO_HEIGHT * 0.85) / 520,
    bar: 160,
    centre: 60,
    shadow: 44,
    reach: 0,
    bounds: { count: 1, lift: 0 },
    strikeLift: 0,
    leapCentre: 0,
    wobble: 0.012,
    mark: "none",
    runs: true,
  },
  goblinChieftain: {
    name: "Goblin Chieftain",
    file: "goblin-chieftain.webp",
    sheet: { width: 2048, height: 877 },
    frames: {
      stand: { x: 37, y: 47, width: 610, height: 806, pivot: { x: 375, y: 808 } },
      crouch: { x: 687, y: 44, width: 633, height: 809, pivot: { x: 1053, y: 808 } },
      leap: { x: 1348, y: 54, width: 665, height: 800, pivot: { x: 1723, y: 808 } },
    },
    scale: (BATTLE_HERO_HEIGHT * 1.3) / 750,
    bar: 226,
    centre: 92,
    shadow: 66,
    reach: 112,
    bounds: { count: 4, lift: 7 },
    strikeLift: 10,
    leapCentre: 0,
    wobble: 0.008,
    mark: "slash",
    runs: true,
  },
  venomSac: {
    name: "Venom Sac",
    file: "venom-sac.webp",
    sheet: { width: 2048, height: 680 },
    // Standing, with the sac swollen, and spitting.
    frames: {
      stand: { x: 10, y: 105, width: 597, height: 565, pivot: { x: 308, y: 624 } },
      crouch: { x: 619, y: 15, width: 666, height: 655, pivot: { x: 987, y: 624 } },
      leap: { x: 1297, y: 116, width: 749, height: 554, pivot: { x: 1748, y: 624 } },
    },
    // Low and wide: with its sac it reaches Kaelen's chin.
    scale: (BATTLE_HERO_HEIGHT * 0.86) / 551,
    bar: 158,
    centre: 56,
    shadow: 72,
    reach: 128,
    bounds: { count: 5, lift: 4 },
    strikeLift: 3,
    leapCentre: 0,
    wobble: 0.02,
    mark: "venom",
    runs: true,
    crawls: true,
  },
};

/** Enemy templates that have art. Floors with any other enemy cannot be shown yet. */
export const MONSTERS: Record<MonsterId, MonsterArt> = {
  ...ART,
  // PLACEHOLDER: floor 5's rift spawn has no art yet, so it is a small slime repainted in the rift's colours.
  riftSpawn: { ...ART.slime, name: "Rift Spawn", scale: ART.slime.scale * 0.8, bar: 82, centre: 30, shadow: 40, reach: 56, riftborn: true },
};

export const MONSTER_FOR_TEMPLATE: Record<string, MonsterId> = { M01: "slime", M02: "wolf", M03: "goblinWarrior", M04: "goblinArcher", M05: "goblinGuard", M06: "goblinShaman", M07: "goblinChieftain", E07: "riftSpawn", M08: "venomSac" };
