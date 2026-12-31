import type { Move } from "../battle/timeline.ts";
import type { HeroId } from "../world/heroes.ts";
import { Brush, TAU, clamp01, ease } from "./brush.ts";

/** What a hero is doing: seconds since the move began, and when it lands or lets go. */
export interface RigAction {
  move: Exclude<Move, "strike"> | "counter" | "hurt" | "guard";
  age: number;
  /** Seconds from the start to the release (or the blow, at close range). */
  cue: number;
  length: number;
}

/** Room around the 512 px art for raised staffs and swung swords. */
export const RIG = { left: 110, top: 150, width: 760, height: 690 } as const;
/** Canvas pixels per art pixel. */
export const RIG_DENSITY = 0.75;
/** Ground contact between the boots. */
export const RIG_FEET: Record<HeroId, { x: number; y: number }> = { kaelen: { x: 258, y: 440 }, elyra: { x: 263, y: 457 }, corin: { x: 263, y: 457 }, mira: { x: 260, y: 466 }, rhea: { x: 264, y: 474 }, garrick: { x: 256, y: 440 }, sylas: { x: 256, y: 440 }, seraphine: { x: 256, y: 440 } };

const PARTS = ["body", "head", "arm", "sword", "shield", "foot", "scarf"] as const;
type Part = (typeof PARTS)[number];
/** Kaelen's parts lie side by side in one strip, each in its own full-size cell. */
const PART_CELL = { width: 490, height: 440 } as const;

/**
 * Moves a hero's painted picture. Kaelen has separate parts from ChatGPT's
 * motion study. The others are cut from their standing picture, with drawn
 * arms, bow and book until painted parts exist (motion V3).
 */
export function drawRig(brush: Brush, hero: HeroId, art: CanvasImageSource, action: RigAction | null, clock: number, phase: number, shield: CanvasImageSource | null = null): void {
  const { g } = brush;
  g.save();
  g.translate(RIG.left, RIG.top);
  g.lineJoin = "round";
  g.lineCap = "round";
  if (hero === "kaelen") {
    g.translate(RIG_FEET.kaelen.x, RIG_FEET.kaelen.y);
    drawKaelen(brush, art, action, clock, shield);
  } else if (hero === "rhea") drawRhea(brush, art, action, clock);
  else if (hero === "garrick" || hero === "sylas" || hero === "seraphine") drawPosed(brush, hero, art, action, clock);
  else drawCut(brush, hero, art, action, clock, phase);
  g.restore();
}

