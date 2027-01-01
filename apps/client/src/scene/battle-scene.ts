import { CanvasSource, Container, Graphics, Sprite, Text, Texture, type Application } from "pixi.js";
import { PLAYABLE_FLOORS, arenaFile, type UnitInfo } from "../battle/setup.ts";
import { ARENA_SIZE, cheerPose, entrancePose, fightPose, fitArena, postOf, type Pose } from "../battle/stage.ts";
import { MONSTERS, type MonsterArt, type MonsterId } from "../battle/monsters.ts";
import { BATTLE_HERO_HEIGHT } from "../battle/sizes.ts";
import { bannerAt, type Cue, type Hit, type Timeline } from "../battle/timeline.ts";
import { LEAD, type Spotlight } from "../battle/spotlight.ts";
import { ENTRANCE_SECONDS } from "../battle/stage.ts";
import { riftOf, type Rift } from "../battle/rift.ts";
import { drawLevelUp } from "./level-up-show.ts";
import { drawRift } from "./rift-show.ts";
import { STRINGS } from "../ui/strings.ts";
import type { Point } from "../world/geometry.ts";
import { HEROES, type HeroArt, type HeroId } from "../world/heroes.ts";
import type { BaseArt } from "./base-scene.ts";
import { Brush, ease } from "./brush.ts";
import { CLIP_HERO_HEIGHT, actionFrame, fallFrame, framesOf, loopFrame, type HeroAction } from "./hero-clips.ts";
import { buildEffects, drawGroundMarks, drawStatuses, type Effect, type Places, type Shake } from "./skill-effects.ts";
import { LivingArena } from "./living/living-arena.ts";
import { LIVING } from "./living/places.ts";
import { cutFrame, loadTexture } from "./textures.ts";

/** Seconds a hero reels from a blow. */
const FLINCH = 0.32;
const INK = 0x14203a;
/** Skill effects are drawn in the sample's units, where a hero is 138 tall. */
const EFFECT_UNIT = BATTLE_HERO_HEIGHT / 138;
/** Effects longer than this stand for a condition, not for a blow. */
const LASTING = 2.5;
/** How dark the field goes around a hero who has the stage. */
const DIM = 0.62;
/** A grey to multiply a picture with: 1 leaves it, 0 is black. Shadows stay a little blue. */
const shade = (light: number): number => (Math.round(255 * light) << 16) | (Math.round(255 * light) << 8) | Math.round(255 * Math.min(1, light + (1 - light) * 0.28));

const HIT_STYLE: Record<Hit["kind"], { colour: number; size: number; sign: string }> = {
  damage: { colour: 0xffffff, size: 36, sign: "" },
  heal: { colour: 0xa8f0a0, size: 36, sign: "+" },
  shield: { colour: 0x9ad8ff, size: 32, sign: "+" },
  block: { colour: 0x9ad8ff, size: 28, sign: "" },
  guard: { colour: 0xffc27a, size: 28, sign: "" },
  poison: { colour: 0xc6f25a, size: 30, sign: "" },
};

/** A canvas that is redrawn and shown as a texture. */
interface Layer {
  /** Canvas pixels to one arena unit. */
  density: number;
  canvas: HTMLCanvasElement;
  brush: Brush;
  texture: Texture;
}

/** Light is soft, so its layer needs fewer pixels; that keeps slow phones smooth. */
const SHINE_DETAIL = 0.6;

function makeLayer(density: number): Layer {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(ARENA_SIZE.width * density);
  canvas.height = Math.round(ARENA_SIZE.height * density);
  return { density, canvas, brush: new Brush(canvas.getContext("2d")!), texture: new Texture({ source: new CanvasSource({ resource: canvas }) }) };
}

export interface BattleArt {
  /** By floor number. */
  arenas: Record<number, Texture>;
  /** Frames of the heroes, in the order of hero-clips.json. */
  acts: Record<HeroId, Texture[]>;
  monsters: Record<MonsterId, Record<keyof MonsterArt["frames"], Texture>>;
}

