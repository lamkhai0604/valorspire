/** Where a picture of an arena comes alive. Everything is in arena pixels. Floors that are not here stay still. */
export interface LivingPlaces {
  /** Plants that move in the wind: middle, radii, and how far their tips go. */
  sway: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number, reach: number]>;
  /** Stones and other hard things among them, which stay still. */
  hard: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Still water, with ripples and glints. */
  water: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Falling water. */
  falls: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Things that glow, such as crystals. */
  glows: ReadonlyArray<{ x: number; y: number; radius: number; colour: number }>;
  /** Light falling in through windows: its top edge, its foot on the ground, and its width. */
  shafts: ReadonlyArray<{ from: readonly [number, number]; to: readonly [number, number]; width: number }>;
  /** Blades are planted where the picture is green, between these heights. */
  grass: { top: number; bottom: number; cell: number };
  /** Petals fall from around these points. */
  blossoms: ReadonlyArray<{ x: number; y: number; spread: number; colour: number }>;
  motes: number;
  butterflies: ReadonlyArray<{ x: number; y: number; colour: number }>;
}

export const LIVING: Readonly<Record<number, LivingPlaces>> = {
  // F01 Starfall Meadow.
  1: {
    sway: [
      // Blossom and leaves along the top.
      [95, 30, 90, 70, 5], [30, 95, 34, 62, 5], [185, 20, 120, 42, 3.5], [265, 135, 46, 42, 3], [1565, 38, 110, 62, 5], [1440, 125, 44, 48, 4.5],
      [1385, 105, 18, 60, 4.5], [1355, 18, 50, 34, 4], [445, 8, 34, 30, 4], [850, 6, 90, 22, 3], [1110, 40, 40, 60, 2.5], [600, 100, 30, 80, 2.5], [738, 75, 34, 80, 2.5],
      // The beds below the windows.
      [620, 240, 78, 34, 3.5], [735, 280, 100, 24, 3.5], [785, 168, 62, 26, 3], [478, 262, 54, 32, 3.5], [255, 278, 66, 24, 3], [30, 275, 50, 40, 3.5],
      [1098, 236, 62, 32, 3.5], [1045, 282, 84, 26, 3.5], [1420, 244, 56, 30, 3.5], [1085, 170, 50, 40, 2.5], [950, 178, 60, 18, 2.5], [1640, 222, 40, 40, 3.5], [1215, 205, 40, 50, 2.5],
      // The foreground.
      [70, 750, 90, 62, 8], [25, 680, 40, 40, 7], [70, 860, 150, 90, 7], [405, 818, 76, 56, 8], [505, 858, 70, 46, 8], [465, 915, 70, 40, 7], [600, 870, 50, 26, 7],
      [690, 888, 52, 40, 8], [820, 895, 130, 44, 8], [1085, 895, 90, 50, 8], [1235, 875, 110, 62, 8], [1385, 808, 84, 44, 8], [1510, 810, 64, 46, 8],
      [1625, 720, 80, 66, 9], [1560, 780, 60, 40, 8], [1560, 890, 120, 60, 7],
    ],
    hard: [
      [205, 838, 84, 44], [312, 902, 108, 48], [602, 918, 76, 34], [962, 928, 54, 22], [1384, 900, 100, 48], [1625, 838, 62, 46], [330, 252, 46, 18], [548, 272, 46, 18],
      [1195, 266, 48, 22], [1106, 276, 40, 14], [140, 180, 100, 100], [1545, 180, 92, 100], [690, 222, 40, 20], [180, 800, 60, 20],
      // Flat stones in the field.
      [175, 680, 76, 24], [72, 684, 34, 12], [1382, 718, 78, 24], [1280, 727, 40, 13], [712, 808, 78, 25], [392, 741, 40, 13], [430, 729, 32, 10], [343, 370, 60, 16], [1318, 398, 54, 14], [625, 328, 46, 11],
      [1297, 342, 42, 9], [78, 430, 38, 11], [1056, 454, 30, 8], [1335, 640, 30, 9],
    ],
    water: [[882, 272, 146, 30]],
    falls: [[782, 234, 24, 30], [974, 232, 22, 28]],
    glows: [{ x: 884, y: 238, radius: 92, colour: 0x7ffbe6 }, { x: 139, y: 94, radius: 40, colour: 0x7ffbe6 }, { x: 1543, y: 96, radius: 40, colour: 0x7ffbe6 }, { x: 552, y: 62, radius: 44, colour: 0x7ffbe6 }, { x: 1155, y: 62, radius: 44, colour: 0x7ffbe6 }],
    shafts: [
      { from: [430, 20], to: [250, 420], width: 74 }, { from: [690, 10], to: [540, 430], width: 60 }, { from: [1060, 10], to: [900, 440], width: 66 },
      { from: [1290, 10], to: [1090, 460], width: 84 }, { from: [1380, 40], to: [1230, 470], width: 50 },
    ],
    grass: { top: 312, bottom: 850, cell: 13 },
    blossoms: [{ x: 110, y: 40, spread: 130, colour: 0xffc2d6 }, { x: 1560, y: 50, spread: 150, colour: 0xffb3cf }, { x: 790, y: 165, spread: 60, colour: 0xffc2d6 }],
    motes: 30,
    butterflies: [{ x: 640, y: 262, colour: 0xffe08a }, { x: 1110, y: 250, colour: 0x9fd8ff }, { x: 1300, y: 800, colour: 0xffb8d8 }],
  },
};
