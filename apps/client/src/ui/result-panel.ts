import type { GearDrop, MaterialBag } from "@valorspire/game-data";
import type { FirstClear, HeroGain, Save } from "../battle/save.ts";
import { firstName } from "./gains.ts";
import { PLAYABLE_FLOORS } from "../battle/setup.ts";
import { el, press } from "./dom.ts";
import { gainList, levelBanner, playGains, rewardTiles } from "./gains.ts";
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
  /** Materials brought home by repeats, as they were paid. */
  materials?: MaterialBag;
}

/** What every fight ends with, first clear or repeat: what it earned and where to go next. */
export function resultPanel(save: Save, result: Result, artUrl: (file: string) => string, actions: ResultActions): HTMLElement {
  const { floor, won, title, message, gains, first } = result;
  const box = el("section", won ? "result is-won" : "result");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", title);
  box.append(el("h2", "result-title", title), el("p", "panel-text", message));
  const banner = levelBanner(gains);
  if (banner) box.append(banner);
  const rewards = rewardTiles(first, result.found ?? [], artUrl, result.materials);
  if (rewards) box.append(rewards);
  // A lost fight earns nothing, so there is no list of zeros.
  if (gains.some((g) => g.gained > 0)) {
    const list = gainList(gains, artUrl);
    box.append(list);
    playGains(list, gains, calm());
  } else if (!won) box.append(el("p", "panel-note", STRINGS.noXpOnDefeat));
  const hurt = save.lineup.filter((id) => save.restLeft(id) > 0);
  if (hurt.length > 0) box.append(el("p", "panel-note is-hurt", STRINGS.squadResting(hurt.map(firstName))));

  const buttons = el("div", "panel-buttons");
  const next = PLAYABLE_FLOORS.find((n) => n === floor + 1);
  if (won && next !== undefined) buttons.append(press("panel-main", STRINGS.nextFloor(next), () => actions.prepare(next)));
  if (!won) buttons.append(press("panel-main", STRINGS.changeFormation, () => actions.prepare(floor)));
  // Before the first clear this is another try at the floor, not a repeat.
  const again = press(buttons.childElementCount > 0 ? "panel-close" : "panel-main", save.isCleared(floor) ? STRINGS.again : STRINGS.tryAgain, () => actions.again());
  again.disabled = (save.isCleared(floor) && save.reservesFull) || hurt.length > 0;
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
    // Above the buttons, which stay at the bottom edge.
    box.append(picker, buttons);
  } else box.append(buttons);
  buttons.append(press("result-leave", STRINGS.leave, () => actions.leave()));
  return box;
}

const calm = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