/** The same picture in the rift's colours: a body from near black to violet, and a light heart where it was warm. */
function riftborn(picture: Texture): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = picture.source.pixelWidth;
  canvas.height = picture.source.pixelHeight;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(picture.source.resource as CanvasImageSource, 0, 0);
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const [r, green, b] = [d[i]! / 255, d[i + 1]! / 255, d[i + 2]! / 255];
    const light = 0.3 * r + 0.59 * green + 0.11 * b;
    const warm = Math.min(1, Math.max(0, (r - b) * 3));
    const dark = light * light;
    d[i] = 255 * ((0.1 + 0.72 * dark + 0.2 * light) * (1 - warm) + (0.75 + 0.25 * light) * warm);
    d[i + 1] = 255 * ((0.02 + 0.55 * dark * light) * (1 - warm) + (0.3 + 0.6 * light) * warm);
    d[i + 2] = 255 * (Math.min(1, 0.2 + 0.95 * light) * (1 - warm) + warm);
  }
  g.putImageData(pixels, 0, 0);
  // It is shown far smaller than it is drawn, like every other sheet.
  return new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true }) });
}

export async function loadBattleArt(artUrl: (file: string) => string): Promise<BattleArt> {
  const loadMonster = async (art: MonsterArt) => {
    const picture = await loadTexture(artUrl(art.file));
    const sheet = art.riftborn ? riftborn(picture) : picture;
    const pose = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => cutFrame(sheet, x, y, width, height);
    return { stand: pose(art.frames.stand), crouch: pose(art.frames.crouch), leap: pose(art.frames.leap) };
  };
  const [acts, monsters, ...arenas] = await Promise.all([
    Promise.all(HEROES.map(async ({ id }) => [id, await loadActs(artUrl, id)] as const)),
    Promise.all(Object.entries(MONSTERS).map(async ([id, art]) => [id, await loadMonster(art)] as const)),
    ...PLAYABLE_FLOORS.map((floor) => loadTexture(artUrl(arenaFile(floor)))),
  ]);
  return {
    arenas: Object.fromEntries(PLAYABLE_FLOORS.map((floor, i) => [floor, arenas[i]!])),
    acts: Object.fromEntries(acts) as BattleArt["acts"],
    monsters: Object.fromEntries(monsters) as BattleArt["monsters"],
  };
}

async function loadActs(artUrl: (file: string) => string, id: HeroId): Promise<Texture[]> {
  const sheet = await loadTexture(artUrl(`${id}-acts.webp`));
  return framesOf(id).map(([x, y, width, height]) => cutFrame(sheet, x, y, width, height));
}

interface UnitView {
  unit: UnitInfo;
  hero: HeroArt | null;
  monster: MonsterArt | null;
  root: Container;
  shadow: Graphics;
  body: Sprite;
  bar: Graphics;
  /** Trails behind the real value, so the player sees how much a blow took. */
  shownHp: number;
}

/** Where the fight is: walking in, fighting at battle time `t`, or over for `since` seconds. */
export type Moment = { phase: "entrance"; k: number } | { phase: "fight"; t: number; spotlight?: Spotlight | null; since?: (moment: number) => number } | { phase: "over"; since: number; won: boolean };

/** Draws one battle from its timeline. It can be asked for any moment, so pausing and skipping need no special care. */
export class BattleScene {
  private readonly stage = new Container();
  private readonly unitLayer = new Container({ sortableChildren: true });
  private readonly under: Layer;
  private readonly over: Layer;
  /** Light: it is added to what is below. */
  private readonly shine: Layer;
  private readonly arena: LivingArena;
  /** Canvas pixels per arena pixel. */
  private readonly effects: Effect[];
  private readonly shakes: Shake[];
  private readonly places: Places;
  private readonly views: UnitView[];
  private readonly numbers: Array<{ text: Text; at: number; target: string; drift: number }>;
  private readonly art: { base: BaseArt; battle: BattleArt };
  private readonly timeline: Timeline;
  private readonly calm: boolean;
  private readonly rift: Rift | null;
  private clock = 0;
  /** Units whose level went up in this fight, for the burst once it ends. */
  private levelled: readonly string[] = [];

