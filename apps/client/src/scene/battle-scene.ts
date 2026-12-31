import { CanvasSource, Container, Graphics, Sprite, Text, Texture, type Application } from "pixi.js";
import { PLAYABLE_FLOORS, arenaFile, type UnitInfo } from "../battle/setup.ts";
import { ARENA_SIZE, cheerPose, entrancePose, fightPose, fitArena, postOf, type Pose } from "../battle/stage.ts";
import { MONSTERS, type MonsterArt, type MonsterId } from "../battle/monsters.ts";
import { BATTLE_HERO_HEIGHT } from "../battle/sizes.ts";
import { bannerAt, type Hit, type Timeline } from "../battle/timeline.ts";
import { ENTRANCE_SECONDS } from "../battle/stage.ts";
import { riftOf, type Rift } from "../battle/rift.ts";
import { drawLevelUp } from "./level-up-show.ts";
import { drawRift } from "./rift-show.ts";
import { STRINGS } from "../ui/strings.ts";
import type { Point } from "../world/geometry.ts";
import { FACINGS } from "../world/facing.ts";
import { CELL, HERO_HEIGHT, HEROES, MODEL_HEROES, WALK_CELL, isModelHero, walkFrame, type HeroArt, type HeroId, type ModelHero, type PaintedHero } from "../world/heroes.ts";
import type { BaseArt } from "./base-scene.ts";
import { Brush } from "./brush.ts";
import { CLIP_HERO_HEIGHT, actionFrame, fallFrame, framesOf, loopFrame } from "./hero-clips.ts";
import { RIG, RIG_DENSITY, RIG_FEET, drawRig, type RigAction } from "./hero-rig.ts";
import { buildEffects, drawGroundMarks, drawStatuses, type Effect, type Places, type Shake } from "./skill-effects.ts";
import { cutFrame, loadImage, loadTexture } from "./textures.ts";

const GROW = BATTLE_HERO_HEIGHT / HERO_HEIGHT;
const INK = 0x14203a;
/** Skill effects are drawn in the sample's units, where a hero is 138 tall. */
const EFFECT_UNIT = BATTLE_HERO_HEIGHT / 138;

/** Elyra's sheet is built from separate parts: 320 px cells, 8 per row. Only its walk is used; hero-rig.ts moves her in a fight. */
const PARTS_CELL = 320;
const PARTS_PIVOT = { x: 263 / 512, y: 457 / 512 } as const;
const PARTS_WALK = { from: 32, frames: 16 } as const;

const HIT_STYLE: Record<Hit["kind"], { colour: number; size: number; sign: string }> = {
  damage: { colour: 0xffffff, size: 36, sign: "" },
  heal: { colour: 0xa8f0a0, size: 36, sign: "+" },
  shield: { colour: 0x9ad8ff, size: 32, sign: "+" },
  block: { colour: 0x9ad8ff, size: 28, sign: "" },
  guard: { colour: 0xffc27a, size: 28, sign: "" },
};

/** A canvas that is redrawn and shown as a texture. */
interface Layer {
  canvas: HTMLCanvasElement;
  brush: Brush;
  texture: Texture;
}

function makeLayer(width: number, height: number): Layer {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return { canvas, brush: new Brush(canvas.getContext("2d")!), texture: new Texture({ source: new CanvasSource({ resource: canvas }) }) };
}

export interface BattleArt {
  /** By floor number. */
  arenas: Record<number, Texture>;
  elyraWalk: Texture[];
  /** What hero-rig.ts moves for the painted heroes. */
  rigs: Record<PaintedHero, CanvasImageSource>;
  /** Frames of the heroes made from 3D models, in the order of hero-clips.json. */
  acts: Record<ModelHero, Texture[]>;
  monsters: Record<MonsterId, Record<keyof MonsterArt["frames"], Texture>>;
}

