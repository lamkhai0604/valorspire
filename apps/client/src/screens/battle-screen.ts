import { TICKS_PER_SECOND } from "@valorspire/sim";
import type { FirstClear, HeroGain, Save } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE, fightFloor, levelledUnits, type Battle } from "../battle/setup.ts";
import { entranceSeconds, riftOf } from "../battle/rift.ts";
import { Playback, type Shown } from "../battle/spotlight.ts";
import { Timeline } from "../battle/timeline.ts";
import { BattleScene, type BattleArt, type Moment } from "../scene/battle-scene.ts";
import { BattleHud, type Speed } from "../ui/battle-hud.ts";
import { STRINGS, lossMessage } from "../ui/strings.ts";
import { resultPanel, type Result, type ResultActions } from "../ui/result-panel.ts";
import type { Screen, Stage } from "./screen.ts";

/** Battle seconds shown per real second at 1x, a little slower than the true pace so every skill can be read. */
const PACE = 0.75;
/** Real seconds of cheering before the result appears. */
export const OUTRO_SECONDS = 1.4;
/** Real seconds before the result when someone levelled up, so the burst over them can be seen. */
const LEVEL_UP_OUTRO = 2.8;

/** A fight on a floor that is not cleared yet: the party walks in, the log plays back, the result is shown. */
export class BattleScreen implements Screen {
  private readonly battle: Battle;
  private readonly gains: HeroGain[];
  private readonly first: FirstClear | null;
  private readonly timeline: Timeline;
  private readonly scene: BattleScene;
  private readonly hud: BattleHud;
  private readonly showResult: (result: Result) => void;
  private speed: Speed;
  private entered = 0;
  private readonly entrance: number;
  private readonly playback: Playback;
  /** Battle seconds watched, with the time ultimates are given on top. */
  private watched = 0;
  private since = 0;
  private resultShown = false;
  private levelsShown = false;

  constructor(stage: Stage, art: BattleArt, save: Save, floor: number, speed: Speed, actions: (speed: Speed) => ResultActions) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.battle = fightFloor(floor, seed, save.squad, save.formation, save.hasGuest(floor), save.looks);
    const { result } = this.battle;
    // Settled at once, as the server will do, so leaving early changes nothing.
    ({ gains: this.gains, first: this.first } = save.settle(floor, result.outcome, result.fallenHeroIds, Date.now() + (result.ticks / TICKS_PER_SECOND) * 1000));
    this.timeline = new Timeline(this.battle.result, this.battle.units, true);
    this.playback = new Playback(this.timeline);
    this.entrance = entranceSeconds(floor);
    this.speed = speed;
    this.scene = new BattleScene(stage.app, { base: stage.art, battle: art }, floor, this.battle.units, this.timeline, stage.calm);
    this.scene.celebrate(levelledUnits(this.battle.units, this.gains));
    this.hud = new BattleHud(stage.hudRoot, floor, this.battle.units, stage.artUrl, {
      kind: "replay",
      speed,
      setSpeed: (value) => {
        this.speed = value;
      },
      skip: () => {
        this.entered = this.entrance;
        this.watched = this.playback.length;
      },
    }, stage.calm, { leave: () => actions(this.speed).leave() });
    this.showResult = (result) => this.hud.showResult(resultPanel(save, result, stage.artUrl, actions(this.speed)));
    stage.app.canvas.style.cursor = "default";
  }

  private get won(): boolean {
    return this.battle.result.outcome === "win";
  }

  update(seconds: number): void {
    let moment: Moment;
    let shown: Omit<Shown, "since"> = { t: 0, spotlight: null };
    if (this.entered < this.entrance) {
      this.entered += seconds * this.speed;
      moment = { phase: "entrance", k: Math.min(1, this.entered / this.entrance) };
    } else if (this.watched < this.playback.length) {
      this.watched = Math.min(this.playback.length, this.watched + seconds * PACE * this.speed);
      const now = this.playback.at(this.watched);
      shown = now;
      moment = { phase: "fight", ...now };
    } else {
      this.since += seconds;
      shown = { t: this.timeline.duration, spotlight: null };
      moment = { phase: "over", since: this.since, won: this.won };
      if (!this.levelsShown && this.since > 0.25) this.showLevels();
      // After a win on floor 5 the shadow says its line before the result covers the field.
      const story = this.won ? (riftOf(this.battle.floor)?.farewell ?? OUTRO_SECONDS) : OUTRO_SECONDS;
      // A level up gets time to be seen before the result covers the field.
      const outro = levelledUnits(this.battle.units, this.gains).length > 0 ? Math.max(story, LEVEL_UP_OUTRO) : story;
      if (this.since >= outro && !this.resultShown) this.finish();
    }
    this.scene.update(seconds, moment);
    this.hud.update(this.timeline, shown.t, shown.spotlight);
  }

  /** The party cards take their new levels as the burst plays over those heroes. */
  private showLevels(): void {
    this.levelsShown = true;
    const levelled = new Set(levelledUnits(this.battle.units, this.gains));
    for (const unit of this.battle.units) {
      if (!levelled.has(unit.uid) || unit.look.type !== "hero") continue;
      const hero = unit.look.hero;
      const gain = this.gains.find((g) => HERO_FOR_TEMPLATE[g.templateId] === hero);
      if (gain) this.hud.levelUp(unit.uid, gain.after.level);
    }
  }

  private finish(): void {
    this.resultShown = true;
    const { gains, first, won } = this;
    const { floor, result } = this.battle;
    const standing = result.allies.filter((a) => a.alive).length;
    const title = won ? STRINGS.victory : result.outcome === "timeout" ? STRINGS.timeUp : STRINGS.defeat;
    this.showResult({ floor, won, gains, first, title, message: won ? STRINGS.cleared(floor, standing) : lossMessage(floor) });
  }

  resize(width: number, height: number): void {
    this.scene.resize(width, height);
  }

  destroy(): void {
    this.scene.destroy();
  }
}

