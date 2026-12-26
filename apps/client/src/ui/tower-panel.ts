import { AUTO_BATCH_SIZES, TOWER_XP_PCT, floorXp, towerXp } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import type { Save } from "../battle/save.ts";
import { PLAYABLE_FLOORS } from "../battle/setup.ts";
import { el, press } from "./dom.ts";
import { STRINGS } from "./strings.ts";

export interface TowerActions {
  enter(floor: number): void;
  repeat(floor: number, battles: number): void;
}

/** The tower: fight a floor, or repeat a cleared one. Rebuilt each time it opens. */
export function towerPanel(save: Save, actions: TowerActions): HTMLElement {
  const root = el("div", "tower");
  for (const floor of PLAYABLE_FLOORS) {
    const row = el("section", "tower-floor");
    row.append(el("h3", "tower-name", `${STRINGS.floor(floor)} · ${STRINGS.floorNames[floor] ?? ""}`));
    const cleared = save.isCleared(floor);
    row.append(el("p", "tower-state", save.autoActive ? STRINGS.squadAway : cleared ? STRINGS.towerCleared : STRINGS.towerFirst(floorXp(floor))));
    const enter = press("panel-main", STRINGS.enterFloor(floor), () => actions.enter(floor));
    enter.disabled = save.autoActive;
    row.append(enter);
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
  const seconds = (ticks: number) => ticks / TICKS_PER_SECOND;
  let battles: number = AUTO_BATCH_SIZES[1];

  const sizes = el("div", "speed");
  sizes.setAttribute("role", "group");
  sizes.setAttribute("aria-label", STRINGS.battles);
  const time = el("p", "repeat-line");
  const buttons = AUTO_BATCH_SIZES.map((n) =>
    press("control", String(n), () => {
      battles = n;
      show();
    }),
  );
  sizes.append(...buttons);
  const show = () => {
    for (const [i, b] of buttons.entries()) b.setAttribute("aria-pressed", String(AUTO_BATCH_SIZES[i] === battles));
    time.textContent = STRINGS.repeatTime(Math.floor(seconds(samples[0]!) * battles), Math.ceil(seconds(samples.at(-1)!) * battles));
  };
  show();

  const xp = squad.map((h) => towerXp(plan.floorXp, "repeatClear", h.level, plan.referenceLevel));
  const full = (plan.floorXp * TOWER_XP_PCT.repeatClear) / 100;
  box.append(sizes, time, el("p", "repeat-line", STRINGS.repeatXp(Math.min(...xp), Math.max(...xp), Math.round((Math.min(...xp) / full) * 100))));
  box.append(press("panel-close", STRINGS.startRepeat, () => actions.repeat(floor, battles)));
  return box;
}
