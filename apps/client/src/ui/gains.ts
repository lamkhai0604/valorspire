import { gearName, levelCap, xpToNext, type GearDrop } from "@valorspire/game-data";
import type { Rarity } from "@valorspire/sim";
import type { FirstClear, HeroGain } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { HEROES } from "../world/heroes.ts";
import { el, picture } from "./dom.ts";
import { STRINGS } from "./strings.ts";

export const heroArt = (templateId: string) => HEROES.find((h) => h.id === HERO_FOR_TEMPLATE[templateId])!;
export const firstName = (templateId: string) => heroArt(templateId).name.split(" ")[0]!;

/** Gold, Souls and Name Shards of a first clear in one line. */
export const rewardText = ({ gold, souls, shards, gear, joins }: FirstClear): string =>
  [...(joins ? [STRINGS.joins(firstName(joins.templateId))] : []), STRINGS.goldReward(gold), ...Object.entries(souls).map(([id, count]) => STRINGS.soulReward(firstName(id), count)), STRINGS.shards(shards), ...gear.map(gearName)].join(", ");

/** The rarity by name and colour: Common light blue, Rare purple, Epic gold (`--common`, `--rare`, `--epic`). */
export const rarityBadge = (rarity: Rarity): HTMLElement => el("span", `rarity is-${rarity}`, STRINGS.rarity[rarity]);

/** Dropped gear in one line. The same piece found twice is counted. */
export function foundText(found: readonly GearDrop[]): string {
  const counts = new Map<string, number>();
  for (const name of found.map(gearName)) counts.set(name, (counts.get(name) ?? 0) + 1);
  return STRINGS.found([...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(", "));
}

export function xpBar(xp: number, level: number): HTMLElement {
  const bar = el("span", "gain-bar");
  const fill = el("span", "gain-fill");
  fill.style.width = `${(xp / xpToNext(level)) * 100}%`;
  bar.append(fill);
  return bar;
}

export const xpText = (xp: number, level: number, stars: number) => (level >= levelCap(stars) ? STRINGS.reserve(xp, xpToNext(level)) : `${xp} / ${xpToNext(level)}`);

/** What each hero earned, with the bar it ends on. */
export function gainList(gains: readonly HeroGain[], artUrl: (file: string) => string): HTMLElement {
  const list = el("ul", "gains");
  for (const { templateId, stars, gained, before, after } of gains) {
    const levelled = after.level > before.level;
    const row = el("li", levelled ? "gain is-up" : "gain");
    const line = el("span", "gain-line");
    line.append(el("span", "gain-name", firstName(templateId)), el("span", "gain-xp", STRINGS.gainedXp(gained)));
    const detail = el("span", "gain-line gain-detail");
    detail.append(el("span", "gain-level", levelled ? STRINGS.levelUp(before.level, after.level) : STRINGS.level(after.level)), el("span", "", xpText(after.xp, after.level, stars)));
    const body = el("span", "gain-body");
    body.append(line, xpBar(after.xp, after.level), detail);
    row.append(picture("gain-face", artUrl(heroArt(templateId).portrait)), body);
    list.append(row);
  }
  return list;
}