/** `shield` replaces the painted shield cell with a gear look of the same size, so it moves with the same transform. */
function drawKaelen(brush: Brush, art: CanvasImageSource, action: RigAction | null, clock: number, shield: CanvasImageSource | null): void {
  const { g } = brush;
  const move = action?.move;
  let wind = 0;
  let act = 0;
  let walk = 0;
  let pendant = 0;
  if (action) {
    const { age, cue } = action;
    const swing = ease((age - (cue - 0.2)) / 0.2);
    wind = Math.max(0, ease(age / (cue - 0.18)) - swing);
    act = Math.max(0, swing - ease((age - cue - 0.1) / 0.4));
    if (move === "attack" || move === "a") walk = age < cue ? age / cue : 1 - clamp01((age - cue - 0.08) / 0.34);
    if (move === "ultimate") pendant = ease(age / 0.4) * (1 - ease((age - cue - 0.4) / 0.5));
  }
  const at = (x: number, y: number, degrees: number, draw: () => void, sx = 1, sy = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate((degrees * Math.PI) / 180);
    g.scale(sx, sy);
    draw();
    g.restore();
  };
  const part = (name: Part, x: number, y: number) =>
    name === "shield" && shield ? g.drawImage(shield, x, y) : g.drawImage(art, PARTS.indexOf(name) * PART_CELL.width, 0, PART_CELL.width, PART_CELL.height, x, y, PART_CELL.width, PART_CELL.height);

  const stride = Math.sin(walk * TAU) * 25;
  const bash = move === "a" ? act : 0;
  g.scale(0.98, 0.98);
  at(32 + stride, -73, 0, () => part("foot", -367, -329));
  at(-50 - stride, -64, -6, () => part("foot", -367, -329), -1);
  const lean = -8 * wind + act * (move === "a" ? 17 : move === "ultimate" ? 11 : 6);
  at(0, -80 + wind * 10, lean, () => {
    at(-49, -120, 9 * Math.sin(clock * 5) + wind * 28, () => part("scarf", -285, -201));
    const hand = { x: 90 + 96 * bash, y: -72 - 44 * bash };
    brush.line({ x: 65, y: -98 }, hand, "#271b19", 38, 1);
    brush.line({ x: 65, y: -98 }, hand, "#76523c", 26, 1);
    at(87 + 105 * bash + wind * 14, -82 - 44 * bash, -13 * wind - 7 * bash, () => part("shield", -421, -261), 1 + 0.48 * bash, 1 + 0.48 * bash);
    g.fillStyle = "#392a25";
    g.beginPath();
    g.ellipse(10, -51, 49, 64, 0, 0, TAU);
    g.fill();
    part("body", -335, -324);
    at(21, -108, act * 5, () => part("head", -356, -216));
    const back = move === "attack" ? 92 : move === "ultimate" ? 57 : move === "b" ? 52 : 22;
    const forward = move === "attack" ? 75 : move === "b" ? 57 : move === "ultimate" ? 17 : 8;
    at(-44, -94, back * wind - forward * act, () => {
      part("arm", -291, -230);
      const wristBack = move === "attack" ? 67 : move === "ultimate" ? 86 : 28;
      const wristForward = move === "ultimate" ? 65 : move === "attack" ? 55 : move === "b" ? 7 : 0;
      at(-26, 86, wristBack * wind + wristForward * act, () => {
        part("sword", -265, -316);
        g.fillStyle = "#543624";
        g.beginPath();
        g.arc(0, -1, 13, 0, TAU);
        g.fill();
      });
    });
    if (pendant > 0) {
      brush.glow({ x: 39, y: -65 }, 90, "255,217,130", pendant);
      g.globalAlpha = pendant;
      g.fillStyle = "#fffee0";
      g.beginPath();
      g.arc(39, -65, 10, 0, TAU);
      g.fill();
      g.globalAlpha = 1;
    }
  });
}

/** Turns a value between marks: [time, value] pairs in order, eased. */
function track(t: number, marks: ReadonlyArray<readonly [number, number]>): number {
  let before = marks[0]!;
  for (const mark of marks) {
    if (t < mark[0]) return before[1] + (mark[1] - before[1]) * ease((t - before[0]) / Math.max(0.001, mark[0] - before[0]));
    before = mark;
  }
  return before[1];
}

/** Rhea: her standing picture with the sword arm cut free, so it swings around the shoulder like a clock hand. */
function drawRhea(brush: Brush, art: CanvasImageSource, action: RigAction | null, clock: number): void {
  const { g } = brush;
  const { move, age = 0, cue = 1, length = 2 } = action ?? {};
  let arm = Math.sin(clock * 2) * 1.5;
  let lean = 0;
  let sink = 0;
  if (move === "attack" || move === "a") {
    // From behind her back to the front, wider for Cleave.
    const back = move === "a" ? 118 : 92;
    const front = move === "a" ? -88 : -58;
    arm = track(age, [[0, 0], [cue * 0.62, back], [cue, -8], [cue + 0.07, front], [cue + 0.18, front], [length, 0]]);
    lean = track(age, [[0, 0], [cue * 0.62, -9], [cue, 11], [cue + 0.18, 9], [length, 0]]);
  } else if (move === "b") {
    // Overhead, then straight down with her weight behind it.
    arm = track(age, [[0, 0], [cue * 0.66, -168], [cue * 0.8, -174], [cue, -30], [cue + 0.06, 6], [length, 0]]);
    lean = track(age, [[0, 0], [cue * 0.7, -8], [cue, 14], [cue + 0.2, 10], [length, 0]]);
    sink = track(age, [[0, 0], [cue, 0], [cue + 0.05, 12], [cue + 0.2, 8], [length, 0]]);
  } else if (move === "ultimate") {
    // One full turn of the hour hand.
    arm = track(age, [[0, 0], [cue * 0.45, 70], [cue, -290], [cue + 0.1, -360], [length, -360]]);
    lean = track(age, [[0, 0], [cue * 0.45, -8], [cue, 12], [cue + 0.15, 8], [length, 0]]);
    sink = track(age, [[0, 0], [cue, 0], [cue + 0.05, 16], [cue + 0.2, 10], [length, 0]]);
  } else if (move === "hurt") lean = -7 * (1 - age / length);
  const feet = RIG_FEET.rhea;
  g.translate(feet.x, feet.y + sink);
  g.rotate((lean * Math.PI) / 180);
  g.scale(1, 1 - sink * 0.004);
  g.translate(-feet.x, -feet.y);
  g.drawImage(art, 0, 0, 512, 512, 0, 0, 512, 512);
  g.translate(206, 230);
  g.rotate((arm * Math.PI) / 180);
  g.drawImage(art, 512, 0, 512, 512, -206, -230, 512, 512);
}

