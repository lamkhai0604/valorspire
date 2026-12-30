import { GEAR_LINES, GEAR_SLOTS, MAX_PLUS, canWear, enhanceCost, gearBonus, gearLine, gearName, gearScore, gearStats, placeholderData, salvageGold, type GearDrop, type GearLineId, type GearSlot, MATERIALS, MATERIAL_IDS } from "@valorspire/game-data";
import type { StatBonus } from "@valorspire/sim";
import type { OwnedGear, Save } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { el, picture, press } from "../ui/dom.ts";
import { firstName, heroArt, rarityBadge } from "../ui/gains.ts";
import { gearTile } from "../ui/gear-art.ts";
import { changesLook, lookPreview } from "../ui/look-preview.ts";
import { HERO_PROFILES, shownStats } from "../ui/hero-card.ts";
import { icon } from "../ui/icons.ts";
import { paperArt } from "../ui/paper-art.ts";
import { HERO_CLASS_TEXT, STRINGS } from "../ui/strings.ts";
import type { Screen, Stage } from "./screen.ts";

const statLine = (stats: StatBonus) => (Object.entries(stats) as Array<[keyof StatBonus, number]>).map(([stat, value]) => `+${value} ${STRINGS.gearStats[stat]}`).join(" · ");

/** Three slots per hero, the bag of what fits, and what a change does to the hero's stats before it is made. */
export class EquipScreen implements Screen {
  private readonly save: Save;
  private readonly artUrl: (file: string) => string;
  private readonly actions: { leave(): void };
  private readonly root = el("main", "heroes equip");
  private readonly list = el("nav", "heroes-list");
  private readonly stage = el("section", "heroes-stage");
  private readonly info = el("section", "heroes-info");
  private readonly listeners = new AbortController();
  private readonly owned: string[];
  private hero: string;
  private slot: GearSlot = "weapon";
  /** The Materials tab is open instead of a slot. */
  private showsMaterials = false;
  private chosen: number | null = null;
  /** Salvage was pressed once and waits for the second press. */
  private salvaging = false;
  private shownKey = "";

