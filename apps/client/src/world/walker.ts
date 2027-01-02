import { lerp, type Point } from "./geometry.ts";
import { facingFor, type Facing } from "./facing.ts";

/** Screen pixels per second for a sideways walk. */
export const WALK_SPEED = 60;
/** The camera looks down at 40-45 degrees, so the same step covers fewer pixels up and down the screen. */
export const VERTICAL_FORESHORTENING = 0.7;

/** A hero walking along a list of points. Pure state: no rendering, time comes from the caller. */
export class Walker {
  position: Point;
  facing: Facing;
  /** Ground covered, used to time the steps. A pixel up or down the screen is more ground than one across it. */
  travelled = 0;
  private path: Point[] = [];
  private arrivalFacing: Facing | null = null;

  constructor(position: Point, facing: Facing) {
    this.position = { ...position };
    this.facing = facing;
  }

  get walking(): boolean {
    return this.path.length > 0;
  }

  /** Where the walk ends, or the current position when standing. */
  get destination(): Point {
    return this.path[this.path.length - 1] ?? this.position;
  }

  /** Starts a walk. With `arrivalFacing`, the hero turns that way when it ends, also when there is nowhere left to go. */
  follow(path: readonly Point[], arrivalFacing: Facing | null = null): void {
    this.path = path.map((p) => ({ ...p }));
    this.arrivalFacing = arrivalFacing;
    if (this.path.length === 0) this.arrive();
  }

  private arrive(): void {
    if (this.arrivalFacing) this.facing = this.arrivalFacing;
    this.arrivalFacing = null;
  }

  update(seconds: number): void {
    let time = seconds;
    while (time > 0 && this.path.length > 0) {
      const next = this.path[0]!;
      const dx = next.x - this.position.x;
      const dy = next.y - this.position.y;
      const effort = Math.hypot(dx, dy / VERTICAL_FORESHORTENING);
      this.facing = facingFor(dx, dy, this.facing);
      const needed = effort / WALK_SPEED;
      if (needed <= time) {
        this.travelled += effort;
        this.position = next;
        this.path.shift();
        if (this.path.length === 0) this.arrive();
        time -= needed;
      } else {
        const moved = lerp(this.position, next, time / needed);
        this.travelled += time * WALK_SPEED;
        this.position = moved;
        time = 0;
      }
    }
  }
}
