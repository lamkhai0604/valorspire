import type { MaterialId } from "@valorspire/game-data";
import { el } from "./dom.ts";

/** PLACEHOLDER ART drawn in code, in the manner of gear-art.ts, until painted icons arrive. */
const LINE = "#1c1730";
const shine = (path: string) => `<path d="${path}" fill="none" stroke="#fff" stroke-width="2.4" opacity=".8"/>`;
const coin = (x: number, y: number) => `<ellipse cx="${x}" cy="${y + 4}" rx="13" ry="7" fill="#a8741a"/><ellipse cx="${x}" cy="${y}" rx="13" ry="7" fill="#f2c44f"/><ellipse cx="${x}" cy="${y}" rx="8" ry="4" fill="none" stroke="#a8741a" stroke-width="1.6"/>`;

const DRAW: Record<"gold" | "shards" | MaterialId, string> = {
  gold: `${coin(22, 50)}${coin(43, 48)}${coin(32, 39)}${coin(21, 29)}${coin(44, 28)}${coin(33, 18)}${shine("M25 15c3-3 8-4 12-3")}`,
  shards: `<path d="M34 3 50 25 38 61 17 40 20 17z" fill="#3b9fc9"/><path d="M34 3 31 33 17 40 20 17z" fill="#bff1ff"/><path d="M34 3l16 22-19 8z" fill="#7fdcf4"/><path d="M31 33l7 28L17 40z" fill="#58bfe2"/><path d="M52 40l8 8-6 12-9-9z" fill="#7fdcf4"/>${shine("M25 17l-1 13")}`,
  starshard: `<path d="M32 3l8 19 20 3-15 14 5 21-18-11-18 11 5-21L4 25l20-3z" fill="#f2c44f"/><path d="M32 3v46L14 60l5-21L4 25l20-3z" fill="#fff0b0" stroke="none"/><path d="M32 18v20M20 29l12 9 12-9M32 38l-7 12M32 38l7 12" fill="none" stroke="#a8741a" stroke-width="1.8"/>`,
  hide: `<path d="M20 6l6 5h12l6-5 8 6-4 9 6 14-9 4 2 12-9 7-6-6h-4l-6 6-9-7 2-12-9-4 6-14-4-9z" fill="#a8703f"/><path d="M26 16h12l6 12-4 14-8 5-8-5-4-14z" fill="#d6a270" stroke="none"/><path d="M27 24l3 3M37 24l-3 3M32 33v6" stroke="#7a4c30" stroke-width="2.4"/>`,
  ironScrap: `<path d="M6 40l18-9 12 6-3 15-19 5z" fill="#8492a3"/><path d="M6 40l18-9 12 6-16 8z" fill="#dfe6ee"/><path d="M30 12l17-6 11 10-5 17-17 1-9-10z" fill="#8492a3"/><path d="M30 12l17-6 11 10-18 7z" fill="#eef3f8"/><circle cx="44" cy="28" r="3.2" fill="#56606d"/><path d="M40 44l14-5 6 9-10 10-11-3z" fill="#aab6c4"/><path d="M14 47l6 2" stroke="#b5683a" stroke-width="3"/>`,
  amberResin: `<path d="M32 4c9 13 19 22 19 35 0 12-8 20-19 20S13 51 13 39C13 26 23 17 32 4z" fill="#e58a22"/><path d="M32 4v55c-11 0-19-8-19-20C13 26 23 17 32 4z" fill="#ffc35a" stroke="none"/><path d="M36 36c5 0 7 3 7 7s-3 7-7 7" fill="none" stroke="#a8581a" stroke-width="2.4"/><circle cx="37" cy="31" r="2.6" fill="#a8581a" stroke="none"/>${shine("M21 35c1-5 4-9 7-13")}`,
  riftGlass: `<path d="M12 12l20-8 8 20-14 12z" fill="#b79bff"/><path d="M12 12l20-8-6 32z" fill="#ecdfff"/><path d="M44 20l14 12-12 26-11-22z" fill="#8a63e6"/><path d="M44 20l-9 16 11 22z" fill="#c6adff"/><path d="M10 40l13 2 6 16-16 2z" fill="#9d7bf0"/><path d="M10 40l13 2-10 18z" fill="#dccbff"/>`,
  wardenSeal: `<path d="M20 38l-6 22 11-5 7 7 7-7 11 5-6-22z" fill="#9c2f2a"/><circle cx="32" cy="25" r="21" fill="#e9b949"/><circle cx="32" cy="25" r="15" fill="#f8df98"/><path d="M32 14l9 4v8c0 6-4 9-9 11-5-2-9-5-9-11v-8z" fill="#6c7889"/><path d="M32 14v23c-5-2-9-5-9-11v-8z" fill="#dfe6ee" stroke="none"/>`,
};

export function rewardArt(kind: keyof typeof DRAW): HTMLElement {
  const box = el("span", "reward-art");
  box.innerHTML = `<svg viewBox="-3 -3 70 70" aria-hidden="true" focusable="false" stroke="${LINE}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${DRAW[kind]}</svg>`;
  return box;
}