  constructor(stage: Stage, save: Save, hero: string | null, actions: { leave(): void }) {
    this.save = save;
    this.artUrl = stage.artUrl;
    this.actions = actions;
    this.owned = [...save.lineup, ...save.reserve].filter((id) => id in HERO_FOR_TEMPLATE).sort();
    this.hero = hero ?? this.owned[0]!;
    this.list.setAttribute("aria-label", STRINGS.heroes);
    this.root.append(this.list, this.stage, this.info);
    stage.hudRoot.append(this.root);
    stage.app.canvas.style.cursor = "default";
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.salvaging) this.change(() => (this.salvaging = false));
      else actions.leave();
    }, { signal: this.listeners.signal });
    this.pickDefault();
    this.draw();
  }

  /** Draws again after a choice, and keeps the keyboard and the bag's scroll where they were. */
  private change(action: () => void): void {
    const key = document.activeElement?.getAttribute("data-key");
    const scroll = this.info.querySelector(".gear-bag")?.scrollTop ?? 0;
    action();
    this.draw();
    const bag = this.info.querySelector(".gear-bag");
    if (bag) bag.scrollTop = scroll;
    if (key) (this.root.querySelector<HTMLElement>(`[data-key="${key}"]:not(:disabled)`) ?? this.root.querySelector<HTMLElement>(`[data-key="tab-${this.slot}"]`))?.focus();
  }

  private key<T extends HTMLElement>(node: T, key: string): T {
    node.dataset.key = key;
    return node;
  }

  private get template() {
    return placeholderData.heroes[this.hero]!;
  }

  /** What fits this hero in this slot, best first. */
  private get bag(): OwnedGear[] {
    return this.save.gear.filter((g) => gearLine(g).slot === this.slot && canWear(this.template.role, g)).sort((a, b) => gearScore(this.template, b) - gearScore(this.template, a) || a.id - b.id);
  }

  private pickDefault(): void {
    this.salvaging = false;
    this.chosen = (this.save.worn(this.hero, this.slot) ?? this.bag[0])?.id ?? null;
  }

  private stateKey(): string {
    return `${this.save.autoActive}/${this.save.gear.length}/${this.save.gold}`;
  }

  private draw(): void {
    this.shownKey = this.stateKey();
    this.drawList();
    this.drawStage();
    this.drawInfo();
  }

  private drawList(): void {
    const cards = this.owned.map((id) => {
      const text = el("span", "heroes-card-text");
      const filled = GEAR_SLOTS.filter((slot) => this.save.worn(id, slot)).length;
      text.append(el("b", "", firstName(id)), el("small", "", HERO_CLASS_TEXT[HERO_FOR_TEMPLATE[id]!]), el("small", "", STRINGS.slotsFilled(filled)));
      const card = press("heroes-card", [picture(`heroes-face is-${placeholderData.heroes[id]!.rarity}`, this.artUrl(heroArt(id).portrait)), text], () => this.change(() => {
        this.hero = id;
        this.pickDefault();
      }));
      card.setAttribute("aria-pressed", String(id === this.hero));
      return this.key(card, `hero-${id}`);
    });
    const test = press("equip-test", STRINGS.testGear, () => this.change(() => {
      const lines = Object.keys(GEAR_LINES) as GearLineId[];
      const any = <T,>(from: readonly T[]) => from[Math.floor(Math.random() * from.length)]!;
      this.save.addTestGear(Array.from({ length: 3 }, (): GearDrop => ({ line: any(lines), rarity: any(["common", "common", "rare", "rare", "epic"] as const) })), 200);
      this.chosen ??= this.bag[0]?.id ?? null;
    }));
    this.list.replaceChildren(el("h1", "heroes-title", STRINGS.equipment), ...cards, this.key(test, "test"), this.key(press("panel-close heroes-back", STRINGS.back, () => this.actions.leave()), "back"));
  }

  private drawStage(): void {
    const hero = HERO_FOR_TEMPLATE[this.hero]!;
    if (this.stage.dataset.hero !== this.hero) {
      this.stage.dataset.hero = this.hero;
      this.stage.style.background = HERO_PROFILES[hero].tint;
      const art = el("div", "heroes-art");
      this.stage.replaceChildren(el("div", "heroes-arch"), art, el("div", "equip-slots"), el("div", "heroes-plate"));
      const name = heroArt(this.hero).name;
      paperArt(this.artUrl(HERO_PROFILES[hero].art)).then(
        (canvas) => {
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", name);
          if (this.stage.contains(art)) art.replaceChildren(canvas);
        },
        () => art.replaceChildren(picture("heroes-fallback", this.artUrl(heroArt(this.hero).portrait))),
      );
    }
    const slots = GEAR_SLOTS.map((slot) => {
      const item = this.save.worn(this.hero, slot);
      const button = press("equip-slot", [gearTile(slot, item), el("span", "", STRINGS.slots[slot])], () => this.change(() => this.openSlot(slot)));
      button.setAttribute("aria-label", `${STRINGS.slots[slot]}: ${item ? this.nameOf(item) : STRINGS.emptySlot}`);
      button.setAttribute("aria-pressed", String(slot === this.slot));
      return this.key(button, `slot-${slot}`);
    });
    this.stage.querySelector(".equip-slots")!.replaceChildren(...slots);
    const text = el("div", "");
    const { level } = this.save.hero(this.hero);
    text.append(el("h2", "heroes-name", heroArt(this.hero).name), el("p", "", `${HERO_CLASS_TEXT[hero]} · ${STRINGS.level(level)}`));
    const best = press("panel-main", STRINGS.equipBest, () => this.change(() => {
      this.save.wearBest(this.hero);
      this.pickDefault();
    }));
    best.disabled = this.save.isAway(this.hero);
    this.stage.querySelector(".heroes-plate")!.replaceChildren(text, this.key(best, "best"));
  }

  private openSlot(slot: GearSlot): void {
    this.showsMaterials = false;
    this.slot = slot;
    this.pickDefault();
  }

  private nameOf(item: OwnedGear): string {
    return item.plus > 0 ? `${gearName(item)} +${item.plus}` : gearName(item);
  }

  private drawInfo(): void {
    const tabs = el("div", "heroes-tabs");
    tabs.setAttribute("role", "tablist");
    for (const slot of GEAR_SLOTS) {
      const button = press("heroes-tab", STRINGS.slots[slot], () => this.change(() => this.openSlot(slot)));
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(slot === this.slot && !this.showsMaterials));
      tabs.append(this.key(button, `tab-${slot}`));
    }
    const goods = press("heroes-tab", STRINGS.materialsTitle, () => this.change(() => (this.showsMaterials = true)));
    goods.setAttribute("role", "tab");
    goods.setAttribute("aria-selected", String(this.showsMaterials));
    tabs.append(this.key(goods, "tab-materials"));
    const purse = el("span", "equip-gold");
    purse.append(icon("gold"), el("span", "sr-only", STRINGS.gold), this.save.gold.toLocaleString("en-US"));
    tabs.append(purse);

    if (this.showsMaterials) return this.info.replaceChildren(tabs, this.materialsPanel());

    const { bag } = this;
    const grid = el("div", "gear-bag");
    grid.setAttribute("role", "tabpanel");
    if (bag.length === 0) grid.append(el("p", "heroes-place", STRINGS.bagEmpty(STRINGS.slots[this.slot])));
    for (const item of bag) {
      const text = el("span", "gear-text");
      text.append(el("b", "", this.nameOf(item)), el("small", "", statLine(gearStats(item))));
      if (item.wearer) text.append(el("small", item.wearer === this.hero ? "gear-worn is-here" : "gear-worn", item.wearer === this.hero ? STRINGS.wornNow : STRINGS.wornBy(firstName(item.wearer))));
      const card = press("gear-card", [gearTile(this.slot, item), text], () => this.change(() => {
        this.chosen = item.id;
        this.salvaging = false;
      }));
      card.setAttribute("aria-pressed", String(item.id === this.chosen));
      grid.append(this.key(card, `gear-${item.id}`));
    }
    const item = bag.find((g) => g.id === this.chosen);
    this.info.replaceChildren(tabs, grid, ...(item ? [this.detail(item)] : []));
  }

  /** What floors have paid in materials. Nothing spends them yet, and the note says so. */
  private materialsPanel(): HTMLElement {
    const box = el("section", "materials");
    box.setAttribute("role", "tabpanel");
    const bag = this.save.materials;
    const owned = MATERIAL_IDS.filter((id) => bag[id]);
    if (owned.length === 0) {
      box.append(el("p", "heroes-place", STRINGS.materialsEmpty));
      return box;
    }
    const list = el("ul", "");
    for (const id of owned) {
      const row = el("li", `reward-tile is-material is-${id}`);
      const text = el("span", "");
      text.append(el("b", "", STRINGS.materialCount(bag[id]!, MATERIALS[id].name)), el("small", "", STRINGS.materialUse(MATERIALS[id].use)));
      row.append(el("span", "reward-mark"), text);
      list.append(row);
    }
    box.append(list, el("p", "panel-note", STRINGS.materialsNote));
    return box;
  }

  /** The chosen piece, the stats before and after, and what can be done with it. */
  private detail(item: OwnedGear): HTMLElement {
    const { save } = this;
    const here = item.wearer === this.hero;
    const away = save.isAway(this.hero) || save.isAway(item.wearer);
    const box = el("section", "gear-detail");
    const title = el("div", "gear-title");
    const line = el("p", "", "");
    line.append(rarityBadge(item.rarity), ` ${statLine(gearStats(item))}`);
    title.append(el("h2", "", this.nameOf(item)), line);

    const { level, stars } = save.hero(this.hero);
    const worn = GEAR_SLOTS.flatMap((slot) => save.worn(this.hero, slot) ?? []);
    const others = worn.filter((g) => gearLine(g).slot !== this.slot);
    // For what is already worn, show what the next enhancement would add.
    const after = here ? (item.plus < MAX_PLUS ? [...others, { ...item, plus: item.plus + 1 }] : worn) : [...others, item];
    const now = shownStats(this.hero, level, stars, gearBonus(worn));
    const next = shownStats(this.hero, level, stars, gearBonus(after));
    const changes = el("div", "gear-changes");
    if (here && item.plus < MAX_PLUS) changes.append(el("b", "", `+${item.plus + 1}:`));
    now.forEach((stat, i) => {
      const to = next[i]!;
      if (to.value === stat.value) return;
      const change = el("span", to.value > stat.value ? "is-up" : "is-down");
      change.append(`${stat.name} ${stat.text} `, el("b", "", `→ ${to.text}`));
      changes.append(change);
    });
    if (changes.childElementCount === 0) changes.append(el("span", "", here ? STRINGS.fullyEnhanced : STRINGS.noChange));

    const buttons = el("div", "panel-buttons");
    const main = here ? press("panel-close", STRINGS.takeOff, () => this.change(() => save.takeOff(item.id))) : press("panel-main", STRINGS.equip, () => this.change(() => void save.wear(item.id, this.hero)));
    main.disabled = away;
    const enhance = press(here ? "panel-main" : "panel-close", item.plus < MAX_PLUS ? STRINGS.enhance(enhanceCost(item)) : STRINGS.fullyEnhanced, () => this.change(() => save.enhance(item.id)));
    enhance.disabled = !save.canEnhance(item.id);
    buttons.append(this.key(main, "wear"), this.key(enhance, "enhance"));
    if (item.wearer === null) {
      const salvage = press("result-leave", this.salvaging ? STRINGS.salvageSure : STRINGS.salvage(salvageGold(item)), () => this.change(() => {
        if (!this.salvaging) return void (this.salvaging = true);
        save.salvage(item.id);
        this.pickDefault();
      }));
      buttons.append(this.key(salvage, "salvage"));
    }
    box.append(gearTile(this.slot, item), title, changes, buttons);
    // Gear with a look: how the hero stands in battle now, and with this piece.
    // Worn piece: now, and taken off. Another piece: now, with whatever is worn there, and with this one instead.
    if (changesLook(this.hero, item)) box.append(lookPreview(this.hero, { label: STRINGS.lookNow, worn }, here ? { label: STRINGS.lookOff, worn: others } : { label: STRINGS.lookWith, worn: [...others, item] }, this.artUrl));
    if (away) box.append(el("p", "gear-away", STRINGS.gearAway));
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
