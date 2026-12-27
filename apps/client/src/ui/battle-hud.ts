import type { UnitInfo } from "../battle/setup.ts";
import type { Timeline } from "../battle/timeline.ts";
import { HEROES } from "../world/heroes.ts";
import { el, portrait, setText } from "./dom.ts";
import { STRINGS, floorName } from "./strings.ts";

export type Speed = 1 | 2;

/** A replay can be sped up and skipped. A live battle can only be watched. */
export type BattleHudMode = { kind: "replay"; speed: Speed; setSpeed(speed: Speed): void; skip(): void } | { kind: "live"; label: string };

export interface BattleHudActions {
  leave(): void;
}

/** HTML layer over the battle: floor name, party health, speed controls and the result. */
export class BattleHud {
  private readonly root: HTMLElement;
  private readonly party = new Map<string, { card: HTMLElement; fill: HTMLElement; text: HTMLElement; maxHp: number }>();
  private readonly speeds = new Map<Speed, HTMLButtonElement>();
  private readonly controls = el("div", "battle-controls");
  private readonly live = el("span", "live-label");

  constructor(root: HTMLElement, floor: number, units: readonly UnitInfo[], artUrl: (file: string) => string, mode: BattleHudMode, actions: BattleHudActions) {
    this.root = root;
    const header = el("header", "masthead");
    header.append(el("h1", "masthead-title", STRINGS.floor(floor)), el("p", "masthead-place", floorName(floor)));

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

    if (mode.kind === "replay") {
      this.controls.append(this.speedButtons(mode), this.button("control", STRINGS.skip, () => mode.skip()));
      this.showSpeed(mode.speed);
    } else {
      this.live.textContent = mode.label;
      this.controls.append(this.live);
    }
    this.controls.append(this.button("control", STRINGS.leave, () => actions.leave()));
    root.replaceChildren(header, party, this.controls);
  }

  private speedButtons(mode: Extract<BattleHudMode, { kind: "replay" }>): HTMLElement {
    const speeds = el("div", "speed");
    speeds.setAttribute("role", "group");
    speeds.setAttribute("aria-label", STRINGS.speed);
    for (const value of [1, 2] as const) {
      const button = this.button("control", `${value}×`, () => {
        mode.setSpeed(value);
        this.showSpeed(value);
      });
      this.speeds.set(value, button);
      speeds.append(button);
    }
    return speeds;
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

  setLive(text: string): void {
    setText(this.live, text);
  }

  showResult(panel: HTMLElement): void {
    this.controls.hidden = true;
    this.root.append(panel);
    panel.querySelector<HTMLElement>(".panel-main")?.focus({ preventScroll: true });
  }
}
