import {
  AUTO_RULES,
  EPIC_GUARANTEE,
  REGROUP_TICKS,
  SHARDS_PER_CALL,
  advanceAuto,
  autoTicks,
  estimateAutoSeconds,
  gainXp,
  newAutoState,
  nextBattleTick,
  nextStar,
  placeholderData,
  heroesOf,
  requestAutoStop,
  reserveFull,
  sampleBattleTicks,
  summon,
  towerXp,
  type AutoHero,
  type AutoPlan,
  type AutoState,
  type HeroXp,
  type SummonSize,
  type SummonedHero,
} from "@valorspire/game-data";
import { DEFAULT_FORMATION, TICKS_PER_SECOND, isFormation, type BattleResult, type FormationId, type SquadMember } from "@valorspire/sim";

export interface SavedHero extends HeroXp {
  stars: number;
  souls: number;
}

export interface FirstClear {
  gold: number;
  /** Hero Souls by hero id. */
  souls: Record<string, number>;
  /** Name Shards, which pay for calls at the summoning circle. */
  shards: number;
}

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
  auto: AutoRun | null;
}

const KEY = "valorspire.prototype";
const VERSION = `${placeholderData.dataVersion}/${AUTO_RULES}`;
/** These versions differ from now only in formations, monsters and combat, so their progress is kept. */
const EARLIER = new Set(["0.0.6-placeholder/0.6.0/3", "0.0.6-placeholder/0.7.0/3", "0.0.7-placeholder/0.8.0/3", "0.0.8-placeholder/0.9.0/3", "0.0.9-placeholder/0.10.0/3", "0.0.10-placeholder/0.11.0/3"]);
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
  auto: null,
});

/** What the cleared floors would have paid, for saves from before Name Shards. */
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
      if (data && EARLIER.has(data.version)) return { ...fresh(), ...data, shards: data.shards ?? earnedShards(data.cleared), version: VERSION, auto: null };
      return data?.version === VERSION ? data : null;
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
      return { templateId, slot, level, stars };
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

  /** Records a fight on a floor that was not cleared yet. Repeats go through `startAuto`, which takes real time. */
  settle(floorNumber: number, outcome: BattleResult["outcome"]): { gains: HeroGain[]; first: FirstClear | null } {
    const floor = placeholderData.floors[floorNumber - 1]!;
    const first = outcome === "win" && !this.isCleared(floorNumber);
    if (first) {
      const { gold, souls, shards } = floor.firstClearReward;
      this.data.cleared.push(floorNumber);
      this.data.gold += gold;
      this.data.shards += shards;
      for (const [id, count] of Object.entries(souls)) this.data.heroes[id] = { ...this.hero(id), souls: this.hero(id).souls + count };
      // Floor 5 cannot be shown yet, so Rhea joining is only on the server for now.
    }
    const gains = this.lineup.map((templateId): HeroGain => {
      const before = this.hero(templateId);
      const share = first ? "firstClear" : outcome === "win" ? "repeatClear" : "loss";
      const { level, xp, credited } = gainXp(before, towerXp(floor.xp, share, before.level, floor.xpReferenceLevel), before.stars);
      this.data.heroes[templateId] = { ...before, level, xp };
      return { templateId, stars: before.stars, gained: credited, before, after: { level, xp } };
    });
    this.write();
    return { gains, first: first ? floor.firstClearReward : null };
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
  summon(count: SummonSize, seed: number): SummonedHero[] | null {
    const cost = this.summonCost(count);
    if (this.data.shards < cost) return null;
    const welcome = cost === 0;
    const { results, pity } = summon(placeholderData.heroes, { count, seed, pity: this.data.pity, wish: this.data.wish, owned: new Set(Object.keys(this.data.heroes)), welcome });
    for (const { heroId, fresh } of results) {
      const hero = this.hero(heroId);
      this.data.heroes[heroId] = fresh ? hero : { ...hero, souls: hero.souls + 1 };
    }
    this.data.shards -= cost;
    this.data.pity = pity;
    if (welcome) this.data.welcomeUsed = true;
    this.write();
    return results;
  }

  /** TEST BUILD ONLY: the prototype has too few floors to earn many. */
  addTestShards(count: number): void {
    this.data.shards += count;
    this.write();
  }

  /** The batch that would start now. */
  planAuto(floorNumber: number, requested: number, seed: number): { plan: AutoPlan; squad: AutoHero[]; samples: number[] } {
    const { dataVersion, heroes, enemies, floors } = placeholderData;
    const floor = floors[floorNumber - 1]!;
    const battle = { dataVersion, heroes, enemies, encounter: floor.encounter, formation: this.formation };
    const squad = this.lineup.map((id, slot): AutoHero => {
      const { level, xp, stars } = this.hero(id);
      return { id, slot, level, xp, stars };
    });
    const samples = sampleBattleTicks({ battle }, squad);
    return { squad, samples, plan: { rules: AUTO_RULES, floor: floorNumber, requested, seed, battle, floorXp: floor.xp, referenceLevel: floor.xpReferenceLevel, regroupTicks: REGROUP_TICKS, typicalTicks: samples[samples.length >> 1]! } };
  }

  startAuto(floor: number, requested: number, seed: number, now: number): void {
    if (this.autoActive || this.reservesFull || !this.isCleared(floor)) return;
    const { plan, squad } = this.planAuto(floor, requested, seed);
    this.data.auto = { plan, squad, state: newAutoState(squad), startedAt: now };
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
    run.state = state;
    for (const h of state.heroes) this.data.heroes[h.id] = { ...this.hero(h.id), level: h.level, xp: h.xp };
    this.write();
  }
}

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
