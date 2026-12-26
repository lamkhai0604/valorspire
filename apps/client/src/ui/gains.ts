import { levelCap, xpToNext } from "@valorspire/game-data";
import type { HeroGain } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { HEROES } from "../world/heroes.ts";
import { el, picture } from "./dom.ts";
import { STRINGS } from "./strings.ts";

/** The prototype's heroes are all at 1 star. */
export const STARS = 1;
export const heroArt = (templateId: string) => HEROES.find((h) => h.id === HERO_FOR_TEMPLATE[templateId])!;
export const firstName = (templateId: string) => heroArt(templateId).name.split(" ")[0]!;

export function xpBar(xp: number, level: number): HTMLElement {
  const bar = el("span", "gain-bar");
  const fill = el("span", "gain-fill");
  fill.style.width = `${(xp / xpToNext(level)) * 100}%`;
  bar.append(fill);
  return bar;
}

export const xpText = (xp: number, level: number) => (level >= levelCap(STARS) ? STRINGS.reserve(xp, xpToNext(level)) : `${xp} / ${xpToNext(level)}`);

/** What each hero earned, with the bar it ends on. */
export function gainList(gains: readonly HeroGain[], artUrl: (file: string) => string): HTMLElement {
  const list = el("ul", "gains");
  for (const { templateId, gained, before, after } of gains) {
    const levelled = after.level > before.level;
    const row = el("li", levelled ? "gain is-up" : "gain");
    const line = el("span", "gain-line");
    line.append(el("span", "gain-name", firstName(templateId)), el("span", "gain-xp", STRINGS.gainedXp(gained)));
    const detail = el("span", "gain-line gain-detail");
    detail.append(el("span", "gain-level", levelled ? STRINGS.levelUp(before.level, after.level) : STRINGS.level(after.level)), el("span", "", xpText(after.xp, after.level)));
    const body = el("span", "gain-body");
    body.append(line, xpBar(after.xp, after.level), detail);
    row.append(picture("gain-face", artUrl(heroArt(templateId).portrait)), body);
    list.append(row);
  }
  return list;
}
