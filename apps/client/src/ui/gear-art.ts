import type { GearItem, GearLineId, GearSlot } from "@valorspire/game-data";
import type { Rarity } from "@valorspire/sim";
import { el } from "./dom.ts";

/**
 * PLACEHOLDER ART drawn in code until the painted item icons arrive. One drawing
 * per kind of gear; the metal and the gem change with the rarity.
 */
interface Paint {
  /** Metal: light, middle, dark. */
  a: string;
  b: string;
  c: string;
  gem: string;
}
const PAINT: Record<Rarity, Paint> = {
  common: { a: "#e8edf3", b: "#a9b4c2", c: "#6c7889", gem: "#8fd0ff" },
  rare: { a: "#dcd0ff", b: "#9d83e0", c: "#5b46a3", gem: "#7ff0e0" },
  epic: { a: "#fff0b8", b: "#efbd47", c: "#a96f16", gem: "#ff7a5c" },
};
const LINE = "#1c1730";
const WOOD = "#8a5a34";
const WOOD_LIGHT = "#b98050";
const HIDE = "#7a4c30";

const gem = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff" stroke="none" opacity=".85"/>`;

const DRAW = {
  shield: ({ a, b, c, gem: g }) =>
    `<path d="M32 5 56 13v18c0 15-10 23-24 28C18 54 8 46 8 31V13z" fill="${c}"/><path d="M32 11 50 17v14c0 11-7 17-18 21-11-4-18-10-18-21V17z" fill="${b}"/><path d="M32 11v41c-11-4-18-10-18-21V17z" fill="${a}" stroke="none"/><path d="M32 11v41M14 28h36" fill="none" stroke="${c}" stroke-width="3"/>${gem(32, 28, 6.5, g)}`,
  greatsword: ({ a, b, c, gem: g }) =>
    `<g transform="rotate(45 32 32)"><path d="M32-6l7 9v38H25V3z" fill="${b}"/><path d="M32-6v47h-7V3z" fill="${a}" stroke="none"/><path d="M32 2v34" stroke="${c}" stroke-width="2"/><path d="M15 41h34l3 5-3 4H15l-3-4z" fill="${c}"/><path d="M28.500 50h7v13h-7z" fill="${HIDE}"/>${gem(32, 45.500, 3.800, g)}<circle cx="32" cy="66" r="4.500" fill="${c}"/></g>`,
  bow: ({ a, b, c, gem: g }) =>
    `<path d="M14 8C42 10 54 22 56 50" fill="none" stroke="${LINE}" stroke-width="10"/><path d="M14 8C42 10 54 22 56 50" fill="none" stroke="${WOOD_LIGHT}" stroke-width="6"/><path d="M33 14c10 4 15 9 18 18" fill="none" stroke="${b}" stroke-width="7"/><path d="M14 8 56 50" stroke="#efe6d2" stroke-width="1.800"/><path d="M8 56 44 20" stroke="${LINE}" stroke-width="5"/><path d="M8 56 44 20" stroke="${a}" stroke-width="2.200"/><path d="M50 14l-3 12-9-9z" fill="${a}"/><path d="M6 50l8 8-9 3-2-2z" fill="${c}"/>${gem(43.500, 20.500, 0.100, g)}`,
  daggers: ({ a, b, c, gem: g }) =>
    [1, -1].map((side) => `<g transform="translate(32 32) scale(${side} 1) rotate(38)"><path d="M-2 10c-9-12-9-26 1-39 8 12 11 26 7 39z" fill="${b}"/><path d="M-2 10c-9-12-9-26 1-39 1 14 1 27 1 39z" fill="${a}" stroke="none"/><path d="M-10 9h22v5h-22z" fill="${c}"/><path d="M-2 14h6v14h-6z" fill="${HIDE}"/>${gem(1, 30, 3.500, g)}</g>`).join(""),
  staff: ({ a, b, c, gem: g }) =>
    `<path d="M10 58 38 26" stroke="${LINE}" stroke-width="9"/><path d="M10 58 38 26" stroke="${WOOD}" stroke-width="5"/><path d="M15 50l5 4" stroke="${b}" stroke-width="4"/><circle cx="44" cy="19" r="14" fill="none" stroke="${LINE}" stroke-width="8"/><circle cx="44" cy="19" r="14" fill="none" stroke="${b}" stroke-width="4.500"/><path d="M34 9a14 14 0 0 1 14-3.500" fill="none" stroke="${a}" stroke-width="4"/>${gem(44, 19, 6.500, g)}<path d="M34 30l6 1" stroke="${c}" stroke-width="4"/>`,
  tome: ({ a, b, c, gem: g }) =>
    `<path d="M12 12c0-4 2-6 6-6h34v46H18c-4 0-6 2-6 5z" fill="${c}"/><path d="M12 57c0-4 2-6 6-6h34v7H18c-4 0-6 2-6-1z" fill="#f3e7cd"/><path d="M20 6h32v45H20z" fill="${b}"/><path d="M20 6h7v45h-7z" fill="${a}" stroke="none"/><path d="M31 12h16v32H31z" fill="none" stroke="${a}" stroke-width="2"/>${gem(39, 28, 6, g)}<path d="M39 15v4M39 37v4" stroke="${a}" stroke-width="2.500"/>`,
  harp: ({ a, b, c, gem: g }) =>
    `<path d="M16 58V10c14 0 30 10 36 26 2 7 0 14-4 18z" fill="none" stroke="${LINE}" stroke-width="8"/><path d="M16 58V10c14 0 30 10 36 26 2 7 0 14-4 18z" fill="none" stroke="${b}" stroke-width="4"/><path d="M16 10c8 0 16 4 22 10" fill="none" stroke="${a}" stroke-width="3"/><path d="M16 56h34" stroke="${c}" stroke-width="5"/><path d="M23 14v40M30 17v37M37 22v32M44 30v24" stroke="#efe6d2" stroke-width="1.400"/>${gem(16, 10, 5, g)}`,
  plate: ({ a, b, c, gem: g }) =>
    `<path d="M18 9l8 4c2 5 10 5 12 0l8-4 11 9-6 13-4-1v25c-9 5-21 5-30 0V30l-4 1-6-13z" fill="${b}"/><path d="M18 9l8 4c1 3 3 4 6 4v41c-6 0-11-1-15-3V30l-4 1-6-13z" fill="${a}" stroke="none"/><path d="M18 30c5 5 10 5 14 1 4 4 9 4 14-1M20 42c8 3 16 3 24 0M32 17v41" fill="none" stroke="${c}" stroke-width="2.500"/>${gem(32, 25, 4.500, g)}`,
  coat: ({ a, b, c, gem: g }) =>
    `<path d="M22 8h20l12 9-4 15-5-1 3 27-14-3-2-9-2 9-14 3 3-27-5 1-4-15z" fill="${HIDE}"/><path d="M22 8l10 14L42 8l6 5-12 19v23l-4-9-4 9V32L16 13z" fill="${b}"/><path d="M22 8l10 14v10L16 13z" fill="${a}" stroke="none"/><path d="M18 38h28" stroke="${c}" stroke-width="4"/>${gem(32, 38, 4, g)}`,
  robe: ({ a, b, c, gem: g }) =>
    `<path d="M24 7h16l13 13-5 11-6-4 9 31H13l9-31-6 4-5-11z" fill="${b}"/><path d="M24 7h8v51H13l9-31-6 4-5-11z" fill="${a}" stroke="none"/><path d="M24 7c0 8 4 12 8 15 4-3 8-7 8-15M32 22v36M16 51h32" fill="none" stroke="${c}" stroke-width="3"/><path d="M21 31h22" stroke="${WOOD}" stroke-width="4"/>${gem(32, 31, 4, g)}`,
  vigor: ({ a, b, c, gem: g }) =>
    `<path d="M14 6c2 12 8 16 18 18 10-2 16-6 18-18" fill="none" stroke="${LINE}" stroke-width="5"/><path d="M14 6c2 12 8 16 18 18 10-2 16-6 18-18" fill="none" stroke="${b}" stroke-width="2.200"/><path d="M32 58C18 48 13 41 13 33c0-11 14-14 19-4 5-10 19-7 19 4 0 8-5 15-19 25z" fill="${c}"/><path d="M32 51c-9-7-13-12-13-18 0-6 9-8 13 2 4-10 13-8 13-2 0 6-4 11-13 18z" fill="${g}"/><path d="M23 32c0-3 3-4 5-2" fill="none" stroke="${a}" stroke-width="3"/>`,
  might: ({ a, b, c, gem: g }) =>
    `<path d="M10 12c12 9 32 9 44 0" fill="none" stroke="${LINE}" stroke-width="6"/><path d="M10 12c12 9 32 9 44 0" fill="none" stroke="${WOOD_LIGHT}" stroke-width="3"/><path d="M21 19h22l-2 9H23z" fill="${c}"/><path d="M23 28h18c1 14-3 24-15 32 2-9 0-20-3-32z" fill="#f6efe0"/><path d="M23 28h7c3 12 1 23-4 32 2-9 0-20-3-32z" fill="${a}" stroke="none"/><path d="M22 24h20" stroke="${b}" stroke-width="3"/>${gem(32, 23.500, 3.500, g)}`,
  focus: ({ a, b, c, gem: g }) =>
    `<path d="M32 4 50 26 32 60 14 26z" fill="${b}"/><path d="M32 4v56L14 26z" fill="${a}" stroke="none"/><path d="M32 4 50 26 32 60 14 26z" fill="none"/><path d="M32 30v28" stroke="${c}" stroke-width="2.500"/>${gem(32, 26, 6.500, g)}`,
  ward: ({ a, b, c, gem: g }) =>
    `<circle cx="32" cy="9" r="5.500" fill="none" stroke="${LINE}" stroke-width="6"/><circle cx="32" cy="9" r="5.500" fill="none" stroke="${b}" stroke-width="2.500"/><path d="M12 48c5-5 5-10 5-17 0-10 6-16 15-16s15 6 15 16c0 7 0 12 5 17z" fill="${b}"/><path d="M12 48c5-5 5-10 5-17 0-10 6-16 15-16v33z" fill="${a}" stroke="none"/><path d="M17 38h30" stroke="${c}" stroke-width="3"/><circle cx="32" cy="54" r="5.500" fill="${c}"/>${gem(32, 29, 4.500, g)}`,
} as Record<GearLineId, (p: Paint) => string>;

