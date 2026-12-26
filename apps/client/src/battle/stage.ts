import { lerp, type Point } from "../world/geometry.ts";
import type { UnitInfo } from "./setup.ts";
import type { Cue, Timeline } from "./timeline.ts";

/** F01 Starfall Meadow, 1672 x 941. Party on the left, enemies on the right, the middle kept clear for attacks. */
export const ARENA_SIZE = { width: 1672, height: 941 } as const;
/** The part that must stay visible on narrow screens. */
export const PLAY_AREA = { left: 190, right: 1290 } as const;
/** Body height of a hero in arena pixels, larger than in the base so attacks read well. */
export const BATTLE_HERO_HEIGHT = 158;

const HOME = {
  ally: [{ x: 520, y: 450 }, { x: 490, y: 650 }, { x: 325, y: 400 }, { x: 290, y: 690 }],
  enemy: [{ x: 1150, y: 460 }, { x: 1180, y: 650 }, { x: 1130, y: 555 }, { x: 1350, y: 430 }, { x: 1370, y: 670 }, { x: 1360, y: 550 }],
} as const satisfies Record<UnitInfo["side"], readonly Point[]>;
/** Where melee units meet. */
const FRONT_X = { ally: 745, enemy: 945 } as const;
const ADVANCE = { from: 0.05, to: 0.9 } as const;
/** Two heroes on one target stand a little apart instead of on top of each other. */
const MELEE_LANE = [-14, 22] as const;
export const ENTRANCE_SECONDS = 2;
const ENTRANCE_DISTANCE = 520;

export type Clip = "stand" | "walk" | "shoot" | "crouch" | "leap";