/** Heroes whose sheet H has seven painted poses, one 512 px cell each. */
type PosedHero = "garrick" | "sylas" | "seraphine";
interface Pose {
  /** Column on the sheet. */
  cell: number;
  /** Stretch while the pose snaps in: up for a wind-up, down for a landing. */
  pop: number;
  /** Turned round, for a pose painted the other way. */
  mirror?: boolean;
  /** For a pose that had to be made smaller to fit its cell. */
  grow?: number;
}
const POSES = {
  garrick: { rest: { cell: 0, pop: 0.03 }, swing: { cell: 1, pop: 0.09 }, brace: { cell: 2, pop: -0.1 }, recoil: { cell: 3, pop: 0.03 }, counterblow: { cell: 4, pop: 0.03 }, slam: { cell: 5, pop: -0.1 }, recovery: { cell: 6, pop: 0.03 } },
  sylas: { rest: { cell: 0, pop: 0.02 }, cross: { cell: 1, pop: 0.06 }, crouch: { cell: 2, pop: -0.1 }, dash: { cell: 3, pop: 0.05 }, slash: { cell: 4, pop: -0.05 }, lunge: { cell: 5, pop: -0.06 }, guard: { cell: 6, pop: 0.03 } },
  seraphine: { rest: { cell: 0, pop: 0.02 }, ready: { cell: 1, pop: 0.04 }, shards: { cell: 2, pop: -0.05 }, sigil: { cell: 3, pop: 0.04, mirror: true }, plant: { cell: 4, pop: -0.05 }, winter: { cell: 5, pop: 0.1, grow: 1 / 0.86 }, calm: { cell: 6, pop: 0.02 } },
} as const satisfies Record<PosedHero, Record<string, Pose>>;
type Steps<H extends PosedHero> = ReadonlyArray<readonly [from: number, pose: keyof (typeof POSES)[H]]>;

function garrickSteps(move: RigAction["move"] | undefined, cue: number, length: number): Steps<"garrick"> {
  if (move === "attack") return [[0, "rest"], [0.06, "swing"], [cue - 0.07, "counterblow"], [length - 0.12, "rest"]];
  if (move === "a" || move === "guard") return [[0, "brace"]];
  if (move === "b") return [[0, "rest"], [0.05, "swing"], [cue - 0.06, "slam"], [length - 0.13, "rest"]];
  if (move === "ultimate") return [[0, "brace"], [cue * 0.32, "swing"], [cue - 0.06, "slam"], [cue + 0.42, "recovery"]];
  if (move === "counter") return [[0, "counterblow"]];
  return [[0, move === "hurt" ? "recoil" : "rest"]];
}

function sylasSteps(move: RigAction["move"] | undefined, cue: number, length: number): Steps<"sylas"> {
  if (move === "attack") return [[0, "crouch"], [cue * 0.42, "dash"], [cue - 0.05, "slash"], [cue + 0.2, "guard"], [length - 0.06, "rest"]];
  if (move === "a") return [[0, "cross"], [cue * 0.36, "dash"], [cue - 0.05, "slash"], [cue + 0.2, "guard"], [length - 0.06, "rest"]];
  if (move === "b") return [[0, "crouch"], [cue * 0.42, "dash"], [cue - 0.05, "lunge"], [cue + 0.24, "guard"], [length - 0.06, "rest"]];
  if (move === "ultimate") return [[0, "cross"], [cue * 0.4, "dash"], [cue - 0.05, "lunge"], [cue + 0.12, "slash"], [cue + 0.28, "guard"]];
  return [[0, move === "hurt" ? "guard" : "rest"]];
}

