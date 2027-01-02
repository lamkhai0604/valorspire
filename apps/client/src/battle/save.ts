import {
  AUTO_RULES,
  autoRulesFit,
  EPIC_GUARANTEE,
  REGROUP_TICKS,
  SHARDS_PER_CALL,
  advanceAuto,
  autoTicks,
  FIRST_CLEAR_GEAR,
  addMaterials,
  floorMaterials,
  gearDropRules,
  LOOT_RULES,
  type GearDropRules,
  type MaterialBag,
  bestGear,
  canWear,
  enhanceCost,
  estimateAutoSeconds,
  gainXp,
  gearBonus,
  infirmarySeconds,
  gearDrop,
  heroAppearance,
  APPEARANCE_RULES,
  type AppearanceId,
  gearLine,
  MAX_PLUS,
  newAutoState,
  nextBattleTick,
  nextStar,
  placeholderData,
  heroesOf,
  requestAutoStop,
  salvageGold,
  reserveFull,
  sampleBattleTicks,
  summon,
  towerXp,
  type AutoHero,
  type AutoPlan,
  type AutoState,
  type GearDrop,
  type GearItem,
  type GearSlot,
  type HeroXp,
  type SummonSize,
  type SummonedHero,
} from "@valorspire/game-data";
import { sceneFor, type SceneId } from "../story/scenes.ts";
import { DEFAULT_FORMATION, TICKS_PER_SECOND, isFormation, type BattleResult, type FormationId, type SquadMember, type StatBonus } from "@valorspire/sim";

export interface SavedHero extends HeroXp {
  stars: number;
  souls: number;
  /** Milliseconds since 1970 until which the hero rests at the Infirmary. */
  restUntil?: number;
}

export interface FirstClear {
  gold: number;
  /** Hero Souls by hero id. */
  souls: Record<string, number>;
  /** Name Shards, which pay for calls at the summoning circle. */
  shards: number;
  gear: readonly GearDrop[];
  /** Floor materials, on top of the rest. */
  materials: MaterialBag;
  /** A hero who joins the player, like Rhea after floor 5. */
  joins?: { templateId: string; level: number };
}

export interface OwnedGear extends GearItem {
  id: number;
  /** Hero id, or null while it lies in the bag. */
  wearer: string | null;
}

/** Everything a floor pays the first time. */
export const firstClearOf = (floor: number): FirstClear => ({ ...placeholderData.floors[floor - 1]!.firstClearReward, gear: FIRST_CLEAR_GEAR[floor] ?? [], materials: floorMaterials(floor, "first") });

export interface HeroGain {
  templateId: string;
  stars: number;
  gained: number;
  before: HeroXp;
  after: HeroXp;
}

export interface AutoRun {
  plan: AutoPlan;
  squad: AutoHero[];
  state: AutoState;
  /** Gear this batch has brought home. */
  found: GearDrop[];
  /** Materials this batch has brought home. */
  materials?: MaterialBag;
  /** What each win pays, fixed when the batch starts (loot rules version, materials and gear odds). */
  loot?: { rules: number; repeat: MaterialBag; gear: GearDropRules };
  /** How the squad looked when the batch started; gear is locked while it runs. */
  looks?: Record<string, AppearanceId[]>;
  /** The appearance rules those looks were made under. Looks from other rules show the painted art. */
  lookRules?: number;
  startedAt: number;
}

export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface SaveData {
  /** Placeholder data and rules change often, so a save from another version starts over. */
  version: string;
  heroes: Record<string, SavedHero>;
  /** The main squad by slot, and how it stands. */
  lineup: string[];
  formation: FormationId;
  cleared: number[];
  gold: number;
  shards: number;
  /** Calls since the last Epic. */
  pity: number;
  /** The Epic the player hopes for. */
  wish: string | null;
  /** The free ten calls were used. */
  welcomeUsed: boolean;
  gear: OwnedGear[];
  /** Number for the next piece of gear. */
  nextGear: number;
  /** Floor materials. Saves from before them get what their cleared floors paid. */
  materials: MaterialBag;
  auto: AutoRun | null;
  /** Talks already shown or skipped. Missing in saves from before them. */
  scenes?: SceneId[];
  /** The talk a first win has earned and the player has not seen yet. */
  sceneDue?: SceneId | null;
}

