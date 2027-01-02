import {
  ENEMY_SLOTS,
  HERO_SLOTS,
  MAX_LEVEL,
  MAX_SQUAD_SIZE,
  MAX_STARS,
  MAX_TIME_LIMIT_TICKS,
  MIN_STARS,
  RARITY_PCT,
} from "./constants.ts";
import { FORMATION_IDS, isFormation } from "./formation.ts";
import type { BattleInput, UnitTemplate } from "./types.ts";

export class BattleInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BattleInputError";
  }
}

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const inRange = (v: unknown, lo: number, hi: number): v is number => isInt(v) && v >= lo && v <= hi;

function fail(message: string): never {
  throw new BattleInputError(message);
}

export function validateTemplate(t: UnitTemplate, where: string): void {
  const s = t.stats;
  if (!t.id) fail(`${where}: template has no id`);
  if (!inRange(s.hp, 1, 10_000_000)) fail(`${where} ${t.id}: hp must be a positive integer`);
  for (const key of ["atk", "def", "matk", "mdef"] as const) {
    if (!inRange(s[key], 0, 10_000_000)) fail(`${where} ${t.id}: ${key} must be a non-negative integer`);
  }
  if (!inRange(s.attackIntervalTicks, 1, 600)) fail(`${where} ${t.id}: attackIntervalTicks must be 1-600`);
  if (!inRange(s.range, 1, 3)) fail(`${where} ${t.id}: range must be 1-3`);
  if (!inRange(s.critPerMille, 0, 1000)) fail(`${where} ${t.id}: critPerMille must be 0-1000`);
  if (t.rarity !== undefined && !Object.hasOwn(RARITY_PCT, t.rarity)) fail(`${where} ${t.id}: unknown rarity ${String(t.rarity)}`);
  if (!Array.isArray(t.rules)) fail(`${where} ${t.id}: rules must be an array`);
  if (t.skill) {
    if (!inRange(t.skill.cooldownTicks, 1, 6000)) fail(`${where} ${t.id}: skill cooldown must be 1-6000`);
    if (t.skill.firstUseTicks !== undefined && !inRange(t.skill.firstUseTicks, 1, 6000)) fail(`${where} ${t.id}: skill firstUseTicks must be 1-6000`);
    if (!inRange(t.skill.powerPct, 0, 10_000)) fail(`${where} ${t.id}: skill powerPct must be 0-10000`);
  }
  if (t.skill?.poison) {
    const { powerPct, everyTicks, ticks } = t.skill.poison;
    if (t.skill.effect === "heal") fail(`${where} ${t.id}: a heal cannot poison`);
    if (!inRange(powerPct, 1, 10_000) || !inRange(everyTicks, 1, 600) || !inRange(ticks, everyTicks, 6000)) fail(`${where} ${t.id}: poison numbers are out of range`);
  }
  if (t.bulwark) {
    const { maxHpPct, ticks, warnTicks, cooldownTicks, firstUseTicks } = t.bulwark;
    if (!inRange(maxHpPct, 1, 100) || !inRange(ticks, 1, cooldownTicks) || !inRange(warnTicks, 1, cooldownTicks - 1) || !inRange(firstUseTicks, warnTicks + 1, 6000)) fail(`${where} ${t.id}: shield numbers are out of range`);
  }
  if (t.boss) {
    const { cycleTicks, guard, blow, last } = t.boss;
    if (!inRange(cycleTicks, 1, 6000)) fail(`${where} ${t.id}: boss cycle must be 1-6000`);
    if (!inRange(guard.ticks, 0, blow.chargeAt) || !inRange(blow.chargeAt, 1, blow.impactAt - 1) || !inRange(blow.impactAt, 2, cycleTicks - 1)) fail(`${where} ${t.id}: boss guard, charge and blow must follow each other within the cycle`);
    if (!inRange(guard.pct, 0, 90) || !inRange(last.belowPct, 0, 100) || !inRange(last.attackIntervalTicks, 1, 600)) fail(`${where} ${t.id}: boss numbers are out of range`);
    for (const pct of [blow.powerPct, last.atkPct, last.blowPct]) if (!inRange(pct, 0, 10_000)) fail(`${where} ${t.id}: boss power must be 0-10000`);
  }
  if (t.kit) {
    for (const [slot, action] of Object.entries({ attack: t.kit.attack, a: t.kit.a, b: t.kit.b, ultimate: t.kit.ultimate })) {
      if (!inRange(action.cooldownTicks, 0, 6000)) fail(`${where} ${t.id}: ${slot} cooldown must be 0-6000`);
      if (!inRange(action.energy, 0, 100)) fail(`${where} ${t.id}: ${slot} energy must be 0-100`);
      if (!Array.isArray(action.effects) || action.effects.length === 0) fail(`${where} ${t.id}: ${slot} has no effects`);
    }
  }
  for (const rule of t.rules) {
    if (rule.do.type === "useSkill" && !t.skill) fail(`${where} ${t.id}: rule uses a skill the unit does not have`);
  }
}

