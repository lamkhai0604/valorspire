import { lerp, type Point } from "../world/geometry.ts";
import { MONSTERS } from "./monsters.ts";
import type { UnitInfo } from "./setup.ts";
import { isCloseMove, type Cue, type Timeline } from "./timeline.ts";

/** F01 Starfall Meadow, 1672 x 941. Party on the left, enemies on the right, the middle kept clear for attacks. */
export const ARENA_SIZE = { width: 1672, height: 941 } as const;
/** The part that must stay visible on narrow screens. */
export const PLAY_AREA = { left: 190, right: 1290 } as const;

/** The front of each side before the lines meet. */
const LINE_X = { ally: 520, enemy: 1150 } as const;
/** Where melee units meet. */
const FRONT_X = { ally: 745, enemy: 945 } as const;
const ADVANCE = { from: 0.05, to: 0.9 } as const;
/** Two heroes on one target stand a little apart instead of on top of each other. */
const MELEE_LANE = [-14, 22] as const;
export const ENTRANCE_SECONDS = 2;
const ENTRANCE_DISTANCE = 520;

/** "act" is a hero's own moving picture, see hero-rig.ts. */
export type Clip = "stand" | "walk" | "act" | "crouch" | "leap";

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

export const homeOf = (unit: UnitInfo): Point => unit.home;
/** Where a unit fights from once the lines have met. */
export const postOf = (unit: UnitInfo): Point => (unit.melee ? { x: FRONT_X[unit.side] + (homeOf(unit).x - LINE_X[unit.side]), y: homeOf(unit).y } : homeOf(unit));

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
    const wobble = Math.sin(clock * 3.4 + unit.slot * 2) * MONSTERS[unit.look.monster].wobble;
    return { ...pose, stretchX: 1 + wobble * 0.9, stretchY: 1 - wobble * 1.1 };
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
  if (died !== undefined && t >= died) {
    // It falls where it was, even if that was in the middle of a leap.
    const last = fightPose(unit, timeline, positions, died - 1e-6, clock)!;
    return fall(unit, { ...still(last), lift: last.lift * (1 - clamp01((t - died) / 0.15)) }, (t - died) / 0.45);
  }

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
  const { bounds: { count, lift }, runs } = MONSTERS[unit.look.monster];
  const hop = (k * count) % 1;
  if (runs) return { ...still(at), clip: "leap", lift: Math.abs(Math.sin(k * count * Math.PI)) * lift, tilt: Math.sin(k * count * Math.PI) * 0.05 };
  return { ...still(at), clip: hop < 0.25 || hop > 0.9 ? "crouch" : "leap", lift: Math.sin(clamp01((hop - 0.25) / 0.65) * Math.PI) * lift };
}

function act(unit: UnitInfo, cue: Cue, from: Point, target: Point, t: number): Pose {
  const windUp = clamp01((t - cue.start) / (cue.release - cue.start));
  const after = clamp01((t - cue.impact) / (cue.end - cue.impact));
  const base = still(from);
  const dir = unit.side === "ally" ? 1 : -1;

  const closeRange = cue.move === "strike" || isCloseMove(cue);
  if (!closeRange) {
    // The moving picture does the work; casters only rise a little.
    if (cue.move === "ultimate" && (cue.hero === "garrick" || cue.hero === "rhea")) {
      // A leap that lands with the blow.
      return { ...base, clip: "act", lift: Math.sin(clamp01((windUp - 0.35) / 0.65) * Math.PI) * 74 * (t < cue.impact ? 1 : 0) };
    }
    const raise = cue.hero === "kaelen" || cue.hero === "garrick" ? 0 : t < cue.release ? ease(windUp) : 1 - ease((t - cue.release) / (cue.end - cue.release));
    return { ...base, clip: "act", lift: raise * 8 };
  }

  // Strike: lean back, dash in, land on the exact tick, step back.
  const monster = unit.look.type === "monster" ? MONSTERS[unit.look.monster] : null;
  const reach = { x: target.x - dir * (monster?.reach ?? 94), y: target.y + (monster?.lanes ?? MELEE_LANE)[unit.slot % 2]! };
  // An archer stays where it is: draw, loose, lower the bow.
  if (monster && !unit.melee) return { ...base, clip: t < cue.release ? "crouch" : t < cue.impact + 0.1 ? "leap" : "stand", x: from.x + (t < cue.release ? 4 * ease(windUp) : 0) };
  if (monster?.runs) {
    if (t < cue.impact) {
      const k = clamp01((windUp - 0.3) / 0.7);
      return { ...base, ...lerp(from, reach, ease(k)), clip: "crouch", lift: Math.sin(k * Math.PI) * monster.strikeLift };
    }
    const k = clamp01((after - 0.35) / 0.65);
    return { ...base, ...lerp(reach, from, ease(k)), clip: k === 0 ? "leap" : "stand", lift: Math.abs(Math.sin(k * 2 * Math.PI)) * 5 };
  }
  if (monster) {
    if (windUp < 0.4) return { ...base, clip: "crouch", stretchY: 1 - 0.12 * ease(windUp * 2.5), stretchX: 1 + 0.08 * ease(windUp * 2.5) };
    if (t < cue.impact) {
      const k = (windUp - 0.4) / 0.6;
      return { ...base, ...lerp(from, reach, k), clip: "leap", lift: Math.sin(k * Math.PI) * monster.strikeLift + k * monster.leapCentre };
    }
    // A wolf lands on its paws and backs off low; a slime bounces home.
    const clip = after < (monster.mark === "claws" ? 0.2 : 0.75) ? "leap" : "crouch";
    return { ...base, ...lerp(reach, from, ease(after)), clip, lift: monster.leapCentre * (1 - after) + Math.sin(after * Math.PI) * (monster.mark === "claws" ? 10 : 30) };
  }
  // The hero's own arms show the wind-up, so the body only travels.
  if (windUp < 0.4) return { ...base, clip: "act" };
  if (t < cue.impact) {
    const k = (windUp - 0.4) / 0.6;
    return { ...base, clip: "act", ...lerp(from, reach, ease(k)), lift: Math.sin(k * Math.PI) * 14 };
  }
  const k = clamp01((t - cue.impact - 0.08) / 0.32);
  return { ...base, clip: "act", ...lerp(reach, from, ease(k)), lift: Math.sin(k * Math.PI) * 12 };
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
