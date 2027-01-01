/** Where a picture of an arena comes alive. Everything is in arena pixels. Floors that are not here stay still. */
export interface LivingPlaces {
  /** Plants that move in the wind: middle, radii, and how far their tips go. */
  sway: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number, reach: number]>;
  /** Banners and flags, held at the top: middle, top edge, width, height, and how far the foot goes. */
  cloths: ReadonlyArray<readonly [x: number, top: number, width: number, height: number, reach: number]>;
  /** Stones and other hard things among them, which stay still. */
  hard: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Still water, with ripples and glints. */
  water: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Falling water. */
  falls: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Spray where water falls. */
  mist: ReadonlyArray<{ x: number; y: number; width: number }>;
  /** Painted flames: the middle of the flame and its half height. */
  fires: ReadonlyArray<{ x: number; y: number; size: number }>;
  /** Places where the green of the rift shows through. */
  rifts: ReadonlyArray<readonly [x: number, y: number, rx: number, ry: number]>;
  /** Things that glow: crystals beat slowly, lanterns flicker. */
  glows: ReadonlyArray<{ x: number; y: number; radius: number; colour: number; flicker?: boolean }>;
  /** Light falling in through windows: its top edge, its foot on the ground, and its width. */
  shafts: ReadonlyArray<{ from: readonly [number, number]; to: readonly [number, number]; width: number; colour?: number }>;
  /** Blades are planted where the picture is green, between these heights. `dry` lets yellower grass count too. */
  grass: { top: number; bottom: number; cell: number; dry: number } | null;
  /** Petals or leaves fall from around these points. */
  blossoms: ReadonlyArray<{ x: number; y: number; spread: number; colours: readonly number[]; shape?: "petal" | "maple" | "leaf"; count?: number }>;
  motes: { count: number; colour: number };
  butterflies: ReadonlyArray<{ x: number; y: number; colour: number }>;
}

