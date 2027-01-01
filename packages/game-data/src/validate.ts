import { RARITY_PCT, validateBattleInput, type BattleInput, type Encounter, type HelperSpec } from "@valorspire/sim";
import { levelCap } from "./progression.ts";
import type { GameData } from "./types.ts";

export class GameDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GameDataError";
  }
}

const ROLES = new Set(["tank", "warrior", "assassin", "archer", "mage", "healer", "support"]);

/** Cross-checks a content bundle. Throws GameDataError on the first problem. */
export function validateGameData(data: GameData): void {
  const fail = (m: string): never => {
    throw new GameDataError(m);
  };
  if (!data.dataVersion) fail("dataVersion is required");

  for (const [key, h] of Object.entries(data.heroes)) {
    if (key !== h.id) fail(`hero key ${key} does not match id ${h.id}`);
    if (!ROLES.has(h.role)) fail(`hero ${h.id} has unknown role ${h.role}`);
    if (!Object.hasOwn(RARITY_PCT, h.rarity)) fail(`hero ${h.id} has unknown rarity ${String(h.rarity)}`);
  }
  for (const [key, en] of Object.entries(data.enemies)) {
    if (key !== en.id) fail(`enemy key ${key} does not match id ${en.id}`);
  }
  if (Object.keys(data.heroes).some((id) => id in data.enemies)) fail("hero and enemy ids must not overlap");

  for (const m of data.starterSquad) {
    if (m.stars !== 1) fail(`starter ${m.templateId} must start at 1 star`);
    if (m.level > levelCap(m.stars)) fail(`starter ${m.templateId} is above its level cap`);
  }

  const encounterIds = new Set<string>();
  const check = (enc: Encounter, helper?: HelperSpec) => {
    if (encounterIds.has(enc.id)) fail(`encounter id ${enc.id} is used twice`);
    encounterIds.add(enc.id);
    const probe: BattleInput = {
      seed: 0,
      dataVersion: data.dataVersion,
      heroes: data.heroes,
      enemies: data.enemies,
      squad: data.starterSquad,
      encounter: enc,
      ...(helper ? { helper } : {}),
    };
    try {
      validateBattleInput(probe);
    } catch (err) {
      fail(`encounter ${enc.id}: ${(err as Error).message}`);
    }
  };

  data.floors.forEach((f, i) => {
    if (f.floor !== i + 1) fail(`floors must be numbered 1..n in order (found ${f.floor} at position ${i + 1})`);
    if (!Number.isInteger(f.xpReferenceLevel) || f.xpReferenceLevel < 1) fail(`floor ${f.floor} needs a positive xpReferenceLevel`);
    if (!Number.isInteger(f.xp) || f.xp < 1) fail(`floor ${f.floor} needs positive xp`);
    const { shards, souls, joins } = f.firstClearReward;
    if (!Number.isInteger(shards) || shards < 0) fail(`floor ${f.floor} needs a whole number of Name Shards`);
    for (const [id, count] of Object.entries(souls)) {
      if (!data.starterSquad.some((m) => m.templateId === id)) fail(`floor ${f.floor} gives Souls for ${id}, whom the player may not own`);
      if (!Number.isInteger(count) || count < 1) fail(`floor ${f.floor} Soul counts must be positive integers`);
    }
    if (joins && (!data.heroes[joins.templateId] || data.starterSquad.some((m) => m.templateId === joins.templateId))) fail(`floor ${f.floor}: ${joins.templateId} cannot join`);
    if (joins && (!Number.isInteger(joins.level) || joins.level < 1 || joins.level > levelCap(1))) fail(`floor ${f.floor}: joining level must be 1-${levelCap(1)}`);
    check(f.encounter, f.helper);
  });
  for (const d of data.dungeons) {
    const ids = d.difficulties.map((x) => x.id).join(",");
    if (ids !== "easy,normal,hard") fail(`dungeon ${d.id} must have easy, normal and hard`);
    for (const diff of d.difficulties) {
      if (!Number.isInteger(diff.dispatchSeconds) || diff.dispatchSeconds <= 0) fail(`${d.id}/${diff.id}: dispatchSeconds must be positive`);
      check(diff.encounter);
    }
  }
}
