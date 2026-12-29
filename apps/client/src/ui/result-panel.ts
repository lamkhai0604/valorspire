import type { GearDrop } from "@valorspire/game-data";
import type { FirstClear, HeroGain, Save } from "../battle/save.ts";
import { PLAYABLE_FLOORS } from "../battle/setup.ts";
import { el, press } from "./dom.ts";
import { foundText, gainList, rewardText } from "./gains.ts";
import { STRINGS } from "./strings.ts";
import { repeatPicker } from "./tower-panel.ts";

export interface ResultActions {
  leave(): void;
  /** Same floor, same squad and formation. */
  again(): void;
  /** Opens Formation for this floor, without starting anything. */
  prepare(floor: number): void;
  repeat(floor: number, battles: number): void;
}

export interface Result {
  floor: number;
  won: boolean;
  title: string;
  message: string;
  gains: readonly HeroGain[];
  first: FirstClear | null;
  /** Gear dropped by repeats. */
  found?: readonly GearDrop[];
}

/** What every fight ends with, first clear or repeat: what it earned and where to go next. */
export function resultPanel(save: Save, result: Result, artUrl: (file: string) => string, actions: ResultActions): HTMLElement {
  const { floor, won, title, message, gains, first } = result;
  const box = el("section", "result");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", title);
  box.append(el("h2", "result-title", title), el("p", "panel-text", message));
  if (first) box.append(el("p", "result-reward", STRINGS.firstReward(rewardText(first))));
  if (result.found?.length) box.append(el("p", "result-reward", foundText(result.found)));
  box.append(gainList(gains, artUrl));

  const buttons = el("div", "panel-buttons");
  const next = PLAYABLE_FLOORS.find((n) => n === floor + 1);
  if (won && next !== undefined) buttons.append(press("panel-main", STRINGS.nextFloor(next), () => actions.prepare(next)));
  if (!won) buttons.append(press("panel-main", STRINGS.changeFormation, () => actions.prepare(floor)));
  const again = press(buttons.childElementCount > 0 ? "panel-close" : "panel-main", STRINGS.again, () => actions.again());
  again.disabled = save.isCleared(floor) && save.reservesFull;
  buttons.append(again);
  if (won) {
    const picker = repeatPicker(save, floor, actions);
    picker.hidden = true;
    const auto = press("panel-close", STRINGS.autoRepeat, () => {
      picker.hidden = !picker.hidden;
      auto.setAttribute("aria-expanded", String(!picker.hidden));
    });
    auto.setAttribute("aria-expanded", "false");
    buttons.append(auto);
    box.append(buttons, picker);
  } else box.append(buttons);
  buttons.append(press("result-leave", STRINGS.leave, () => actions.leave()));
  return box;
}