/** Throws BattleInputError on the first problem found. */
export function validateBattleInput(input: BattleInput): void {
  if (!inRange(input.seed, 0, 0xffffffff)) fail("seed must be an unsigned 32-bit integer");
  if (typeof input.dataVersion !== "string" || input.dataVersion === "") fail("dataVersion is required");

  const { squad, encounter } = input;
  if (!Array.isArray(squad) || squad.length < 1 || squad.length > MAX_SQUAD_SIZE) {
    fail(`squad must have 1-${MAX_SQUAD_SIZE} heroes`);
  }
  const heroSlots = new Set<number>();
  for (const m of squad) {
    if (!inRange(m.slot, 0, HERO_SLOTS - 1)) fail(`hero slot must be 0-${HERO_SLOTS - 1}`);
    if (heroSlots.has(m.slot)) fail(`hero slot ${m.slot} is used twice`);
    heroSlots.add(m.slot);
    if (!inRange(m.level, 1, MAX_LEVEL)) fail(`hero level must be 1-${MAX_LEVEL}`);
    if (Object.values(m.bonus ?? {}).some((v) => !inRange(v, 0, 1_000_000))) fail("gear stats must be whole numbers, zero or more");
    if (!inRange(m.stars, MIN_STARS, MAX_STARS)) fail(`hero stars must be ${MIN_STARS}-${MAX_STARS}`);
    const t = input.heroes[m.templateId];
    if (!t) fail(`unknown hero template ${m.templateId}`);
    validateTemplate(t, "hero");
  }

  if (input.formation !== undefined && !isFormation(input.formation)) fail(`formation must be one of ${FORMATION_IDS.join(", ")}`);

  if (input.helper !== undefined) {
    const h = input.helper;
    if (!inRange(h.member.level, 1, MAX_LEVEL)) fail(`helper level must be 1-${MAX_LEVEL}`);
    if (!inRange(h.member.stars, MIN_STARS, MAX_STARS)) fail(`helper stars must be ${MIN_STARS}-${MAX_STARS}`);
    if (!inRange(h.joinAtTick, 0, encounter.timeLimitTicks)) fail("helper joinAtTick is outside the time limit");
    if (h.joinWithWave !== undefined && (encounter.mode !== "survival" || !inRange(h.joinWithWave, 0, encounter.waves.length - 1))) fail("helper joinWithWave must name a wave of a survival encounter");
    const t = input.heroes[h.member.templateId];
    if (!t) fail(`unknown helper template ${h.member.templateId}`);
    validateTemplate(t, "helper");
  }
  if (input.requireSquadSurvivor !== undefined && typeof input.requireSquadSurvivor !== "boolean") {
    fail("requireSquadSurvivor must be a boolean");
  }

  if (encounter.mode !== "normal" && encounter.mode !== "survival") fail("encounter mode must be normal or survival");
  if (!inRange(encounter.timeLimitTicks, 1, MAX_TIME_LIMIT_TICKS)) {
    fail(`timeLimitTicks must be 1-${MAX_TIME_LIMIT_TICKS}`);
  }
  if (!Array.isArray(encounter.waves) || encounter.waves.length < 1) fail("encounter needs at least one wave");
  if (encounter.mode === "normal" && encounter.waves.length !== 1) fail("normal encounters have exactly one wave");

  let lastAt = 0;
  encounter.waves.forEach((wave, i) => {
    if (wave.enemies.length < 1 || wave.enemies.length > ENEMY_SLOTS) fail(`wave ${i} needs 1-${ENEMY_SLOTS} enemies`);
    if (wave.atTick !== undefined) {
      if (!inRange(wave.atTick, 0, encounter.timeLimitTicks)) fail(`wave ${i} atTick is outside the time limit`);
      if (wave.atTick < lastAt) fail(`wave ${i} spawns before the previous wave`);
      lastAt = wave.atTick;
    }
    const slots = new Set<number>();
    for (const e of wave.enemies) {
      if (!inRange(e.slot, 0, ENEMY_SLOTS - 1)) fail(`enemy slot must be 0-${ENEMY_SLOTS - 1}`);
      if (slots.has(e.slot)) fail(`wave ${i}: enemy slot ${e.slot} is used twice`);
      slots.add(e.slot);
      if (!inRange(e.level, 1, MAX_LEVEL)) fail(`enemy level must be 1-${MAX_LEVEL}`);
      const t = input.enemies[e.templateId];
      if (!t) fail(`unknown enemy template ${e.templateId}`);
      validateTemplate(t, "enemy");
    }
  });
}
