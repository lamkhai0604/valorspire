import type { DamageType } from "./types.ts";

/**
 * Hero kits: a basic attack, two active skills, one passive, one ultimate and
 * one talent. Pure data, so a stored battle can be replayed from its input.
 * A template with a kit uses it instead of `skill` and `rules`.
 */
export type KitSlot = "attack" | "a" | "b" | "ultimate";

export type KitEffect =
  /** Percent of the caster's attack, defence and magic, added together. `solo` replaces `scale` against a single enemy, `quarry` against the caster's quarry, and `wounded` against a target already below `belowPct`. */
  | { type: "damage"; damageType: DamageType; scale: KitScale; solo?: KitScale; quarry?: KitScale; wounded?: { belowPct: number; scale: KitScale } }
  | { type: "heal"; matkPct: number }
  | { type: "shield"; maxHpPct?: number; matkPct?: number; ticks: number }
  | { type: "stun"; ticks: number }
  | { type: "taunt"; ticks: number }
  /** Direct hits on the target deal more. */
  | { type: "mark"; pct: number; ticks: number }
  /** The caster hunts this one target: some of its own skills look for it. Others gain nothing. */
  | { type: "quarry"; ticks: number }
  /** Does nothing alone. See the frostBud passive and the chilled talent. */
  | { type: "chill"; ticks: number }
  | { type: "weaken"; stat: "atk" | "mdef"; pct: number; ticks: number }
  /** The caster takes this share of what the target still suffers after shields. */
  | { type: "guard"; pct: number; ticks: number }
  /** The caster itself takes less damage. Once per use, however many targets there are. */
  | { type: "fortify"; pct: number; ticks: number }
  /** Living allies act faster and living enemies slower. Once per use. */
  | { type: "tempo"; pct: number; ticks: number }
  | { type: "cleanse" }
  | { type: "dispel" }
  /** The target's attack and magic rise by `pct`. With the encore talent, skill A lasts longer when enough allies stand. */
  | { type: "empower"; pct: number; ticks: number }
  /** One target acts faster. Rhea's tempo moves the whole field; this moves one ally. */
  | { type: "haste"; pct: number; ticks: number }
  /** The target's next basic attack that deals damage adds one magic hit from the caster, `matkPct` of the caster's magic at cast. One charge, no energy, never from a skill or another echo. */
  | { type: "echo"; matkPct: number; ticks: number }
  /** Heals `matkPct` of the caster's magic every `everyTicks`, from one interval after the cast up to and including `ticks`. Snapshot at cast; stops if the target falls. */
  | { type: "regen"; matkPct: number; everyTicks: number; ticks: number };

export type KitScale = Partial<Record<"atk" | "def" | "matk", number>>;

export interface KitTarget {
  /** strongestOtherAlly: another living ally with the highest attack or magic, whichever is larger, the lower slot on a tie; none when the caster stands alone. nearestRank: everyone alive in the nearest enemy rank. rearMostHurt: the lowest share of health in the rearmost enemy rank, also for melee heroes. mostHurt: the same among all enemies. mostChilled: a chilled enemy, else the lowest slot. threat: a reachable enemy that last struck an ally below 35% health, else the nearest. */
  pick: "nearest" | "threat" | "rearMostHurt" | "mostHurt" | "mostChilled" | "lowestHp" | "highestAtk" | "highestMatk" | "highestMaxHp" | "lowestHpAlly" | "strongestOtherAlly" | "nearestRank" | "allEnemies" | "allAllies" | "self";
  /** Take a marked enemy instead, if there is one below this share of its health (100 = always). */
  preferMarkedBelowPct?: number;
  /** Take the caster's own quarry instead, if it lives, wherever it stands. */
  preferQuarry?: boolean;
  /** Allies only: skip the action unless the target is below this share of its health. */
  belowPct?: number;
}

export type KitCondition =
  | { type: "enemiesAtLeast"; count: number }
  /** Two enemies alive, or one that hunts the rear rank. */
  | { type: "tauntUseful" }
  /** Two allies below `twoPct`, one below `onePct`, or two with a removable harmful effect. */
  | { type: "rescue"; twoPct: number; onePct: number }
  /** Any living ally below this share of its health. */
  | { type: "allyBelow"; pct: number };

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
  /** The first skill B against each quarry strikes once more. */
  | { type: "secondCut"; atkPct: number }
  /** A second chill freezes: both are used up and the target is stunned. Each target only once in `cooldownTicks`. */
  | { type: "frostBud"; stunTicks: number; cooldownTicks: number }
  /** When another ally uses an ultimate: a shield of `matkPct` of this hero's magic on the most hurt ally. A shield never casts, so it cannot chain. */
  | { type: "resonance"; matkPct: number; ticks: number; cooldownTicks: number }
  /** Skill A on an ally who was below `belowPct` before the heal heals `matkPct` more. */
  | { type: "steadyHands"; belowPct: number; matkPct: number; cooldownTicks: number }
  /** Each basic attack or skill A on the same living enemy winds the spring once, up to `max`. The ultimate spends it all on that enemy, for `atkPct` of attack a turn. Striking another enemy, or the enemy's death, lets it run down. */
  | { type: "winding"; max: number; atkPct: number }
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
  /** Takes less damage from its own quarry. */
  | { type: "wary"; pct: number }
  /** More damage to enemies who were chilled before the hit. */
  | { type: "chilled"; pct: number }
  /** Skill A's empower lasts `ticks` longer when at least `minAllies` allies, this hero included, stand at the cast. */
  | { type: "encore"; ticks: number; minAllies: number }
  /** The first skill A of the battle heals `matkPct` more. */
  | { type: "firstLight"; matkPct: number }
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
