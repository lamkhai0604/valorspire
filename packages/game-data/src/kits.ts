import type { HeroKit } from "@valorspire/sim";

/**
 * Hero skills v0.1 (ai-workspace valorspire/Plan/HERO-SKILLS-v0.1.md). Every
 * number is a TRIAL value until balance work is done. Garrick's kit is Claude's
 * proposal, built on the poses in his art brief (H08). Sylas, Seraphine, Lyra and
 * Aurel follow ChatGPT's plan (ai-workspace valorspire/Plan/H06-H10-SKILLS-v0.1.md).
 */
const SECOND = 10;

export const KAELEN: HeroKit = {
  attack: { id: "H01-ATK", name: "Guardian Slash", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 80, def: 30 } }] },
  a: {
    id: "H01-A", name: "Shield Bash", cooldownTicks: 8 * SECOND, energy: 12, target: { pick: "threat" },
    effects: [{ type: "damage", damageType: "physical", scale: { def: 120 } }, { type: "stun", ticks: 15 }],
  },
  b: { id: "H01-B", name: "Oathbound Challenge", cooldownTicks: 14 * SECOND, energy: 15, target: { pick: "allEnemies" }, when: { type: "tauntUseful" }, effects: [{ type: "taunt", ticks: 4 * SECOND }] },
  passive: { id: "H01-P", name: "The Last Line", type: "lastLine", belowPct: 35, maxHpPct: 12, ticks: 5 * SECOND, cooldownTicks: 18 * SECOND },
  ultimate: {
    id: "H01-U", name: "Unbroken Oath", cooldownTicks: 0, energy: 0, target: { pick: "allAllies" }, when: { type: "enemiesAtLeast", count: 1 },
    effects: [{ type: "shield", maxHpPct: 20, ticks: 6 * SECOND }, { type: "guard", pct: 20, ticks: 6 * SECOND }],
  },
  talent: { id: "H01-T", name: "Iron Will", type: "defence", pct: 10 },
};

export const ELYRA: HeroKit = {
  attack: { id: "H02-ATK", name: "Trail Shot", cooldownTicks: 0, energy: 8, target: { pick: "lowestHp", preferMarkedBelowPct: 100 }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] },
  a: { id: "H02-A", name: "Aimed Shot", cooldownTicks: 5 * SECOND, energy: 12, target: { pick: "lowestHp", preferMarkedBelowPct: 40 }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 180 } }] },
  b: {
    id: "H02-B", name: "Pinning Arrow", cooldownTicks: 8 * SECOND, energy: 15, target: { pick: "highestAtk" },
    effects: [{ type: "damage", damageType: "physical", scale: { atk: 115 } }, { type: "weaken", stat: "atk", pct: 15, ticks: 4 * SECOND }],
  },
  passive: { id: "H02-P", name: "Clean Finish", type: "finisher", belowPct: 30, pct: 15 },
  ultimate: {
    id: "H02-U", name: "Starlight Compass", cooldownTicks: 0, energy: 0, target: { pick: "highestMaxHp" },
    effects: [{ type: "mark", pct: 20, ticks: 6 * SECOND }, { type: "damage", damageType: "physical", scale: { atk: 180 } }],
  },
  talent: { id: "H02-T", name: "Keen Eye", type: "attackCrit", perMille: 50 },
};

export const MIRA: HeroKit = {
  attack: { id: "H03-ATK", name: "Bell Pulse", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 80 } }] },
  a: { id: "H03-A", name: "Mend", cooldownTicks: 4 * SECOND, energy: 12, target: { pick: "lowestHpAlly", belowPct: 80 }, effects: [{ type: "heal", matkPct: 150 }] },
  b: { id: "H03-B", name: "Resonant Ward", cooldownTicks: 8 * SECOND, energy: 15, target: { pick: "lowestHpAlly", belowPct: 65 }, effects: [{ type: "shield", matkPct: 100, ticks: 4 * SECOND }] },
  passive: { id: "H03-P", name: "Second Chime", type: "secondHeal", matkPct: 50, cooldownTicks: 10 * SECOND },
  ultimate: { id: "H03-U", name: "Echo of Life", cooldownTicks: 0, energy: 0, target: { pick: "allAllies" }, when: { type: "rescue", twoPct: 70, onePct: 30 }, effects: [{ type: "cleanse" }, { type: "heal", matkPct: 140 }] },
  talent: { id: "H03-T", name: "Gentle Hands", type: "healing", pct: 10 },
};

