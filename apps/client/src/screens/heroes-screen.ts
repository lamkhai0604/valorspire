import { GEAR_SLOTS, gainXp, gearName, levelCap, nextStar, placeholderData, xpToNext } from "@valorspire/game-data";
import type { Save } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { el, picture, press } from "../ui/dom.ts";
import { firstName, heroArt, xpBar, xpText, rarityBadge } from "../ui/gains.ts";
import { HERO_PROFILES, shownSkills, shownStats, type ShownSkill, type ShownStat } from "../ui/hero-card.ts";
import { gearTile } from "../ui/gear-art.ts";
import { skillIcon } from "../ui/icons.ts";
import { paperArt } from "../ui/paper-art.ts";
import { HERO_CLASS_TEXT, STRINGS } from "../ui/strings.ts";
import type { HeroId } from "../world/heroes.ts";
import type { Screen, Stage } from "./screen.ts";

const TABS = ["stats", "skills", "story"] as const;
type Tab = (typeof TABS)[number];
const stars = (n: number) => "★".repeat(n);

export interface HeroesActions {
  leave(): void;
  formation(templateId: string): void;
  equip(templateId: string): void;
  find(hero: HeroId): void;
}

/** Every hero in full: large art, stats, skills and story, and ascension with its gains shown before Souls are spent. */
export class HeroesScreen implements Screen {
  private readonly save: Save;
  private readonly artUrl: (file: string) => string;
  private readonly actions: HeroesActions;
  private readonly root = el("main", "heroes");
  private readonly list = el("nav", "heroes-list");
  private readonly stage = el("section", "heroes-stage");
  private readonly info = el("section", "heroes-info");
  private readonly listeners = new AbortController();
  private readonly owned: string[];
  private chosen: string;
  private tab: Tab = "stats";
  /** The next star is shown as if it were already reached. */
  private preview = false;
  private shownKey = "";

