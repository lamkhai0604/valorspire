import { MATERIALS, MATERIAL_IDS, addMaterials, gearName, levelCap, xpToNext, type GearDrop, type MaterialBag } from "@valorspire/game-data";
import type { Rarity } from "@valorspire/sim";
import type { FirstClear, HeroGain } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { HEROES } from "../world/heroes.ts";
import { el, picture } from "./dom.ts";
import { STRINGS } from "./strings.ts";

export const heroArt = (templateId: string) => HEROES.find((h) => h.id === HERO_FOR_TEMPLATE[templateId])!;
export const firstName = (templateId: string) => heroArt(templateId).name.split(" ")[0]!;

/** Gold, Souls and Name Shards of a first clear in one line. */
export const rewardText = ({ gold, souls, shards, gear, joins, materials }: FirstClear): string =>
  [...(joins ? [STRINGS.joins(firstName(joins.templateId))] : []), STRINGS.goldReward(gold), ...Object.entries(souls).map(([id, count]) => STRINGS.soulReward(firstName(id), count)), STRINGS.shards(shards), ...gear.map(gearName), ...materialWords(materials)].join(", ");

/** "3 Starshard" for each material in a bag, in the fixed material order. */
export const materialWords = (bag: MaterialBag): string[] => MATERIAL_IDS.filter((id) => bag[id]).map((id) => STRINGS.materialCount(bag[id]!, MATERIALS[id].name));

/** The rarity by name and colour: Common light blue, Rare purple, Epic gold (`--common`, `--rare`, `--epic`). */
export const rarityBadge = (rarity: Rarity): HTMLElement => el("span", `rarity is-${rarity}`, STRINGS.rarity[rarity]);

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

/** One reward as a tile: a mark or a face, then what it is. */
function tile(kind: string, label: string, face?: string): HTMLElement {
  const box = el("li", `reward-tile is-${kind}`);
  box.append(face ? picture("reward-face", face) : el("span", "reward-mark"), el("span", "reward-label", label));
  return box;
}

/** A first clear's rewards, or gear found by repeats, as tiles the eye can count. */
export function rewardTiles(first: FirstClear | null, found: readonly GearDrop[], artUrl: (file: string) => string, materials: MaterialBag = {}): HTMLElement | null {
  const tiles: HTMLElement[] = [];
  if (first) {
    if (first.joins) tiles.push(tile("joins", STRINGS.joinsTile(firstName(first.joins.templateId)), artUrl(heroArt(first.joins.templateId).portrait)));
    tiles.push(tile("gold", STRINGS.goldTile(first.gold)), tile("shards", STRINGS.shardsTile(first.shards)));
    for (const [id, count] of Object.entries(first.souls)) tiles.push(tile("soul", STRINGS.soulTile(firstName(id), count), artUrl(heroArt(id).portrait)));
  }
  const counts = new Map<string, { item: GearDrop; n: number }>();
  for (const item of [...(first?.gear ?? []), ...found]) {
    const key = gearName(item);
    counts.set(key, { item, n: (counts.get(key)?.n ?? 0) + 1 });
  }
  for (const [name, { item, n }] of counts) {
    const gear = tile(`gear is-${item.rarity}`, n > 1 ? `${name} ×${n}` : name);
    gear.title = STRINGS.rarity[item.rarity];
    tiles.push(gear);
  }
  const bag = addMaterials(first?.materials ?? {}, materials);
  for (const id of MATERIAL_IDS) if (bag[id]) tiles.push(tile(`material is-${id}`, STRINGS.materialCount(bag[id]!, MATERIALS[id].name)));
  if (tiles.length === 0) return null;
  const box = el("section", "rewards");
  box.append(el("h3", "rewards-title", first ? STRINGS.rewardsTitle : STRINGS.foundTitle));
  const list = el("ul", "reward-tiles");
  list.append(...tiles);
  box.append(list);
  return box;
}

/** Who went up a level, in one line above the list. */
export function levelBanner(gains: readonly HeroGain[]): HTMLElement | null {
  const up = gains.filter((g) => g.after.level > g.before.level);
  if (up.length === 0) return null;
  const box = el("div", "level-banner");
  box.setAttribute("role", "status");
  const byLevel = new Map<number, string[]>();
  for (const g of up) byLevel.set(g.after.level, [...(byLevel.get(g.after.level) ?? []), firstName(g.templateId)]);
  const lines = [...byLevel].map(([level, names]) => STRINGS.reachedLevel(listNames(names), level));
  box.append(el("strong", "level-banner-title", STRINGS.levelUpTitle), el("span", "level-banner-who", lines.join(" · ")));
  return box;
}

/**
 * Fills each bar from where the hero started. A hero who levelled fills to the end,
 * flashes and starts the new level. Without motion the bars just show where they end.
 */
export function playGains(list: HTMLElement, gains: readonly HeroGain[], calm: boolean): void {
  if (calm) return;
  const rows = [...list.querySelectorAll<HTMLElement>(".gain")];
  gains.forEach((gain, i) => {
    const fill = rows[i]?.querySelector<HTMLElement>(".gain-fill");
    if (!fill) return;
    const end = fill.style.width;
    const start = `${(gain.before.xp / xpToNext(gain.before.level)) * 100}%`;
    const levelled = gain.after.level > gain.before.level;
    // Nothing credited (a full reserve, say): the bar stays where it is, so it never shows progress that did not happen.
    if (gain.gained === 0 && !levelled) return;
    fill.style.transition = "none";
    fill.style.width = start;
    const delay = 250 + i * 120;
    const go = (width: string, ms: number) => {
      fill.style.transition = `width ${ms}ms ease-out`;
      fill.style.width = width;
    };
    if (!levelled) {
      setTimeout(() => go(end, 700), delay);
      return;
    }
    setTimeout(() => go("100%", 600), delay);
    setTimeout(() => {
      rows[i]!.classList.add("is-flash");
      fill.style.transition = "none";
      fill.style.width = "0%";
    }, delay + 650);
    setTimeout(() => go(end, 500), delay + 720);
  });
}

/** "Kaelen", "Kaelen and Mira", "Kaelen, Elyra and Mira". */
export const listNames = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