/** Alternative lines: their base drawing with a forge star in the corner, so a bag tells them apart by shape as well as by colour. */
const forged = (base: GearLineId) => (p: Paint) => `${DRAW[base](p)}<path d="M53 3l2.6 5.4 5.9.9-4.3 4.1 1 5.9L53 16.5l-5.2 2.8 1-5.9-4.3-4.1 5.9-.9z" fill="${p.gem}" stroke="${LINE}" stroke-width="1.6"/>`;
const ALT: Partial<Record<GearLineId, (p: Paint) => string>> = {
  // A tall square guard, where the shield is round-topped.
  bastion: ({ a, b, c, gem: g }) =>
    `<path d="M14 6h36v34c0 10-8 16-18 20-10-4-18-10-18-20z" fill="${c}"/><path d="M19 11h26v28c0 7-5 12-13 15-8-3-13-8-13-15z" fill="${b}"/><path d="M19 11h13v43c-8-3-13-8-13-15z" fill="${a}" stroke="none"/><path d="M19 24h26M19 37h26" stroke="${c}" stroke-width="3"/>${gem(32, 18, 4.500, g)}`,
  sentinel: forged("greatsword"),
  longwatch: forged("bow"),
  duskwatch: forged("daggers"),
  hearth: forged("staff"),
  wardbound: forged("tome"),
};
Object.assign(DRAW, ALT);

const EMPTY: Record<GearSlot, GearLineId> = { weapon: "greatsword", armor: "plate", charm: "vigor" };

/** A framed item. Without one it shows the outline of what belongs there. */
export function gearTile(slot: GearSlot, item: GearItem | null): HTMLElement {
  const tile = el("span", item ? `gear-tile is-${item.rarity}` : "gear-tile is-empty");
  const art = DRAW[item?.line ?? EMPTY[slot]](PAINT[item?.rarity ?? "common"]);
  tile.innerHTML = `<svg viewBox="-3 -3 70 70" aria-hidden="true" focusable="false" stroke="${LINE}" stroke-width="2.200" stroke-linejoin="round" stroke-linecap="round">${art}</svg>`;
  if (item && item.plus > 0) tile.append(el("b", "gear-plus", `+${item.plus}`));
  return tile;
}
