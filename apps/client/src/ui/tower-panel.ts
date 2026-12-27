import { AUTO_BATCH_SIZES, gainXp, placeholderData, towerXp, xpEfficiencyPct } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import type { Save } from "../battle/save.ts";
import { PLAYABLE_FLOORS } from "../battle/setup.ts";
import { el, press } from "./dom.ts";
import { rewardText } from "./gains.ts";
import { STRINGS } from "./strings.ts";

/** One battle has its own button. */
const SIZES = AUTO_BATCH_SIZES.filter((n) => n > 1);

export interface TowerActions {
  enter(floor: number): void;
  repeat(floor: number, battles: number): void;
  editFormation(): void;
}

/** The tower: fight a floor, or repeat a cleared one. Rebuilt each time it opens. */
export function towerPanel(save: Save, actions: TowerActions): HTMLElement {
  const root = el("div", "tower");
  for (const floor of PLAYABLE_FLOORS) {
    const row = el("section", "tower-floor");
    row.append(el("h3", "tower-name", `${STRINGS.floor(floor)} · ${STRINGS.floorNames[floor] ?? ""}`));
    const cleared = save.isCleared(floor);
    const def = placeholderData.floors[floor - 1]!;
    row.append(el("p", "tower-state", save.autoActive ? STRINGS.squadAway : cleared ? STRINGS.towerCleared : STRINGS.towerFirst(def.xp, rewardText(def.firstClearReward))));
    const enter = press("panel-main", cleared ? STRINGS.fightAgain : STRINGS.enterFloor(floor), () => actions.enter(floor));
    enter.disabled = save.autoActive || (cleared && save.reservesFull);
    const buttons = el("div", "panel-buttons");
    const edit = press("panel-close", STRINGS.editFormation, () => actions.editFormation());
    edit.disabled = save.autoActive;
    buttons.append(enter, edit);
    row.append(buttons);
    if (cleared && !save.autoActive) row.append(repeatPicker(save, floor, actions));
    root.append(row);
  }
  root.append(el("p", "panel-note", STRINGS.moreFloors));
  return root;
}

function repeatPicker(save: Save, floor: number, actions: TowerActions): HTMLElement {
  const box = el("div", "repeat");
  box.append(el("h4", "repeat-title", STRINGS.autoRepeat));
  const { plan, squad, samples } = save.planAuto(floor, 1, 0);
  const seconds = (ticks: number) => (ticks + plan.regroupTicks) / TICKS_PER_SECOND;
  let battles: number = SIZES[0]!;

  const sizes = el("div", "speed");
  sizes.setAttribute("role", "group");
  sizes.setAttribute("aria-label", STRINGS.battles);
  const time = el("p", "repeat-line");
  const buttons = SIZES.map((n) =>
    press("control", String(n), () => {
      battles = n;
      show();
    }),
  );
  sizes.append(...buttons);
  const show = () => {
    for (const [i, b] of buttons.entries()) b.setAttribute("aria-pressed", String(SIZES[i] === battles));
    time.textContent = STRINGS.repeatTime(Math.floor(seconds(samples[0]!) * battles), Math.ceil(seconds(samples.at(-1)!) * battles));
  };
  show();

  // What a win would really add, after the level gap and any reserve that is nearly full.
  const xp = squad.map((h) => gainXp(h, towerXp(plan.floorXp, "repeatClear", h.level, plan.referenceLevel), h.stars).credited);
  const efficiency = Math.min(...squad.map((h) => xpEfficiencyPct(h.level, plan.referenceLevel)));
  const start = press("panel-close", STRINGS.startRepeat, () => actions.repeat(floor, battles));
  start.disabled = save.reservesFull;
  box.append(sizes, time, el("p", "repeat-line", save.reservesFull ? STRINGS.reservesFull : STRINGS.repeatXp(Math.min(...xp), Math.max(...xp), efficiency)), start);
  return box;
}