  constructor(app: Application, art: { base: BaseArt; battle: BattleArt }, floor: number, units: readonly UnitInfo[], timeline: Timeline, calm: boolean) {
    this.art = art;
    this.timeline = timeline;
    this.calm = calm;
    this.rift = riftOf(floor);
    const density = Math.min(1, Math.max(0.5, fitArena({ width: app.screen.width, height: app.screen.height }).scale * app.renderer.resolution));
    const layer = (detail = 1) => makeLayer(density * detail);
    this.under = layer();
    this.over = layer();
    this.shine = layer(SHINE_DETAIL);
    const show = ({ density, texture }: Layer) => {
      const sprite = new Sprite(texture);
      sprite.scale.set(1 / density);
      return sprite;
    };
    this.arena = new LivingArena(app, art.battle.arenas[floor]!, LIVING[floor], calm);
    const light = show(this.shine);
    light.blendMode = "add";
    this.stage.addChild(this.arena.ground, show(this.under), this.unitLayer, this.arena.air, show(this.over), light);
    this.views = units.map((unit) => this.makeUnit(unit));
    const byId = new Map(this.views.map((v) => [v.unit.uid, v]));
    const point = (x: number, y: number): Point => ({ x: x / EFFECT_UNIT, y: y / EFFECT_UNIT });
    this.places = {
      feet: (uid) => point(byId.get(uid)!.root.x, byId.get(uid)!.root.y),
      body: (uid) => point(byId.get(uid)!.root.x, byId.get(uid)!.root.y - (byId.get(uid)!.monster?.centre ?? 72)),
      post: (uid) => {
        const at = postOf(byId.get(uid)!.unit);
        return point(at.x, at.y);
      },
    };
    ({ effects: this.effects, shakes: this.shakes } = buildEffects(timeline, units, this.places));
    const numberLayer = new Container();
    this.numbers = timeline.hits.map((hit, i) => {
      const look = HIT_STYLE[hit.kind];
      const text = new Text({
        text: `${look.sign}${hit.value}`,
        style: {
          fontFamily: "Alegreya Sans, sans-serif",
          fontWeight: "700",
          fontSize: hit.crit ? 50 : look.size,
          fill: hit.crit ? 0xffd982 : look.colour,
          stroke: { color: INK, width: 6, join: "round" },
        },
      });
      text.anchor.set(0.5);
      text.visible = false;
      numberLayer.addChild(text);
      return { text, at: hit.at, target: hit.target, drift: ((i % 3) - 1) * 46 };
    });
    this.stage.addChild(numberLayer);
    app.stage.addChild(this.stage);
    this.resize(app.screen.width, app.screen.height);
  }

  private makeUnit(unit: UnitInfo): UnitView {
    const hero = unit.look.type === "hero" ? HEROES.find((h) => h.id === (unit.look as { hero: string }).hero)! : null;
    const monster = unit.look.type === "monster" ? MONSTERS[unit.look.monster] : null;
    const shadow = new Graphics();
    const width = monster?.shadow ?? 45;
    for (const [grow, alpha] of [[1, 0.14], [0.8, 0.14], [0.6, 0.16]] as const) shadow.ellipse(0, 0, width * grow, width * 0.38 * grow).fill({ color: INK, alpha });
    const root = new Container();
    const body = new Sprite();
    const bar = new Graphics();
    root.addChild(shadow, body, bar);
    this.unitLayer.addChild(root);
    return { unit, hero, monster, root, shadow, body, bar, shownHp: unit.maxHp };
  }

  private origin: Point = { x: 0, y: 0 };
  private fit = 1;