const KEY = "valorspire.prototype";
const VERSION = `${placeholderData.dataVersion}/${AUTO_RULES}`;
/** These versions differ from now only in formations, monsters and combat, so their progress is kept. */
const EARLIER = new Set(["0.0.6-placeholder/0.6.0/3", "0.0.6-placeholder/0.7.0/3", "0.0.7-placeholder/0.8.0/3", "0.0.8-placeholder/0.9.0/3", "0.0.9-placeholder/0.10.0/3", "0.0.10-placeholder/0.11.0/3", "0.0.11-placeholder/0.11.0/3", "0.0.11-placeholder/0.12.0/3", "0.0.12-placeholder/0.13.0/3", "0.0.13-placeholder/0.14.0/3", "0.0.13-placeholder/0.15.0/3", "0.0.13-placeholder/0.16.0/3", "0.0.14-placeholder/0.16.0/3"]);
const STARTERS = placeholderData.starterSquad;
const startLineup = () => [...STARTERS].sort((a, b) => a.slot - b.slot).map((m) => m.templateId);

const fresh = (): SaveData => ({
  version: VERSION,
  heroes: Object.fromEntries(STARTERS.map((m) => [m.templateId, { level: m.level, xp: 0, stars: m.stars, souls: 0 }])),
  lineup: startLineup(),
  formation: DEFAULT_FORMATION,
  cleared: [],
  gold: 0,
  shards: 0,
  pity: 0,
  wish: null,
  welcomeUsed: false,
  gear: [],
  nextGear: 1,
  materials: {},
  auto: null,
});

const newGear = (drops: readonly GearDrop[], from: number): OwnedGear[] => drops.map((d, i) => ({ ...d, plus: 0, id: from + i, wearer: null }));
/** What the cleared floors would have paid, for saves from before gear. */
const earnedGear = (cleared: readonly number[]) => newGear(cleared.flatMap((n) => firstClearOf(n).gear), 1);
/** The same for saves from before floor materials. Repeats they won earlier are not counted. */
const earnedMaterials = (cleared: readonly number[]) => addMaterials(...cleared.map((n) => floorMaterials(n, "first")));
/** What a batch on this floor pays per win, under the rules of today. */
const lootFor = (floor: number) => ({ rules: LOOT_RULES, repeat: floorMaterials(floor, "repeat"), gear: gearDropRules(floor) });
/** The same for saves from before Name Shards. */
const earnedShards = (cleared: readonly number[]) => cleared.reduce((sum, n) => sum + placeholderData.floors[n - 1]!.firstClearReward.shards, 0);

/**
 * PROTOTYPE ONLY: stands in for the server. It keeps progress in this browser
 * and applies the same rules from game-data. A player could edit it, which is
 * why the real game keeps all of this on the server.
 */
export class Save {
  private data: SaveData;
  private readonly store: Store | null;

  constructor(store: Store | null, start: Partial<Pick<SaveData, "heroes" | "cleared">> = {}) {
    this.store = store;
    this.data = this.read() ?? { ...fresh(), ...start };
  }

  private read(): SaveData | null {
    try {
      const data = JSON.parse(this.store?.getItem(KEY) ?? "null") as SaveData | null;
      if (data && EARLIER.has(data.version)) {
        const gear = data.gear ?? earnedGear(data.cleared);
        return { ...fresh(), ...data, shards: data.shards ?? earnedShards(data.cleared), gear, nextGear: data.nextGear ?? gear.length + 1, materials: data.materials ?? earnedMaterials(data.cleared), version: VERSION, auto: data.auto && autoRulesFit(data.auto.plan.rules) ? data.auto : null };
      }
      return data?.version === VERSION ? { ...data, materials: data.materials ?? earnedMaterials(data.cleared) } : null;
    } catch {
      return null;
    }
  }

  private write(): void {
    try {
      this.store?.setItem(KEY, JSON.stringify(this.data));
    } catch {
      // Private windows and previews may refuse storage; the game still works until it is closed.
    }
  }

  get gold(): number {
    return this.data.gold;
  }

  get shards(): number {
    return this.data.shards;
  }

  get materials(): MaterialBag {
    return this.data.materials;
  }

