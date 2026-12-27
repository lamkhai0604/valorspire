import { Container, Graphics, Sprite, Text, type Application, type Texture } from "pixi.js";
import { PLAYABLE_FLOORS, arenaFile, type UnitInfo } from "../battle/setup.ts";
import { cheerPose, entrancePose, fightPose, fitArena, postOf, type Pose } from "../battle/stage.ts";
import { MONSTERS, type MonsterArt, type MonsterId } from "../battle/monsters.ts";
import { BATTLE_HERO_HEIGHT } from "../battle/sizes.ts";
import type { Cue, Timeline } from "../battle/timeline.ts";
import type { Point } from "../world/geometry.ts";
import { CELL, HERO_HEIGHT, HEROES, WALK_CELL, walkFrame, type HeroArt } from "../world/heroes.ts";
import type { BaseArt } from "./base-scene.ts";
import { cutFrame, loadTexture } from "./textures.ts";

const GROW = BATTLE_HERO_HEIGHT / HERO_HEIGHT;
const GOLD = 0xffd982;
const INK = 0x14203a;
const VIOLET = 0x8f5cf0;
const CLAW = 0x7ff0e4;
/** Corin writes his spells in violet ink; everyone else casts in warm light. */
const spellColour = (view: UnitView) => (view.hero?.id === "corin" ? VIOLET : GOLD);

/** Elyra's sheet is built from separate parts: 320 px cells, 8 per row. */
const PARTS_CELL = 320;
const PARTS_PIVOT = { x: 263 / 512, y: 457 / 512 } as const;
const PARTS_ROWS = { stand: { from: 0, frames: 12 }, shoot: { from: 16, frames: 16 }, walk: { from: 32, frames: 16 } } as const;

export interface BattleArt {
  /** By floor number. */
  arenas: Record<number, Texture>;
  elyra: Record<keyof typeof PARTS_ROWS, Texture[]>;
  monsters: Record<MonsterId, Record<keyof MonsterArt["frames"], Texture>>;
}

