import { GEAR_LINES, GEAR_SLOTS, MATERIALS, MATERIAL_IDS, MAX_PLUS, canWear, enhanceCost, gearBonus, gearLine, gearName, gearStats, placeholderData, salvageGold, type GearDrop, type GearLineId, type GearSlot } from "@valorspire/game-data";
import type { StatBonus } from "@valorspire/sim";
import type { OwnedGear, Save } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { armory, type GearKind, type GearPlace } from "../ui/armory.ts";
import { el, picture, press } from "../ui/dom.ts";
import { firstName, heroArt, rarityBadge } from "../ui/gains.ts";
import { gearTile } from "../ui/gear-art.ts";
import { shownStats } from "../ui/hero-card.ts";
import { icon } from "../ui/icons.ts";
import { rewardArt } from "../ui/reward-art.ts";
import { STRINGS } from "../ui/strings.ts";
import type { Screen, Stage } from "./screen.ts";

const statLines = (stats: StatBonus): string[] => (Object.entries(stats) as Array<[keyof StatBonus, number]>).map(([stat, value]) => `+${value} ${STRINGS.gearStats[stat]}`);
const KINDS = ["all", ...GEAR_SLOTS, "materials"] as const;
type Shelf = (typeof KINDS)[number];
const PLACES: readonly GearPlace[] = ["anywhere", "bag", "worn"];

/**
 * The armory: everything the player owns, item first. Heroes is about one hero;
 * here a hero is only the small answer to "who should wear this?".
 * Design: ai-workspace valorspire/Plan/HEROES-AND-EQUIPMENT-SCREENS-v0.1.md.
 */
export class EquipScreen implements Screen {
  private readonly save: Save;
  private readonly artUrl: (file: string) => string;
  private readonly actions: { leave(): void };
  private readonly root = el("main", "armory");
  private readonly head = el("header", "armory-head");
  private readonly people = el("nav", "armory-people");
  private readonly shelf = el("section", "armory-shelf");
  private readonly detail = el("section", "armory-detail");
  private readonly listeners = new AbortController();
  private readonly owned: string[];
  /** Whose gear it is about, or null to look at everything. */
  private hero: string | null;
  private kind: Shelf = "all";
  private place: GearPlace = "anywhere";
  private chosen: number | null = null;
  /** A press that cannot be taken back, or that takes gear from someone else, waits for a second one. */
  private asking: "salvage" | "transfer" | null = null;
  private shownKey = "";

