/** Eight screen-relative facings, clockwise from north, in the order the sprite sheets use. */
export const FACINGS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
export type Facing = (typeof FACINGS)[number];

/** Facing for a movement on screen (y grows downward). Keeps `current` when there is no movement. */
export function facingFor(dx: number, dy: number, current: Facing): Facing {
  if (dx === 0 && dy === 0) return current;
  const clockwiseFromNorth = Math.atan2(dx, -dy);
  const index = Math.round(clockwiseFromNorth / (Math.PI / 4));
  return FACINGS[(index + 8) % 8]!;
}