  resize(width: number, height: number): void {
    const { scale, x, y } = fitArena({ width, height });
    this.origin = { x, y };
    this.fit = scale;
    this.stage.scale.set(scale);
    this.stage.position.set(x, y);
  }

  /** Marks the heroes who levelled up, by unit id, so the end of the fight can celebrate them. */
  celebrate(uids: readonly string[]): void {
    this.levelled = uids;
  }

  update(seconds: number, moment: Moment): void {
    this.clock += this.calm ? 0 : seconds;
    const t = moment.phase === "entrance" ? 0 : moment.phase === "fight" ? moment.t : this.timeline.duration + moment.since * 0.5;
    const spotlight = (moment.phase === "fight" && moment.spotlight) || null;
    const since = (moment.phase === "fight" && moment.since) || ((from: number) => t - from);
    const posts = (uid: string): Point => postOf(this.views.find((v) => v.unit.uid === uid)!.unit);

    for (const view of this.views) {
      // Later waves, the guest and anything a rift lets out are not there while the party walks in.
      const waiting = moment.phase === "entrance" && (this.timeline.arrivalOf(view.unit.uid) > 0 || view.unit.from !== undefined);
      let pose = waiting ? null : moment.phase === "entrance" ? entrancePose(view.unit, this.walkIn(moment.k), this.clock) : fightPose(view.unit, this.timeline, posts, t, this.clock, spotlight);
      if (pose && moment.phase === "over" && moment.won && !this.calm) pose = cheerPose(view.unit, pose, moment.since);
      view.root.visible = pose !== null;
      if (pose) this.place(view, pose, t, seconds, spotlight);
    }
    this.arena.update(this.clock, shade(1 - DIM * this.dimmed(spotlight)), this.views.filter((v) => v.root.visible).map((v) => v.root.position));
    const fighting = moment.phase === "fight";
    this.drawEffects(moment.phase === "entrance" ? -1 : t, fighting, spotlight, since, (under, over) => {
      if (moment.phase === "over") {
        for (const uid of this.levelled) {
          const view = this.views.find((v) => v.unit.uid === uid);
          if (view?.root.visible) drawLevelUp(over, this.places.feet(uid), moment.since, this.clock, this.calm, STRINGS.levelUpBurst);
        }
      }
      if (!this.rift) return;
      const intro = moment.phase === "entrance" ? moment.k * this.rift.intro : null;
      const farewell = moment.phase === "over" && moment.won ? moment.since : null;
      drawRift(under, over, this.rift, { intro, t: moment.phase === "fight" ? t : null, waves: this.timeline.waves, farewell, lost: moment.phase === "over" && !moment.won, clock: this.clock, line: STRINGS.shadowFarewell }, EFFECT_UNIT);
    });
    this.aim(fighting ? this.shot(t, spotlight) : null, fighting ? this.shake(t) : 0, seconds);

    for (const n of this.numbers) {
      const age = since(n.at) / 0.55;
      n.text.visible = moment.phase !== "entrance" && t >= n.at && age >= 0 && age < 1;
      if (!n.text.visible) continue;
      const at = posts(n.target);
      const target = this.views.find((v) => v.unit.uid === n.target)!;
      n.text.position.set(at.x + n.drift, at.y - (target.monster ? target.monster.bar + 28 : 196) - (n.drift === 0 ? 24 : 0) - (1 - (1 - age) ** 3) * 46);
      n.text.alpha = Math.min(1, (1 - age) * 2.5);
      n.text.scale.set(age < 0.12 ? 0.6 + (age / 0.12) * 0.55 : 1.15 - Math.min(0.15, age - 0.12));
    }
  }