  /** The talk before a floor's first fight, or null once it was shown or the floor is cleared. A lost fight does not bring it back. */
  sceneBefore(floor: number): SceneId | null {
    const id = this.isCleared(floor) ? null : sceneFor(floor, "before");
    return id && !this.data.scenes?.includes(id) ? id : null;
  }

  /** The talk after the last first win, until it is seen. It waits through a reload. */
  get sceneDue(): SceneId | null {
    return this.data.sceneDue ?? null;
  }

  sceneSeen(id: SceneId): void {
    this.data.scenes = [...new Set([...(this.data.scenes ?? []), id])];
    if (this.data.sceneDue === id) this.data.sceneDue = null;
    this.write();
  }

  get highestFloor(): number {
    return Math.max(0, ...this.data.cleared);
  }

  get auto(): AutoRun | null {
    return this.data.auto;
  }

  get autoActive(): boolean {
    return this.data.auto !== null && this.data.auto.state.stop === null;
  }

  /** Nobody could gain anything, so a batch would only waste time. The server refuses it too. */
  get reservesFull(): boolean {
    return this.lineup.every((id) => reserveFull(this.hero(id), this.hero(id).stars));
  }

  isCleared(floor: number): boolean {
    return this.data.cleared.includes(floor);
  }

  hero(templateId: string): SavedHero {
    return this.data.heroes[templateId] ?? { level: 1, xp: 0, stars: 1, souls: 0 };
  }

  /** The main squad at its current levels and stars. */
  get squad(): SquadMember[] {
    return this.lineup.map((templateId, slot) => {
      const { level, stars } = this.hero(templateId);
      return { templateId, slot, level, stars, ...this.bonusPart(templateId) };
    });
  }

  /** Hero ids by slot. */
  get lineup(): readonly string[] {
    return this.data.lineup;
  }

  get formation(): FormationId {
    return this.data.formation;
  }

  /** Heroes who stay home. They earn nothing from battles. */
  get reserve(): string[] {
    return Object.keys(this.data.heroes).filter((id) => !this.lineup.includes(id));
  }

  /** Same rules as the server: four different heroes the player owns, and no change while a batch runs. */
  setLineup(lineup: readonly string[], formation: FormationId): boolean {
    const valid = lineup.length === STARTERS.length && new Set(lineup).size === lineup.length && lineup.every((id) => Object.hasOwn(this.data.heroes, id));
    if (this.autoActive || !valid || !isFormation(formation)) return false;
    this.data.lineup = [...lineup];
    this.data.formation = formation;
    this.write();
    return true;
  }

  canAscend(templateId: string): boolean {
    const { stars, souls } = this.hero(templateId);
    const next = nextStar(stars);
    return !this.autoActive && next !== null && souls >= next.souls;
  }

  /** Spends Souls for one star. The higher cap lets the hero use any experience in reserve. */
  ascend(templateId: string): void {
    if (!this.canAscend(templateId)) return;
    const hero = this.hero(templateId);
    const next = nextStar(hero.stars)!;
    const { level, xp } = gainXp(hero, 0, next.stars);
    this.data.heroes[templateId] = { level, xp, stars: next.stars, souls: hero.souls - next.souls };
    this.write();
  }

  /** What the floor's first clear pays this save. A hero the player already has does not join again. */
  firstClear(floorNumber: number): FirstClear {
    const { joins, ...rest } = firstClearOf(floorNumber);
    return joins && !this.owns(joins.templateId) ? { ...rest, joins } : rest;
  }