export async function loadBattleArt(artUrl: (file: string) => string): Promise<BattleArt> {
  const loadMonster = async (art: MonsterArt) => {
    const sheet = await loadTexture(artUrl(art.file));
    const pose = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => cutFrame(sheet, x, y, width, height);
    return { stand: pose(art.frames.stand), crouch: pose(art.frames.crouch), leap: pose(art.frames.leap) };
  };
  const [elyra, elyraStand, miraStand, corinStand, garrickPoses, seraphinePoses, acts, monsters, ...arenas] = await Promise.all([
    loadTexture(artUrl("elyra-battle.webp")),
    loadStanding(artUrl, "elyra"),
    loadStanding(artUrl, "mira"),
    loadStanding(artUrl, "corin"),
    loadImage(artUrl("garrick-poses.webp")),
    loadImage(artUrl("seraphine-poses.webp")),
    Promise.all(MODEL_HEROES.map(async (id) => [id, await loadActs(artUrl, id)] as const)),
    Promise.all(Object.entries(MONSTERS).map(async ([id, art]) => [id, await loadMonster(art)] as const)),
    ...PLAYABLE_FLOORS.map((floor) => loadTexture(artUrl(arenaFile(floor)))),
  ]);
  const { from, frames } = PARTS_WALK;
  return {
    arenas: Object.fromEntries(PLAYABLE_FLOORS.map((floor, i) => [floor, arenas[i]!])),
    elyraWalk: Array.from({ length: frames }, (_, i) => cutFrame(elyra, ((from + i) % 8) * PARTS_CELL, Math.floor((from + i) / 8) * PARTS_CELL, PARTS_CELL, PARTS_CELL)),
    rigs: { elyra: elyraStand, mira: miraStand, corin: corinStand, garrick: garrickPoses, seraphine: seraphinePoses },
    acts: Object.fromEntries(acts) as BattleArt["acts"],
    monsters: Object.fromEntries(monsters) as BattleArt["monsters"],
  };
}

async function loadActs(artUrl: (file: string) => string, id: ModelHero): Promise<Texture[]> {
  const sheet = await loadTexture(artUrl(`${id}-acts.webp`));
  return framesOf(id).map(([x, y, width, height]) => cutFrame(sheet, x, y, width, height));
}

/** The south-east cell of a hero's standing sheet, on its own canvas. */
async function loadStanding(artUrl: (file: string) => string, id: HeroId): Promise<HTMLCanvasElement> {
  const sheet = await loadImage(artUrl(HEROES.find((h) => h.id === id)!.sheet));
  const cell = document.createElement("canvas");
  cell.width = cell.height = CELL;
  const i = FACINGS.indexOf("SE");
  cell.getContext("2d")!.drawImage(sheet, (i % 4) * CELL, Math.floor(i / 4) * CELL, CELL, CELL, 0, 0, CELL, CELL);
  return cell;
}

interface UnitView {
  unit: UnitInfo;
  hero: HeroArt | null;
  monster: MonsterArt | null;
  root: Container;
  shadow: Graphics;
  body: Sprite;
  bar: Graphics;
  /** Painted heroes only: their moving picture. */
  rig: Layer | null;
  /** Trails behind the real value, so the player sees how much a blow took. */
  shownHp: number;
}

/** Where the fight is: walking in, fighting at battle time `t`, or over for `since` seconds. */
export type Moment = { phase: "entrance"; k: number } | { phase: "fight"; t: number } | { phase: "over"; since: number; won: boolean };

