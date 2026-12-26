import { BUILDINGS, type Building } from "../world/base-map.ts";
import type { BaseWorld } from "../world/base-world.ts";
import type { Camera } from "../world/camera.ts";
import type { HeroId } from "../world/heroes.ts";
import { BUILDING_TEXT, STRINGS } from "./strings.ts";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A hero's face with the level in the corner. */
export function portrait(face: HTMLImageElement, level: number): HTMLElement {
  const frame = el("span", "portrait");
  frame.append(face, el("span", "portrait-level", STRINGS.level(level)));
  return frame;
}

export interface HudActions {
  chooseBuilding(building: Building): void;
  chooseHero(id: HeroId): void;
  closePanel(): void;
  enterTower(): void;
}

/** HTML layer over the canvas: name signs, party bar and building panel. Real buttons, so keyboard and screen readers work. */
export class Hud {
  private readonly signs = new Map<string, HTMLButtonElement>();
  private readonly party = new Map<HeroId, { button: HTMLButtonElement; status: HTMLElement }>();
  private readonly panel = el("section", "panel");
  private readonly panelTitle = el("h2", "panel-title");
  private readonly panelText = el("p", "panel-text");
  private readonly panelNote = el("p", "panel-note", STRINGS.notOpen);
  private readonly enter = el("button", "panel-main", STRINGS.enterFloor);
  private readonly hint = el("p", "hint", STRINGS.hint);
  private openId: string | null = null;

  constructor(root: HTMLElement, world: BaseWorld, levels: ReadonlyMap<HeroId, number>, artUrl: (file: string) => string, actions: HudActions, signal: AbortSignal) {
    const header = el("header", "masthead");
    header.append(el("h1", "masthead-title", STRINGS.title), el("p", "masthead-place", `${STRINGS.place} · ${STRINGS.prototype}`));

    const signs = el("nav", "signs");
    signs.setAttribute("aria-label", STRINGS.place);
    for (const b of BUILDINGS) {
      const button = el("button", "sign", BUILDING_TEXT[b.id].name);
      button.type = "button";
      button.addEventListener("click", () => actions.chooseBuilding(b));
      this.signs.set(b.id, button);
      signs.append(button);
    }

    const party = el("div", "party");
    party.setAttribute("role", "group");
    party.setAttribute("aria-label", STRINGS.party);
    for (const { art } of world.heroes) {
      const button = el("button", "party-hero");
      button.type = "button";
      button.title = art.name;
      const face = el("img", "party-face");
      face.src = artUrl(art.portrait);
      face.alt = "";
      const status = el("span", "party-status");
      const label = el("span", "party-label");
      label.append(el("span", "party-name", art.name.split(" ")[0]!), status);
      button.append(portrait(face, levels.get(art.id) ?? 1), label);
      button.addEventListener("click", () => actions.chooseHero(art.id));
      this.party.set(art.id, { button, status });
      party.append(button);
    }

    const close = el("button", "panel-close", STRINGS.close);
    close.type = "button";
    close.addEventListener("click", () => actions.closePanel());
    this.panel.hidden = true;
    this.panel.setAttribute("aria-live", "polite");
    this.enter.type = "button";
    this.enter.addEventListener("click", () => actions.enterTower());
    const buttons = el("div", "panel-buttons");
    buttons.append(this.enter, close);
    this.panel.append(this.panelTitle, this.panelText, this.panelNote, buttons);

    root.append(header, signs, this.panel, party, this.hint);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.openId) actions.closePanel();
    }, { signal });
  }

  open(building: Building): void {
    this.openId = building.id;
    this.panelTitle.textContent = BUILDING_TEXT[building.id].name;
    this.panelText.textContent = BUILDING_TEXT[building.id].summary;
    this.enter.hidden = building.id !== "tower_gate";
    this.panelNote.hidden = building.id === "tower_gate";
    // The summoning circle sits where the panel normally opens.
    this.panel.classList.toggle("is-aside", building.id === "summon");
    this.panel.hidden = false;
    this.dismissHint();
  }

  close(): void {
    if (this.openId && this.panel.contains(document.activeElement)) this.signs.get(this.openId)?.focus();
    this.openId = null;
    this.panel.hidden = true;
  }

  dismissHint(): void {
    this.hint.hidden = true;
  }

  update(world: BaseWorld, camera: Camera, hoveredId: string | null): void {
    for (const b of BUILDINGS) {
      const sign = this.signs.get(b.id)!;
      const at = camera.toScreen(b.sign);
      sign.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      sign.classList.toggle("is-active", b.id === this.openId || b.id === hoveredId);
    }
    for (const h of world.heroes) {
      const item = this.party.get(h.art.id)!;
      const pressed = String(h.art.id === world.selected);
      if (item.button.getAttribute("aria-pressed") !== pressed) item.button.setAttribute("aria-pressed", pressed);
      const status = h.walker.walking ? STRINGS.walking : STRINGS.resting;
      if (item.status.textContent !== status) item.status.textContent = status;
    }
  }
}

export function showNotice(root: HTMLElement, title: string, help: string): void {
  const box = el("div", "notice");
  box.setAttribute("role", "alert");
  box.append(el("h1", "notice-title", title), el("p", "notice-text", help));
  root.replaceChildren(box);
}