  private place(view: UnitView, pose: Pose, t: number, seconds: number, spotlight: Spotlight | null): void {
    const { root, body, shadow, unit } = view;
    root.position.set(pose.x, pose.y);
    // The hero on stage is seen whole, even behind a shield.
    root.zIndex = spotlight?.cue.unit === unit.uid ? ARENA_SIZE.height : pose.y;
    root.alpha = pose.alpha;
    shadow.scale.set(Math.max(0.55, 1 - pose.lift / 260));
    const scale = view.hero ? this.dressHero(view, view.hero, pose, t, spotlight) : this.dressMonster(body, unit.look.type === "monster" ? unit.look.monster : "slime", pose);
    body.scale.set(scale * pose.stretchX, scale * pose.stretchY);
    body.position.set(0, -pose.lift);
    body.rotation = pose.tilt;
    body.tint = this.timeline.sinceHurt(unit.uid, t) < 0.09 ? (view.hero ? 0xff9d8f : 0xffe2dc) : 0xffffff;
    if (spotlight && spotlight.cue.unit !== unit.uid) {
      const light = shade(1 - DIM * 0.75 * this.dimmed(spotlight) * (spotlight.cue.targets.includes(unit.uid) ? 1 - this.turned(spotlight) : 1));
      body.tint = light;
    }

    const hp = this.timeline.hpAt(unit.uid, t);
    view.shownHp = Math.max(hp, view.shownHp - unit.maxHp * seconds * 0.6);
    const width = view.hero ? 84 : 76;
    const y = view.monster ? -view.monster.bar : -BATTLE_HERO_HEIGHT - 26;
    view.bar.clear();
    if (hp <= 0 && view.shownHp <= hp) return;
    view.bar
      .roundRect(-width / 2 - 2, y - 2, width + 4, 13, 5)
      .fill(INK)
      .roundRect(-width / 2, y, (width * view.shownHp) / unit.maxHp, 9, 3)
      .fill(0xf6dc98);
    if (hp > 0) view.bar.roundRect(-width / 2, y, (width * hp) / unit.maxHp, 9, 3).fill(unit.side === "ally" ? 0x63c25a : 0xe2604a);
    const shield = this.timeline.shieldAt(unit.uid, t);
    if (shield) view.bar.roundRect(-width / 2, y - 7, width * Math.min(1, shield.value / unit.maxHp), 5, 2).fill(0x9ad8ff);
  }

  /** Picks the frame for a hero and returns its scale. */
  private dressHero({ unit, body }: UnitView, { id, stature = 1 }: HeroArt, pose: Pose, t: number, spotlight: Spotlight | null): number {
    const action = pose.clip === "stand" || pose.clip === "act" ? this.action(unit.uid, t, spotlight) : null;
    const index =
      pose.clip === "fall" ? fallFrame(id, pose.progress)
      : pose.clip === "cheer" ? loopFrame(id, "cheer", pose.progress + unit.slot * 0.2)
      : pose.clip === "walk" ? loopFrame(id, "run", pose.progress)
      : action ? actionFrame(id, action)
      : loopFrame(id, "idle", this.clock + unit.slot * 0.4);
    const [, , width, height, footX, footY] = framesOf(id)[index]!;
    body.anchor.set(footX / width, footY / height);
    body.texture = this.art.battle.acts[id][index]!;
    return (BATTLE_HERO_HEIGHT / CLIP_HERO_HEIGHT) * stature;
  }

  private dressMonster(body: Sprite, id: MonsterId, pose: Pose): number {
    const name = pose.clip === "crouch" || pose.clip === "leap" ? pose.clip : "stand";
    const { frames, scale } = MONSTERS[id];
    const frame = frames[name];
    body.texture = this.art.battle.monsters[id][name];
    body.anchor.set((frame.pivot.x - frame.x) / frame.width, (frame.pivot.y - frame.y) / frame.height);
    return scale;
  }

  private action(uid: string, t: number, spotlight: Spotlight | null): HeroAction | null {
    if (spotlight?.cue.unit === uid) {
      const { cue, at } = spotlight;
      return { move: "ultimate", age: Math.max(0, at - cue.start), cue: cue.release - cue.start, length: cue.end - cue.start };
    }
    const cue = this.timeline.cueAt(uid, t);
    if (!cue || cue.move === "strike") return this.reaction(uid, t);
    return { move: cue.move, age: t - cue.start, cue: cue.release - cue.start, length: cue.end - cue.start };
  }

