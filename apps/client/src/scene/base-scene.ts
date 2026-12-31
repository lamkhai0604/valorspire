import { Application, BlurFilter, Container, Graphics, Sprite, type Texture } from "pixi.js";
import { BUILDINGS, MAP_SIZE, type Building } from "../world/base-map.ts";
import type { BaseWorld, HeroState } from "../world/base-world.ts";
import type { Camera } from "../world/camera.ts";
import { FACINGS, turnTowards, type Facing } from "../world/facing.ts";
import type { Point } from "../world/geometry.ts";
import { CELL, HEROES, WALK_CELL, idleFrame, walkFrame, type HeroId } from "../world/heroes.ts";
import { cutIdle, cutWalk, loadTexture } from "./textures.ts";

const PETALS = 16;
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

/** Draws the base: ground, shadows, heroes sorted by their feet, then ambient petals. */
export class BaseScene {
  private readonly stage = new Container();
  private readonly heroLayer = new Container({ sortableChildren: true });
  private readonly glows = new Map<string, Graphics>();
  private readonly heroes: HeroView[];
  private readonly marker = new Graphics().ellipse(0, 0, 16, 7).stroke({ width: 2.5, color: GOLD });
  private markerLife = 0;
  private readonly petals: Array<{ view: Graphics; x: number; y: number; speed: number; phase: number }> = [];
  private time = 0;
  private readonly art: BaseArt;
  private readonly calm: boolean;

  constructor(app: Application, art: BaseArt, world: BaseWorld, calm: boolean) {
    this.art = art;
    this.calm = calm;
    this.stage.addChild(new Sprite(art.map));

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

    if (!calm) {
      for (let i = 0; i < PETALS; i++) {
        const view = new Graphics().ellipse(0, 0, 3.4, 2).fill({ color: 0xffc4da, alpha: 0.9 });
        this.petals.push({ view, x: Math.random() * MAP_SIZE.width, y: Math.random() * MAP_SIZE.height, speed: 14 + Math.random() * 16, phase: Math.random() * 7 });
        this.stage.addChild(view);
      }
    }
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

    for (const p of this.petals) {
      p.y += p.speed * seconds;
      p.x += (Math.sin(this.time + p.phase) * 12 + 8) * seconds;
      if (p.y > MAP_SIZE.height + 10) p.y = -10;
      if (p.x > MAP_SIZE.width + 10) p.x = -10;
      p.view.position.set(p.x, p.y);
      p.view.rotation = this.time * 0.8 + p.phase;
    }
  }

  destroy(): void {
    // Textures stay: the battle and the next visit to the base use them again.
    this.stage.destroy({ children: true });
  }
}