  /** Records a fight on a floor that was not cleared yet. Repeats go through `startAuto`, which takes real time. */
  /** `fallen` and `endsAt` come from the battle: whoever fell, also in a win, rests from its end. */
  settle(floorNumber: number, outcome: BattleResult["outcome"], fallen: readonly string[] = [], endsAt = Date.now()): { gains: HeroGain[]; first: FirstClear | null } {
    const floor = placeholderData.floors[floorNumber - 1]!;
    const first = outcome === "win" && !this.isCleared(floorNumber);
    const paid = first ? this.firstClear(floorNumber) : null;
    if (first) {
      const { gold, souls, shards, gear, materials } = firstClearOf(floorNumber);
      this.data.cleared.push(floorNumber);
      this.data.sceneDue = sceneFor(floorNumber, "after");
      this.data.gold += gold;
      this.data.materials = addMaterials(this.data.materials, materials);
      this.data.shards += shards;
      this.addGear(gear);
      for (const [id, count] of Object.entries(souls)) this.data.heroes[id] = { ...this.hero(id), souls: this.hero(id).souls + count };
      // Rhea joins once, on the bench, even if the fight ended early. A player who already has her keeps her as she is.
      const joins = floor.firstClearReward.joins;
      if (joins && !this.owns(joins.templateId)) this.data.heroes[joins.templateId] = { level: joins.level, xp: 0, stars: 1, souls: 0 };
    }
    const gains = this.lineup.map((templateId): HeroGain => {
      const before = this.hero(templateId);
      const share = first ? "firstClear" : outcome === "win" ? "repeatClear" : "loss";
      const { level, xp, credited } = gainXp(before, towerXp(floor.xp, share, before.level, floor.xpReferenceLevel), before.stars);
      this.data.heroes[templateId] = { ...before, level, xp };
      if (fallen.includes(templateId)) this.sendToInfirmary(templateId, before.level, endsAt);
      return { templateId, stars: before.stars, gained: credited, before, after: { level, xp } };
    });
    this.write();
    return { gains, first: paid };
  }

  /**
   * The guest hero fights beside the squad only until the floor is cleared. A save that already has
   * the guest in its lineup (an older save could summon Rhea before floor 5) fights with that copy
   * from the start instead, so the field never holds the same hero twice.
   */
  hasGuest(floorNumber: number): boolean {
    const helper = placeholderData.floors[floorNumber - 1]?.helper;
    return helper !== undefined && !this.isCleared(floorNumber) && !this.lineup.includes(helper.member.templateId);
  }

  // Infirmary

  /** The prototype has no Infirmary upgrades yet, so it stays at level 1. */
  private sendToInfirmary(templateId: string, level: number, from: number): void {
    this.data.heroes[templateId] = { ...this.hero(templateId), restUntil: from + infirmarySeconds(level, 1) * 1000 };
  }

  /** Seconds a hero still rests, 0 when ready. */
  restLeft(templateId: string, now = Date.now()): number {
    return Math.max(0, Math.ceil(((this.data.heroes[templateId]?.restUntil ?? 0) - now) / 1000));
  }

  /** Everyone at the Infirmary, the first to recover on top. */
  resting(now = Date.now()): string[] {
    return Object.keys(this.data.heroes).filter((id) => this.restLeft(id, now) > 0).sort((a, b) => this.restLeft(a, now) - this.restLeft(b, now));
  }

  /** A battle needs the whole squad on its feet, as on the server. */
  squadReady(now = Date.now()): boolean {
    return this.lineup.every((id) => this.restLeft(id, now) === 0);
  }

  owns(templateId: string): boolean {
    return Object.hasOwn(this.data.heroes, templateId);
  }

  // Summoning

  get wish(): string | null {
    return this.data.wish;
  }

  setWish(templateId: string): void {
    if (!heroesOf(placeholderData.heroes, "epic").includes(templateId)) return;
    this.data.wish = templateId;
    this.write();
  }

  /** An Epic comes within this many calls. */
  get epicWithin(): number {
    return EPIC_GUARANTEE - this.data.pity;
  }

  /** Name Shards for this many calls. The first ten calls are free. */
  summonCost(count: SummonSize): number {
    return count === 10 && !this.data.welcomeUsed ? 0 : count * SHARDS_PER_CALL;
  }

  /** Pays, draws and grants at once, like the server, so closing the page during the show loses nothing. */
  summon(count: SummonSize, seed: number): { results: SummonedHero[]; welcomeGift: SummonedHero | null } | null {
    const cost = this.summonCost(count);
    if (this.data.shards < cost) return null;
    const welcome = cost === 0;
    const { results, pity, welcomeGift } = summon(placeholderData.heroes, { count, seed, pity: this.data.pity, wish: this.data.wish, owned: new Set(Object.keys(this.data.heroes)), welcome });
    for (const { heroId, fresh } of results) {
      const hero = this.hero(heroId);
      this.data.heroes[heroId] = fresh ? hero : { ...hero, souls: hero.souls + 1 };
    }
    // Saved in the same write as welcomeUsed, so a reload never gives it twice.
    if (welcomeGift) this.data.heroes[welcomeGift.heroId] = this.hero(welcomeGift.heroId);
    this.data.shards -= cost;
    this.data.pity = pity;
    if (welcome) this.data.welcomeUsed = true;
    this.write();
    return { results, welcomeGift };
  }