/** Draws one battle from its timeline. It can be asked for any moment, so pausing and skipping need no special care. */
export class BattleScene {
  private readonly stage = new Container();
  private readonly unitLayer = new Container({ sortableChildren: true });
  private readonly under: Layer;
  private readonly over: Layer;
  /** Canvas pixels per arena pixel. */
  private readonly density: number;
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
    this.density = Math.min(1, Math.max(0.5, fitArena({ width: app.screen.width, height: app.screen.height }).scale * app.renderer.resolution));
    const layer = () => makeLayer(ARENA_SIZE.width * this.density, ARENA_SIZE.height * this.density);
    this.under = layer();
    this.over = layer();
    const show = ({ texture }: Layer) => {
      const sprite = new Sprite(texture);
      sprite.scale.set(1 / this.density);
      return sprite;
    };
    // A little larger than the field, so a shake never shows its edge.
    const ground = new Sprite(art.battle.arenas[floor]!);
    ground.anchor.set(0.5);
    ground.position.set(ARENA_SIZE.width / 2, ARENA_SIZE.height / 2);
    ground.scale.set(1.02);
    this.stage.addChild(ground, show(this.under), this.unitLayer, show(this.over));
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
    const rig = hero && !isModelHero(hero.id) ? makeLayer(RIG.width * RIG_DENSITY, RIG.height * RIG_DENSITY) : null;
    return { unit, hero, monster, root, shadow, body, bar, rig, shownHp: unit.maxHp };
  }

  private origin: Point = { x: 0, y: 0 };

  resize(width: number, height: number): void {
    const { scale, x, y } = fitArena({ width, height });
    this.origin = { x, y };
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
    const posts = (uid: string): Point => postOf(this.views.find((v) => v.unit.uid === uid)!.unit);

    for (const view of this.views) {
      // Later waves, the guest and anything a rift lets out are not there while the party walks in.
      const waiting = moment.phase === "entrance" && (this.timeline.arrivalOf(view.unit.uid) > 0 || view.unit.from !== undefined);
      let pose = waiting ? null : moment.phase === "entrance" ? entrancePose(view.unit, this.walkIn(moment.k), this.clock) : fightPose(view.unit, this.timeline, posts, t, this.clock);
      if (pose && moment.phase === "over" && moment.won && !this.calm) pose = cheerPose(view.unit, pose, moment.since);
      view.root.visible = pose !== null;
      if (pose) this.place(view, pose, t, seconds);
    }
    const fighting = moment.phase === "fight";
    this.drawEffects(moment.phase === "entrance" ? -1 : t, fighting, (under, over) => {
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
    const shake = fighting ? this.shake(t) * this.stage.scale.x : 0;
    this.stage.position.set(this.origin.x + Math.sin(this.clock * 71) * shake, this.origin.y + Math.sin(this.clock * 93) * shake * 0.7);

    for (const n of this.numbers) {
      const age = (t - n.at) / 0.55;
      n.text.visible = moment.phase !== "entrance" && age >= 0 && age < 1;
      if (!n.text.visible) continue;
      const at = posts(n.target);
      const target = this.views.find((v) => v.unit.uid === n.target)!;
      n.text.position.set(at.x + n.drift, at.y - (target.monster ? target.monster.bar + 28 : 196) - (n.drift === 0 ? 24 : 0) - (1 - (1 - age) ** 3) * 46);
      n.text.alpha = Math.min(1, (1 - age) * 2.5);
      n.text.scale.set(age < 0.12 ? 0.6 + (age / 0.12) * 0.55 : 1.15 - Math.min(0.15, age - 0.12));
    }
  }

  private place(view: UnitView, pose: Pose, t: number, seconds: number): void {
    const { root, body, shadow, unit } = view;
    root.position.set(pose.x, pose.y);
    root.zIndex = pose.y;
    root.alpha = pose.alpha;
    shadow.scale.set(Math.max(0.55, 1 - pose.lift / 260));
    const scale = view.hero ? this.dressHero(view, view.hero, pose, t) : this.dressMonster(body, unit.look.type === "monster" ? unit.look.monster : "slime", pose);
    body.scale.set(scale * pose.stretchX, scale * pose.stretchY);
    body.position.set(0, -pose.lift);
    body.rotation = pose.tilt;
    body.tint = this.timeline.sinceHurt(unit.uid, t) < 0.09 ? (view.hero ? 0xff9d8f : 0xffe2dc) : (view.monster?.tint ?? 0xffffff);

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

  /** Picks the picture for a hero and returns its scale. */
  private dressHero(view: UnitView, hero: HeroArt, pose: Pose, t: number): number {
    const { body } = view;
    const { id } = hero;
    if (isModelHero(id)) return this.dressModel(view, id, pose, t);
    const scale = hero.scale * GROW;
    if (pose.clip === "walk") {
      const steps = walkFrame(pose.progress / GROW);
      if (hero.id === "elyra") {
        const walk = this.art.battle.elyraWalk;
        body.anchor.set(PARTS_PIVOT.x, PARTS_PIVOT.y);
        body.texture = walk[steps % walk.length]!;
        return (scale * CELL) / PARTS_CELL;
      }
      body.anchor.set(hero.pivots.E.x / CELL, hero.pivots.E.y / CELL);
      body.texture = this.art.base.walks[hero.id].E[steps]!;
      return (scale * CELL) / WALK_CELL;
    }
    const { canvas, brush, texture } = view.rig!;
    brush.g.setTransform(1, 0, 0, 1, 0, 0);
    brush.g.clearRect(0, 0, canvas.width, canvas.height);
    brush.g.setTransform(RIG_DENSITY, 0, 0, RIG_DENSITY, 0, 0);
    drawRig(brush, id, this.art.battle.rigs[id], this.action(view.unit.uid, t), this.clock, view.unit.slot);
    texture.source.update();
    const feet = RIG_FEET[id];
    body.anchor.set((RIG.left + feet.x) / RIG.width, (RIG.top + feet.y) / RIG.height);
    body.texture = texture;
    return scale / RIG_DENSITY;
  }

  /** Picks the frame of a hero made from a 3D model. */
  private dressModel({ unit, body }: UnitView, id: ModelHero, pose: Pose, t: number): number {
    const action = pose.clip === "stand" || pose.clip === "act" ? this.action(unit.uid, t) : null;
    const index =
      pose.clip === "fall" ? fallFrame(id, pose.progress)
      : pose.clip === "cheer" ? loopFrame(id, "cheer", pose.progress + unit.slot * 0.2)
      : pose.clip === "walk" ? loopFrame(id, "run", pose.progress)
      : action ? actionFrame(id, action)
      : loopFrame(id, "idle", this.clock + unit.slot * 0.4);
    const [, , width, height, footX, footY] = framesOf(id)[index]!;
    body.anchor.set(footX / width, footY / height);
    body.texture = this.art.battle.acts[id][index]!;
    return BATTLE_HERO_HEIGHT / CLIP_HERO_HEIGHT;
  }

  private dressMonster(body: Sprite, id: MonsterId, pose: Pose): number {
    const name = pose.clip === "crouch" || pose.clip === "leap" ? pose.clip : "stand";
    const { frames, scale } = MONSTERS[id];
    const frame = frames[name];
    body.texture = this.art.battle.monsters[id][name];
    body.anchor.set((frame.pivot.x - frame.x) / frame.width, (frame.pivot.y - frame.y) / frame.height);
    return scale;
  }

  private action(uid: string, t: number): RigAction | null {
    const cue = this.timeline.cueAt(uid, t);
    if (!cue || cue.move === "strike") return this.reaction(uid, t);
    return { move: cue.move, age: t - cue.start, cue: cue.release - cue.start, length: cue.end - cue.start };
  }

  /** What a hero with no action of its own shows: a blow struck back, a flinch, or a raised shield. */
  private reaction(uid: string, t: number): RigAction | null {
    if (!this.isUp(uid, t)) return null;
    const counter = this.timeline.counters.find((c) => c.from === uid && t >= c.at && t < c.at + 0.34);
    if (counter) return { move: "counter", age: t - counter.at, cue: 0, length: 0.34 };
    if (this.timeline.shieldAt(uid, t)?.skill === "H08-A") return { move: "guard", age: 1, cue: 1, length: 2 };
    const hurt = this.timeline.sinceHurt(uid, t);
    // A model has a drawn-out flinch; a painted picture only tips back.
    const look = this.views.find((v) => v.unit.uid === uid)?.hero?.id;
    const length = look && isModelHero(look) ? 0.32 : 0.18;
    return hurt < length ? { move: "hurt", age: hurt, cue: 1, length } : null;
  }

  /** Clears a layer and sets it up in the effects' own units. */
  private open(layer: Layer): Brush {
    const { g } = layer.brush;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
    const scale = this.density * EFFECT_UNIT;
    g.setTransform(scale, 0, 0, scale, 0, 0);
    return layer.brush;
  }

  /** Where the party is in its walk. On a floor with a rift the shadow comes first, and they walk in at the end. */
  private walkIn(k: number): number {
    if (!this.rift) return k;
    return Math.min(1, Math.max(0, (k * this.rift.intro - (this.rift.intro - ENTRANCE_SECONDS)) / ENTRANCE_SECONDS));
  }

  private drawEffects(t: number, fighting: boolean, extra: (under: Brush, over: Brush) => void): void {
    const live = this.effects.filter((e) => t >= e.from && t < e.from + e.length);
    const under = this.open(this.under);
    const over = this.open(this.over);
    if (fighting) {
      const banner = bannerAt(this.timeline, t);
      if (banner) {
        // The field dims a little, so the hero who acts stands out.
        under.g.fillStyle = `rgba(14,20,40,${0.4 * Math.sin(Math.min(1, banner.k * 1.02) * Math.PI)})`;
        under.g.fillRect(0, 0, ARENA_SIZE.width, ARENA_SIZE.height);
      }
      for (const { unit } of this.views) if (this.isUp(unit.uid, t)) drawGroundMarks(under, this.timeline, this.places, unit, t, this.clock);
    }
    for (const e of live) if (e.under) e.draw(under, (t - e.from) / e.length);
    if (fighting) {
      for (const { unit, monster } of this.views) {
        if (this.isUp(unit.uid, t)) drawStatuses(over, this.timeline, this.places, unit, (monster?.bar ?? BATTLE_HERO_HEIGHT + 26) / EFFECT_UNIT, t, this.clock);
      }
    }
    for (const e of live) if (!e.under) e.draw(over, (t - e.from) / e.length);
    extra(under, over);
    this.under.texture.source.update();
    this.over.texture.source.update();
  }

  private isUp(uid: string, t: number): boolean {
    return t < (this.timeline.deaths.get(uid) ?? Infinity);
  }

  private shake(t: number): number {
    if (this.calm) return 0;
    return Math.max(0, ...this.shakes.map((s) => (t >= s.at && t < s.at + 0.3 ? s.power * (1 - (t - s.at) / 0.3) : 0)));
  }

  destroy(): void {
    this.stage.destroy({ children: true });
    for (const layer of [this.under, this.over, ...this.views.flatMap((v) => (v.rig ? [v.rig] : []))]) layer.texture.destroy(true);
  }
}
