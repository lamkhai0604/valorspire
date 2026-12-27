import { placeholderData } from "@valorspire/game-data";
import { TICKS_PER_SECOND, scaleStats, type SkillDef, type UnitTemplate } from "@valorspire/sim";
import type { HeroId } from "../world/heroes.ts";

/** Stats as the player reads them, worked out by the same formula the battle uses. */
export interface ShownStat {
  name: string;
  value: number;
  text: string;
}

export function shownStats(templateId: string, level: number, stars: number): ShownStat[] {
  const template = placeholderData.heroes[templateId]!;
  const s = scaleStats(template.stats, level, stars, template.rarity);
  const whole = (name: string, value: number): ShownStat => ({ name, value, text: value.toLocaleString("en-US") });
  const speed = TICKS_PER_SECOND / s.attackIntervalTicks;
  return [
    whole("Health", s.hp),
    whole("Attack", s.atk),
    whole("Defence", s.def),
    whole("Magic", s.matk),
    whole("Magic defence", s.mdef),
    { name: "Speed", value: speed, text: `${speed.toFixed(2)}/s` },
    { name: "Crit chance", value: s.critPerMille, text: `${s.critPerMille / 10}%` },
  ];
}

export interface ShownSkill {
  name: string;
  kind: "Attack" | "Skill";
  cooldown: string;
  text: string;
  icon: "sword" | "shield" | "burst" | "heart" | "bow" | "book" | "bell";
}

const TARGETS: Record<SkillDef["target"], string> = {
  nearest: "the nearest enemy",
  lowestHp: "the enemy with the least health",
  highestAtk: "the enemy with the highest attack",
  backRowFirst: "an enemy in the rear",
  flank: "the last enemy of the front rank",
  lowestHpAlly: "the most hurt ally",
  self: "itself",
};
const ATTACK_ICON: Partial<Record<UnitTemplate["role"], ShownSkill["icon"]>> = { archer: "bow", mage: "book", healer: "bell" };

/** Only what a hero really does in battle today, described from the numbers the battle uses. */
export function shownSkills(templateId: string): ShownSkill[] {
  const { role, damageType, skill } = placeholderData.heroes[templateId]!;
  const power = (type: SkillDef["damageType"]) => (type === "physical" ? "attack" : "magic");
  const list: ShownSkill[] = [{ name: "Basic attack", kind: "Attack", cooldown: "", icon: ATTACK_ICON[role] ?? "sword", text: `Hits the nearest enemy for 100% of ${power(damageType)}.` }];
  if (skill) {
    const amount = `${skill.powerPct}% of ${power(skill.damageType)}`;
    const text = skill.effect === "heal" ? `Heals ${TARGETS[skill.target]} for ${amount}.` : `Hits ${skill.effect === "aoeDamage" ? "every enemy" : TARGETS[skill.target]} for ${amount}.`;
    const icon = skill.effect === "heal" ? "heart" : skill.effect === "aoeDamage" ? "burst" : role === "tank" ? "shield" : ATTACK_ICON[role] ?? "sword";
    list.push({ name: skill.name.replace(/\b[a-z]/g, (c) => c.toUpperCase()), kind: "Skill", cooldown: `${skill.cooldownTicks / TICKS_PER_SECOND} s`, icon, text });
  }
  return list;
}

export interface HeroProfile {
  title: string;
  story: readonly string[];
  carries: string;
  place: string;
  /** Backdrop behind the art. */
  tint: string;
  art: string;
}

export const HERO_PROFILES: Record<HeroId, HeroProfile> = {
  kaelen: {
    title: "The Oathbound Guardian",
    story: ["Kaelen led people across the bridge until the night it fell. Everyone on his list was saved, but nobody had written down the ferryman.", "He came to the Spire to find him. Before each departure, he counts the party twice."],
    carries: "Sword and round shield",
    place: "Front rank. Takes the first hits so the others can work.",
    tint: "#aeb9cf",
    art: "kaelen-master.webp",
  },
  elyra: {
    title: "The Star Cartographer",
    story: ["Her brother disappeared in the Spire seven years ago. The last map he sent home had an empty margin.", "Her compass stood still all that time, until it pointed at the pendant around Kaelen’s neck."],
    carries: "Bow and quiver",
    place: "Middle or rear rank. Strikes from range, but falls quickly in front.",
    tint: "#a9c8b2",
    art: "elyra-master.webp",
  },
  mira: {
    title: "The Bellkeeper",
    story: ["Names began to vanish from the infirmary ledger, and then from memory. Mira sews the ones she still knows into her apron.", "Her cracked bell rings once at dusk for every name that is gone."],
    carries: "Ring staff and cracked bell",
    place: "Rear rank. Keep her away from the enemy.",
    tint: "#e0b98a",
    art: "mira-master.webp",
  },
  corin: {
    title: "The Inkkeeper",
    story: ["Corin corrected spelling for a copper a line. One evening he struck out a name that appeared twice, and it vanished from both places.", "He has tried a different ink every night since."],
    carries: "Spellbook and golden nib pin",
    place: "Rear rank. Strongest against groups.",
    tint: "#bfb0d6",
    art: "corin-master.webp",
  },
};