export const CORIN: HeroKit = {
  attack: { id: "H04-ATK", name: "Ink Bolt", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 100 } }] },
  a: { id: "H04-A", name: "Fire Burst", cooldownTicks: 6 * SECOND, energy: 12, target: { pick: "allEnemies" }, when: { type: "enemiesAtLeast", count: 2 }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 85 } }] },
  b: {
    id: "H04-B", name: "Margin Seal", cooldownTicks: 7 * SECOND, energy: 15, target: { pick: "highestMatk" },
    effects: [{ type: "damage", damageType: "magic", scale: { matk: 140 } }, { type: "weaken", stat: "mdef", pct: 15, ticks: 4 * SECOND }],
  },
  passive: { id: "H04-P", name: "Annotation", type: "afterDispel", pct: 40, ticks: 6 * SECOND },
  ultimate: { id: "H04-U", name: "Rewrite Fate", cooldownTicks: 0, energy: 0, target: { pick: "allEnemies" }, effects: [{ type: "dispel" }, { type: "damage", damageType: "magic", scale: { matk: 150 }, solo: { matk: 220 } }] },
  talent: { id: "H04-T", name: "Arcane Precision", type: "pierceMagic", pct: 10 },
};

export const RHEA: HeroKit = {
  attack: { id: "H05-ATK", name: "Clockhand Cut", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] },
  a: { id: "H05-A", name: "Cleave", cooldownTicks: 7 * SECOND, energy: 12, target: { pick: "nearestRank" }, when: { type: "enemiesAtLeast", count: 2 }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 110 } }] },
  b: {
    id: "H05-B", name: "Counterweight", cooldownTicks: 8 * SECOND, energy: 15, target: { pick: "nearest" },
    effects: [{ type: "damage", damageType: "physical", scale: { atk: 145 } }, { type: "fortify", pct: 15, ticks: 3 * SECOND }],
  },
  passive: { id: "H05-P", name: "Last Watch", type: "lastStand", belowPct: 40, maxHpPct: 12, ticks: 5 * SECOND },
  ultimate: {
    id: "H05-U", name: "The Last Hour", cooldownTicks: 0, energy: 0, target: { pick: "allEnemies" },
    effects: [{ type: "damage", damageType: "physical", scale: { atk: 140 } }, { type: "tempo", pct: 15, ticks: 5 * SECOND }],
  },
  talent: { id: "H05-T", name: "Steady Grip", type: "frontAttack", pct: 5 },
};

export const SYLAS: HeroKit = {
  attack: { id: "H06-ATK", name: "Twin Cut", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 } }] },
  a: {
    id: "H06-A", name: "Night Mark", cooldownTicks: 8 * SECOND, energy: 12, target: { pick: "rearMostHurt" },
    effects: [{ type: "damage", damageType: "physical", scale: { atk: 110 } }, { type: "quarry", ticks: 5 * SECOND }],
  },
  b: {
    id: "H06-B", name: "Flank Slash", cooldownTicks: 7 * SECOND, energy: 15, target: { pick: "nearest", preferQuarry: true },
    effects: [{ type: "damage", damageType: "physical", scale: { atk: 100 }, quarry: { atk: 150 } }],
  },
  passive: { id: "H06-P", name: "Reverse Cut", type: "secondCut", atkPct: 40 },
  ultimate: {
    id: "H06-U", name: "Phantom Execution", cooldownTicks: 0, energy: 0, target: { pick: "mostHurt" },
    effects: [{ type: "damage", damageType: "physical", scale: { atk: 240 }, wounded: { belowPct: 35, scale: { atk: 300 } } }],
  },
  talent: { id: "H06-T", name: "Moth Wings", type: "wary", pct: 10 },
};

export const SERAPHINE: HeroKit = {
  attack: { id: "H09-ATK", name: "Prism Ray", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 95 } }] },
  a: {
    id: "H09-A", name: "Frost Shards", cooldownTicks: 8 * SECOND, energy: 12, target: { pick: "nearestRank" },
    effects: [{ type: "damage", damageType: "magic", scale: { matk: 85 } }, { type: "chill", ticks: 5 * SECOND }],
  },
  b: {
    id: "H09-B", name: "Winter Sigil", cooldownTicks: 8 * SECOND, energy: 15, target: { pick: "mostChilled" },
    effects: [{ type: "damage", damageType: "magic", scale: { matk: 130 } }, { type: "chill", ticks: 5 * SECOND }],
  },
  passive: { id: "H09-P", name: "Frost Bud", type: "frostBud", stunTicks: SECOND, cooldownTicks: 6 * SECOND },
  ultimate: {
    id: "H09-U", name: "Eternal Winter", cooldownTicks: 0, energy: 0, target: { pick: "allEnemies" },
    effects: [{ type: "damage", damageType: "magic", scale: { matk: 145 } }, { type: "chill", ticks: 5 * SECOND }],
  },
  talent: { id: "H09-T", name: "Refraction", type: "chilled", pct: 10 },
};