  constructor(stage: Stage, save: Save, chosen: string | null, actions: HeroesActions) {
    this.save = save;
    this.artUrl = stage.artUrl;
    this.actions = actions;
    this.owned = [...save.lineup, ...save.reserve].filter((id) => id in HERO_FOR_TEMPLATE).sort();
    this.chosen = chosen ?? this.owned[0]!;
    this.list.setAttribute("aria-label", STRINGS.heroes);
    this.root.append(this.list, this.stage, this.info);
    stage.hudRoot.append(this.root);
    stage.app.canvas.style.cursor = "default";
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.preview) this.change(() => (this.preview = false));
      else actions.leave();
    }, { signal: this.listeners.signal });
    this.draw();
  }

  /** Draws again after a choice, and keeps the keyboard where it was. */
  private change(action: () => void): void {
    const key = document.activeElement?.getAttribute("data-key");
    action();
    this.draw();
    if (key) (this.root.querySelector<HTMLElement>(`[data-key="${key}"]:not(:disabled)`) ?? this.root.querySelector<HTMLElement>(".heroes-actions button:last-child:not(:disabled)"))?.focus();
  }

  private key<T extends HTMLElement>(node: T, key: string): T {
    node.dataset.key = key;
    return node;
  }

  private draw(): void {
    const { autoActive } = this.save;
    this.shownKey = `${autoActive}/${this.owned.map((id) => `${this.save.hero(id).level}.${this.save.hero(id).xp}`).join()}`;
    this.drawList();
    this.drawStage();
    this.drawInfo();
  }

  private drawList(): void {
    const total = Object.keys(HERO_FOR_TEMPLATE).length;
    const cards = this.owned.map((id) => {
      const hero = this.save.hero(id);
      const text = el("span", "heroes-card-text");
      text.append(el("b", "", firstName(id)), el("small", "", HERO_CLASS_TEXT[HERO_FOR_TEMPLATE[id]!]), el("small", "", `${STRINGS.level(hero.level)} · ${stars(hero.stars)}`));
      const card = press("heroes-card", [picture(`heroes-face is-${placeholderData.heroes[id]!.rarity}`, this.artUrl(heroArt(id).portrait)), text], () => this.change(() => {
        this.chosen = id;
        this.preview = false;
      }));
      card.setAttribute("aria-pressed", String(id === this.chosen));
      if (this.save.canAscend(id)) card.append(el("span", "heroes-ready", STRINGS.ascend));
      return this.key(card, `hero-${id}`);
    });
    this.list.replaceChildren(el("h1", "heroes-title", STRINGS.heroes), el("p", "heroes-count", STRINGS.heroesJoined(this.owned.length, total)), ...cards);
    for (const id of Object.keys(HERO_FOR_TEMPLATE).filter((x) => !this.owned.includes(x))) {
      const text = el("span", "heroes-card-text");
      text.append(el("b", "", "???"), el("small", "", id === "H05" ? STRINGS.clearFloor(5) : STRINGS.callName));
      const locked = el("div", "heroes-card is-locked");
      locked.append(el("span", "heroes-face heroes-unknown", "?"), text);
      this.list.append(locked);
    }
    this.list.append(this.key(press("panel-close heroes-back", STRINGS.back, () => this.actions.leave()), "back"));
  }

  private drawStage(): void {
    const id = this.chosen;
    const hero = HERO_FOR_TEMPLATE[id]!;
    const profile = HERO_PROFILES[hero];
    const { stars: now } = this.save.hero(id);
    const shown = this.preview ? now + 1 : now;
    if (this.stage.dataset.hero !== id) {
      this.stage.dataset.hero = id;
      this.stage.style.background = profile.tint;
      const art = el("div", "heroes-art");
      this.stage.replaceChildren(el("div", "heroes-arch"), art, el("div", "heroes-plate"));
      paperArt(this.artUrl(profile.art)).then(
        (canvas) => {
          canvas.setAttribute("role", "img");
          canvas.setAttribute("aria-label", heroArt(id).name);
          if (this.stage.contains(art)) art.replaceChildren(canvas);
        },
        () => art.replaceChildren(picture("heroes-fallback", this.artUrl(heroArt(id).portrait))),
      );
    }
    const line = el("p", "", `${HERO_CLASS_TEXT[hero]} `);
    line.append(rarityBadge(placeholderData.heroes[id]!.rarity), " ");
    line.append(el("span", "heroes-stars", stars(shown)));
    const text = el("div", "");
    text.append(el("h2", "heroes-name", heroArt(id).name), line);
    this.stage.querySelector(".heroes-plate")!.replaceChildren(text, ...(this.save.restLeft(id) > 0 ? [el("span", "heroes-resting is-hurt", STRINGS.atInfirmary(STRINGS.duration(this.save.restLeft(id))))] : this.save.lineup.includes(id) ? [this.key(press("heroes-find", STRINGS.findOnMap, () => this.actions.find(hero)), "find")] : [el("span", "heroes-resting", STRINGS.inReserve)]));
  }

  private drawInfo(): void {
    const tabs = el("div", "heroes-tabs");
    tabs.setAttribute("role", "tablist");
    for (const tab of TABS) {
      const button = press("heroes-tab", STRINGS.heroTabs[tab], () => this.change(() => {
        this.tab = tab;
        this.preview = false;
      }));
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(tab === this.tab));
      tabs.append(this.key(button, `tab-${tab}`));
    }
    const body = el("div", "heroes-body");
    body.setAttribute("role", "tabpanel");
    body.append(...{ stats: () => this.stats(), skills: () => this.skills(), story: () => this.story() }[this.tab]());
    this.info.replaceChildren(tabs, body, this.ascension());
  }

  private stats(): Node[] {
    const id = this.chosen;
    const hero = this.save.hero(id);
    const after = this.preview ? this.afterAscension() : hero;
    const level = el("div", "heroes-level");
    level.append(el("b", "", after.level > hero.level ? `${STRINGS.level(hero.level)} → ${after.level}` : STRINGS.level(hero.level)), xpBar(hero.xp, hero.level), el("span", "", hero.level >= levelCap(hero.stars) ? xpText(hero.xp, hero.level, hero.stars) : `${hero.xp} / ${xpToNext(hero.level)} XP`));

    const bonus = this.save.bonus(id);
    const now = shownStats(id, hero.level, hero.stars, bonus);
    const next = shownStats(id, after.level, after.stars, bonus);
    // Bars compare with the best of the player's own heroes, so they stay useful at any level.
    const others = this.owned.map((x) => shownStats(x, this.save.hero(x).level, this.save.hero(x).stars, this.save.bonus(x)));
    const rows = now.map((stat: ShownStat, i) => {
      const best = Math.max(next[i]!.value, ...others.map((o) => o[i]!.value));
      const row = el("div", "heroes-stat");
      const track = el("span", "gain-bar");
      const fill = el("span", "gain-fill");
      fill.style.width = `${best > 0 ? (next[i]!.value / best) * 100 : 0}%`;
      track.append(fill);
      const value = el("span", "heroes-value", stat.text);
      if (next[i]!.value > stat.value) value.append(el("em", "", ` → ${next[i]!.text}`));
      row.append(el("b", "", stat.name), track, value);
      return row;
    });
    // Only a summary: what the hero wears is changed in the armory.
    const gear = el("div", "heroes-gear");
    for (const slot of GEAR_SLOTS) {
      const item = this.save.worn(id, slot);
      const tile = gearTile(slot, item);
      tile.title = item ? gearName(item) : `${STRINGS.slots[slot]}: ${STRINGS.emptySlot}`;
      tile.setAttribute("role", "img");
      tile.setAttribute("aria-label", tile.title);
      gear.append(tile);
    }
    gear.append(this.key(press("panel-close", STRINGS.manageGear, () => this.actions.equip(id)), "gear"));
    return [level, ...rows, gear, el("p", "heroes-place", HERO_PROFILES[HERO_FOR_TEMPLATE[id]!].place)];
  }

  private skills(): Node[] {
    const skills = shownSkills(this.chosen);
    const row = (skill: ShownSkill) => {
      const box = el("div", "heroes-skill");
      const title = el("b", "", skill.name);
      title.append(el("small", "", [skill.kind, skill.cooldown].filter(Boolean).join(" · ")));
      box.append(skillIcon(skill.icon), title, el("p", "", skill.text));
      return box;
    };
    return (["active", "passive", "talent"] as const).map((group) => {
      const section = el("section", "heroes-skills");
      section.append(el("h3", "", STRINGS.skillGroups[group]), ...skills.filter((s) => s.group === group).map(row));
      return section;
    });
  }

  private story(): Node[] {
    const hero = HERO_FOR_TEMPLATE[this.chosen]!;
    const { title, story, carries } = HERO_PROFILES[hero];
    const facts = el("dl", "heroes-facts");
    facts.append(el("dt", "", STRINGS.carries), el("dd", "", carries), el("dt", "", STRINGS.heroClass), el("dd", "", HERO_CLASS_TEXT[hero]));
    return [el("h3", "heroes-epithet", title), ...story.map((p) => el("p", "heroes-story", p)), facts];
  }

  private afterAscension(): { level: number; stars: number } {
    const hero = this.save.hero(this.chosen);
    const next = nextStar(hero.stars)!;
    return { level: gainXp(hero, 0, next.stars).level, stars: next.stars };
  }

  private ascension(): HTMLElement {
    const id = this.chosen;
    const hero = this.save.hero(id);
    const next = nextStar(hero.stars);
    const ready = this.save.canAscend(id);
    const box = el("div", "heroes-ascend");
    const text = el("div", "heroes-souls");
    const note = !next ? "" : this.preview ? STRINGS.raisesCap(levelCap(hero.stars), next.levelCap) : ready ? STRINGS.readyToAscend : this.save.autoActive && hero.souls >= next.souls ? STRINGS.squadAway : STRINGS.soulsFrom;
    text.append(el("b", "", next ? STRINGS.souls(hero.souls, next.souls, next.stars) : STRINGS.maxStars), el("small", "", note));
    const buttons = el("div", "panel-buttons heroes-actions");
    if (this.preview) {
      buttons.append(
        this.key(press("panel-close", STRINGS.cancel, () => this.change(() => (this.preview = false))), "formation"),
        this.key(press("panel-main", STRINGS.confirm, () => this.change(() => {
          this.save.ascend(id);
          this.preview = false;
        })), "ascend"),
      );
    } else {
      const formation = press("panel-close", STRINGS.formation, () => this.actions.formation(id));
      formation.disabled = this.save.autoActive;
      const ascend = press("panel-main", STRINGS.ascend, () => this.change(() => {
        this.preview = true;
        this.tab = "stats";
      }));
      ascend.disabled = !ready;
      buttons.append(this.key(formation, "formation"), this.key(ascend, "ascend"));
    }
    box.append(text, buttons);
    return box;
  }

  update(): void {
    // A batch may finish battles while the player reads.
    this.save.tickAuto(Date.now());
    const key = this.shownKey;
    const now = `${this.save.autoActive}/${this.owned.map((id) => `${this.save.hero(id).level}.${this.save.hero(id).xp}`).join()}`;
    if (key !== now) this.change(() => {});
  }

  resize(): void {}

  destroy(): void {
    this.listeners.abort();
    this.root.remove();
  }
}
