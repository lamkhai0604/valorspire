import type { DamageType } from "./types.ts";

/**
 * Hero kits: a basic attack, two active skills, one passive, one ultimate and
 * one talent. Pure data, so a stored battle can be replayed from its input.
 * A template with a kit uses it instead of `skill` and `rules`.
 */
export type KitSlot = "attack" | "a" | "b" | "ultimate";

export type KitEffect =
  /** Percent of the caster's attack, defence and magic, added together. `solo` replaces `scale` against a single enemy. */
  | { type: "damage"; damageType: DamageType; scale: KitScale; solo?: KitScale }
  | { type: "heal"; matkPct: number }
  | { type: "shield"; maxHpPct?: number; matkPct?: number; ticks: number }
  | { type: "stun"; ticks: number }
  | { type: "taunt"; ticks: number }
  /** Direct hits on the target deal more. */
  | { type: "mark"; pct: number; ticks: number }
  | { type: "weaken"; stat: "atk" | "mdef"; pct: number; ticks: number }
  /** The caster takes this share of what the target still suffers after shields. */
  | { type: "guard"; pct: number; ticks: number }
  /** The caster itself takes less damage. Once per use, however many targets there are. */
  | { type: "fortify"; pct: number; ticks: number }
  /** Living allies act faster and living enemies slower. Once per use. */
  | { type: "tempo"; pct: number; ticks: number }
  | { type: "cleanse" }
  | { type: "dispel" };

export type KitScale = Partial<Record<"atk" | "def" | "matk", number>>;

export interface KitTarget {
  /** nearestRank: everyone alive in the nearest enemy rank. threat: a reachable enemy that last struck an ally below 35% health, else the nearest. */
  pick: "nearest" | "threat" | "lowestHp" | "highestAtk" | "highestMatk" | "highestMaxHp" | "lowestHpAlly" | "nearestRank" | "allEnemies" | "allAllies" | "self";
  /** Take a marked enemy instead, if there is one below this share of its health (100 = always). */
  preferMarkedBelowPct?: number;
  /** Allies only: skip the action unless the target is below this share of its health. */
  belowPct?: number;
}

export type KitCondition =
  | { type: "enemiesAtLeast"; count: number }
  /** Two enemies alive, or one that hunts the rear rank. */
  | { type: "tauntUseful" }
  /** Two allies below `twoPct`, one below `onePct`, or two with a removable harmful effect. */
  | { type: "rescue"; twoPct: number; onePct: number };

export interface KitAction {
  id: string;
  name: string;
  /** 0 for the attack and the ultimate. Counted from a successful use. */
  cooldownTicks: number;
  /** Energy gained once per successful use. */
  energy: number;
  target: KitTarget;
  when?: KitCondition;
  effects: KitEffect[];
}

export type KitPassive = { id: string; name: string } & (
  /** After damage: shields the most hurt other ally below `belowPct`. */
  | { type: "lastLine"; belowPct: number; maxHpPct: number; ticks: number; cooldownTicks: number }
  /** More damage to enemies already below `belowPct`. */
  | { type: "finisher"; belowPct: number; pct: number }
  /** Skill A also heals a second hurt ally. */
  | { type: "secondHeal"; matkPct: number; cooldownTicks: number }
  /** Once per battle, when damage leaves the hero alive below `belowPct`: a shield. */
  | { type: "lastStand"; belowPct: number; maxHpPct: number; ticks: number }
  /** Struck at close range while shielded: strikes back for a share of defence. */
  | { type: "counter"; defPct: number; cooldownTicks: number }
  /** After removing a buff, the next basic attack within `ticks` hits harder. */
  | { type: "afterDispel"; pct: number; ticks: number }
);

export type KitTalent = { id: string; name: string } & (
  | { type: "defence"; pct: number }
  | { type: "attackCrit"; perMille: number }
  | { type: "healing"; pct: number }
  | { type: "pierceMagic"; pct: number }
  /** More attack while standing in the front rank. */
  | { type: "frontAttack"; pct: number }
  /** Shields on this hero hold more. */
  | { type: "sturdyShield"; pct: number }
);

export interface HeroKit {
  attack: KitAction;
  a: KitAction;
  b: KitAction;
  ultimate: KitAction;
  passive: KitPassive;
  talent: KitTalent;
}

export const MAX_ENERGY = 100;