export async function loadBattleArt(artUrl: (file: string) => string): Promise<BattleArt> {
  const loadMonster = async (art: MonsterArt) => {
    const sheet = await loadTexture(artUrl(art.file));
    const pose = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => cutFrame(sheet, x, y, width, height);
    return { stand: pose(art.frames.stand), crouch: pose(art.frames.crouch), leap: pose(art.frames.leap) };
  };
  const [elyra, slime, wolf, ...arenas] = await Promise.all([
    loadTexture(artUrl("elyra-battle.webp")),
    loadMonster(MONSTERS.slime),
    loadMonster(MONSTERS.wolf),
    ...PLAYABLE_FLOORS.map((floor) => loadTexture(artUrl(arenaFile(floor)))),
  ]);
  const strip = ({ from, frames }: { from: number; frames: number }) =>
    Array.from({ length: frames }, (_, i) => cutFrame(elyra, ((from + i) % 8) * PARTS_CELL, Math.floor((from + i) / 8) * PARTS_CELL, PARTS_CELL, PARTS_CELL));
  return {
    arenas: Object.fromEntries(PLAYABLE_FLOORS.map((floor, i) => [floor, arenas[i]!])),
    elyra: { stand: strip(PARTS_ROWS.stand), shoot: strip(PARTS_ROWS.shoot), walk: strip(PARTS_ROWS.walk) },
    monsters: { slime, wolf },
  };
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
export type Moment = { phase: "entrance"; k: number } | { phase: "fight"; t: number } | { phase: "over"; since: number; won: boolean };

/** Draws one battle from its timeline. It can be asked for any moment, so pausing and skipping need no special care. */
export class BattleScene {
  private readonly stage = new Container();
  private readonly unitLayer = new Container({ sortableChildren: true });
  private readonly effects = new Graphics();
  private readonly views: UnitView[];
  private readonly numbers: Array<{ text: Text; at: number; target: string; drift: number }>;
  private readonly art: { base: BaseArt; battle: BattleArt };
  private readonly timeline: Timeline;
  private readonly calm: boolean;
  private clock = 0;

  constructor(app: Application, art: { base: BaseArt; battle: BattleArt }, floor: number, units: readonly UnitInfo[], timeline: Timeline, calm: boolean) {
    this.art = art;
    this.timeline = timeline;
    this.calm = calm;
    this.stage.addChild(new Sprite(art.battle.arenas[floor]!), this.unitLayer, this.effects);
    this.views = units.map((unit) => this.makeUnit(unit));
    const numberLayer = new Container();
    this.numbers = timeline.hits.map((hit, i) => {
      const text = new Text({
        text: hit.heal ? `+${hit.value}` : String(hit.value),
        style: {
          fontFamily: "Alegreya Sans, sans-serif",
          fontWeight: "700",
          fontSize: hit.crit ? 50 : 36,
          fill: hit.heal ? 0xa8f0a0 : hit.crit ? GOLD : 0xffffff,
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

  resize(width: number, height: number): void {
    const { scale, x, y } = fitArena({ width, height });
    this.stage.scale.set(scale);
    this.stage.position.set(x, y);
  }

  update(seconds: number, moment: Moment): void {
    this.clock += this.calm ? 0 : seconds;
    const t = moment.phase === "entrance" ? 0 : moment.phase === "fight" ? moment.t : this.timeline.duration + moment.since * 0.5;
    const posts = (uid: string): Point => postOf(this.views.find((v) => v.unit.uid === uid)!.unit);

    for (const view of this.views) {
      let pose = moment.phase === "entrance" ? entrancePose(view.unit, moment.k, this.clock) : fightPose(view.unit, this.timeline, posts, t, this.clock);
      if (pose && moment.phase === "over" && moment.won && !this.calm) pose = cheerPose(view.unit, pose, moment.since);
      view.root.visible = pose !== null;
      if (pose) this.place(view, pose, t, seconds);
    }
    this.drawEffects(t, moment.phase === "entrance");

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
    const scale = view.hero ? this.dressHero(body, view.hero, pose) : this.dressMonster(body, unit.look.type === "monster" ? unit.look.monster : "slime", pose);
    body.scale.set(scale * pose.stretchX, scale * pose.stretchY);
    body.position.set(0, -pose.lift);
    body.rotation = pose.tilt;
    body.tint = this.timeline.sinceHurt(unit.uid, t) < 0.09 ? (view.hero ? 0xff9d8f : 0xffe2dc) : 0xffffff;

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
  }

  /** Picks the picture for a hero and returns its scale. */
  private dressHero(body: Sprite, hero: HeroArt, pose: Pose): number {
    const scale = hero.scale * GROW;
    const steps = walkFrame(pose.progress / GROW);
    if (hero.id === "elyra") {
      const { stand, shoot, walk } = this.art.battle.elyra;
      body.anchor.set(PARTS_PIVOT.x, PARTS_PIVOT.y);
      if (pose.clip === "shoot") body.texture = shoot[Math.min(shoot.length - 1, Math.floor(pose.progress * shoot.length))]!;
      else if (pose.clip === "walk") body.texture = walk[steps % walk.length]!;
      else body.texture = stand[Math.floor(this.clock * 7) % stand.length]!;
      return (scale * CELL) / PARTS_CELL;
    }
    const facing = pose.clip === "walk" ? "E" : "SE";
    body.anchor.set(hero.pivots[facing].x / CELL, hero.pivots[facing].y / CELL);
    body.texture = pose.clip === "walk" ? this.art.base.walks[hero.id].E[steps]! : this.art.base.sheets[hero.id].SE;
    return pose.clip === "walk" ? (scale * CELL) / WALK_CELL : scale;
  }

  private dressMonster(body: Sprite, id: MonsterId, pose: Pose): number {
    const name = pose.clip === "crouch" || pose.clip === "leap" ? pose.clip : "stand";
    const { frames, scale } = MONSTERS[id];
    const frame = frames[name];
    body.texture = this.art.battle.monsters[id][name];
    body.anchor.set((frame.pivot.x - frame.x) / frame.width, (frame.pivot.y - frame.y) / frame.height);
    return scale;
  }

  private drawEffects(t: number, hidden: boolean): void {
    this.effects.clear();
    if (hidden) return;
    for (const cue of this.timeline.cues) {
      if (cue.style === "cast" && t >= cue.start && t < cue.release && t < (this.timeline.deaths.get(cue.unit) ?? Infinity)) {
        this.drawCharge(this.views.find((v) => v.unit.uid === cue.unit)!, (t - cue.start) / (cue.release - cue.start));
      }
      if (t < cue.release || t > cue.impact + 0.22) continue;
      if (t >= (this.timeline.deaths.get(cue.unit) ?? Infinity) && t < cue.impact) continue;
      const src = this.views.find((v) => v.unit.uid === cue.unit)!;
      const dst = this.views.find((v) => v.unit.uid === cue.target)!;
      const to = this.bodyCentre(dst);
      if (t < cue.impact) this.drawFlight(cue, src, to, (t - cue.release) / (cue.impact - cue.release));
      else this.drawImpact(cue, src, to, (t - cue.impact) / 0.22);
    }
  }

  private bodyCentre(view: UnitView): Point {
    const at = postOf(view.unit);
    return { x: at.x, y: at.y - (view.monster?.centre ?? 70) };
  }

  /** Where a caster's spell gathers: Corin's spellbook, or the ring of Mira's staff. */
  private castPoint(view: UnitView): Point {
    const at = postOf(view.unit);
    return view.hero?.id === "corin" ? { x: at.x + 38, y: at.y - 78 } : { x: at.x - 30, y: at.y - 150 };
  }

  private drawCharge(view: UnitView, k: number): void {
    const { x, y } = this.castPoint(view);
    const colour = spellColour(view);
    const g = this.effects;
    g.circle(x, y, 8 + 22 * k).fill({ color: colour, alpha: 0.28 * k }).circle(x, y, 3 + 8 * k).fill({ color: 0xffffff, alpha: 0.9 * k });
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2 + k * 3;
      const r = 46 * (1 - k) + 12;
      g.circle(x + Math.cos(angle) * r, y + Math.sin(angle) * r, 4).fill({ color: colour, alpha: k });
    }
  }

  private drawFlight(cue: Cue, src: UnitView, to: Point, k: number): void {
    const at = postOf(src.unit);
    const from = cue.style === "shot" ? { x: at.x + 92, y: at.y - 72 } : this.castPoint(src);
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k - Math.sin(k * Math.PI) * (cue.style === "shot" ? 14 : 34);
    const g = this.effects;
    if (cue.style === "shot") {
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      g.moveTo(x - dx * 95, y - dy * 95).lineTo(x - dx * 40, y - dy * 40).stroke({ width: 5, color: 0xffffff, alpha: 0.35, cap: "round" });
      g.moveTo(x - dx * 46, y - dy * 46).lineTo(x, y).stroke({ width: 6, color: 0x4a3426, cap: "round" });
      g.moveTo(x - dx * 44, y - dy * 44).lineTo(x - dx * 8, y - dy * 8).stroke({ width: 3, color: 0xc8a078 });
      g.poly([x + dx * 12, y + dy * 12, x - dx * 6 - dy * 7, y - dy * 6 + dx * 7, x - dx * 6 + dy * 7, y - dy * 6 - dx * 7]).fill(0x4a4d5a);
    } else {
      const colour = spellColour(src);
      for (let i = 4; i > 0; i--) {
        const back = Math.max(0, k - i * 0.06);
        const bx = from.x + (to.x - from.x) * back;
        const by = from.y + (to.y - from.y) * back - Math.sin(back * Math.PI) * 34;
        g.circle(bx, by, 14 - i * 2.4).fill({ color: colour, alpha: 0.5 - i * 0.09 });
      }
      g.circle(x, y, 24).fill({ color: colour, alpha: 0.3 }).circle(x, y, 15).fill({ color: colour, alpha: 0.85 }).circle(x, y, 7).fill(0xffffff);
    }
  }

  private drawImpact(cue: Cue, src: UnitView, at: Point, k: number): void {
    const g = this.effects;
    const fade = 1 - k;
    if (cue.style === "strike" && src.hero) {
      // A crescent that sweeps down through the target.
      const r = 62;
      const sweep = -1.9 + Math.min(1, k * 2.4) * 2.7;
      g.moveTo(at.x + Math.cos(-1.9) * r, at.y + Math.sin(-1.9) * r).arc(at.x, at.y, r, -1.9, sweep).stroke({ width: 15 * fade, color: 0xffffff, alpha: 0.9 * fade, cap: "round" });
    }
    if (src.monster?.claws) {
      // Three marks from the wolf's glowing claws.
      for (let i = -1; i <= 1; i++) {
        const drop = 44 * Math.min(1, k * 2.4);
        const x = at.x + i * 20;
        g.moveTo(x + 16, at.y - 34).lineTo(x + 16 - drop * 0.7, at.y - 34 + drop * 1.6).stroke({ width: 9 * fade, color: CLAW, alpha: 0.95 * fade, cap: "round" });
      }
    }
    if (cue.style === "cast") g.circle(at.x, at.y, 20 + 48 * k).stroke({ width: 9 * fade, color: spellColour(src), alpha: 0.9 * fade });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + cue.impact * 7;
      const inner = 14 + 34 * k;
      const outer = inner + 20 * fade;
      g.moveTo(at.x + Math.cos(angle) * inner, at.y + Math.sin(angle) * inner)
        .lineTo(at.x + Math.cos(angle) * outer, at.y + Math.sin(angle) * outer)
        .stroke({ width: 5, color: cue.style === "cast" ? spellColour(src) : 0xffffff, alpha: fade, cap: "round" });
    }
  }

  destroy(): void {
    this.stage.destroy({ children: true });
  }
}

