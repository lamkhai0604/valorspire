import { AUTO_BATCH_SIZES, DROP_CHANCE, floorMaterials, gainXp, placeholderData, towerXp, xpEfficiencyPct } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import type { Save } from "../battle/save.ts";
import { PLAYABLE_FLOORS } from "../battle/setup.ts";
import { el, press } from "./dom.ts";
import { firstName, materialWords, rewardText } from "./gains.ts";
import { STRINGS, floorName } from "./strings.ts";

/** One battle has its own button. */
const SIZES = AUTO_BATCH_SIZES.filter((n) => n > 1);

export interface TowerActions {
  enter(floor: number): void;
  repeat(floor: number, battles: number): void;
  editFormation(): void;
}

/** The tower: choose a floor, then fight it, or repeat it once it is cleared. Rebuilt each time it opens. */
export function towerPanel(save: Save, chosen: number | null, choose: (floor: number) => void, actions: TowerActions): HTMLElement {
  const root = el("div", "tower");
  const floor = chosen ?? Math.min(save.highestFloor + 1, PLAYABLE_FLOORS.at(-1)!);
  const tabs = el("div", "tower-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", STRINGS.chooseFloor);
  for (const n of PLAYABLE_FLOORS) {
    const tab = press("control", STRINGS.floor(n), () => choose(n));
    tab.setAttribute("aria-pressed", String(n === floor));
    tabs.append(tab);
  }
  root.append(tabs, floorSection(save, floor, actions), el("p", "panel-note", STRINGS.moreFloors));
  return root;
}

function floorSection(save: Save, floor: number, actions: TowerActions): HTMLElement {
  const box = el("section", "tower-floor");
  box.append(el("h3", "tower-name", `${STRINGS.floor(floor)} · ${floorName(floor)}`));
  const cleared = save.isCleared(floor);
  const locked = floor > save.highestFloor + 1;
  const def = placeholderData.floors[floor - 1]!;
  const reward = STRINGS.towerFirst(def.xp, rewardText(save.firstClear(floor)));
  box.append(el("p", "tower-state", save.autoActive ? STRINGS.squadAway : cleared ? STRINGS.towerCleared : locked ? `${STRINGS.floorLocked(floor - 1)} ${reward}` : reward));
  if (def.encounter.mode === "survival") box.append(el("p", "panel-note", STRINGS.survivalNote(def.encounter.waves.length, def.encounter.timeLimitTicks / TICKS_PER_SECOND, save.hasGuest(floor))));
  if (locked) return box;
  const enter = press("panel-main", cleared ? STRINGS.fightAgain : STRINGS.enterFloor(floor), () => actions.enter(floor));
  enter.disabled = save.autoActive || (cleared && save.reservesFull) || (cleared && !save.squadReady());
  const buttons = el("div", "panel-buttons");
  const edit = press("panel-close", STRINGS.editFormation, () => actions.editFormation());
  edit.disabled = save.autoActive;
  buttons.append(enter, edit);
  box.append(buttons);
  const hurt = save.lineup.filter((id) => save.restLeft(id) > 0);
  if (hurt.length > 0 && !save.autoActive) box.append(el("p", "panel-note is-hurt", STRINGS.squadResting(hurt.map(firstName))));
  if (cleared && !save.autoActive) box.append(repeatPicker(save, floor, actions));
  return box;
}

export function repeatPicker(save: Save, floor: number, actions: Pick<TowerActions, "repeat">): HTMLElement {
  const box = el("div", "repeat");
  box.append(el("h4", "repeat-title", STRINGS.autoRepeat));
  const { plan, squad, samples } = save.planAuto(floor, 1, 0);
  const seconds = (ticks: number) => (ticks + plan.regroupTicks) / TICKS_PER_SECOND;
  let battles: number = SIZES[0]!;

  const sizes = el("div", "speed");
  sizes.setAttribute("role", "group");
  sizes.setAttribute("aria-label", STRINGS.battles);
  const time = el("span", "");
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
  start.disabled = save.reservesFull || !save.squadReady();
  const row = el("div", "panel-buttons");
  row.append(sizes, start);
  // One line for what a win brings, so the panel stays short enough to read without scrolling.
  const loot = STRINGS.repeatMaterials(materialWords(floorMaterials(floor, "repeat")).join(", "), DROP_CHANCE);
  const line = el("p", "repeat-line");
  line.append(time, ` ${loot}`);
  box.append(row, line, el("p", "repeat-line", save.reservesFull ? STRINGS.reservesFull : STRINGS.repeatXp(Math.min(...xp), Math.max(...xp), efficiency)));
  return box;
}
