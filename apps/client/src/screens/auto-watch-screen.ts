import { autoSquad, currentAutoBattle } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import { autoGains, secondsIntoBattle, type Save, batchLooks } from "../battle/save.ts";
import { stageBattle, type Battle } from "../battle/setup.ts";
import { ENTRANCE_SECONDS } from "../battle/stage.ts";
import { Timeline, bannerAt } from "../battle/timeline.ts";
import { BattleScene, type BattleArt } from "../scene/battle-scene.ts";
import { BattleHud } from "../ui/battle-hud.ts";
import { resultPanel, type ResultActions } from "../ui/result-panel.ts";
import { STRINGS } from "../ui/strings.ts";
import { OUTRO_SECONDS } from "./battle-screen.ts";
import type { Screen, Stage } from "./screen.ts";

/**
 * Watches an Auto Repeat live. The picture always follows the real clock, so
 * watching never changes when a battle ends. When the last one ends, the
 * result appears here instead of sending the player home.
 */
export class AutoWatchScreen implements Screen {
  private readonly stage: Stage;
  private readonly art: BattleArt;
  private readonly save: Save;
  private readonly actions: ResultActions;
  /** Real seconds since the last battle ended, once the batch is over. */
  private since: number | null = null;
  private resultShown = false;
  private index = -1;
  private view: { battle: Battle; timeline: Timeline; scene: BattleScene; hud: BattleHud } | null = null;

  constructor(stage: Stage, art: BattleArt, save: Save, actions: ResultActions) {
    this.stage = stage;
    this.art = art;
    this.save = save;
    this.actions = actions;
    stage.app.canvas.style.cursor = "default";
  }

  private openBattle(): void {
    const run = this.save.auto!;
    const { plan, state } = run;
    this.view?.scene.destroy();
    this.index = state.battles.length;
    const battle = stageBattle(plan.floor, currentAutoBattle(plan, state), autoSquad(state.heroes), batchLooks(run));
    const timeline = new Timeline(battle.result, battle.units);
    const scene = new BattleScene(this.stage.app, { base: this.stage.art, battle: this.art }, plan.floor, battle.units, timeline, this.stage.calm);
    const hud = new BattleHud(this.stage.hudRoot, plan.floor, battle.units, this.stage.artUrl, { kind: "live", label: STRINGS.liveBattle(this.index + 1, plan.requested) }, this.stage.calm, { leave: () => this.actions.leave() });
    this.view = { battle, timeline, scene, hud };
  }

  /** The batch is over: a moment of cheering, then what it earned. */
  private finish(seconds: number): void {
    const { battle, scene, hud, timeline } = this.view!;
    this.since = (this.since ?? 0) + seconds;
    const won = battle.result.outcome === "win";
    scene.update(seconds, { phase: "over", since: this.since, won });
    hud.update(timeline, timeline.duration, null);
    if (this.resultShown || this.since < OUTRO_SECONDS) return;
    this.resultShown = true;
    const run = this.save.auto!;
    const { battles, stop, endTick } = run.state;
    const last = battles.at(-1)!;
    const wins = battles.filter((b) => b.outcome === "win").length;
    const title = last.outcome === "win" ? STRINGS.victory : last.outcome === "timeout" ? STRINGS.timeUp : STRINGS.defeat;
    const message =
      run.plan.requested > 1
        ? `${STRINGS.stopReason[stop!]} ${STRINGS.autoTotals(battles.length, run.plan.requested, wins, battles.length - wins, STRINGS.duration(endTick! / TICKS_PER_SECOND))}`
        : last.outcome === "win"
          ? STRINGS.cleared(run.plan.floor, run.squad.length - last.fallen.length)
          : STRINGS.repeatLost;
    const gains = autoGains(run);
    const { found, materials } = run;
    // The result is on screen now, so home does not show it a second time.
    this.save.dismissAuto();
    hud.showResult(resultPanel(this.save, { floor: run.plan.floor, won: last.outcome === "win", title, message, gains, first: null, found, ...(materials ? { materials } : {}) }, this.stage.artUrl, this.actions));
  }

  update(seconds: number): void {
    if (this.since !== null) return this.finish(seconds);
    const now = Date.now();
    this.save.tickAuto(now);
    const run = this.save.auto;
    if (!run) return this.actions.leave();
    if (run.state.stop !== null) {
      // Nothing was watched, or the batch was stopped before the next battle began.
      if (!this.view || run.state.battles.length <= this.index) return this.actions.leave();
      return this.finish(seconds);
    }
    if (run.state.battles.length !== this.index) this.openBattle();
    const t = secondsIntoBattle(run, now);
    const { scene, hud, timeline } = this.view!;
    // The squad walks in while it gathers, then waits for the battle to start.
    const walked = (t + run.plan.regroupTicks / TICKS_PER_SECOND) / ENTRANCE_SECONDS;
    scene.update(seconds, t < 0 && walked < 1 ? { phase: "entrance", k: Math.max(0, walked) } : { phase: "fight", t: Math.max(0, t) });
    hud.update(timeline, Math.max(0, t), bannerAt(timeline, Math.max(0, t)));
    hud.setLive(t < 0 ? `${STRINGS.regrouping} · ${Math.ceil(-t)}` : STRINGS.liveBattle(this.index + 1, run.plan.requested));
  }

  resize(width: number, height: number): void {
    this.view?.scene.resize(width, height);
  }

  destroy(): void {
    this.view?.scene.destroy();
  }
}