function seraphineSteps(move: RigAction["move"] | undefined, cue: number, length: number): Steps<"seraphine"> {
  if (move === "attack") return [[0, "ready"], [length - 0.1, "rest"]];
  if (move === "a") return [[0, "ready"], [cue - 0.05, "shards"], [length - 0.12, "rest"]];
  if (move === "b") return [[0, "sigil"], [length - 0.1, "rest"]];
  if (move === "ultimate") return [[0, "plant"], [cue - 0.12, "winter"], [length - 0.12, "calm"]];
  return [[0, "rest"]];
}

/** The hero changes between painted poses. A little stretch in each change makes them one movement. */
function drawPosed(brush: Brush, hero: PosedHero, art: CanvasImageSource, action: RigAction | null, clock: number): void {
  const { g } = brush;
  const { move, age = 0, cue = 1, length = 2 } = action ?? {};
  const pick = <H extends PosedHero>(id: H, steps: Steps<H>): readonly [number, Pose] => {
    const [from, name] = steps.filter(([start]) => age >= start).at(-1) ?? steps[0]!;
    return [from, POSES[id][name] as Pose];
  };
  const [from, pose] = hero === "garrick" ? pick("garrick", garrickSteps(move, cue, length)) : hero === "sylas" ? pick("sylas", sylasSteps(move, cue, length)) : pick("seraphine", seraphineSteps(move, cue, length));
  const since = age - from;
  const pop = move && since < 0.13 ? 1 - since / 0.13 : 0;
  const breath = move ? 0 : Math.sin(clock * 2.4) * 0.008;
  // Winding up, he leans a little further back until the blow.
  const swinging = pose === POSES.garrick.swing;
  const lean = swinging ? Math.min(1, since / Math.max(0.1, cue - 0.12)) * -5 : move === "hurt" && hero !== "garrick" ? -6 * (1 - age / length) : 0;
  const size = pose.grow ?? 1;
  const feet = RIG_FEET[hero];
  g.translate(feet.x, feet.y);
  g.rotate((lean * Math.PI) / 180);
  g.scale((pose.mirror ? -size : size) * (1 - pose.pop * pop * 0.8), size * (1 + pose.pop * pop + breath));
  g.drawImage(art, pose.cell * 512, 0, 512, 512, -256, -446, 512, 512);
}

type Loop = readonly number[];

