import type { Point } from "./geometry.ts";

export interface Size {
  width: number;
  height: number;
}

export const MAX_ZOOM = 2.5;

/**
 * Camera over the map. At zoom 1 the map covers the whole view with no empty
 * border; the view can never leave the map.
 */
export class Camera {
  private view: Size;
  private readonly map: Size;
  private zoom = 1;
  /** Map point at the centre of the view. */
  private centre: Point;

  constructor(map: Size, view: Size, centre: Point) {
    this.map = map;
    this.view = view;
    this.centre = { ...centre };
    this.clamp();
  }

  /** Screen pixels per map pixel. */
  get scale(): number {
    return Math.max(this.view.width / this.map.width, this.view.height / this.map.height) * this.zoom;
  }

  /** Screen position of the map's top-left corner. */
  get offset(): Point {
    return { x: this.view.width / 2 - this.centre.x * this.scale, y: this.view.height / 2 - this.centre.y * this.scale };
  }

  toMap(p: Point): Point {
    const o = this.offset;
    return { x: (p.x - o.x) / this.scale, y: (p.y - o.y) / this.scale };
  }

  toScreen(p: Point): Point {
    const o = this.offset;
    return { x: p.x * this.scale + o.x, y: p.y * this.scale + o.y };
  }

  resize(view: Size): void {
    this.view = view;
    this.clamp();
  }

  panBy(dx: number, dy: number): void {
    this.centre.x -= dx / this.scale;
    this.centre.y -= dy / this.scale;
    this.clamp();
  }

  /** Glides towards a map point; call every frame. */
  follow(point: Point, seconds: number): void {
    const t = 1 - Math.exp(-3 * seconds);
    this.centre.x += (point.x - this.centre.x) * t;
    this.centre.y += (point.y - this.centre.y) * t;
    this.clamp();
  }

  /** Zooms while keeping the map point under `at` in place where the map edge allows. */
  zoomBy(factor: number, at: Point): void {
    const anchor = this.toMap(at);
    this.zoom = Math.max(1, Math.min(MAX_ZOOM, this.zoom * factor));
    const now = this.toScreen(anchor);
    this.panBy(at.x - now.x, at.y - now.y);
  }

  private clamp(): void {
    const halfWidth = this.view.width / 2 / this.scale;
    const halfHeight = this.view.height / 2 / this.scale;
    this.centre.x = Math.max(halfWidth, Math.min(this.map.width - halfWidth, this.centre.x));
    this.centre.y = Math.max(halfHeight, Math.min(this.map.height - halfHeight, this.centre.y));
  }
}