export interface Pose {
  x: number;
  y: number;
  /** Height above the ground. */
  lift: number;
  /** Radians, clockwise. */
  tilt: number;
  stretchX: number;
  stretchY: number;
  clip: Clip;
  /** 0..1 through the clip; for "walk", the distance walked in arena pixels. */
  progress: number;
  alpha: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (k: number) => {
  const c = clamp01(k);
  return c * c * (3 - 2 * c);
};

export const homeOf = (unit: UnitInfo): Point => HOME[unit.side][unit.slot]!;
/** Where a unit fights from once the lines have met. */
export const postOf = (unit: UnitInfo): Point => (unit.melee ? { x: FRONT_X[unit.side] + (homeOf(unit).x - HOME[unit.side][0]!.x), y: homeOf(unit).y } : homeOf(unit));

const still = (at: Point): Pose => ({ ...at, lift: 0, tilt: 0, stretchX: 1, stretchY: 1, clip: "stand", progress: 0, alpha: 1 });

/** Before the fight: the party walks in, the enemies are already waiting. `k` runs 0..1. */
export function entrancePose(unit: UnitInfo, k: number, clock: number): Pose {
  const home = homeOf(unit);
  if (unit.side === "enemy") return idle(unit, still(home), clock);
  const left = ENTRANCE_DISTANCE * (1 - clamp01(k));
  if (left === 0) return idle(unit, still(home), clock);
  return { ...still({ x: home.x - left, y: home.y }), clip: "walk", progress: ENTRANCE_DISTANCE - left };
}

function idle(unit: UnitInfo, pose: Pose, clock: number): Pose {
  if (unit.look.type === "monster") {
    const wobble = Math.sin(clock * 3.4 + unit.slot * 2);
    return { ...pose, stretchX: 1 + wobble * 0.035, stretchY: 1 - wobble * 0.045 };
  }
  return { ...pose, stretchY: 1 + Math.sin(clock * 2 + unit.slot) * 0.008 };
}

/**
 * Pose of a unit at battle time `t`. `clock` is real time and only drives idle motion.
 * Returns null once a fallen unit has faded away.
 */
export function fightPose(unit: UnitInfo, timeline: Timeline, positions: (uid: string) => Point, t: number, clock: number): Pose | null {
  const home = homeOf(unit);
  const post = postOf(unit);
  const advance = clamp01((t - ADVANCE.from) / (ADVANCE.to - ADVANCE.from));
  const at = lerp(home, post, advance);

  const died = timeline.deaths.get(unit.uid);
  if (died !== undefined && t >= died) return fall(unit, still(at), (t - died) / 0.45);

  const cue = timeline.cueAt(unit.uid, t);
  let pose: Pose;
  if (cue) pose = act(unit, cue, at, positions(cue.target), t);
  else if (unit.melee && advance > 0 && advance < 1) pose = travel(unit, at, Math.abs(at.x - home.x), advance);
  else pose = idle(unit, still(at), clock);

  const hurt = timeline.sinceHurt(unit.uid, t);
  if (hurt < 0.16 && !cue) {
    const k = 1 - hurt / 0.16;
    const back = unit.side === "ally" ? -1 : 1;
    pose = { ...pose, x: pose.x + back * 12 * k, tilt: pose.tilt + back * 0.07 * k };
  }
  return pose;
}

function travel(unit: UnitInfo, at: Point, walked: number, k: number): Pose {
  if (unit.look.type === "hero") return { ...still(at), clip: "walk", progress: walked };
  // Slimes cross the field in two hops.
  const hop = (k * 2) % 1;
  return { ...still(at), clip: hop < 0.25 || hop > 0.9 ? "crouch" : "leap", lift: Math.sin(clamp01((hop - 0.25) / 0.65) * Math.PI) * 46 };
}

function act(unit: UnitInfo, cue: Cue, from: Point, target: Point, t: number): Pose {
  const windUp = clamp01((t - cue.start) / (cue.release - cue.start));
  const after = clamp01((t - cue.impact) / (cue.end - cue.impact));
  const base = still(from);
  const dir = unit.side === "ally" ? 1 : -1;

  if (cue.style === "shot") return { ...base, clip: "shoot", progress: clamp01((t - cue.start) / (cue.end - cue.start)) };
  if (cue.style === "cast") {
    const raise = t < cue.release ? ease(windUp) : 1 - ease((t - cue.release) / (cue.end - cue.release));
    return { ...base, lift: raise * 12, tilt: -0.06 * raise, stretchY: 1 + 0.03 * raise };
  }

  // Strike: lean back, dash in, land on the exact tick, step back.
  const reach = { x: target.x - dir * (unit.look.type === "monster" ? 62 : 104), y: target.y + MELEE_LANE[unit.slot % 2]! };
  if (unit.look.type === "monster") {
    if (windUp < 0.5) return { ...base, clip: "crouch", stretchY: 1 - 0.12 * ease(windUp * 2), stretchX: 1 + 0.08 * ease(windUp * 2) };
    if (t < cue.impact) {
      const k = (windUp - 0.5) * 2;
      return { ...base, ...lerp(from, reach, k), clip: "leap", lift: Math.sin(k * Math.PI) * 70 + k * 46 };
    }
    return { ...base, ...lerp(reach, from, ease(after)), clip: after < 0.75 ? "leap" : "crouch", lift: 46 * (1 - after) + Math.sin(after * Math.PI) * 30 };
  }
  if (windUp < 0.45) {
    const k = ease(windUp / 0.45);
    return { ...base, x: from.x - 16 * k, tilt: -0.13 * k };
  }
  if (t < cue.impact) {
    const k = ease((windUp - 0.45) / 0.55);
    return { ...base, ...lerp({ x: from.x - 16, y: from.y }, reach, k), tilt: -0.13 + 0.36 * k, lift: Math.sin(k * Math.PI) * 16 };
  }
  const k = ease((after - 0.25) / 0.75);
  return { ...base, ...lerp(reach, from, k), tilt: 0.23 * (1 - k), lift: Math.sin(k * Math.PI) * 14 };
}

function fall(unit: UnitInfo, pose: Pose, k: number): Pose | null {
  if (k >= 1) return null;
  if (unit.look.type === "monster") return { ...pose, clip: "crouch", stretchX: 1 + 0.5 * k, stretchY: 1 - 0.8 * ease(k), alpha: 1 - ease((k - 0.3) / 0.7) };
  return { ...pose, tilt: -1.2 * ease(k), alpha: 1 - ease((k - 0.4) / 0.6) };
}

/** After a win the party hops in place. `since` is real time since the fight ended. */
export function cheerPose(unit: UnitInfo, pose: Pose, since: number): Pose {
  if (unit.side !== "ally") return pose;
  return { ...pose, lift: Math.abs(Math.sin(since * 4.2 + unit.slot * 0.7)) * 20 };
}

/** Scale and offset that keep the play area in view. Wide screens are filled; tall ones show a band of arena. */
export function fitArena(view: { width: number; height: number }): { scale: number; x: number; y: number } {
  const cover = Math.max(view.width / ARENA_SIZE.width, view.height / ARENA_SIZE.height);
  const scale = Math.min(cover, view.width / (PLAY_AREA.right - PLAY_AREA.left));
  const width = ARENA_SIZE.width * scale;
  const height = ARENA_SIZE.height * scale;
  const centre = ((PLAY_AREA.left + PLAY_AREA.right) / 2) * scale;
  const x = Math.min(0, Math.max(view.width - width, view.width / 2 - centre));
  const y = height >= view.height ? (view.height - height) * 0.6 : (view.height - height) * 0.36;
  return { scale, x, y };
}