  /** What a hero with no action of its own shows: a blow struck back or a flinch. */
  private reaction(uid: string, t: number): HeroAction | null {
    if (!this.isUp(uid, t)) return null;
    const counter = this.timeline.counters.find((c) => c.from === uid && t >= c.at && t < c.at + 0.34);
    if (counter) return { move: "counter", age: t - counter.at, cue: 0, length: 0.34 };
    const hurt = this.timeline.sinceHurt(uid, t);
    return hurt < FLINCH ? { move: "hurt", age: hurt, cue: 1, length: FLINCH } : null;
  }

  /** Clears a layer and sets it up in the effects' own units. */
  private open(layer: Layer): Brush {
    const { g } = layer.brush;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    const scale = layer.density * EFFECT_UNIT;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    return layer.brush;
  }

  /** Where the party is in its walk. On a floor with a rift the shadow comes first, and they walk in at the end. */
  private walkIn(k: number): number {
    if (!this.rift) return k;
    return Math.min(1, Math.max(0, (k * this.rift.intro - (this.rift.intro - ENTRANCE_SECONDS)) / ENTRANCE_SECONDS));
  }

  private drawEffects(t: number, fighting: boolean, spotlight: Spotlight | null, since: (moment: number) => number, extra: (under: Brush, over: Brush) => void): void {
    // An ultimate's effects run on its hero's time while it has the stage, and on the battle clock from the blow on.
    // Brief ones play out while the clock stands still; those that show how long something lasts stay with the clock.
    const clockOf = ({ act, from, length }: Effect): number => {
      if (!this.timeline.spotlit) return t;
      if (act && spotlight?.cue === act) return spotlight.at;
      if (act && t < act.impact) return -Infinity;
      if (length > LASTING) return t;
      const start = act ? act.impact : from;
      return start + since(start);
    };
    const live = this.effects.map((e) => ({ e, k: (clockOf(e) - e.from) / e.length })).filter(({ k }) => k >= 0 && k < 1);
    const under = this.open(this.under);
    const over = this.open(this.over);
    if (fighting && !this.timeline.spotlit) {
      const banner = bannerAt(this.timeline, t);
      if (banner) {
        // The field dims a little, so the hero who acts stands out.
        under.g.fillStyle = `rgba(14,20,40,${0.4 * Math.sin(Math.min(1, banner.k * 1.02) * Math.PI)})`;
        under.g.fillRect(0, 0, ARENA_SIZE.width, ARENA_SIZE.height);
      }
    }
    if (fighting) {
      for (const { unit } of this.views) if (this.isUp(unit.uid, t)) drawGroundMarks(under, this.timeline, this.places, unit, t, this.clock);
    }
    for (const { e, k } of live) if (e.layer === "under") e.draw(under, k);
    if (fighting) {
      for (const { unit, monster } of this.views) {
        if (this.isUp(unit.uid, t)) drawStatuses(over, this.timeline, this.places, unit, (monster?.bar ?? BATTLE_HERO_HEIGHT + 26) / EFFECT_UNIT, t, this.clock);
      }
    }
    for (const { e, k } of live) if (e.layer === "over") e.draw(over, k);
    this.drawShine(live.filter(({ e }) => e.layer === "shine"));
    extra(under, over);
    this.under.texture.source.update();
    this.over.texture.source.update();
  }

  private shining = true;

  /** Most moments have no light in them, so the layer is only touched when it changes. */
  private drawShine(live: ReadonlyArray<{ e: Effect; k: number }>): void {
    if (live.length === 0 && !this.shining) return;
    const brush = this.open(this.shine);
    for (const { e, k } of live) e.draw(brush, k);
    this.shining = live.length > 0;
    this.shine.texture.source.update();
  }

