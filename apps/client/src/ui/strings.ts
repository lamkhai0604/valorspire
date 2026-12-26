import type { BuildingId } from "../world/base-map.ts";

/** All player-facing text. The game is in English. */
export const STRINGS = {
  title: "Valorspire",
  place: "Home Base",
  prototype: "Prototype",
  hint: "Tap a path to walk. Tap a building to visit it.",
  party: "Party",
  walking: "Walking",
  resting: "Resting",
  close: "Close",
  loading: "Opening the gates…",
  artMissing: "The game art is missing",
  artMissingHelp: "Run npm run art:sync -- <path to ai-workspace>, then reload the page.",
  startFailed: "The base could not open",
  startFailedHelp: "This game needs WebGL. Reload the page or try another browser.",
  previewBlockedHelp: "Download the file, then open it in Chrome.",
  enterFloor: "Enter floor 1",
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
  prototypeBattle: "Prototype: levels reset when you close the game.",
  level: (n: number) => `Lv. ${n}`,
  levelUp: (from: number, to: number) => `Level up! ${from} → ${to}`,
  gainedXp: (n: number) => `+${n} XP`,
  again: "Fight again",
  toBase: "Back to base",
  notOpen: "Not available in this prototype yet.",
} as const;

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