const CRYSTAL = 0x7ffbe6;
const LANTERN = 0xffb648;
const gem = (x: number, y: number, radius: number) => ({ x, y, radius, colour: CRYSTAL });
const lantern = (x: number, y: number, radius: number) => ({ x, y, radius, colour: LANTERN, flicker: true });
const AUTUMN = [0xf08a2c, 0xf2c037, 0xd9502e, 0xf6a53a];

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
    cloths: [],
    mist: [],
    fires: [],
    rifts: [],
    hard: [
      [205, 838, 84, 44], [312, 902, 108, 48], [602, 918, 76, 34], [962, 928, 54, 22], [1384, 900, 100, 48], [1625, 838, 62, 46], [330, 252, 46, 18], [548, 272, 46, 18],
      [1195, 266, 48, 22], [1106, 276, 40, 14], [140, 180, 100, 100], [1545, 180, 92, 100], [690, 222, 40, 20], [180, 800, 60, 20],
      // Flat stones in the field.
      [175, 680, 76, 24], [72, 684, 34, 12], [1382, 718, 78, 24], [1280, 727, 40, 13], [712, 808, 78, 25], [392, 741, 40, 13], [430, 729, 32, 10], [343, 370, 60, 16], [1318, 398, 54, 14], [625, 328, 46, 11],
      [1297, 342, 42, 9], [78, 430, 38, 11], [1056, 454, 30, 8], [1335, 640, 30, 9],
    ],
    water: [[882, 272, 146, 30]],
    falls: [[782, 234, 24, 30], [974, 232, 22, 28]],
    glows: [gem(884, 238, 92), gem(139, 94, 40), gem(1543, 96, 40), gem(552, 62, 44), gem(1155, 62, 44)],
    shafts: [
      { from: [430, 20], to: [250, 420], width: 74 }, { from: [690, 10], to: [540, 430], width: 60 }, { from: [1060, 10], to: [900, 440], width: 66 },
      { from: [1290, 10], to: [1090, 460], width: 84 }, { from: [1380, 40], to: [1230, 470], width: 50 },
    ],
    grass: { top: 312, bottom: 850, cell: 13, dry: 0 },
    blossoms: [{ x: 110, y: 40, spread: 130, colours: [0xffc2d6] }, { x: 1560, y: 50, spread: 150, colours: [0xffb3cf] }, { x: 790, y: 165, spread: 60, colours: [0xffc2d6] }],
    motes: { count: 30, colour: 0xfff0a0 },
    butterflies: [{ x: 640, y: 262, colour: 0xffe08a }, { x: 1110, y: 250, colour: 0x9fd8ff }, { x: 1300, y: 800, colour: 0xffb8d8 }],
  },
  // F02 Wolf Den.
  2: {
    sway: [
      [80, 30, 130, 52, 5], [195, 18, 62, 30, 4], [585, 90, 46, 84, 2.5], [765, 112, 62, 92, 2.5], [1120, 92, 46, 92, 2.5], [1195, 82, 52, 82, 2.5], [430, 60, 54, 60, 2], [685, 130, 32, 42, 2], [1010, 140, 32, 50, 2],
      [1330, 30, 74, 46, 5], [1630, 45, 64, 62, 5], [1440, 12, 44, 18, 4],
      [30, 190, 44, 38, 4], [40, 262, 46, 42, 4], [460, 190, 52, 26, 3.5], [595, 176, 48, 24, 3.5], [670, 172, 42, 24, 3.5], [728, 198, 42, 20, 3], [1292, 190, 42, 22, 3.5], [1642, 200, 36, 50, 4], [1642, 275, 42, 36, 4], [30, 328, 38, 32, 4], [1642, 326, 42, 32, 4],
      [60, 745, 74, 62, 8], [190, 795, 58, 36, 8], [70, 900, 120, 60, 7], [265, 855, 48, 36, 8], [390, 890, 62, 42, 8], [450, 860, 52, 52, 8], [520, 916, 52, 36, 7], [730, 890, 94, 46, 8], [890, 905, 68, 42, 8], [975, 860, 56, 36, 8], [1075, 828, 68, 34, 8],
      [1345, 855, 56, 52, 8], [1280, 912, 52, 32, 7], [1450, 850, 62, 42, 8], [1540, 842, 104, 72, 8], [1520, 795, 52, 36, 8], [1630, 745, 72, 62, 9], [1610, 905, 96, 58, 8],
    ],
    cloths: [],
    hard: [[140, 856, 82, 48], [300, 916, 84, 34], [360, 848, 56, 30], [585, 886, 82, 38], [1146, 880, 106, 60], [1245, 842, 42, 22], [1400, 916, 80, 34], [36, 548, 28, 18], [26, 578, 28, 20], [1632, 540, 26, 16], [1640, 562, 30, 18]],
    water: [[330, 248, 190, 28], [620, 250, 220, 25], [900, 256, 230, 22], [1150, 250, 160, 22]],
    falls: [[218, 100, 46, 32], [245, 202, 42, 44]],
    mist: [{ x: 262, y: 246, width: 120 }, { x: 215, y: 158, width: 60 }],
    fires: [],
    rifts: [],
    glows: [gem(340, 30, 38), gem(630, 42, 38), gem(1043, 42, 38), gem(1148, 876, 62), gem(135, 842, 30)],
    shafts: [{ from: [770, 0], to: [590, 400], width: 66 }, { from: [880, 0], to: [710, 430], width: 84 }, { from: [965, 10], to: [820, 420], width: 56 }, { from: [1180, 0], to: [1010, 430], width: 64 }],
    grass: { top: 300, bottom: 850, cell: 13, dry: 0.05 },
    blossoms: [{ x: 90, y: 40, spread: 130, colours: [0xd6e86a, 0xb9dc58], shape: "leaf" }, { x: 1600, y: 60, spread: 130, colours: [0xe3e860, 0xc4dd55], shape: "leaf" }, { x: 640, y: 150, spread: 90, colours: [0xffffff, 0xffe3ec], count: 6 }],
    motes: { count: 26, colour: 0xe9ffb0 },
    butterflies: [{ x: 620, y: 215, colour: 0x8fe3ff }, { x: 1010, y: 225, colour: 0xfff0a0 }, { x: 1450, y: 800, colour: 0xffb8d8 }],
  },
  // F03 Goblin Camp.
  3: {
    sway: [
      [60, 30, 112, 52, 5], [230, 40, 92, 42, 5], [420, 46, 62, 42, 5], [235, 90, 52, 26, 3.5], [35, 190, 48, 46, 4.5], [20, 266, 34, 36, 4.5], [590, 120, 36, 124, 3], [870, 116, 134, 36, 3.5], [740, 226, 112, 48, 3.5], [545, 245, 52, 36, 4], [1090, 190, 40, 92, 3], [1215, 100, 30, 92, 3],
      [1360, 40, 62, 32, 4.5], [1622, 40, 62, 54, 5], [1655, 196, 42, 54, 4.5],
      [60, 740, 74, 46, 8], [140, 736, 62, 46, 8], [60, 906, 84, 48, 8], [30, 845, 42, 36, 8], [340, 826, 52, 36, 8], [425, 796, 56, 32, 8], [675, 830, 68, 46, 8], [810, 832, 92, 46, 9], [762, 876, 46, 26, 8], [655, 886, 82, 32, 5], [925, 866, 42, 42, 8], [600, 925, 72, 26, 8], [1030, 916, 62, 34, 8],
      [1260, 820, 72, 42, 9], [1200, 870, 52, 24, 8], [1165, 906, 52, 26, 8], [1250, 922, 62, 24, 8], [1320, 912, 46, 30, 8], [1455, 796, 62, 46, 8], [1520, 756, 56, 46, 9], [1596, 740, 62, 46, 9], [1622, 872, 82, 72, 9],
    ],
    cloths: [[520, 0, 66, 182, 3], [1157, 0, 64, 182, 3], [336, 194, 46, 70, 8], [1556, 150, 66, 108, 8], [162, 152, 84, 28, 6], [408, 158, 76, 46, 6], [1400, 118, 78, 36, 6], [1300, 196, 110, 26, 5], [1510, 84, 220, 26, 3.5], [290, 126, 170, 26, 3]],
    hard: [[240, 830, 86, 54], [390, 866, 52, 32], [520, 892, 76, 36], [1060, 846, 60, 36], [1115, 872, 50, 24], [860, 916, 46, 28], [1455, 896, 102, 48], [88, 252, 48, 42], [1475, 282, 64, 40]],
    water: [],
    falls: [],
    mist: [],
    fires: [],
    rifts: [],
    glows: [gem(520, 42, 38), gem(1157, 42, 38), gem(520, 198, 22), gem(1157, 206, 22), gem(724, 94, 24), gem(1016, 90, 24), gem(246, 821, 54), gem(1443, 889, 58), gem(541, 896, 36), gem(92, 258, 34), gem(1453, 283, 36)],
    shafts: [{ from: [700, 20], to: [520, 410], width: 64 }, { from: [960, 10], to: [760, 440], width: 78 }, { from: [1070, 30], to: [890, 450], width: 96 }, { from: [1330, 40], to: [1130, 460], width: 84 }, { from: [300, 30], to: [150, 400], width: 56 }],
    grass: { top: 306, bottom: 850, cell: 13, dry: 0.1 },
    blossoms: [{ x: 150, y: 30, spread: 190, colours: AUTUMN, shape: "maple", count: 12 }, { x: 440, y: 40, spread: 120, colours: AUTUMN, shape: "maple" }, { x: 880, y: 90, spread: 140, colours: AUTUMN, shape: "maple", count: 10 }, { x: 1590, y: 40, spread: 150, colours: AUTUMN, shape: "maple", count: 12 }],
    motes: { count: 26, colour: 0xffe08a },
    butterflies: [],
  },
  // F04 Gate of Roots.
  4: {
    sway: [
      [60, 20, 112, 52, 5], [30, 70, 38, 26, 5], [180, 30, 52, 36, 5], [350, 15, 62, 30, 5], [670, 98, 52, 32, 3], [990, 100, 46, 32, 3], [985, 15, 62, 30, 3], [1340, 15, 62, 26, 5], [1592, 45, 92, 52, 5],
      [25, 292, 48, 36, 4], [170, 170, 34, 50, 3], [275, 256, 46, 28, 4], [340, 250, 42, 26, 4], [450, 280, 56, 24, 4], [740, 276, 72, 28, 4], [958, 262, 52, 28, 4], [1335, 270, 52, 26, 4], [1230, 286, 50, 20, 3.5], [1642, 296, 46, 36, 4], [1492, 240, 34, 50, 3],
      [210, 112, 28, 38, 2.5], [386, 140, 22, 30, 2.5], [1327, 138, 24, 34, 2.5], [1477, 108, 22, 30, 2.5],
      [55, 736, 72, 36, 8], [240, 842, 52, 32, 8], [320, 826, 52, 32, 8], [60, 904, 92, 44, 7], [395, 860, 62, 42, 8], [320, 902, 62, 42, 7], [455, 896, 36, 22, 7], [575, 870, 52, 32, 8], [650, 886, 52, 28, 8], [820, 880, 72, 26, 7], [925, 890, 62, 36, 8],
      [1225, 866, 82, 46, 8], [1350, 882, 72, 46, 8], [1450, 848, 72, 46, 8], [1630, 742, 62, 42, 8], [1642, 908, 52, 38, 7],
    ],
    cloths: [[318, 74, 56, 126, 7], [1405, 74, 56, 124, 7], [256, 40, 20, 86, 6], [1357, 92, 14, 52, 5], [862, 246, 30, 54, 4], [628, 222, 22, 34, 3], [1118, 222, 30, 40, 3]],
    hard: [[88, 812, 74, 56], [38, 838, 32, 26], [145, 852, 34, 26], [1595, 826, 72, 54], [1535, 862, 36, 26], [1642, 860, 28, 22], [185, 896, 56, 30], [500, 904, 54, 36], [790, 922, 66, 24], [1035, 890, 56, 28], [1085, 922, 62, 26], [1480, 906, 66, 30], [225, 290, 36, 20], [390, 286, 36, 26], [1175, 280, 42, 28], [1440, 286, 36, 26]],
    water: [],
    falls: [],
    mist: [],
    fires: [],
    rifts: [[848, 172, 160, 108], [430, 222, 130, 46], [1212, 182, 96, 52]],
    glows: [
      { x: 845, y: 150, radius: 150, colour: 0x4dff82 }, { x: 430, y: 220, radius: 80, colour: 0x4dff82 }, { x: 1215, y: 185, radius: 70, colour: 0x4dff82 },
      lantern(210, 118, 56), lantern(386, 142, 44), lantern(1327, 140, 50), lantern(1477, 110, 44), gem(838, 50, 66), gem(110, 140, 34), gem(1563, 138, 34),
      gem(627, 388, 26), gem(837, 490, 28), gem(548, 593, 32), gem(1163, 593, 32), gem(837, 738, 36), gem(207, 688, 32), gem(1487, 688, 32),
      { x: 88, y: 800, radius: 92, colour: 0xb56bff }, { x: 1595, y: 818, radius: 92, colour: 0xb56bff }, { x: 145, y: 850, radius: 38, colour: 0x8f8bff }, { x: 1535, y: 860, radius: 38, colour: 0x8f8bff },
    ],
    shafts: [],
    grass: { top: 312, bottom: 850, cell: 13, dry: 0 },
    blossoms: [{ x: 100, y: 30, spread: 120, colours: [0xffa8d4, 0xffc6e2] }, { x: 1600, y: 50, spread: 120, colours: [0xffa8d4, 0xffc6e2] }],
    motes: { count: 40, colour: 0x8dff9a },
    butterflies: [],
  },
  // F05 The Fallen Observatory.
  5: {
    sway: [
      [120, 30, 152, 46, 4], [400, 26, 72, 52, 4], [372, 150, 72, 44, 3], [30, 292, 48, 42, 4], [1130, 40, 62, 50, 3], [1602, 40, 82, 52, 4], [1560, 112, 62, 40, 3], [1642, 272, 50, 44, 3.5], [1625, 352, 42, 28, 3],
      [30, 850, 52, 52, 8], [175, 906, 72, 36, 8], [370, 906, 82, 34, 7], [430, 824, 62, 20, 7], [690, 916, 62, 26, 8], [540, 852, 56, 22, 6], [900, 906, 62, 28, 6], [1020, 872, 72, 34, 7], [1170, 866, 72, 46, 8], [1085, 912, 52, 26, 8], [1330, 830, 68, 34, 7], [1440, 816, 82, 46, 8], [1570, 840, 62, 42, 8], [1632, 862, 62, 62, 8], [1642, 742, 46, 32, 7], [1602, 664, 62, 46, 6],
    ],
    cloths: [[274, 186, 58, 122, 8], [484, 138, 60, 126, 8], [1205, 138, 64, 126, 8], [1394, 178, 58, 116, 8], [1443, 190, 18, 68, 5], [1502, 184, 32, 62, 5]],
    hard: [[420, 852, 62, 24], [620, 896, 76, 34], [1250, 908, 82, 38], [1440, 904, 62, 38], [1540, 740, 46, 28]],
    water: [],
    falls: [],
    mist: [],
    fires: [{ x: 100, y: 285, size: 27 }, { x: 420, y: 236, size: 26 }, { x: 660, y: 226, size: 28 }, { x: 1015, y: 226, size: 28 }, { x: 1316, y: 242, size: 28 }, { x: 1612, y: 213, size: 15 }, { x: 1655, y: 208, size: 11 }],
    rifts: [],
    glows: [
      { x: 837, y: 187, radius: 105, colour: 0xbfe4ff }, lantern(40, 598, 48), lantern(165, 648, 48), lantern(282, 738, 50), lantern(112, 780, 50), lantern(1551, 630, 48), lantern(1609, 457, 42), lantern(1556, 352, 42), lantern(1437, 295, 30),
      gem(694, 165, 30), gem(976, 165, 30), gem(537, 282, 30), gem(1150, 282, 30), gem(586, 827, 42), gem(813, 840, 46), gem(1083, 820, 42), gem(1362, 755, 40),
    ],
    shafts: [{ from: [837, 190], to: [837, 620], width: 170, colour: 0x8fc8ff }],
    grass: null,
    blossoms: [{ x: 230, y: 30, spread: 220, colours: [0x8fd46a, 0x6fbf5c], shape: "leaf", count: 6 }, { x: 1540, y: 40, spread: 160, colours: [0x8fd46a, 0x6fbf5c], shape: "leaf", count: 6 }],
    motes: { count: 30, colour: 0xa8d8ff },
    butterflies: [],
  },
};