  /** TEST BUILD ONLY: the prototype has too few floors to earn many. */
  addTestShards(count: number): void {
    this.data.shards += count;
    this.write();
  }

  // Gear

  get gear(): readonly OwnedGear[] {
    return this.data.gear;
  }

  private addGear(drops: readonly GearDrop[]): void {
    this.data.gear.push(...newGear(drops, this.data.nextGear));
    this.data.nextGear += drops.length;
  }

  /** How the squad looks with what it wears now, for a battle about to start. */
  get looks(): Record<string, AppearanceId[]> {
    return Object.fromEntries(this.lineup.map((id) => [id, heroAppearance(id, this.data.gear.filter((g) => g.wearer === id))]));
  }

  worn(templateId: string, slot: GearSlot): OwnedGear | null {
    return this.data.gear.find((g) => g.wearer === templateId && gearLine(g).slot === slot) ?? null;
  }

  /** Flat stats from everything a hero wears. */
  bonus(templateId: string): StatBonus {
    return gearBonus(this.data.gear.filter((g) => g.wearer === templateId));
  }

  /** Left out without gear, so such a battle has the same input as before gear existed. */
  private bonusPart(templateId: string): { bonus?: StatBonus } {
    return this.data.gear.some((g) => g.wearer === templateId) ? { bonus: this.bonus(templateId) } : {};
  }

  /** Heroes out on a batch keep what they wear until it ends. */
  isAway(templateId: string | null): boolean {
    return templateId !== null && this.autoActive && this.lineup.includes(templateId);
  }

  private find(id: number): OwnedGear | null {
    const item = this.data.gear.find((g) => g.id === id);
    return item && !this.isAway(item.wearer) ? item : null;
  }

  /** Puts a piece on. It leaves its former wearer, and what was in the slot goes to the bag. */
  wear(id: number, templateId: string): boolean {
    const item = this.find(id);
    const hero = placeholderData.heroes[templateId];
    if (!item || !hero || !this.owns(templateId) || this.isAway(templateId) || !canWear(hero.role, item)) return false;
    const old = this.worn(templateId, gearLine(item).slot);
    if (old) old.wearer = null;
    item.wearer = templateId;
    this.write();
    return true;
  }

  takeOff(id: number): void {
    const item = this.find(id);
    if (!item) return;
    item.wearer = null;
    this.write();
  }

  /** Fills each slot with the best piece nobody else wears. */
  wearBest(templateId: string): void {
    const hero = placeholderData.heroes[templateId];
    if (!hero || this.isAway(templateId)) return;
    const free = this.data.gear.filter((g) => g.wearer === null || g.wearer === templateId);
    for (const item of bestGear(hero, free)) if (item.wearer !== templateId) this.wear(item.id, templateId);
  }

  canEnhance(id: number): boolean {
    const item = this.find(id);
    return item !== null && item.plus < MAX_PLUS && this.data.gold >= enhanceCost(item);
  }

  enhance(id: number): void {
    if (!this.canEnhance(id)) return;
    const item = this.find(id)!;
    this.data.gold -= enhanceCost(item);
    item.plus += 1;
    this.write();
  }

  /** Only from the bag, so nobody loses what they wear by mistake. */
  salvage(id: number): void {
    const item = this.find(id);
    if (!item || item.wearer !== null) return;
    this.data.gold += salvageGold(item);
    this.data.gear = this.data.gear.filter((g) => g !== item);
    this.write();
  }

  /** TEST BUILD ONLY. */
  addTestGear(drops: readonly GearDrop[], gold: number): void {
    this.addGear(drops);
    this.data.gold += gold;
    this.write();
  }

  /** The batch that would start now. */
  planAuto(floorNumber: number, requested: number, seed: number): { plan: AutoPlan; squad: AutoHero[]; samples: number[] } {
    const { dataVersion, heroes, enemies, floors } = placeholderData;
    const floor = floors[floorNumber - 1]!;
    const battle = { dataVersion, heroes, enemies, encounter: floor.encounter, formation: this.formation };
    const squad = this.lineup.map((id, slot): AutoHero => {
      const { level, xp, stars } = this.hero(id);
      return { id, slot, level, xp, stars, ...this.bonusPart(id) };
    });
    const samples = sampleBattleTicks({ battle }, squad);
    return { squad, samples, plan: { rules: AUTO_RULES, floor: floorNumber, requested, seed, battle, floorXp: floor.xp, referenceLevel: floor.xpReferenceLevel, regroupTicks: REGROUP_TICKS, typicalTicks: samples[samples.length >> 1]! } };
  }

