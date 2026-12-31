import type { Move } from "../battle/timeline.ts";
import type { HeroId } from "../world/heroes.ts";
import data from "./hero-clips.json" with { type: "json" };

/**
 * Battle frames of the heroes, made from 3D models. The pictures are private art
 * (ai-workspace, Art/Tools/hero-models); this file only says where each frame
 * lies in its sheet and which frame lands the blow.
 */
export type ClipName = "idle" | "run" | "attack" | "a" | "b" | "ultimate" | "hurt" | "fall" | "cheer";
/** What a hero is doing: seconds since the move began, and when it lands or lets go. */
export interface HeroAction {
  move: Exclude<Move, "strike"> | "counter" | "hurt";
  age: number;
  /** Seconds from the start to the release (or the blow, at close range). */
  cue: number;
  length: number;
}
interface Clip {
  /** First frame in the sheet's list. */
  from: number;
  count: number;
  /** The frame shown at the release, or at the blow. */
  cue: number;
}
/** Place in the sheet, then the ground between the boots relative to the frame's own corner. */
export type Frame = readonly [x: number, y: number, width: number, height: number, footX: number, footY: number];
interface HeroClips {
  clips: Record<ClipName, Clip>;
  frames: readonly Frame[];
}

const HEROES = data.heroes as unknown as Record<HeroId, HeroClips>;
/** Sheet pixels for one hero height. */
export const CLIP_HERO_HEIGHT: number = data.heroHeight;
/** Arena pixels covered by one full run cycle (two steps). */
const RUN_CYCLE = 150;
const IDLE_SECONDS = 1.5;
const CHEER_SECONDS = 1.1;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const wrap = (v: number, n: number): number => ((Math.floor(v) % n) + n) % n;

export const framesOf = (hero: HeroId): readonly Frame[] => HEROES[hero].frames;

/** Frame number in the sheet for a looping clip. */
export function loopFrame(hero: HeroId, name: "idle" | "run" | "cheer", at: number): number {
  const { from, count } = HEROES[hero].clips[name];
  const cycle = name === "run" ? RUN_CYCLE : name === "idle" ? IDLE_SECONDS : CHEER_SECONDS;
  return from + wrap((at / cycle) * count, count);
}

export function fallFrame(hero: HeroId, k: number): number {
  const { from, count } = HEROES[hero].clips.fall;
  return from + Math.round(clamp01(k) * (count - 1));
}

/** Frame number for an action. The cue frame shows exactly when the blow lands or the shot leaves, however long the move is. */
export function actionFrame(hero: HeroId, { move, age, cue, length }: HeroAction): number {
  const name = move === "counter" ? "attack" : move;
  const clip = HEROES[hero].clips[name];
  if (name === "hurt") return clip.from + Math.min(clip.count - 1, Math.floor(clamp01(age / length) * clip.count));
  if (age < cue) return clip.from + Math.min(clip.cue - 1, Math.floor((age / cue) * clip.cue));
  const rest = clip.count - 1 - clip.cue;
  return clip.from + clip.cue + Math.min(rest, Math.floor(((age - cue) / Math.max(0.01, length - cue)) * (rest + 1)));
}
