import { currentAutoBattle } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import { secondsIntoBattle, type Save } from "../battle/save.ts";
import { stageBattle, type Battle } from "../battle/setup.ts";
import { ENTRANCE_SECONDS } from "../battle/stage.ts";
import { Timeline } from "../battle/timeline.ts";
import { BattleScene, type BattleArt } from "../scene/battle-scene.ts";
import { BattleHud } from "../ui/battle-hud.ts";
import { STRINGS } from "../ui/strings.ts";
import type { Screen, Stage } from "./screen.ts";

/**
 * Watches an Auto Repeat live. The picture always follows the real clock, so
 * watching never changes when a battle ends.
 */
export class AutoWatchScreen implements Screen {
  private readonly stage: Stage;
  private readonly art: BattleArt;
  private readonly save: Save;
  private readonly leave: () => void;
  private index = -1;
  private view: { battle: Battle; timeline: Timeline; scene: BattleScene; hud: BattleHud } | null = null;

  constructor(stage: Stage, art: BattleArt, save: Save, leave: () => void) {
    this.stage = stage;
    this.art = art;
    this.save = save;
    this.leave = leave;
    stage.app.canvas.style.cursor = "default";
  }

  private openBattle(): void {
    const { plan, state } = this.save.auto!;
    this.view?.scene.destroy();
    this.index = state.battles.length;
    const squad = state.heroes.map((h) => ({ templateId: h.id, slot: h.slot, level: h.level, stars: h.stars }));
    const battle = stageBattle(plan.floor, currentAutoBattle(plan, state), squad);
    const timeline = new Timeline(battle.result, battle.units);
    const scene = new BattleScene(this.stage.app, { base: this.stage.art, battle: this.art }, plan.floor, battle.units, timeline, this.stage.calm);
    const hud = new BattleHud(this.stage.hudRoot, plan.floor, battle.units, this.stage.artUrl, { kind: "live", label: STRINGS.liveBattle(this.index + 1, plan.requested) }, { leave: this.leave });
    this.view = { battle, timeline, scene, hud };
  }

  update(seconds: number): void {
    const now = Date.now();
    this.save.tickAuto(now);
    const run = this.save.auto;
    if (!run || run.state.stop !== null) return this.leave();
    if (run.state.battles.length !== this.index) this.openBattle();
    const t = secondsIntoBattle(run, now);
    const { scene, hud, timeline } = this.view!;
    // The squad walks in while it gathers, then waits for the battle to start.
    const walked = (t + run.plan.regroupTicks / TICKS_PER_SECOND) / ENTRANCE_SECONDS;
    scene.update(seconds, t < 0 && walked < 1 ? { phase: "entrance", k: Math.max(0, walked) } : { phase: "fight", t: Math.max(0, t) });
    hud.update(timeline, Math.max(0, t));
    hud.setLive(t < 0 ? `${STRINGS.regrouping} · ${Math.ceil(-t)}` : STRINGS.liveBattle(this.index + 1, run.plan.requested));
  }

  resize(width: number, height: number): void {
    this.view?.scene.resize(width, height);
  }

  destroy(): void {
    this.view?.scene.destroy();
  }
}
