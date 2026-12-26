import { Application, BlurFilter, Container, Graphics, ImageSource, Rectangle, Sprite, Texture } from "pixi.js";
import { BUILDINGS, MAP_SIZE, type Building } from "../world/base-map.ts";
import type { BaseWorld, HeroState } from "../world/base-world.ts";
import type { Camera } from "../world/camera.ts";
import { FACINGS, type Facing } from "../world/facing.ts";
import type { Point } from "../world/geometry.ts";
import { CELL, HEROES, type HeroId } from "../world/heroes.ts";

const PETALS = 16;
const GOLD = 0xffd982;

export interface BaseArt {
  map: Texture;
  sheets: Record<HeroId, Record<Facing, Texture>>;
}

/**
 * Loads through an <img> element. PixiJS's own loader fetches the file, which
 * the single-file build cannot do where a page may not make requests, such as
 * a file preview.
 */
async function loadTexture(url: string): Promise<Texture> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("image did not load"));
    image.src = url;
  });
  // Mipmaps keep the 512 px frames clean when they are drawn at about a quarter of that size.
  return new Texture({ source: new ImageSource({ resource: image, autoGenerateMipmaps: true }) });
}

export async function loadBaseArt(artUrl: (file: string) => string): Promise<BaseArt> {
  const load = (file: string) => loadTexture(artUrl(file));
  const [map, ...sheets] = await Promise.all([load("base-day.png"), ...HEROES.map((h) => load(h.sheet))]);
  if (!map || sheets.some((s) => !s)) throw new Error("art missing");
  const cut = (sheet: Texture) =>
    Object.fromEntries(
      FACINGS.map((f, i) => [f, new Texture({ source: sheet.source, frame: new Rectangle((i % 4) * CELL, Math.floor(i / 4) * CELL, CELL, CELL) })]),
    ) as Record<Facing, Texture>;
  return { map, sheets: Object.fromEntries(HEROES.map((h, i) => [h.id, cut(sheets[i]!)])) as BaseArt["sheets"] };
}

interface HeroView {
  state: HeroState;
  root: Container;
  body: Sprite;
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
    return { state, root, body, ring };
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

    for (const { state, root, body, ring } of this.heroes) {
      const { walker, art } = state;
      const pivot = art.pivots[walker.facing];
      body.texture = this.art.sheets[art.id][walker.facing];
      body.anchor.set(pivot.x / CELL, pivot.y / CELL);
      root.position.set(walker.position.x, walker.position.y);
      root.zIndex = walker.position.y;
      ring.visible = art.id === world.selected;
      // Stand-in motion until walk frames exist: a hop and sway per step, and slow breathing at rest.
      const step = walker.travelled / 11;
      const moving = walker.walking && !this.calm;
      body.y = moving ? -Math.abs(Math.sin(step)) * 3.6 : 0;
      body.rotation = moving ? Math.sin(step) * 0.035 : 0;
      const breath = this.calm || moving ? 0 : Math.sin(this.time * 2 + art.name.length) * 0.008;
      body.scale.set(art.scale, art.scale * (1 + breath));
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
}