  constructor(stage: Stage, save: Save, hero: string | null, actions: { leave(): void }) {
    this.save = save;
    this.artUrl = stage.artUrl;
    this.actions = actions;
    this.owned = [...save.lineup, ...save.reserve].filter((id) => id in HERO_FOR_TEMPLATE).sort();
    this.hero = hero;
    this.people.setAttribute("aria-label", STRINGS.heroes);
    this.detail.setAttribute("aria-live", "polite");
    this.root.append(this.head, this.people, this.shelf, this.detail);
    stage.hudRoot.append(this.root);
    stage.app.canvas.style.cursor = "default";
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.asking) this.change(() => (this.asking = null));
      else if (this.chosen !== null) this.change(() => (this.chosen = null));
      else actions.leave();
    }, { signal: this.listeners.signal });
    this.draw();
  }

  /** Draws again after a choice, and keeps the keyboard and the scroll where they were. */
  private change(action: () => void): void {
    const key = document.activeElement?.getAttribute("data-key");
    const { scrollTop } = this.shelf;
    const view = `${this.kind}/${this.place}/${this.hero}`;
    const { scrollLeft } = this.people;
    action();
    this.draw();
    // Another shelf starts at its top, unless the change came from the open item.
    this.shelf.scrollTop = view === `${this.kind}/${this.place}/${this.hero}` || this.chosen !== null ? scrollTop : 0;
    this.people.scrollLeft = scrollLeft;
    if (key) (this.root.querySelector<HTMLElement>(`[data-key="${key}"]:not(:disabled)`) ?? this.root.querySelector<HTMLElement>(`[data-key="gear-${this.chosen}"]`))?.focus({ preventScroll: true });
  }

  private key<T extends HTMLElement>(node: T, key: string): T {
    node.dataset.key = key;
    return node;
  }

  private stateKey(): string {
    return `${this.save.autoActive}/${this.save.gear.length}/${this.save.gold}/${JSON.stringify(this.save.materials)}`;
  }

  private draw(): void {
    this.shownKey = this.stateKey();
    this.drawHead();
    this.drawPeople();
    this.drawShelf();
    this.drawDetail();
  }

  private nameOf(item: OwnedGear): string {
    return item.plus > 0 ? `${gearName(item)} +${item.plus}` : gearName(item);
  }

  private drawHead(): void {
    const tabs = el("div", "armory-tabs");
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", STRINGS.equipment);
    for (const kind of KINDS) {
      const label = kind === "all" ? STRINGS.allGear : kind === "materials" ? STRINGS.materialsTitle : STRINGS.slots[kind];
      const tab = press("armory-tab", label, () => this.change(() => {
        this.kind = kind;
        this.chosen = null;
        this.asking = null;
      }));
      tab.setAttribute("aria-pressed", String(kind === this.kind));
      tabs.append(this.key(tab, `tab-${kind}`));
    }
    const purse = el("span", "armory-gold");
    purse.append(icon("gold"), el("span", "sr-only", STRINGS.gold), this.save.gold.toLocaleString("en-US"));
    this.head.replaceChildren(el("h1", "armory-title", STRINGS.equipment), tabs, purse, this.key(press("armory-back", STRINGS.back, () => this.actions.leave()), "back"));
  }

  private choose(hero: string | null, slot: GearSlot | null = null): void {
    this.hero = hero;
    this.asking = null;
    if (slot) {
      this.kind = slot;
      this.chosen = this.save.worn(hero!, slot)?.id ?? null;
    } else if (this.kind === "materials") this.kind = "all";
  }

  /** Small faces to look at one hero's gear, and the three places that hero can fill. */
  private drawPeople(): void {
    const everyone = press("armory-person", STRINGS.everyone, () => this.change(() => this.choose(null)));
    everyone.setAttribute("aria-pressed", String(this.hero === null));
    const faces = this.owned.map((id) => {
      const face = press("armory-person", [picture("", this.artUrl(heroArt(id).portrait)), el("span", "", firstName(id))], () => this.change(() => this.choose(id === this.hero ? null : id)));
      face.setAttribute("aria-pressed", String(id === this.hero));
      return this.key(face, `hero-${id}`);
    });
    this.people.replaceChildren(this.key(everyone, "hero-all"), ...faces);
  }

  /** What the chosen hero wears, and the one press that dresses them. */
  private outfit(hero: string): HTMLElement {
    const outfit = el("div", "armory-outfit");
    outfit.append(el("h2", "", firstName(hero)));
    for (const slot of GEAR_SLOTS) {
      const item = this.save.worn(hero, slot);
      const button = press("armory-slot", [gearTile(slot, item)], () => this.change(() => this.choose(hero, slot)));
      button.setAttribute("aria-label", `${STRINGS.slots[slot]}: ${item ? this.nameOf(item) : STRINGS.emptySlot}`);
      button.title = button.getAttribute("aria-label")!;
      button.setAttribute("aria-pressed", String(this.kind === slot));
      outfit.append(this.key(button, `slot-${slot}`));
    }
    const best = press("panel-main", STRINGS.equipBest, () => this.change(() => {
      this.save.wearBest(hero);
      this.asking = null;
    }));
    best.disabled = this.save.isAway(hero);
    outfit.append(this.key(best, "best"));
    return outfit;
  }

  private drawShelf(): void {
    if (this.kind === "materials") return this.drawMaterials();
    const bar = el("div", "armory-filter");
    bar.setAttribute("role", "group");
    for (const place of PLACES) {
      const chip = press("armory-chip", STRINGS.gearPlaces[place], () => this.change(() => (this.place = place)));
      chip.setAttribute("aria-pressed", String(place === this.place));
      bar.append(this.key(chip, `place-${place}`));
    }
    const items = armory(this.save.gear, { kind: this.kind as GearKind, place: this.place, hero: this.hero });
    bar.append(el("span", "armory-count", STRINGS.gearCount(items.length)));
    const grid = el("div", "armory-grid");
    for (const item of items) {
      const card = press(`armory-card is-${item.rarity}`, [gearTile(gearLine(item).slot, item), el("b", "", gearName(item)), el("small", "", STRINGS.rarity[item.rarity])], () => this.change(() => {
        this.chosen = item.id;
        this.asking = null;
      }));
      if (item.wearer) {
        const face = picture("armory-wearer", this.artUrl(heroArt(item.wearer).portrait));
        face.alt = STRINGS.wornBy(firstName(item.wearer));
        face.title = face.alt;
        card.append(face);
      }
      card.setAttribute("aria-pressed", String(item.id === this.chosen));
      grid.append(this.key(card, `gear-${item.id}`));
    }
    if (items.length === 0) grid.append(el("p", "armory-empty", this.save.gear.length === 0 ? STRINGS.noGear : STRINGS.noGearHere));
    // TEST BUILD ONLY.
    const test = press("equip-test", STRINGS.testGear, () => this.change(() => {
      const lines = Object.keys(GEAR_LINES) as GearLineId[];
      const any = <T,>(from: readonly T[]) => from[Math.floor(Math.random() * from.length)]!;
      this.save.addTestGear(Array.from({ length: 3 }, (): GearDrop => ({ line: any(lines), rarity: any(["common", "common", "rare", "rare", "epic"] as const) })), 200);
    }));
    this.shelf.replaceChildren(...(this.hero ? [this.outfit(this.hero)] : []), bar, grid, this.key(test, "test"));
  }

  /** What floors have paid in materials. Nothing spends them yet, and the note says so. */
  private drawMaterials(): void {
    const bag = this.save.materials;
    const grid = el("div", "armory-grid");
    for (const id of MATERIAL_IDS.filter((m) => bag[m])) {
      const card = el("div", "armory-card is-material");
      card.append(rewardArt(id), el("b", "", STRINGS.materialCount(bag[id]!, MATERIALS[id].name)), el("small", "", STRINGS.materialUse(MATERIALS[id].use)));
      grid.append(card);
    }
    const none = grid.childElementCount === 0;
    this.shelf.replaceChildren(none ? el("p", "armory-empty", STRINGS.materialsEmpty) : grid, el("p", "armory-note", STRINGS.materialsNote));
  }

  /** The chosen piece: what it is, who can wear it, what it would change, and what can be done with it. */
  private drawDetail(): void {
    const item = this.kind === "materials" ? undefined : this.save.gear.find((g) => g.id === this.chosen);
    this.root.classList.toggle("has-detail", item !== undefined);
    if (!item) {
      this.detail.replaceChildren(el("p", "armory-empty", this.kind === "materials" ? "" : STRINGS.chooseGear));
      return;
    }
    const { save } = this;
    const { slot } = gearLine(item);
    const close = press("armory-close", "×", () => this.change(() => (this.chosen = null)));
    close.setAttribute("aria-label", STRINGS.close);
    const title = el("div", "armory-name");
    title.append(el("h2", "", this.nameOf(item)), rarityBadge(item.rarity), el("p", "", statLines(gearStats(item)).join(" · ")));
    const top = el("div", "armory-piece");
    top.append(gearTile(slot, item), title);

    const fits = this.owned.filter((id) => canWear(placeholderData.heroes[id]!.role, item));
    const wearers = el("div", "armory-fits");
    wearers.append(el("h3", "", fits.length > 0 ? STRINGS.whoWears : STRINGS.nobodyFits));
    for (const id of fits) {
      const face = press("armory-fit", [picture("", this.artUrl(heroArt(id).portrait)), el("span", "", firstName(id))], () => this.change(() => {
        this.hero = id;
        this.asking = null;
      }));
      if (item.wearer === id) face.append(el("small", "", STRINGS.wornNow));
      face.setAttribute("aria-pressed", String(id === this.hero));
      wearers.append(this.key(face, `fit-${id}`));
    }

    const body: HTMLElement[] = [top, wearers];
    const buttons = el("div", "panel-buttons");
    const hero = this.hero && fits.includes(this.hero) ? this.hero : null;
    const here = item.wearer !== null && item.wearer === hero;
    if (hero) {
      body.splice(1, 0, this.changes(item, hero, here));
      if (!here) {
        const from = item.wearer;
        const main = press("panel-main", from && this.asking === "transfer" ? STRINGS.takeFrom(firstName(from)) : STRINGS.equipOn(firstName(hero)), () => this.change(() => {
          if (from && this.asking !== "transfer") return void (this.asking = "transfer");
          save.wear(item.id, hero);
          this.asking = null;
        }));
        main.disabled = save.isAway(hero) || save.isAway(item.wearer);
        buttons.append(this.key(main, "wear"));
      }
    }
    if (item.wearer && (here || !hero)) {
      const off = press("armory-plain", STRINGS.takeOff, () => this.change(() => save.takeOff(item.id)));
      off.disabled = save.isAway(item.wearer);
      buttons.append(this.key(off, "wear"));
    }
    const full = item.plus >= MAX_PLUS;
    const enhance = press(here ? "panel-main" : "armory-plain", full ? STRINGS.fullyEnhanced : STRINGS.enhance(enhanceCost(item)), () => this.change(() => save.enhance(item.id)));
    enhance.disabled = !save.canEnhance(item.id);
    buttons.append(this.key(enhance, "enhance"));
    if (item.wearer === null) {
      const salvage = press("armory-plain is-risky", this.asking === "salvage" ? STRINGS.salvageSure : STRINGS.salvage(salvageGold(item)), () => this.change(() => {
        if (this.asking !== "salvage") return void (this.asking = "salvage");
        save.salvage(item.id);
        this.asking = null;
        this.chosen = null;
      }));
      buttons.append(this.key(salvage, "salvage"));
    }
    body.push(buttons);
    if (save.isAway(item.wearer) || (hero && save.isAway(hero))) body.push(el("p", "armory-note", STRINGS.gearAway));
    else if (!full && save.gold < enhanceCost(item)) body.push(el("p", "armory-note", STRINGS.needsGold(enhanceCost(item) - save.gold)));
    this.detail.replaceChildren(this.key(close, "close"), ...body);
  }

  /** The hero's stats now and with this piece. For what is already worn: what the next enhancement would add. */
  private changes(item: OwnedGear, hero: string, here: boolean): HTMLElement {
    const { slot } = gearLine(item);
    const { level, stars } = this.save.hero(hero);
    const worn = GEAR_SLOTS.flatMap((s) => this.save.worn(hero, s) ?? []);
    const old = worn.find((g) => gearLine(g).slot === slot);
    const others = worn.filter((g) => g !== old);
    const after = here ? [...others, { ...item, plus: Math.min(MAX_PLUS, item.plus + 1) }] : [...others, item];
    const now = shownStats(hero, level, stars, gearBonus(worn));
    const next = shownStats(hero, level, stars, gearBonus(after));
    const box = el("div", "armory-changes");
    box.append(el("h3", "", here ? STRINGS.afterEnhance(Math.min(MAX_PLUS, item.plus + 1)) : old ? STRINGS.insteadOf(firstName(hero), this.nameOf(old)) : STRINGS.onHero(firstName(hero))));
    now.forEach((stat, i) => {
      const to = next[i]!;
      if (to.value === stat.value) return;
      const row = el("p", to.value > stat.value ? "is-up" : "is-down");
      row.append(el("span", "", stat.name), el("span", "", `${stat.text} →`), el("b", "", to.text));
      box.append(row);
    });
    if (box.childElementCount === 1) box.append(el("p", "", here ? STRINGS.fullyEnhanced : STRINGS.noChange));
    return box;
  }

  update(): void {
    // A batch may end, or bring gear home, while the player looks.
    this.save.tickAuto(Date.now());
    if (this.shownKey !== this.stateKey()) this.change(() => {});
  }

  resize(): void {}

  destroy(): void {
    this.listeners.abort();
    this.root.remove();
  }
}
