import { BaseScene } from "../scene/base-scene.ts";
import { attachInput } from "../scene/input.ts";
import { Hud } from "../ui/hud.ts";
import { MAP_SIZE, type Building } from "../world/base-map.ts";
import type { BaseWorld } from "../world/base-world.ts";
import type { HeroId } from "../world/heroes.ts";
import { Camera } from "../world/camera.ts";
import type { Screen, Stage } from "./screen.ts";

/** The home base: walk the heroes around and visit buildings. */
export class BaseScreen implements Screen {
  private readonly world: BaseWorld;
  private readonly camera: Camera;
  private readonly scene: BaseScene;
  private readonly hud: Hud;
  private readonly listeners = new AbortController();
  private openBuilding: Building | null = null;
  private hovered: Building | null = null;
  /** The view follows the chosen hero from each command until the player moves it by hand. */
  private following = false;

  constructor(stage: Stage, world: BaseWorld, levels: ReadonlyMap<HeroId, number>, enterTower: () => void) {
    const { app } = stage;
    this.world = world;
    this.camera = new Camera(MAP_SIZE, { width: app.screen.width, height: app.screen.height }, world.selectedHero.walker.position);
    this.scene = new BaseScene(app, stage.art, world, stage.calm);
    this.hud = new Hud(
      stage.hudRoot,
      world,
      levels,
      stage.artUrl,
      {
        chooseBuilding: (b) => this.chooseBuilding(b),
        closePanel: () => this.closePanel(),
        chooseHero: (id) => {
          world.selected = id;
          this.following = true;
        },
        enterTower,
      },
      this.listeners.signal,
    );

    attachInput(
      app.canvas,
      this.camera,
      {
        tap: (point) => {
          const hit = world.pick(point);
          if (hit.type === "hero") {
            world.selected = hit.hero.art.id;
          } else if (hit.type === "building") {
            this.chooseBuilding(hit.building);
          } else {
            this.closePanel();
            this.hud.dismissHint();
            const hero = world.selectedHero;
            world.send(hero, hit.point);
            this.following = true;
            if (hero.walker.walking) this.scene.markDestination(hero.walker.destination);
          }
        },
        moved: () => {
          this.following = false;
        },
        hover: (point) => {
          const hit = point ? world.pick(point) : null;
          this.hovered = hit?.type === "building" ? hit.building : null;
          app.canvas.style.cursor = hit && hit.type !== "ground" ? "pointer" : "default";
        },
      },
      this.listeners.signal,
    );
  }

  private chooseBuilding(building: Building): void {
    this.openBuilding = building;
    this.following = true;
    this.hud.open(building);
    this.world.sendToBuilding(this.world.selectedHero, building);
  }

  private closePanel(): void {
    this.openBuilding = null;
    this.hud.close();
  }

  update(seconds: number): void {
    this.world.update(seconds);
    if (this.following) this.camera.follow(this.world.selectedHero.walker.position, seconds);
    const lit = new Set([this.openBuilding, this.hovered].flatMap((b) => (b ? [b.id] : [])));
    this.scene.update(seconds, this.world, this.camera, lit);
    this.hud.update(this.world, this.camera, this.hovered?.id ?? null);
  }

  resize(width: number, height: number): void {
    this.camera.resize({ width, height });
  }

  destroy(): void {
    this.listeners.abort();
    this.scene.destroy();
  }
}
