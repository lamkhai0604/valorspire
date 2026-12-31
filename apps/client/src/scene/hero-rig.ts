import type { Move } from "../battle/timeline.ts";
import type { PaintedHero } from "../world/heroes.ts";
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
export const RIG_FEET: Record<PaintedHero, { x: number; y: number }> = { garrick: { x: 256, y: 440 }, seraphine: { x: 256, y: 440 } };

/**
 * Moves a painted hero between the poses on their sheet. Heroes made from 3D models
 * have frames instead, see hero-clips.ts.
 */
export function drawRig(brush: Brush, hero: PaintedHero, art: CanvasImageSource, action: RigAction | null, clock: number): void {
  const { g } = brush;
  g.save();
  g.translate(RIG.left, RIG.top);
  g.lineJoin = "round";
  g.lineCap = "round";
  drawPosed(brush, hero, art, action, clock);
  g.restore();
}

/** Heroes whose sheet H has seven painted poses, one 512 px cell each. */
type PosedHero = PaintedHero;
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
  const [from, pose] = hero === "garrick" ? pick("garrick", garrickSteps(move, cue, length)) : pick("seraphine", seraphineSteps(move, cue, length));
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