function drawCut(brush: Brush, hero: "elyra" | "mira" | "corin", art: CanvasImageSource, action: RigAction | null, clock: number, phase: number): void {
  const { g } = brush;
  const move = action?.move ?? "attack";
  const age = action?.age ?? 0;
  const cue = action?.cue ?? 1;
  const raised = action ? ease(age / cue) : 0;
  const release = action ? ease((age - cue) / 0.095) : 0;
  const settle = action ? ease((age - cue - 0.055) / Math.max(0.1, action.length - cue - 0.055)) : 0;
  const hold = raised * (1 - settle);
  const draw = raised * (1 - release);
  const snap = release * (1 - settle);
  const breath = Math.sin(clock * 3 + phase);

  const trace = (p: Loop) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.closePath();
  };
  const fill = (p: Loop, colour: string, edge = "#301e24", width = 4) => {
    trace(p);
    g.fillStyle = colour;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = width;
    g.stroke();
  };
  const cut = (p: Loop) => {
    g.save();
    trace(p);
    g.clip();
    g.drawImage(art, 0, 0);
    g.restore();
  };
  const at = (x: number, y: number, turn: number, paint: () => void) => {
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    paint();
    g.restore();
  };
  /** A piece of the painting, turned around its joint and moved with it. */
  const piece = (p: Loop, jointX: number, jointY: number, x: number, y: number, turn: number) =>
    at(x, y, turn, () => {
      g.translate(-jointX, -jointY);
      cut(p);
    });
  const stroke = (p: Loop, colour: string, width: number) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke();
  };
  const limb = (p: Loop, colour: string, width: number) => {
    stroke(p, "#302325", width + 6);
    stroke(p, colour, width);
    stroke(p.map((v, i) => v - (i % 2 ? width * 0.2 : 0)), "#ffffff38", width * 0.22);
  };

  if (hero === "elyra") {
    const aim = move === "a";
    const ultimate = move === "ultimate";
    const hand = (x: number, y: number) => piece([167, 356, 201, 361, 210, 392, 180, 399, 162, 388], 187, 376, x, y, -0.55 * hold);
    fill([149, 411, 165, 343, 191, 288, 222, 314, 220, 393, 163, 395], "#51603d");
    cut([105, 197, 190, 190, 252, 240, 304, 232, 333, 277, 311, 309, 340, 364, 353, 389, 345, 496, 198, 496, 198, 402, 210, 383, 204, 370, 222, 308, 182, 307, 162, 388, 161, 435, 102, 440]);
    const bow = { x: 354 + 40 * hold, y: 335 - (ultimate ? 91 : aim ? 62 : 52) * hold };
    const pull = { x: 189 + 114 * hold - 30 * draw, y: 376 - 98 * hold };
    limb([316, 285, 337 + 24 * hold, 315 - 36 * hold, bow.x, bow.y], "#906442", 26);
    piece([94, 155, 115, 20, 230, 19, 263, 76, 186, 202, 160, 202], 201, 73, 201, 73, 0.04 * breath - 0.17 * hold);
    piece([151, 157, 188, 75, 235, 45, 372, 46, 390, 195, 332, 257, 318, 244, 278, 261, 249, 249, 251, 269, 219, 239, 205, 224], 263, 247, 263, 248 + breath * 2, -0.1 * draw + 0.04 * snap);
    const angle = 0.83 * (1 - hold) - (ultimate ? 0.29 : 0) * hold;
    at(bow.x, bow.y, angle, () => {
      const dx = pull.x - bow.x;
      const dy = pull.y - bow.y;
      const nock = Math.max(-147, dx * Math.cos(angle) + dy * Math.sin(angle));
      const nockY = dy * Math.cos(angle) - dx * Math.sin(angle);
      stroke([-12, -116, -12 + draw * (nock + 12), nockY * draw, -12, 116], "#402328", 3);
      g.beginPath();
      g.moveTo(-12, -116);
      g.bezierCurveTo(30, -100, -3, -53, 12, -19);
      g.lineTo(12, 19);
      g.bezierCurveTo(-3, 53, 30, 100, -12, 116);
      for (const [colour, width] of [["#361e17", 14], ["#956038", 9], ["#f3c479", 3]] as const) {
        g.lineWidth = width;
        g.strokeStyle = colour;
        g.stroke();
      }
      if (draw > 0.05) {
        g.globalAlpha = Math.min(1, draw * 4);
        stroke([nock, nockY * draw, 54, 0], "#f5f7c9", 5);
        fill([70, 0, 42, -10, 48, 0, 42, 10], "#bffffc", "#396965", 2);
        g.globalAlpha = 1;
      }
    });
    hand(bow.x, bow.y);
    const elbow = [185 - 36 * draw + 24 * hold, 342 - 55 * hold] as const;
    limb([195, 300, ...elbow], "#375642", 32);
    limb([...elbow, pull.x, pull.y], "#d9c39e", 28);
    hand(pull.x, pull.y);
    return;
  }

  if (hero === "mira") {
    const heal = move === "a";
    const ultimate = move === "ultimate";
    const hand = (x: number, y: number) => piece([336, 342, 364, 329, 372, 365, 348, 362], 351, 348, x, y, -0.45 * hold);
    cut([212, 233, 303, 218, 323, 282, 313, 312, 326, 332, 338, 329, 336, 348, 350, 366, 345, 381, 383, 475, 180, 495, 184, 344, 222, 317]);
    // Kept a little lower and more upright than in the study, so the ring stays clear of her health bar.
    const staff = { x: 138 + 14 * draw - 21 * snap, y: 325 - (ultimate ? 74 : heal ? 52 : 42) * draw - 12 * snap };
    limb([313, 288, 342, 325 - 34 * hold, 348 + 40 * hold, 345 - 65 * hold], "#805139", 24);
    hand(348 + 40 * hold, 345 - 65 * hold);
    piece([203, 296, 224, 268, 247, 251, 301, 247, 325, 281, 320, 317, 306, 347, 224, 329, 201, 336], 258, 320, 258, 320, 0);
    piece([130, 173, 159, 36, 362, 42, 409, 181, 374, 269, 337, 252, 285, 279, 227, 256, 158, 268], 258, 253, 258, 255 + breath * 2, 0.13 * draw - 0.055 * snap);
    limb([208, 287, 184, 311 - 52 * draw], "#f3dcba", 37);
    limb([184, 311 - 52 * draw, staff.x, staff.y], "#925936", 30);
    const angle = 0.04 * breath + (ultimate ? 0.02 : heal ? 0 : -0.18) * draw + 0.3 * snap;
    piece([49, 99, 140, 94, 143, 173, 130, 211, 146, 291, 155, 305, 158, 348, 185, 474, 149, 489, 112, 353, 112, 299, 91, 205, 48, 184], 137, 323, staff.x, staff.y, angle);
    hand(staff.x, staff.y);
    if (hold > 0.01) {
      const tip = { x: staff.x - 39 * Math.cos(angle) + 174 * Math.sin(angle), y: staff.y - 39 * Math.sin(angle) - 174 * Math.cos(angle) };
      brush.glow(tip, 60, "255,200,87", 0.62 * hold);
      brush.star(tip.x, tip.y, 21 * hold, "#ffe9a8", hold, clock * 3);
    }
    piece([310, 346, 336, 340, 351, 367, 343, 387, 313, 384], 329, 349, 329, 349, hold * 0.58 * Math.sin(age * 19));
    return;
  }

  const fire = move === "a";
  const sealing = move === "b";
  const ultimate = move === "ultimate";
  const hand = (x: number, y: number) => piece([331, 335, 354, 323, 362, 356, 342, 358], 345, 343, x, y, -hold);
  fill([171, 339, 209, 301, 265, 332, 242, 413, 212, 431, 177, 435, 166, 396], "#433654");
  cut([201, 253, 238, 221, 312, 228, 321, 297, 319, 327, 342, 377, 355, 418, 344, 477, 181, 482, 168, 404, 234, 401, 254, 331, 209, 310]);
  const free = { x: 341 + 48 * hold, y: 342 - (sealing ? 113 : ultimate ? 96 : 65) * hold + snap * 22 };
  limb([310, 281, 335 + 12 * hold, 308 - 30 * hold, free.x, free.y], "#503c65", 28);
  hand(free.x, free.y);
  piece([137, 196, 137, 41, 385, 40, 393, 171, 335, 227, 300, 257, 247, 248, 183, 224], 255, 230, 255, 231 + 2 * breath, 0.135 * draw - 0.11 * snap);
  // His ultimate opens one large book above him, so the one in his hand stays shut.
  const open = ultimate ? 0 : hold;
  const book = { x: 189 + 46 * open, y: 369 - 56 * open };
  limb([205, 286, 184, 320 + 7 * draw, book.x, book.y], "#4f3a61", 34);
  if (open < 0.55) {
    at(book.x, book.y, -0.27 * open, () => {
      g.globalAlpha = 1 - ease(open / 0.55);
      g.drawImage(art, 147, 309, 104, 91, -42, -60, 104, 91);
      g.globalAlpha = 1;
    });
  }
  if (open > 0) {
    at(book.x, book.y, 0, () => {
      const wide = 42 + 32 * open;
      for (const side of [-1, 1]) {
        g.save();
        g.globalAlpha = ease(open / 0.55);
        g.scale(side, 1);
        fill([0, 5, wide, -8, wide, -68, 0, -56], "#362546", "#dba04c");
        fill([0, -2, wide - 6, -14, wide - 7, -63, 0, -54], "#fff0c4");
        for (let i = 0; i < 5; i++) stroke([9, -12 - 8 * i, wide - 14, -21 - 8 * i], "#a85f45", 2);
        g.restore();
      }
      brush.glow({ x: 0, y: -48 }, 75, "179,125,255", 0.54 * open);
    });
    if (open > 0.35) hand(book.x - 10, book.y + 3);
  }
  if (hold > 0.01) {
    brush.glow(free, 53, fire ? "255,145,50" : "188,133,255", 0.75 * hold);
    brush.star(free.x, free.y, 18 * hold, fire ? "#ffd982" : "#e2cbff", hold, clock * 4);
  }
}