  startAuto(floor: number, requested: number, seed: number, now: number): void {
    if (this.autoActive || this.reservesFull || !this.isCleared(floor) || !this.squadReady(now)) return;
    const { plan, squad } = this.planAuto(floor, requested, seed);
    this.data.auto = { plan, squad, state: newAutoState(squad), found: [], materials: {}, loot: lootFor(floor), looks: this.looks, lookRules: APPEARANCE_RULES, startedAt: now };
    this.write();
  }

  /** Pays every battle that has ended by now, also after the page was closed. */
  tickAuto(now: number): void {
    const run = this.data.auto;
    if (!run || run.state.stop !== null) return;
    this.applyAuto(run, advanceAuto(run.plan, run.state, autoTicks(run.startedAt, now)));
  }

  stopAuto(now: number): void {
    const run = this.data.auto;
    if (run) this.applyAuto(run, requestAutoStop(run.plan, run.state, autoTicks(run.startedAt, now)));
  }

  /** Clears a finished batch once its summary was read. */
  dismissAuto(): void {
    if (this.autoActive) return;
    this.data.auto = null;
    this.write();
  }

  private applyAuto(run: AutoRun, state: AutoState): void {
    if (state === run.state) return;
    const { battles } = run.state;
    // The same battle always drops the same thing, however often or late it is settled.
    // A batch from before loot was pinned takes today's rules once, and keeps them from then on.
    const loot = (run.loot ??= lootFor(run.plan.floor));
    const found = state.battles.slice(battles.length).flatMap((b, i) => (b.outcome === "win" ? (gearDrop(run.plan.floor, run.plan.seed, battles.length + i, loot.gear) ?? []) : []));
    run.found = [...run.found, ...found];
    this.addGear(found);
    // Each new win pays the floor's repeat materials once; a loss or a stopped battle pays none.
    const won = state.battles.slice(battles.length).filter((b) => b.outcome === "win").map(() => loot.repeat);
    run.materials = addMaterials(run.materials ?? {}, ...won);
    this.data.materials = addMaterials(this.data.materials, ...won);
    run.state = state;
    for (const h of state.heroes) this.data.heroes[h.id] = { ...this.hero(h.id), level: h.level, xp: h.xp };
    // Anyone who fell in the last battle rests from its end, however late the player comes back.
    if (state.stop !== null && state.endTick !== null) {
      const last = state.battles.at(-1);
      const end = run.startedAt + (state.endTick / TICKS_PER_SECOND) * 1000;
      for (const id of last?.fallen ?? []) this.sendToInfirmary(id, last!.heroes.find((h) => h.id === id)!.from, end);
    }
    this.write();
  }
}

/** A batch's looks, if they were made under today's appearance rules; otherwise none, so the painted art shows. */
export const batchLooks = (run: AutoRun): Record<string, AppearanceId[]> => (run.lookRules === APPEARANCE_RULES ? (run.looks ?? {}) : {});

export const secondsLeft = (run: AutoRun, now: number): number => estimateAutoSeconds(run.plan, run.state, autoTicks(run.startedAt, now));

/** Seconds since the battle under way began, or below zero while the squad gathers for it. */
export const secondsIntoBattle = (run: AutoRun, now: number): number => (now - run.startedAt) / 1000 - nextBattleTick(run.plan, run.state) / TICKS_PER_SECOND;

/** Everything a batch has earned so far. */
export function autoGains(run: AutoRun): HeroGain[] {
  return run.squad.map((h) => {
    const after = run.state.heroes.find((x) => x.id === h.id)!;
    return {
      templateId: h.id,
      stars: h.stars,
      gained: run.state.battles.reduce((sum, b) => sum + b.heroes.find((x) => x.id === h.id)!.xp, 0),
      before: { level: h.level, xp: h.xp },
      after: { level: after.level, xp: after.xp },
    };
  });
}
