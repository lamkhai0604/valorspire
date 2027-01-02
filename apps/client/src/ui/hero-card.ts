import { UPCOMING_HEROES, placeholderData } from "@valorspire/game-data";
import { MAX_ENERGY, TICKS_PER_SECOND, scaleStats, type HeroKit, type KitAction, type KitEffect, type KitPassive, type KitScale, type KitSlot, type StatBonus } from "@valorspire/sim";
import { ART_FOR_TEMPLATE } from "../battle/setup.ts";
import type { HeroId } from "../world/heroes.ts";
import type { SkillIcon } from "./icons.ts";

/** Stats as the player reads them, worked out by the same formula the battle uses. */
export interface ShownStat {
  name: string;
  value: number;
  text: string;
}

export function shownStats(templateId: string, level: number, stars: number, bonus?: StatBonus): ShownStat[] {
  const template = placeholderData.heroes[templateId]!;
  const s = scaleStats(template.stats, level, stars, template.rarity, bonus);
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

export type SkillGroup = "active" | "passive" | "talent";

export interface ShownSkill {
  name: string;
  group: SkillGroup;
  /** Which active skill it is. Empty in the other groups, whose heading says it. */
  kind: "Basic attack" | "Skill" | "Ultimate" | "";
  cooldown: string;
  text: string;
  icon: SkillIcon;
}

type EffectOf<T extends KitEffect["type"]> = Extract<KitEffect, { type: T }>;
/** The one effect of this kind that an action has. A missing one is a mistake in this file, caught by the tests. */
function part<T extends KitEffect["type"]>(action: KitAction, type: T): EffectOf<T> {
  const found = action.effects.find((e): e is EffectOf<T> => e.type === type);
  if (!found) throw new Error(`${action.id} has no ${type}`);
  return found;
}
function passive<T extends KitPassive["type"]>(kit: HeroKit, type: T): Extract<KitPassive, { type: T }> {
  if (kit.passive.type !== type) throw new Error(`${kit.passive.id} is not ${type}`);
  return kit.passive as Extract<KitPassive, { type: T }>;
}
const seconds = (ticks: number) => `${ticks / TICKS_PER_SECOND} s`;
const STAT_NAMES = { atk: "attack", def: "defence", matk: "magic" } as const;
const scaled = (scale: KitScale) => (Object.keys(STAT_NAMES) as Array<keyof typeof STAT_NAMES>).flatMap((k) => (scale[k] ? [`${scale[k]}% of ${STAT_NAMES[k]}`] : [])).join(" plus ");
const damage = (action: KitAction) => scaled(part(action, "damage").scale);

type Words = Record<KitSlot | "passive" | "talent", [icon: SkillIcon, text: string]>;

/** What each skill does, in words. Every number comes from the data the battle uses. */
const WORDS: Record<HeroId, (kit: HeroKit) => Words> = {
  kaelen: (k) => {
    const line = passive(k, "lastLine");
    return {
      attack: ["sword", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["shield", `Hits for ${damage(k.a)} and stuns for ${seconds(part(k.a, "stun").ticks)}. Goes for an enemy that threatens a badly hurt ally first.`],
      b: ["shout", `Enemies whose attacks strike one target must strike Kaelen for ${seconds(part(k.b, "taunt").ticks)}. Attacks that hit everyone are not changed.`],
      ultimate: ["oath", `Shields the whole squad for ${part(k.ultimate, "shield").maxHpPct}% of his health and takes ${part(k.ultimate, "guard").pct}% of the damage the others still suffer, for ${seconds(part(k.ultimate, "guard").ticks)}.`],
      passive: ["guard", `When another ally is hurt and falls below ${line.belowPct}% health, shields them for ${line.maxHpPct}% of his health. Ready again after ${seconds(line.cooldownTicks)}.`],
      talent: ["talent", `+${talentPct(k)}% defence.`],
    };
  },
  elyra: (k) => {
    const finish = passive(k, "finisher");
    return {
      attack: ["bow", `Hits a marked enemy, or else the one with the least health left, for ${damage(k.attack)}.`],
      a: ["aim", `Hits the enemy with the least health left for ${damage(k.a)}. Takes a marked enemy instead once it is below ${k.a.target.preferMarkedBelowPct}% health.`],
      b: ["vine", `Hits the enemy with the highest attack for ${damage(k.b)} and lowers its attack by ${part(k.b, "weaken").pct}% for ${seconds(part(k.b, "weaken").ticks)}.`],
      ultimate: ["compass", `Marks the enemy with the most maximum health for ${seconds(part(k.ultimate, "mark").ticks)}, so direct hits on it deal ${part(k.ultimate, "mark").pct}% more, then hits it for ${damage(k.ultimate)}.`],
      passive: ["finish", `Deals ${finish.pct}% more damage to enemies below ${finish.belowPct}% health.`],
      talent: ["talent", `+${talentPct(k)}% critical chance on basic attacks.`],
    };
  },
  mira: (k) => {
    const chime = passive(k, "secondHeal");
    const rescue = k.ultimate.when as Extract<KitAction["when"], { type: "rescue" }>;
    return {
      attack: ["bell", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["heart", `Heals the most hurt ally below ${k.a.target.belowPct}% health for ${part(k.a, "heal").matkPct}% of magic.`],
      b: ["guard", `Shields the most hurt ally below ${k.b.target.belowPct}% health for ${part(k.b, "shield").matkPct}% of magic, for ${seconds(part(k.b, "shield").ticks)}.`],
      ultimate: ["echo", `Removes up to one harmful effect from each ally and heals the whole squad for ${part(k.ultimate, "heal").matkPct}% of magic. Waits until two allies are below ${rescue.twoPct}% health, one is below ${rescue.onePct}%, or two carry a harmful effect.`],
      passive: ["heart", `${k.a.name} also heals a second hurt ally for ${chime.matkPct}% of magic, once every ${seconds(chime.cooldownTicks)}.`],
      talent: ["talent", `+${talentPct(k)}% healing.`],
    };
  },
  corin: (k) => {
    const note = passive(k, "afterDispel");
    const { solo } = part(k.ultimate, "damage");
    return {
      attack: ["quill", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["burst", `Hits every enemy for ${damage(k.a)}. Used against two or more.`],
      b: ["seal", `Hits the enemy with the highest magic for ${damage(k.b)} and lowers its magic defence by ${part(k.b, "weaken").pct}% for ${seconds(part(k.b, "weaken").ticks)}.`],
      ultimate: ["book", `Removes up to one helpful effect from each enemy and hits them all for ${damage(k.ultimate)}, or ${scaled(solo!)} against a single enemy.`],
      passive: ["quill", `After ${k.ultimate.name} removes a helpful effect, his next basic attack within ${seconds(note.ticks)} deals ${note.pct}% more.`],
      talent: ["talent", `His magic ignores ${talentPct(k)}% of magic defence.`],
    };
  },
  rhea: (k) => {
    const stand = passive(k, "lastStand");
    const fortify = part(k.b, "fortify");
    const tempo = part(k.ultimate, "tempo");
    return {
      attack: ["sword", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["burst", `Hits everyone in the nearest enemy rank for ${damage(k.a)}. Used against two or more enemies.`],
      b: ["guard", `Hits the nearest enemy for ${damage(k.b)} and takes ${fortify.pct}% less damage for ${seconds(fortify.ticks)}.`],
      ultimate: ["clock", `Hits every enemy for ${damage(k.ultimate)}. For ${seconds(tempo.ticks)}, allies act ${tempo.pct}% faster and enemies ${tempo.pct}% slower.`],
      passive: ["shield", `Once per battle, when she survives a hit below ${stand.belowPct}% health, shields herself for ${stand.maxHpPct}% of her health for ${seconds(stand.ticks)}.`],
      talent: ["talent", `+${talentPct(k)}% attack while in the front rank.`],
    };
  },
  garrick: (k) => {
    const back = passive(k, "counter");
    const brace = part(k.a, "shield");
    return {
      attack: ["hammer", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["shield", `Shields himself for ${brace.maxHpPct}% of his health for ${seconds(brace.ticks)}.`],
      b: ["vine", `Hits the nearest enemy for ${damage(k.b)} and lowers its attack by ${part(k.b, "weaken").pct}% for ${seconds(part(k.b, "weaken").ticks)}.`],
      ultimate: ["burst", `Strikes the ground, hits every enemy for ${damage(k.ultimate)} and stuns them for ${seconds(part(k.ultimate, "stun").ticks)}.`],
      passive: ["hammer", `Struck at close range while shielded, he hits back for ${back.defPct}% of defence, once every ${seconds(back.cooldownTicks)}.`],
      talent: ["talent", `Shields on him hold ${talentPct(k)}% more.`],
    };
  },
  sylas: (k) => {
    const cut = passive(k, "secondCut");
    const end = part(k.ultimate, "damage");
    return {
      attack: ["dagger", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["moth", `Slips to the most hurt enemy in the rearmost rank, hits for ${damage(k.a)} and marks it for ${seconds(part(k.a, "quarry").ticks)}.`],
      b: ["dagger", `Hits the marked enemy for ${scaled(part(k.b, "damage").quarry!)}, wherever it stands. Without a mark, hits the nearest enemy for ${damage(k.b)}.`],
      ultimate: ["finish", `Hits the most hurt enemy for ${damage(k.ultimate)}, or ${scaled(end.wounded!.scale)} if it is below ${end.wounded!.belowPct}% health.`],
      passive: ["dagger", `The first ${k.b.name} on each marked enemy cuts a second time for ${cut.atkPct}% of attack.`],
      talent: ["moth", `Takes ${talentPct(k)}% less damage from the marked enemy.`],
    };
  },
  seraphine: (k) => {
    const bud = passive(k, "frostBud");
    const chill = seconds(part(k.a, "chill").ticks);
    return {
      attack: ["prism", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["frost", `Hits everyone in the nearest enemy rank for ${damage(k.a)} and chills them for ${chill}.`],
      b: ["seal", `Hits a chilled enemy for ${damage(k.b)} and chills it again. Without one, picks the first enemy in front.`],
      ultimate: ["frost", `Hits every enemy for ${damage(k.ultimate)} and chills them for ${seconds(part(k.ultimate, "chill").ticks)}.`],
      passive: ["prism", `A second chill freezes the enemy for ${seconds(bud.stunTicks)}. The same enemy can freeze again after ${seconds(bud.cooldownTicks)}.`],
      talent: ["talent", `Deals ${talentPct(k)}% more to enemies who are already chilled.`],
    };
  },
  lyra: (k) => {
    const res = passive(k, "resonance");
    const encore = k.talent.type === "encore" ? k.talent : null;
    return {
      attack: ["prism", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["bell", `Raises every ally's attack and magic by ${part(k.a, "empower").pct}% for ${seconds(part(k.a, "empower").ticks)}.`],
      b: ["clock", `Another ally with the highest attack or magic acts ${part(k.b, "haste").pct}% faster for ${seconds(part(k.b, "haste").ticks)}. Not used when she stands alone.`],
      ultimate: ["echo", `For ${seconds(part(k.ultimate, "echo").ticks)}, each ally's next basic attack that deals damage adds one hit of ${part(k.ultimate, "echo").matkPct}% of her magic. One extra hit per ally. Skills never add one.`],
      passive: ["guard", `When another ally uses an ultimate, shields the most hurt ally for ${res.matkPct}% of her magic, for ${seconds(res.ticks)}. Ready again after ${seconds(res.cooldownTicks)}.`],
      talent: ["talent", `${k.a.name} lasts ${talentPct(k)} s longer when at least ${encore?.minAllies ?? 0} allies, Lyra included, are standing.`],
    };
  },
  aurel: (k) => {
    const steady = passive(k, "steadyHands");
    const when = k.ultimate.when as Extract<KitAction["when"], { type: "allyBelow" }>;
    const regen = part(k.b, "regen");
    const dawn = part(k.ultimate, "regen");
    return {
      attack: ["bell", `Hits the nearest enemy for ${damage(k.attack)}.`],
      a: ["heart", `Heals the most hurt ally for ${part(k.a, "heal").matkPct}% of magic. Not used when nobody is hurt.`],
      b: ["heart", `Heals the most hurt ally for ${regen.matkPct}% of magic every ${seconds(regen.everyTicks)} for ${seconds(regen.ticks)}. Stops if that ally falls.`],
      ultimate: ["echo", `When an ally is below ${when.pct}% health, heals the whole squad for ${part(k.ultimate, "heal").matkPct}% of magic, then ${dawn.matkPct}% every ${seconds(dawn.everyTicks)} for ${seconds(dawn.ticks)}.`],
      passive: ["heart", `${k.a.name} on an ally below ${steady.belowPct}% health heals ${steady.matkPct}% of magic more. Ready again after ${seconds(steady.cooldownTicks)}.`],
      talent: ["talent", `The first ${k.a.name} of each battle heals ${talentPct(k)}% of magic more.`],
    };
  },
};
const talentPct = ({ talent }: HeroKit): number => {
  switch (talent.type) {
    case "attackCrit":
      return talent.perMille / 10;
    case "encore":
      return talent.ticks / TICKS_PER_SECOND;
    case "firstLight":
      return talent.matkPct;
    default:
      return talent.pct;
  }
};

const kitOf = (templateId: string): HeroKit => {
  const kit = placeholderData.heroes[templateId]?.kit ?? UPCOMING_HEROES[templateId]?.kit;
  if (!kit) throw new Error(`${templateId} has no kit`);
  return kit;
};

export function shownSkills(templateId: string): ShownSkill[] {
  const kit = kitOf(templateId);
  const words = WORDS[ART_FOR_TEMPLATE[templateId]!](kit);
  const row = (key: keyof Words, group: SkillGroup, kind: ShownSkill["kind"] = "", cooldown = ""): ShownSkill => ({ name: kit[key].name, group, kind, cooldown, icon: words[key][0], text: words[key][1] });
  return [
    row("ultimate", "active", "Ultimate", `${MAX_ENERGY} energy`),
    row("a", "active", "Skill", seconds(kit.a.cooldownTicks)),
    row("b", "active", "Skill", seconds(kit.b.cooldownTicks)),
    row("attack", "active", "Basic attack"),
    row("passive", "passive"),
    row("talent", "talent"),
  ];
}

/** Name of an ultimate from its skill id, such as H01-U. */
export const ultimateName = (skill: string): string => kitOf(skill.split("-")[0]!).ultimate.name;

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
  rhea: {
    title: "Keeper of the Last Watch",
    story: ["During the evacuation Rhea cut the bronze hour hand from the great clock to bar a gate. The gate held, but the patrol on the far side vanished.", "Three notes still sound from somewhere above. Beside the missing names in her ledger she wrote one word: Heard."],
    carries: "Reforged clock-hand greatsword",
    place: "Front rank. Hits groups and holds on when it gets close.",
    tint: "#a9bccb",
    art: "rhea-master.webp",
  },
  garrick: {
    title: "The Bridge Builder",
    story: ["Garrick began as an apprentice mason and ended up defending the bridges he built. His hammer and shield carry matching dents from years of blows given back.", "He says a good wall and a good friend need the same thing: someone who stays put."],
    carries: "Mason’s hammer and riveted iron shield",
    place: "Front rank. Looks after himself, so pair him with someone sturdy.",
    tint: "#b9b18f",
    art: "garrick-master.webp",
  },
  sylas: {
    title: "The Moth Duelist",
    story: ["Sylas scouted the alleys, then won his daggers in a duel by moonlight. The loser kept his life and the story.", "He says a mark is a promise. He has never told anyone who marked him first."],
    carries: "Paired crescent daggers",
    place: "Any rank. He reaches the enemy’s rear by himself, but falls quickly in front.",
    tint: "#a9a0c6",
    art: "sylas-master.webp",
  },
  // Lyra's and Aurel's titles and stories are first drafts until the story lead writes them.
  lyra: {
    title: "The Star Harpist",
    story: ["Lyra tunes her harp to the people beside her, never to the stars. When a friend finds the rhythm, the whole party moves with it.", "She came to the Spire because one voice went missing from the evening song."],
    carries: "Floating concert harp",
    place: "Rear rank. The more allies stand with her, the more she gives.",
    tint: "#b8b4dc",
    art: "lyra-master.webp",
  },
  aurel: {
    title: "The Dawn Walker",
    story: ["Aurel walks the last road before sunrise with his lantern lit, in case someone is still trying to get home.", "Some of the people he bandaged never came back down from the Spire. He came up to change the dressings."],
    carries: "Lantern staff and a satchel of bandages",
    place: "Rear rank. Keeps a hurt squad standing in long fights.",
    tint: "#e2c98f",
    art: "aurel-master.webp",
  },
  seraphine: {
    title: "The Winter Botanist",
    story: ["Seraphine grows flowers in crystal, where nothing wilts and nothing is forgotten. The orchid on her shoulder has been in bloom for longer than she will say.", "She came to the Spire for a seed that only opens in the cold."],
    carries: "Frost orchid and floating prism",
    place: "Rear rank. Strongest when enemies stand together in front.",
    tint: "#a9c6d6",
    art: "seraphine-master.webp",
  },
};
