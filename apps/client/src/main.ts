import "@fontsource/alegreya-sc/latin-700.css";
import "@fontsource/alegreya-sans/latin-500.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "./style.css";
// Lets PixiJS run on pages that forbid eval, such as a file preview.
import "pixi.js/unsafe-eval";
import { Application } from "pixi.js";
import { Save, type Store } from "./battle/save.ts";
import { loadBaseArt, type BaseArt } from "./scene/base-scene.ts";
import { loadBattleArt, type BattleArt } from "./scene/battle-scene.ts";
import { AutoWatchScreen } from "./screens/auto-watch-screen.ts";
import { BaseScreen } from "./screens/base-screen.ts";
import { BattleScreen } from "./screens/battle-screen.ts";
import { EquipScreen } from "./screens/equip-screen.ts";
import { FormationScreen } from "./screens/formation-screen.ts";
import { HeroesScreen } from "./screens/heroes-screen.ts";
import type { Screen, Stage } from "./screens/screen.ts";
import { StoryScreen } from "./screens/story-screen.ts";
import { floorOf, type SceneId } from "./story/scenes.ts";
import { SummonScreen } from "./screens/summon-screen.ts";
import type { Speed } from "./ui/battle-hud.ts";
import { showNotice } from "./ui/hud.ts";
import type { ResultActions } from "./ui/result-panel.ts";
import { STRINGS } from "./ui/strings.ts";
import type { HeroId } from "./world/heroes.ts";
import { BaseWorld } from "./world/base-world.ts";

/** The single-file build puts the images here as data URLs; normally they are fetched from the art folder. */
const embeddedArt = (globalThis as { VALORSPIRE_ART?: Record<string, string> }).VALORSPIRE_ART;
const artUrl = (file: string) => embeddedArt?.[file] ?? `${import.meta.env.BASE_URL}art/${file}`;

/** Some previews refuse browser storage outright. The game then keeps progress only while it is open. */
function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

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
  let battleArt: BattleArt;
  try {
    // Canvas text does not wait for web fonts by itself, so the damage numbers' font is asked for here.
    [art, battleArt] = await Promise.all([loadBaseArt(artUrl), loadBattleArt(artUrl), document.fonts.load('700 36px "Alegreya Sans"')]);
  } catch {
    app.destroy(true);
    if (embeddedArt) showNotice(hudRoot, STRINGS.startFailed, STRINGS.previewBlockedHelp);
    else showNotice(hudRoot, STRINGS.artMissing, STRINGS.artMissingHelp);
    return;
  }

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const context: Stage = { app, hudRoot, artUrl, art, calm };
  const world = new BaseWorld({ strolling: !calm });
  const save = new Save(browserStore());
  stage.append(app.canvas);

  let screen: Screen | null = null;
  const show = (place: string, open: () => Screen) => {
    screen?.destroy();
    hudRoot.replaceChildren();
    document.title = `${STRINGS.title} · ${place}`;
    screen = open();
  };
  const showBase = (find: HeroId | null = null) =>
    show(STRINGS.place, () => new BaseScreen(context, world, save, { prepare: (floor) => prepare(floor, 1), watch: () => showAuto(save.auto!.plan.floor), heroes: () => showHeroes(null), equip: () => showEquip(null), summon: showSummon }, find));
  const goHome = () => showBase();
  const showHeroes = (chosen: string | null) =>
    show(STRINGS.heroes, () => new HeroesScreen(context, save, chosen, { leave: goHome, formation: (id) => prepare(null, 1, () => showHeroes(id)), equip: (id) => showEquip(id, () => showHeroes(id)), find: showBase }));
  const showEquip = (chosen: string | null, back: () => void = goHome) => show(STRINGS.equipment, () => new EquipScreen(context, save, chosen, { leave: back }));
  const showSummon = () => show(STRINGS.summon, () => new SummonScreen(context, save, { leave: goHome, heroes: showHeroes }));
  /** Choosing a floor never starts a battle by itself: the player sees the squad first. Without a floor it only edits the squad. */
  const prepare = (floor: number | null, speed: Speed, back: () => void = goHome) =>
    show(STRINGS.formation, () => new FormationScreen(context, save, floor, { leave: back, fight: () => fight(floor!, speed) }));
  const repeat = (floor: number, battles: number) => {
    save.startAuto(floor, battles, crypto.getRandomValues(new Uint32Array(1))[0]!, Date.now());
    showAuto(floor);
  };
  /** Shows a talk once, then goes on to where the player was heading. */
  const tell = (id: SceneId | null, go: () => void) => {
    if (!id) return go();
    show(STRINGS.floor(floorOf(id)), () => new StoryScreen(context, id, () => {
      save.sceneSeen(id);
      go();
    }));
  };
  /** Whatever the player picks after a first win, the talk comes first. */
  const afterBattle = (floor: number, speed: Speed): ResultActions => ({
    leave: () => tell(save.sceneDue, goHome),
    again: () => tell(save.sceneDue, () => fight(floor, speed)),
    prepare: (n) => tell(save.sceneDue, () => prepare(n, speed)),
    repeat: (n, battles) => tell(save.sceneDue, () => repeat(n, battles)),
  });
  const showAuto = (floor: number) => show(STRINGS.floor(floor), () => new AutoWatchScreen(context, battleArt, save, afterBattle(floor, 1)));
  const showBattle = (floor: number, speed: Speed) => show(STRINGS.floor(floor), () => new BattleScreen(context, battleArt, save, floor, speed, (next) => afterBattle(floor, next)));
  /** A cleared floor is a batch of one, on the same clock as every repeat. */
  const fight = (floor: number, speed: Speed) => (!save.squadReady() ? prepare(floor, speed) : save.isCleared(floor) ? repeat(floor, 1) : tell(save.sceneBefore(floor), () => showBattle(floor, speed)));
  // The game was closed before the talk was seen.
  tell(save.sceneDue, goHome);

  app.renderer.on("resize", (width: number, height: number) => screen?.resize(width, height));
  // Cap the step so nothing jumps after the tab was in the background.
  app.ticker.add((ticker) => screen?.update(Math.min(ticker.deltaMS / 1000, 0.1)));
}

start().catch((error: unknown) => {
  console.error(error);
  showNotice(document.querySelector<HTMLElement>("#hud")!, STRINGS.startFailed, STRINGS.startFailedHelp);
});