export const GARRICK: HeroKit = {
  attack: { id: "H08-ATK", name: "Hammer Blow", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "physical", scale: { atk: 60, def: 50 } }] },
  a: { id: "H08-A", name: "Shield Brace", cooldownTicks: 8 * SECOND, energy: 12, target: { pick: "self" }, effects: [{ type: "shield", maxHpPct: 10, ticks: 5 * SECOND }] },
  b: {
    id: "H08-B", name: "Cracking Blow", cooldownTicks: 9 * SECOND, energy: 15, target: { pick: "nearest" },
    effects: [{ type: "damage", damageType: "physical", scale: { def: 110 } }, { type: "weaken", stat: "atk", pct: 15, ticks: 4 * SECOND }],
  },
  passive: { id: "H08-P", name: "Counterblow", type: "counter", defPct: 45, cooldownTicks: 2 * SECOND },
  ultimate: { id: "H08-U", name: "Mountain's Wrath", cooldownTicks: 0, energy: 0, target: { pick: "allEnemies" }, effects: [{ type: "damage", damageType: "physical", scale: { def: 130 } }, { type: "stun", ticks: 10 }] },
  talent: { id: "H08-T", name: "Bridge Builder", type: "sturdyShield", pct: 15 },
};

export const LYRA: HeroKit = {
  attack: { id: "H07-ATK", name: "Star Note", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 80 } }] },
  a: { id: "H07-A", name: "Melody of Courage", cooldownTicks: 10 * SECOND, energy: 12, target: { pick: "allAllies" }, effects: [{ type: "empower", pct: 10, ticks: 5 * SECOND }] },
  b: { id: "H07-B", name: "Rhythm of Time", cooldownTicks: 9 * SECOND, energy: 15, target: { pick: "strongestOtherAlly" }, effects: [{ type: "haste", pct: 15, ticks: 4 * SECOND }] },
  passive: { id: "H07-P", name: "Resonance", type: "resonance", matkPct: 60, ticks: 3 * SECOND, cooldownTicks: 5 * SECOND },
  ultimate: { id: "H07-U", name: "Celestial Symphony", cooldownTicks: 0, energy: 0, target: { pick: "allAllies" }, when: { type: "enemiesAtLeast", count: 1 }, effects: [{ type: "echo", matkPct: 65, ticks: 6 * SECOND }] },
  talent: { id: "H07-T", name: "Encore", type: "encore", ticks: SECOND, minAllies: 3 },
};

export const AUREL: HeroKit = {
  attack: { id: "H10-ATK", name: "Lantern Tap", cooldownTicks: 0, energy: 8, target: { pick: "nearest" }, effects: [{ type: "damage", damageType: "magic", scale: { matk: 75 } }] },
  a: { id: "H10-A", name: "Field Dressing", cooldownTicks: 6 * SECOND, energy: 12, target: { pick: "lowestHpAlly", belowPct: 100 }, effects: [{ type: "heal", matkPct: 90 }] },
  b: { id: "H10-B", name: "Guiding Light", cooldownTicks: 9 * SECOND, energy: 15, target: { pick: "lowestHpAlly", belowPct: 100 }, effects: [{ type: "regen", matkPct: 30, everyTicks: SECOND, ticks: 4 * SECOND }] },
  passive: { id: "H10-P", name: "Steady Hands", type: "steadyHands", belowPct: 30, matkPct: 35, cooldownTicks: 8 * SECOND },
  ultimate: {
    id: "H10-U", name: "Second Sunrise", cooldownTicks: 0, energy: 0, target: { pick: "allAllies" }, when: { type: "allyBelow", pct: 60 },
    effects: [{ type: "heal", matkPct: 85 }, { type: "regen", matkPct: 25, everyTicks: SECOND, ticks: 3 * SECOND }],
  },
  talent: { id: "H10-T", name: "First Light", type: "firstLight", matkPct: 25 },
};
