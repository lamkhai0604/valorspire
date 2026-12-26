import "@fontsource/alegreya-sc/vietnamese-700.css";
import "@fontsource/alegreya-sc/latin-700.css";
import "@fontsource/alegreya-sans/vietnamese-500.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/vietnamese-700.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./style.css";
// Lets PixiJS run on pages that forbid eval, such as a file preview.
import "pixi.js/unsafe-eval";
import { Application } from "pixi.js";
import { BaseScene, loadBaseArt, type BaseArt } from "./scene/base-scene.ts";
import { attachInput } from "./scene/input.ts";
import { Hud, showNotice } from "./ui/hud.ts";
import { STRINGS } from "./ui/strings.ts";
import { MAP_SIZE, NODES, type Building } from "./world/base-map.ts";
import { BaseWorld } from "./world/base-world.ts";
import { Camera } from "./world/camera.ts";

/** The single-file build puts the images here as data URLs; normally they are fetched from the art folder. */
const embeddedArt = (globalThis as { VALORSPIRE_ART?: Record<string, string> }).VALORSPIRE_ART;
const artUrl = (file: string) => embeddedArt?.[file] ?? `${import.meta.env.BASE_URL}art/${file}`;

async function start(): Promise<void> {
  const stage = document.querySelector<HTMLElement>("#stage")!;
  const hudRoot = document.querySelector<HTMLElement>("#hud")!;
  document.title = `${STRINGS.title} · ${STRINGS.place}`;
  showNotice(hudRoot, STRINGS.title, STRINGS.loading);

  const app = new Application();
  await app.init({
    resizeTo: stage,
    preference: "webgl",
    background: 0x2c4a3a,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
  });

  let art: BaseArt;
  try {
    art = await loadBaseArt(artUrl);
  } catch {
    app.destroy(true);
    if (embeddedArt) showNotice(hudRoot, STRINGS.startFailed, STRINGS.previewBlockedHelp);
    else showNotice(hudRoot, STRINGS.artMissing, STRINGS.artMissingHelp);
    return;
  }

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const world = new BaseWorld({ strolling: !calm });
  const camera = new Camera(MAP_SIZE, { width: app.screen.width, height: app.screen.height }, NODES.plaza);
  const scene = new BaseScene(app, art, world, calm);
  stage.append(app.canvas);
  hudRoot.replaceChildren();

  let openBuilding: Building | null = null;
  let hovered: Building | null = null;
  /** The view follows the chosen hero from each command until the player moves it by hand. */
  let following = false;

  const chooseBuilding = (building: Building) => {
    openBuilding = building;
    following = true;
    hud.open(building);
    world.sendToBuilding(world.selectedHero, building);
  };
  const closePanel = () => {
    openBuilding = null;
    hud.close();
  };
  const hud = new Hud(hudRoot, world, artUrl, {
    chooseBuilding,
    closePanel,
    chooseHero: (id) => {
      world.selected = id;
      following = true;
    },
  });

  attachInput(app.canvas, camera, {
    tap: (point) => {
      const hit = world.pick(point);
      if (hit.type === "hero") {
        world.selected = hit.hero.art.id;
      } else if (hit.type === "building") {
        chooseBuilding(hit.building);
      } else {
        closePanel();
        hud.dismissHint();
        const hero = world.selectedHero;
        world.send(hero, hit.point);
        following = true;
        if (hero.walker.walking) scene.markDestination(hero.walker.destination);
      }
    },
    moved: () => {
      following = false;
    },
    hover: (point) => {
      const hit = point ? world.pick(point) : null;
      hovered = hit?.type === "building" ? hit.building : null;
      app.canvas.style.cursor = hit && hit.type !== "ground" ? "pointer" : "default";
    },
  });

  app.renderer.on("resize", (width: number, height: number) => camera.resize({ width, height }));
  app.ticker.add((ticker) => {
    // Cap the step so heroes do not jump after the tab was in the background.
    const seconds = Math.min(ticker.deltaMS / 1000, 0.1);
    world.update(seconds);
    if (following) camera.follow(world.selectedHero.walker.position, seconds);
    const lit = new Set([openBuilding, hovered].flatMap((b) => (b ? [b.id] : [])));
    scene.update(seconds, world, camera, lit);
    hud.update(world, camera, hovered?.id ?? null);
  });
}

start().catch((error: unknown) => {
  console.error(error);
  showNotice(document.querySelector<HTMLElement>("#hud")!, STRINGS.startFailed, STRINGS.startFailedHelp);
});
