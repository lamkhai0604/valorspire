import { BaseScene } from "../scene/base-scene.ts";
import { attachInput } from "../scene/input.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import type { Save } from "../battle/save.ts";
import { Hud } from "../ui/hud.ts";
import { MAP_SIZE, NODES, type Building } from "../world/base-map.ts";
import type { HeroId } from "../world/heroes.ts";
import type { BaseWorld } from "../world/base-world.ts";
import { Camera } from "../world/camera.ts";
import type { Screen, Stage } from "./screen.ts";

/** The home base: walk the heroes around and visit buildings. */
export class BaseScreen implements Screen {
  private readonly world: BaseWorld;
  private readonly camera: Camera;
  private readonly scene: BaseScene;
  private readonly hud: Hud;
  private readonly save: Save;
  private readonly listeners = new AbortController();
  private readonly openHeroes: () => void;
  private openBuilding: Building | null = null;
  private hovered: Building | null = null;
  /** The view follows the chosen hero from each command until the player moves it by hand. */
  private following = false;
  /** The view is gliding back to the plaza. */
  private recentering = false;

  constructor(stage: Stage, world: BaseWorld, save: Save, go: { prepare(floor: number | null): void; watch(): void; heroes(): void; equip(): void; summon(): void }, find: HeroId | null = null) {
    const { app } = stage;
    this.world = world;
    this.save = save;
    this.openHeroes = go.heroes;
    world.setSquad(save.lineup.map((id) => HERO_FOR_TEMPLATE[id]!));
    this.camera = new Camera(MAP_SIZE, { width: app.screen.width, height: app.screen.height }, NODES.plaza);
    this.scene = new BaseScene(app, stage.art, world, stage.calm);
    this.hud = new Hud(
      stage.hudRoot,
      save,
      stage.artUrl,
      {
        chooseBuilding: (b) => this.chooseBuilding(b),
        closePanel: () => this.closePanel(),
        openHeroes: go.heroes,
        openEquip: go.equip,
        openSummon: go.summon,
        enterTower: go.prepare,
        editFormation: () => go.prepare(null),
        repeat: (floor, battles) => {
          save.startAuto(floor, battles, crypto.getRandomValues(new Uint32Array(1))[0]!, Date.now());
          this.closePanel();
        },
        watch: go.watch,
        recenter: () => {
          this.following = false;
          this.recentering = true;
        },
      },
      this.listeners.signal,
    );

    if (find) {
      world.selected = find;
      this.following = true;
    }

    // Coming back after a batch ended: say what it earned.
    save.tickAuto(Date.now());
    this.hud.openSummary();

    attachInput(
      app.canvas,
      this.camera,
      {
        tap: (point) => {
          if (this.hud.clean) return this.hud.setClean(false);
          this.recentering = false;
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
          this.recentering = false;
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
    // The heroes' house and the Heroes menu are one place.
    if (building.id === "inn") return this.openHeroes();
    this.openBuilding = building;
    this.following = true;
    this.recentering = false;
    this.hud.open(building);
    this.world.sendToBuilding(this.world.selectedHero, building);
  }

  private closePanel(): void {
    this.openBuilding = null;
    this.hud.close();
  }

  update(seconds: number): void {
    const now = Date.now();
    this.save.tickAuto(now);
    this.world.setAway(new Set(this.save.resting(now).flatMap((id) => HERO_FOR_TEMPLATE[id] ?? [])));
    this.world.update(seconds);
    if (this.recentering) this.camera.follow(NODES.plaza, seconds);
    else if (this.following) this.camera.follow(this.world.selectedHero.walker.position, seconds);
    const lit = new Set([this.openBuilding, this.hovered].flatMap((b) => (b ? [b.id] : [])));
    this.scene.update(seconds, this.world, this.camera, lit);
    this.hud.update(this.camera, this.hovered?.id ?? null, now);
  }

  resize(width: number, height: number): void {
    this.camera.resize({ width, height });
  }

  destroy(): void {
    this.listeners.abort();
    this.scene.destroy();
  }
}
