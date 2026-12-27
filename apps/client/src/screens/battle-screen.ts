import type { FirstClear, HeroGain, Save } from "../battle/save.ts";
import { fightFloor, type Battle } from "../battle/setup.ts";
import { ENTRANCE_SECONDS } from "../battle/stage.ts";
import { Timeline } from "../battle/timeline.ts";
import { BattleScene, type BattleArt, type Moment } from "../scene/battle-scene.ts";
import { BattleHud, type Speed } from "../ui/battle-hud.ts";
import { STRINGS, floorName } from "../ui/strings.ts";
import type { Screen, Stage } from "./screen.ts";

/**
 * Battle seconds shown per real second at 1x. Half speed, because floor 1 lasts
 * about four battle seconds with the placeholder numbers. 2x is the true pace.
 */
const PACE = 0.5;
/** Real seconds of cheering before the result appears. */
const OUTRO_SECONDS = 1.4;

/** A fight on a floor that is not cleared yet: the party walks in, the log plays back, the result is shown. */
export class BattleScreen implements Screen {
  private readonly battle: Battle;
  private readonly gains: HeroGain[];
  private readonly first: FirstClear | null;
  private readonly timeline: Timeline;
  private readonly scene: BattleScene;
  private readonly hud: BattleHud;
  private speed: Speed;
  private entered = 0;
  private t = 0;
  private since = 0;
  private resultShown = false;

  constructor(stage: Stage, art: BattleArt, save: Save, floor: number, speed: Speed, actions: { leave(): void; again(speed: Speed): void }) {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0]!;
    this.battle = fightFloor(floor, seed, save.squad, save.formation);
    // Settled at once, as the server will do, so leaving early changes nothing.
    ({ gains: this.gains, first: this.first } = save.settle(floor, this.battle.result.outcome));
    this.timeline = new Timeline(this.battle.result, this.battle.units);
    this.speed = speed;
    this.scene = new BattleScene(stage.app, { base: stage.art, battle: art }, floor, this.battle.units, this.timeline, stage.calm);
    this.hud = new BattleHud(stage.hudRoot, floor, this.battle.units, stage.artUrl, {
      kind: "replay",
      speed,
      setSpeed: (value) => {
        this.speed = value;
      },
      skip: () => {
        this.entered = ENTRANCE_SECONDS;
        this.t = this.timeline.duration;
      },
      again: () => actions.again(this.speed),
    }, { leave: actions.leave });
    stage.app.canvas.style.cursor = "default";
  }

  private get won(): boolean {
    return this.battle.result.outcome === "win";
  }

  update(seconds: number): void {
    let moment: Moment;
    if (this.entered < ENTRANCE_SECONDS) {
      this.entered += seconds * this.speed;
      moment = { phase: "entrance", k: this.entered / ENTRANCE_SECONDS };
    } else if (this.t < this.timeline.duration) {
      this.t = Math.min(this.timeline.duration, this.t + seconds * PACE * this.speed);
      moment = { phase: "fight", t: this.t };
    } else {
      this.since += seconds;
      moment = { phase: "over", since: this.since, won: this.won };
      if (this.since >= OUTRO_SECONDS && !this.resultShown) this.finish();
    }
    this.scene.update(seconds, moment);
    this.hud.update(this.timeline, this.t);
  }

  private finish(): void {
    this.resultShown = true;
    const { outcome, allies } = this.battle.result;
    if (outcome === "win") this.hud.showResult(STRINGS.victory, STRINGS.cleared(this.battle.floor, allies.filter((a) => a.alive).length), this.gains, this.first);
    else this.hud.showResult(outcome === "timeout" ? STRINGS.timeUp : STRINGS.defeat, STRINGS.notCleared(floorName(this.battle.floor)), this.gains, this.first);
  }

  resize(width: number, height: number): void {
    this.scene.resize(width, height);
  }

  destroy(): void {
    this.scene.destroy();
  }
}