  /** 0..1: how far the lights are down for the hero on stage. They come back with the blow. */
  private dimmed(spotlight: Spotlight | null): number {
    if (!spotlight) return 0;
    const { cue, at } = spotlight;
    return ease((at - cue.start + LEAD) / 0.25) * (1 - 0.45 * ease((at - cue.release + 0.1) / 0.2));
  }

  /** 0..1: how far the camera has turned from the hero to those the blow is for. */
  private turned({ cue, at }: { cue: Cue; at: number }): number {
    return ease((at - cue.release + 0.12) / 0.3);
  }

  /** What the camera looks at, or null for the whole field. It stays on an ultimate a moment after the blow. */
  private shot(t: number, spotlight: Spotlight | null): { at: Point; zoom: number } | null {
    if (this.calm || !this.timeline.spotlit) return null;
    const cue = spotlight?.cue ?? this.timeline.cues.filter((c) => c.move === "ultimate" && c.impact <= t && t < c.impact + 0.9).at(-1);
    if (!cue) return null;
    const at = spotlight?.at ?? t;
    const near = ease((at - cue.start + LEAD) / 0.34) * (1 - ease((at - cue.impact - 0.3) / 0.55));
    if (near <= 0) return null;
    const home = (uid: string): Point => postOf(this.views.find((v) => v.unit.uid === uid)!.unit);
    const self = home(cue.unit);
    const others = cue.targets.filter((uid) => uid !== cue.unit).map(home);
    const all = others.length === 1 ? others : [self, ...others];
    const mean = { x: all.reduce((s, p) => s + p.x, 0) / all.length, y: all.reduce((s, p) => s + p.y, 0) / all.length };
    const turned = others.length === 0 ? 0 : this.turned({ cue, at });
    const mix = (a: number, b: number) => a + (b - a) * turned;
    return { at: { x: mix(self.x + 20, mean.x), y: mix(self.y - 92, mean.y - 80) }, zoom: 1 + near * (mix(1.75, others.length === 1 ? 1.5 : 1.2) - 1) };
  }

  private camera = { at: { x: ARENA_SIZE.width / 2, y: ARENA_SIZE.height / 2 }, zoom: 1 };

  /** Points the camera, never past the edge of the field. It eases after its mark, so one ultimate can follow another without a cut. */
  private aim(shot: { at: Point; zoom: number } | null, shake: number, seconds: number): void {
    const { at, zoom: last } = this.camera;
    const follow = 1 - Math.exp(-seconds * 16);
    const zoom = last + ((shot?.zoom ?? 1) - last) * follow;
    const mark = shot?.at ?? at;
    this.camera = { at: last < 1.02 ? mark : { x: at.x + (mark.x - at.x) * follow, y: at.y + (mark.y - at.y) * follow }, zoom };
    const scale = this.fit * zoom;
    const place = (from: number, size: number, focus: number) => {
      const middle = from + (size * this.fit) / 2 - focus * scale;
      return Math.min(from, Math.max(from + size * (this.fit - scale), middle));
    };
    this.stage.scale.set(scale);
    const x = place(this.origin.x, ARENA_SIZE.width, this.camera.at.x);
    const y = place(this.origin.y, ARENA_SIZE.height, this.camera.at.y);
    this.stage.position.set(x + Math.sin(this.clock * 71) * shake * scale, y + Math.sin(this.clock * 93) * shake * 0.7 * scale);
  }

  private isUp(uid: string, t: number): boolean {
    return t < (this.timeline.deaths.get(uid) ?? Infinity);
  }

  private shake(t: number): number {
    if (this.calm) return 0;
    return Math.max(0, ...this.shakes.map((s) => (t >= s.at && t < s.at + 0.3 ? s.power * (1 - (t - s.at) / 0.3) : 0)));
  }

  destroy(): void {
    this.arena.destroy();
    this.stage.destroy({ children: true });
    for (const layer of [this.under, this.over, this.shine]) layer.texture.destroy(true);
  }
}
