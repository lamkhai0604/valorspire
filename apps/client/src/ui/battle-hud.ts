import type { HeroGain } from "../battle/progress.ts";
import { HERO_FOR_TEMPLATE, type UnitInfo } from "../battle/setup.ts";
import type { Timeline } from "../battle/timeline.ts";
import { HEROES } from "../world/heroes.ts";
import { el, portrait } from "./hud.ts";
import { STRINGS } from "./strings.ts";

export type Speed = 1 | 2;

export interface BattleHudActions {
  setSpeed(speed: Speed): void;
  skip(): void;
  leave(): void;
  again(): void;
}

/** HTML layer over the battle: floor name, party health, speed controls and the result. */
export class BattleHud {
  private readonly root: HTMLElement;
  private readonly party = new Map<string, { card: HTMLElement; fill: HTMLElement; text: HTMLElement; maxHp: number }>();
  private readonly speeds = new Map<Speed, HTMLButtonElement>();
  private readonly controls = el("div", "battle-controls");
  private readonly actions: BattleHudActions;
  private readonly artUrl: (file: string) => string;

  constructor(root: HTMLElement, floor: number, units: readonly UnitInfo[], artUrl: (file: string) => string, speed: Speed, actions: BattleHudActions) {
    this.root = root;
    this.actions = actions;
    this.artUrl = artUrl;
    const header = el("header", "masthead");
    header.append(el("h1", "masthead-title", STRINGS.floor(floor)), el("p", "masthead-place", STRINGS.floorNames[floor] ?? ""));

    const party = el("div", "party");
    party.setAttribute("role", "group");
    party.setAttribute("aria-label", STRINGS.party);
    for (const unit of units) {
      if (unit.look.type !== "hero") continue;
      const { hero } = unit.look;
      const art = HEROES.find((h) => h.id === hero)!;
      const card = el("div", "party-hero");
      const face = el("img", "party-face");
      face.src = artUrl(art.portrait);
      face.alt = "";
      const bar = el("span", "hp-bar");
      const fill = el("span", "hp-fill");
      bar.append(fill);
      const text = el("span", "party-status");
      const label = el("span", "party-label");
      label.append(el("span", "party-name", art.name.split(" ")[0]!), bar, text);
      card.append(portrait(face, unit.level), label);
      party.append(card);
      this.party.set(unit.uid, { card, fill, text, maxHp: unit.maxHp });
    }

    const speeds = el("div", "speed");
    speeds.setAttribute("role", "group");
    speeds.setAttribute("aria-label", STRINGS.speed);
    for (const value of [1, 2] as const) {
      const button = this.button("control", `${value}×`, () => {
        actions.setSpeed(value);
        this.showSpeed(value);
      });
      this.speeds.set(value, button);
      speeds.append(button);
    }
    this.controls.append(speeds, this.button("control", STRINGS.skip, () => actions.skip()), this.button("control", STRINGS.leave, () => actions.leave()));
    this.showSpeed(speed);
    root.replaceChildren(header, party, this.controls);
  }

  private button(className: string, text: string, press: () => void): HTMLButtonElement {
    const button = el("button", className, text);
    button.type = "button";
    button.addEventListener("click", press);
    return button;
  }

  private showSpeed(speed: Speed): void {
    for (const [value, button] of this.speeds) button.setAttribute("aria-pressed", String(value === speed));
  }

  update(timeline: Timeline, t: number): void {
    for (const [uid, { card, fill, text, maxHp }] of this.party) {
      const hp = timeline.hpAt(uid, t);
      const shown = `${hp} / ${maxHp}`;
      if (text.textContent === shown) continue;
      text.textContent = shown;
      fill.style.width = `${(hp / maxHp) * 100}%`;
      card.classList.toggle("is-down", hp <= 0);
    }
  }

  showResult(title: string, message: string, gains: readonly HeroGain[]): void {
    this.controls.hidden = true;
    const box = el("section", "result");
    box.setAttribute("role", "alertdialog");
    box.setAttribute("aria-label", title);
    const buttons = el("div", "panel-buttons");
    const base = this.button("panel-main", STRINGS.toBase, () => this.actions.leave());
    buttons.append(base, this.button("panel-close", STRINGS.again, () => this.actions.again()));
    box.append(el("h2", "result-title", title), el("p", "panel-text", message), this.gainList(gains), el("p", "panel-note", STRINGS.prototypeBattle), buttons);
    this.root.append(box);
    base.focus({ preventScroll: true });
  }

  private gainList(gains: readonly HeroGain[]): HTMLElement {
    const list = el("ul", "gains");
    for (const { templateId, gained, before, after, needed } of gains) {
      const art = HEROES.find((h) => h.id === HERO_FOR_TEMPLATE[templateId])!;
      const levelled = after.level > before.level;
      const row = el("li", levelled ? "gain is-up" : "gain");
      const face = el("img", "gain-face");
      face.src = this.artUrl(art.portrait);
      face.alt = "";
      const bar = el("span", "gain-bar");
      const fill = el("span", "gain-fill");
      fill.style.width = `${(after.xp / needed) * 100}%`;
      bar.append(fill);
      const line = el("span", "gain-line");
      line.append(el("span", "gain-name", art.name.split(" ")[0]!), el("span", "gain-xp", STRINGS.gainedXp(gained)));
      const detail = el("span", "gain-line gain-detail");
      detail.append(el("span", "gain-level", levelled ? STRINGS.levelUp(before.level, after.level) : STRINGS.level(after.level)), el("span", "", `${after.xp} / ${needed}`));
      const body = el("span", "gain-body");
      body.append(line, bar, detail);
      row.append(face, body);
      list.append(row);
    }
    return list;
  }
}
