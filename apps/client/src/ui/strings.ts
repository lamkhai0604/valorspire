import type { AutoStop } from "@valorspire/game-data";
import type { BuildingId } from "../world/base-map.ts";
import type { HeroId } from "../world/heroes.ts";

/** All player-facing text. The game is in English. */
export const STRINGS = {
  title: "Valorspire",
  place: "Home Base",
  hint: "Tap a path to walk. Tap a building to visit it.",
  party: "Party",
  close: "Close",
  loading: "Opening the gates…",
  artMissing: "The game art is missing",
  artMissingHelp: "Run npm run art:sync -- <path to ai-workspace>, then reload the page.",
  startFailed: "The base could not open",
  startFailedHelp: "This game needs WebGL. Reload the page or try another browser.",
  previewBlockedHelp: "Download the file, then open it in Chrome.",
  enterFloor: (n: number) => `Enter floor ${n}`,
  floor: (n: number) => `Floor ${n}`,
  floorNames: { 1: "Starfall Meadow" } as Record<number, string>,
  speed: "Battle speed",
  skip: "Skip",
  leave: "Leave",
  victory: "Victory",
  defeat: "Defeat",
  timeUp: "Time's up",
  cleared: (n: number, standing: number) => `Floor ${n} cleared with ${standing} of 4 heroes standing.`,
  notCleared: "The slimes held the meadow. Try again.",
  prototypeBattle: "Prototype: progress is kept in this browser only.",
  level: (n: number) => `Lv. ${n}`,
  levelUp: (from: number, to: number) => `Level up! ${from} → ${to}`,
  gainedXp: (n: number) => `+${n} XP`,
  again: "Fight again",
  toBase: "Back to base",
  menu: "Menu",
  heroes: "Heroes",
  summon: "Summon",
  adventure: "Adventure",
  gold: "Gold",
  highestFloor: (n: number) => (n > 0 ? `Highest floor: ${n}` : "No floor cleared yet"),
  recenter: "Center the view",
  hideUi: "Hide the interface",
  restore: "Tap or press Esc to bring the interface back",
  find: "Find",
  findHero: (name: string) => `Find ${name} on the map`,
  squadReady: "Main squad, ready to fight.",
  squadAway: "The squad is fighting in the tower.",
  reserve: (xp: number, max: number) => `Reserve ${xp} / ${max}`,
  towerFirst: (xp: number, rewards: string) => `First clear: +${xp} XP for each hero, ${rewards}.`,
  goldReward: (n: number) => `${n} gold`,
  soulReward: (name: string, n: number) => `${n} ${name} Soul${n > 1 ? "s" : ""}`,
  firstReward: (rewards: string) => `First clear reward: ${rewards}.`,
  fightAgain: "Fight again",
  regrouping: "The squad is gathering",
  souls: (have: number, need: number, stars: number) => `Souls ${have} / ${need} for ${stars}★`,
  maxStars: "Highest star reached",
  ascend: "Ascend",
  ascendHero: (name: string, stars: number) => `Raise ${name} to ${stars} stars`,
  towerCleared: "Cleared. Repeats take real time and give less XP.",
  moreFloors: "Floors 2 to 5 are not in this prototype yet.",
  autoRepeat: "Auto Repeat",
  battles: "Number of battles",
  startRepeat: "Start repeating",
  repeatTime: (min: number, max: number) => `Takes about ${min} to ${max} seconds in all.`,
  repeatXp: (min: number, max: number, pct: number) =>
    `${min === max ? `+${min}` : `+${min} to +${max}`} XP per hero for each win${pct < 100 ? ` (down to ${pct}%: heroes are above this floor's level)` : ""}.`,
  reservesFull: "Every hero has reached its XP limit, so repeating gives nothing.",
  summonLocked: "Locked until you clear floor 5.",
  watch: "Watch",
  stop: "Stop",
  summary: "Summary",
  done: "Done",
  fold: "Show or hide the details",
  stopping: "Stopping after this battle",
  timeLeft: (time: string) => `About ${time} left`,
  duration: (seconds: number) => (seconds < 60 ? `${Math.ceil(seconds)} s` : `${Math.floor(Math.ceil(seconds) / 60)} min ${Math.ceil(seconds) % 60} s`),
  liveBattle: (n: number, of: number) => `Live · Battle ${n} of ${of}`,
  autoTotals: (done: number, of: number, wins: number, losses: number, time: string) => `${done} of ${of} battles · ${wins} won · ${losses} lost · ${time}`,
  stopReason: {
    completed: "All battles finished.",
    defeat: "Stopped: the squad was defeated.",
    casualty: "Stopped: a hero fell.",
    reservesFull: "Stopped: every hero has reached its XP limit.",
    manual: "Stopped by you.",
    updated: "Ended early because the game was updated.",
  } satisfies Record<AutoStop, string>,
  notOpen: "Not available in this prototype yet.",
} as const;

/** Fixed classes from the hero registry. */
export const HERO_CLASS_TEXT: Record<HeroId, string> = { kaelen: "Tanker", elyra: "Archer", mira: "Healer", corin: "Mage" };

export interface BuildingText {
  name: string;
  summary: string;
}

/** What each building is for, from the GDD v0.3 and owner decisions D2 and D3. */
export const BUILDING_TEXT: Record<BuildingId, BuildingText> = {
  tower_gate: { name: "Tower Gate", summary: "The way into the hundred-floor Spire. Floors 1 to 5 open first." },
  great_hall: { name: "Great Hall", summary: "Check your climb and ready the squad before a battle." },
  inn: { name: "Inn", summary: "Home for all your heroes. Four of them keep you company outside, and the rest relax in here." },
  training_hall: { name: "Training Hall", summary: "Spend what you bring back from the dungeons to strengthen your heroes." },
  infirmary: { name: "Infirmary", summary: "Heroes who fall in battle rest here until they recover. Higher levels take longer." },
  summon: { name: "Summon", summary: "Call new heroes to your side here once you have cleared floor 5." },
};
