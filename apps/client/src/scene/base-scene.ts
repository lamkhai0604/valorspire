import { Application, BlurFilter, Container, Graphics, Sprite, type Texture } from "pixi.js";
import { BUILDINGS, type Building } from "../world/base-map.ts";
import type { BaseWorld, HeroState } from "../world/base-world.ts";
import type { Camera } from "../world/camera.ts";
import { turnTowards, type Facing } from "../world/facing.ts";
import type { Point } from "../world/geometry.ts";
import { CELL, HEROES, WALK_CELL, idleFrame, walkFrame, type HeroId } from "../world/heroes.ts";
import { LivingArena } from "./living/living-arena.ts";
import { LIVING_BASE } from "./living/places.ts";
import { cutIdle, cutWalk, loadTexture } from "./textures.ts";

const GOLD = 0xffd982;
/** Seconds a hero shows each facing while turning, so a turn sweeps round instead of jumping. */
const TURN_STEP = 0.06;

export interface BaseArt {
  map: Texture;
  sheets: Record<HeroId, Record<Facing, Texture>>;
  walks: Record<HeroId, Record<Facing, Texture[]>>;
  /** Standing loops, for heroes that have one. */
  idles: Partial<Record<HeroId, Record<Facing, Texture[]>>>;
}

export async function loadBaseArt(artUrl: (file: string) => string): Promise<BaseArt> {
  const load = (file: string) => loadTexture(artUrl(file));
  const looping = HEROES.filter((h) => h.idleSheet !== undefined);
  const [map, sheets, walkSheets, idleSheets] = await Promise.all([
    load("base-day.webp"),
    Promise.all(HEROES.map((h) => load(h.sheet))),
    Promise.all(HEROES.map((h) => load(h.walkSheet))),
    Promise.all(looping.map((h) => load(h.idleSheet!))),
  ]);
  return {
    map,
    sheets: Object.fromEntries(HEROES.map((h, i) => [h.id, cutIdle(sheets[i]!)])) as BaseArt["sheets"],
    walks: Object.fromEntries(HEROES.map((h, i) => [h.id, cutWalk(walkSheets[i]!)])) as BaseArt["walks"],
    idles: Object.fromEntries(looping.map((h, i) => [h.id, cutWalk(idleSheets[i]!)])),
  };
}

interface HeroView {
  state: HeroState;
  root: Container;
  body: Sprite;
  /** Facing on screen, which follows the walker's facing notch by notch. */
  shown: Facing;
  turnWait: number;
  ring: Graphics;
}

/** Draws the base: ground, shadows, heroes sorted by their feet, then what floats in the air. */
export class BaseScene {
  private readonly stage = new Container();
  private readonly heroLayer = new Container({ sortableChildren: true });
  private readonly glows = new Map<string, Graphics>();
  private readonly heroes: HeroView[];
  private readonly marker = new Graphics().ellipse(0, 0, 16, 7).stroke({ width: 2.5, color: GOLD });
  private markerLife = 0;
  private readonly land: LivingArena;
  private time = 0;
  private readonly art: BaseArt;
  private readonly calm: boolean;

  constructor(app: Application, art: BaseArt, world: BaseWorld, calm: boolean) {
    this.art = art;
    this.calm = calm;
    // Without overscan, so the picture stays under the buildings' outlines and the walk paths.
    this.land = new LivingArena(app, art.map, LIVING_BASE, calm, 1);
    this.stage.addChild(this.land.ground);

    for (const b of BUILDINGS) {
      const glow = new Graphics().poly(b.outline.map(({ x, y }) => ({ x, y }))).fill({ color: GOLD, alpha: 0.2 });
      glow.blendMode = "add";
      glow.filters = [new BlurFilter({ strength: 12 })];
      glow.visible = false;
      this.glows.set(b.id, glow);
      this.stage.addChild(glow);
    }

    this.marker.visible = false;
    this.stage.addChild(this.marker, this.heroLayer);
    this.heroes = world.heroes.map((state) => this.makeHero(state));

    this.stage.addChild(this.land.air);
    app.stage.addChild(this.stage);
  }

  private makeHero(state: HeroState): HeroView {
    const root = new Container();
    const shadow = new Graphics();
    for (const [grow, alpha] of [[1, 0.14], [0.8, 0.14], [0.6, 0.16]] as const) shadow.ellipse(0, 0, 24 * grow, 9.5 * grow).fill({ color: 0x14203a, alpha });
    const ring = new Graphics().ellipse(0, 0, 27, 11).stroke({ width: 2, color: GOLD, alpha: 0.95 });
    const body = new Sprite();
    body.scale.set(state.art.scale);
    root.addChild(shadow, ring, body);
    this.heroLayer.addChild(root);
    return { state, root, body, ring, shown: state.walker.facing, turnWait: 0 };
  }

  /** Shows where the chosen hero is heading. */
  markDestination(at: Point): void {
    this.marker.position.set(at.x, at.y);
    this.markerLife = 1;
  }

  update(seconds: number, world: BaseWorld, camera: Camera, lit: ReadonlySet<Building["id"]>): void {
    this.time += seconds;
    const { x, y } = camera.offset;
    this.stage.position.set(x, y);
    this.stage.scale.set(camera.scale);
    for (const [id, glow] of this.glows) glow.visible = lit.has(id as Building["id"]);

    this.markerLife = Math.max(0, this.markerLife - seconds * 1.2);
    this.marker.visible = this.markerLife > 0;
    this.marker.alpha = this.markerLife;
    this.marker.scale.set(1.5 - this.markerLife * 0.5);

    for (const view of this.heroes) {
      const { state, root, body, ring } = view;
      const { walker, art } = state;
      root.visible = !state.away;
      view.turnWait -= seconds;
      if (view.shown !== walker.facing && view.turnWait <= 0) {
        view.shown = this.calm ? walker.facing : turnTowards(view.shown, walker.facing);
        view.turnWait = TURN_STEP;
      }
      const pivot = art.pivots[view.shown];
      const moving = walker.walking;
      // Each hero breathes at its own moment, so four of them never move as one.
      const idle = this.art.idles[art.id]?.[view.shown];
      const standing = idle ? idle[this.calm ? 0 : idleFrame(this.time + art.name.length * 0.37)]! : this.art.sheets[art.id][view.shown];
      body.texture = moving ? this.art.walks[art.id][view.shown][walkFrame(walker.travelled)]! : standing;
      body.anchor.set(pivot.x / CELL, pivot.y / CELL);
      root.position.set(walker.position.x, walker.position.y);
      root.zIndex = walker.position.y;
      ring.visible = art.id === world.selected;
      const scale = art.scale * (moving || idle ? CELL / WALK_CELL : 1);
      const breath = this.calm || moving || idle ? 0 : Math.sin(this.time * 2 + art.name.length) * 0.008;
      body.scale.set(scale, scale * (1 + breath));
    }

    this.land.update(this.calm ? 0 : this.time, 0xffffff, world.heroes.map((h) => h.walker.position));
  }

  destroy(): void {
    this.land.destroy();
    // Textures stay: the battle and the next visit to the base use them again.
    this.stage.destroy({ children: true });
  }
}
