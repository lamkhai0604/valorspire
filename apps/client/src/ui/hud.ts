import { infirmarySeconds, type AutoStop } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import { autoGains, secondsLeft, type Save } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { BUILDINGS, type Building } from "../world/base-map.ts";
import type { Camera } from "../world/camera.ts";
import { el, picture, press, setText } from "./dom.ts";
import { firstName, gainList, heroArt, levelBanner, rewardTiles } from "./gains.ts";
import { HOME_COUNTERS, SUMMON_OPENS } from "./home-config.ts";
import { icon } from "./icons.ts";
import { BUILDING_TEXT, STRINGS } from "./strings.ts";
import { towerPanel } from "./tower-panel.ts";

export interface HudActions {
  chooseBuilding(building: Building): void;
  openHeroes(): void;
  openEquip(): void;
  openSummon(): void;
  closePanel(): void;
  enterTower(floor: number): void;
  repeat(floor: number, battles: number): void;
  editFormation(): void;
  watch(): void;
  recenter(): void;
}

type Open = { kind: "building"; building: Building } | { kind: "tower" } | { kind: "summary" };

/** HTML layer over the home base. Real buttons, so keyboard and screen readers work. It stays put while the map moves. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly save: Save;
  private readonly artUrl: (file: string) => string;
  private readonly actions: HudActions;
  private readonly signs = new Map<string, HTMLButtonElement>();
  private readonly signLayer = el("nav", "signs");
  private readonly panel = el("section", "panel");
  private readonly floor = el("span", "player-floor");
  private readonly gold = el("span", "counter-value");
  private readonly auto = el("section", "auto");
  private readonly autoTitle = el("span", "auto-title");
  private readonly autoCount = el("span", "auto-count");
  private readonly autoFill = el("span", "gain-fill");
  private readonly autoTime = el("p", "auto-time");
  private readonly autoButtons = el("div", "auto-buttons");
  private readonly watch: HTMLButtonElement;
  private readonly stop: HTMLButtonElement;
  private readonly summary: HTMLButtonElement;
  private readonly restore = el("p", "restore", STRINGS.restore);
  private readonly hint = el("p", "hint", STRINGS.hint);
  private opened: Open | null = null;
  private shownKey = "";
  /** Who was resting when the ward was last drawn, and how to refresh each bed. */
  private wardKey = "";
  private readonly beds = new Map<string, () => void>();
  /** The floor picked in the tower panel. Until then it shows the next one to clear. */
  private towerFloor: number | null = null;
  /** The control that opened the panel, to return the focus to. */
  private opener: HTMLElement | null = null;

  constructor(root: HTMLElement, save: Save, artUrl: (file: string) => string, actions: HudActions, signal: AbortSignal) {
    this.root = root;
    this.save = save;
    this.artUrl = artUrl;
    this.actions = actions;

    const player = el("header", "player");
    const lines = el("div", "player-lines");
    lines.append(el("h1", "player-title", STRINGS.title), this.floor);
    this.floor.hidden = !HOME_COUNTERS.highestFloor;
    player.append(picture("player-face", artUrl(heroArt("H01").portrait)), lines);

    const top = el("div", "topbar");
    const counter = el("div", "counter");
    counter.title = STRINGS.gold;
    counter.append(icon("gold"), el("span", "sr-only", STRINGS.gold), this.gold);
    counter.hidden = !HOME_COUNTERS.gold;
    top.append(counter, this.tool("recenter", STRINGS.recenter, () => actions.recenter()), this.tool("hide", STRINGS.hideUi, () => this.setClean(true)));

    this.signLayer.setAttribute("aria-label", STRINGS.place);
    for (const b of BUILDINGS) {
      const sign = press("sign", BUILDING_TEXT[b.id].name, () => actions.chooseBuilding(b));
      this.signs.set(b.id, sign);
      this.signLayer.append(sign);
    }

    const dock = el("nav", "dock");
    dock.setAttribute("aria-label", STRINGS.menu);
    const heroes = this.dockItem("heroes", STRINGS.heroes, () => actions.openHeroes());
    if (Object.keys(HERO_FOR_TEMPLATE).some((id) => save.canAscend(id))) heroes.append(el("span", "dock-note", STRINGS.ascend));
    dock.append(heroes, this.dockItem("equip", STRINGS.equipShort, () => actions.openEquip()), this.summonItem());
    const adventure = press("adventure", [icon("compass"), el("span", "adventure-label", STRINGS.adventure)], () => this.chooseTower());

    this.watch = press("panel-main", STRINGS.watch, () => actions.watch());
    this.stop = press("panel-close", STRINGS.stop, () => save.stopAuto(Date.now()));
    this.summary = press("panel-main", STRINGS.summary, () => this.openSummary());
    this.buildAuto();

    this.panel.hidden = true;
    this.panel.setAttribute("aria-live", "polite");
    this.restore.hidden = true;
    root.append(player, top, this.signLayer, this.auto, dock, adventure, this.panel, this.hint, this.restore);
    this.hint.hidden = save.highestFloor > 0;

    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.clean) this.setClean(false);
      else if (this.opened) actions.closePanel();
    }, { signal });
  }

  private tool(name: "recenter" | "hide", label: string, action: () => void): HTMLButtonElement {
    const button = press("tool", [icon(name)], action);
    button.title = label;
    button.setAttribute("aria-label", label);
    return button;
  }

  private dockItem(name: "heroes" | "equip" | "summon", label: string, action: () => void): HTMLButtonElement {
    return press("dock-item", [icon(name), el("span", "dock-label", label)], action);
  }

  private summonItem(): HTMLButtonElement {
    const summon = BUILDINGS.find((b) => b.id === "summon")!;
    const item = this.dockItem("summon", STRINGS.summon, () => (this.summonOpen ? this.actions.openSummon() : this.actions.chooseBuilding(summon)));
    // The summoning circle on the map shows the same text.
    if (!this.summonOpen) {
      const lock = icon("lock");
      lock.classList.add("dock-lock");
      item.classList.add("is-locked");
      item.append(lock, el("span", "dock-note", STRINGS.floor(SUMMON_OPENS)));
    }
    return item;
  }

  private get summonOpen(): boolean {
    return this.save.highestFloor >= SUMMON_OPENS;
  }

  private chooseTower(): void {
    this.actions.chooseBuilding(BUILDINGS.find((b) => b.id === "tower_gate")!);
  }

  private buildAuto(): void {
    const head = press("auto-head", [this.autoTitle, this.autoCount], () => {
      const folded = this.auto.classList.toggle("is-folded");
      head.setAttribute("aria-expanded", String(!folded));
    });
    head.setAttribute("aria-expanded", "true");
    head.title = STRINGS.fold;
    const bar = el("span", "gain-bar");
    bar.append(this.autoFill);
    this.autoButtons.append(this.watch, this.stop, this.summary);
    this.auto.append(head, bar, this.autoTime, this.autoButtons);
    this.auto.setAttribute("aria-label", STRINGS.autoRepeat);
  }

  // Hiding the interface

  get clean(): boolean {
    return this.root.classList.contains("is-clean");
  }

  setClean(clean: boolean): void {
    if (clean) this.actions.closePanel();
    this.root.classList.toggle("is-clean", clean);
    this.restore.hidden = !clean;
  }

  // Panels

  private show(open: Open, title: string, body: Node[], side: "right" | "left" | "centre"): void {
    this.opener = document.activeElement instanceof HTMLElement && !this.panel.contains(document.activeElement) ? document.activeElement : null;
    this.opened = open;
    this.panel.className = `panel is-${side}`;
    this.panel.replaceChildren(el("h2", "panel-title", title), ...body);
    this.panel.tabIndex = 0;
    this.panel.setAttribute("aria-label", title);
    this.panel.hidden = false;
    this.hint.hidden = true;
  }

  private closeButton(): HTMLButtonElement {
    return press("panel-close", STRINGS.close, () => this.actions.closePanel());
  }

  open(building: Building): void {
    if (building.id === "tower_gate") return this.openTower();
    if (building.id === "infirmary") return this.openInfirmary(Date.now());
    const text = BUILDING_TEXT[building.id];
    // The summoning circle sits where panels normally open.
    if (building.id !== "summon") return this.show({ kind: "building", building }, text.name, [el("p", "panel-text", text.summary), el("p", "panel-note", STRINGS.notOpen), this.closeButton()], "right");
    const buttons = el("div", "panel-buttons");
    if (this.summonOpen) buttons.append(press("panel-main", STRINGS.openSummon, () => this.actions.openSummon()));
    buttons.append(this.closeButton());
    this.show({ kind: "building", building }, text.name, [el("p", "panel-text", text.summary), el("p", "panel-note", this.summonOpen ? STRINGS.shards(this.save.shards) : STRINGS.summonLocked(SUMMON_OPENS)), buttons], "left");
  }

  /** Who rests, and for how long. */
  private openInfirmary(now: number): void {
    const list = el("ul", "ward");
    for (const id of this.save.resting(now)) {
      const left = this.save.restLeft(id, now);
      const row = el("li", "ward-bed");
      const text = el("span", "ward-text");
      const time = el("span", "ward-time", STRINGS.restLeft(STRINGS.duration(left)));
      const bar = el("span", "gain-bar");
      const fill = el("span", "gain-fill");
      bar.append(fill);
      text.append(el("b", "", firstName(id)), time, bar);
      row.append(picture("gain-face", this.artUrl(heroArt(id).portrait)), text);
      list.append(row);
      const whole = infirmarySeconds(this.save.hero(id).level, 1);
      this.beds.set(id, () => {
        const rest = this.save.restLeft(id, Date.now());
        setText(time, STRINGS.restLeft(STRINGS.duration(rest)));
        fill.style.width = `${Math.max(0, Math.min(100, (1 - rest / whole) * 100))}%`;
      });
    }
    const empty = list.childElementCount === 0;
    for (const tick of this.beds.values()) tick();
    this.show({ kind: "building", building: BUILDINGS.find((b) => b.id === "infirmary")! }, BUILDING_TEXT.infirmary.name, [el("p", "panel-text", BUILDING_TEXT.infirmary.summary), empty ? el("p", "panel-note", STRINGS.everyoneWell) : list, this.closeButton()], "right");
  }

  /** The count on the sign, and the clocks in an open ward. */
  private updateInfirmary(now: number): void {
    const resting = this.save.resting(now);
    const key = resting.join();
    if (key !== this.wardKey) {
      this.wardKey = key;
      this.beds.clear();
      const sign = this.signs.get("infirmary")!;
      sign.replaceChildren(BUILDING_TEXT.infirmary.name, ...(resting.length > 0 ? [el("span", "sign-count", String(resting.length))] : []));
      if (this.activeBuildingId === "infirmary") this.openInfirmary(now);
    }
    if (this.activeBuildingId === "infirmary") for (const tick of this.beds.values()) tick();
  }

  private openTower(): void {
    const body = towerPanel(this.save, this.towerFloor, (floor) => {
      this.towerFloor = floor;
      this.openTower();
    }, { enter: (floor) => this.actions.enterTower(floor), repeat: (floor, battles) => this.actions.repeat(floor, battles), editFormation: () => this.actions.editFormation() });
    this.show({ kind: "tower" }, BUILDING_TEXT.tower_gate.name, [body, this.closeButton()], "right");
  }

  openSummary(): void {
    const run = this.save.auto;
    if (!run || run.state.stop === null) return;
    const wins = run.state.battles.filter((b) => b.outcome === "win").length;
    const gains = autoGains(run);
    const banner = levelBanner(gains);
    const found = rewardTiles(null, run.found, this.artUrl, run.materials ?? {});
    const body = [
      el("p", "panel-text", STRINGS.stopReason[run.state.stop satisfies AutoStop]),
      el("p", "panel-note", STRINGS.autoTotals(run.state.battles.length, run.plan.requested, wins, run.state.battles.length - wins, STRINGS.duration(run.state.endTick! / TICKS_PER_SECOND))),
      ...(banner ? [banner] : []),
      ...(found ? [found] : []),
      gainList(gains, this.artUrl),
      press("panel-main", STRINGS.done, () => {
        this.save.dismissAuto();
        this.actions.closePanel();
      }),
    ];
    this.show({ kind: "summary" }, `${STRINGS.autoRepeat} · ${STRINGS.floor(run.plan.floor)}`, body, "centre");
  }

  close(): void {
    const hadFocus = this.panel.contains(document.activeElement);
    this.opened = null;
    this.panel.hidden = true;
    if (hadFocus) this.opener?.focus();
  }

  dismissHint(): void {
    this.hint.hidden = true;
  }

  get activeBuildingId(): string | null {
    if (this.opened?.kind === "building") return this.opened.building.id;
    return this.opened?.kind === "tower" ? "tower_gate" : null;
  }

  update(camera: Camera, hoveredId: string | null, now: number): void {
    for (const b of BUILDINGS) {
      const sign = this.signs.get(b.id)!;
      const at = camera.toScreen(b.sign);
      sign.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
      sign.classList.toggle("is-active", b.id === this.activeBuildingId || b.id === hoveredId);
    }
    setText(this.floor, STRINGS.highestFloor(this.save.highestFloor));
    setText(this.gold, this.save.gold.toLocaleString("en-US"));
    this.updateInfirmary(now);
    this.updateAuto(now);
  }

  /** Levels and the tower's choices change when a battle ends, so an open panel is drawn again. */
  private refreshPanel(): void {
    const key = `${this.save.auto?.state.battles.length}/${this.save.auto?.state.stop}/${this.save.autoActive}/${this.save.squadReady()}`;
    if (key === this.shownKey) return;
    this.shownKey = key;
    if (this.opened?.kind === "tower") this.openTower();
  }

  private updateAuto(now: number): void {
    const run = this.save.auto;
    this.refreshPanel();
    this.auto.hidden = !run;
    if (!run) return;
    const { state, plan } = run;
    const done = state.battles.length;
    const ended = state.stop !== null;
    setText(this.autoTitle, `${STRINGS.autoRepeat} · ${STRINGS.floor(plan.floor)}`);
    setText(this.autoCount, `${done} / ${plan.requested}`);
    this.autoFill.style.width = `${(done / plan.requested) * 100}%`;
    setText(this.autoTime, ended ? STRINGS.stopReason[state.stop!] : state.stopAtTick !== null ? STRINGS.stopping : STRINGS.timeLeft(STRINGS.duration(secondsLeft(run, now))));
    this.watch.hidden = ended;
    this.stop.hidden = ended || state.stopAtTick !== null;
    this.summary.hidden = !ended;
  }
}

export function showNotice(root: HTMLElement, title: string, help: string): void {
  const box = el("div", "notice");
  box.setAttribute("role", "alert");
  box.append(el("h1", "notice-title", title), el("p", "notice-text", help));
  root.replaceChildren(box);
}
