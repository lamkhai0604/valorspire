import type { Point } from "../world/geometry.ts";
import { GOLD, WARM, clamp01, ease, type Brush } from "./brush.ts";

/** How long the burst over a hero who levelled up lasts, in seconds after the fight ends. */
export const LEVEL_UP_SECONDS = 3.2;

/**
 * A column of gold light, a ring at the feet, rising sparks and "LEVEL UP!" over a hero
 * whose level went up in this fight. Drawn on the effects canvas in effect units
 * (a hero stands about 138 tall). `since` is seconds after the fight ended.
 */
export function drawLevelUp(b: Brush, feet: Point, since: number, clock: number, calm: boolean, label: string): void {
  const age = since - 0.25;
  if (age < 0 || age > LEVEL_UP_SECONDS) return;
  const { g } = b;
  const fadeIn = ease(age / 0.35);
  const fadeOut = 1 - ease((age - (LEVEL_UP_SECONDS - 0.6)) / 0.6);
  const k = Math.min(fadeIn, fadeOut);
  const top = feet.y - 190;

  // The column of light.
  g.save();
  const column = g.createLinearGradient(0, feet.y, 0, top);
  column.addColorStop(0, `rgba(255,217,130,${0.55 * k})`);
  column.addColorStop(1, "rgba(255,217,130,0)");
  g.fillStyle = column;
  const half = 30 + 6 * Math.sin(clock * 6);
  g.beginPath();
  g.moveTo(feet.x - half, feet.y);
  g.lineTo(feet.x - half * 0.55, top);
  g.lineTo(feet.x + half * 0.55, top);
  g.lineTo(feet.x + half, feet.y);
  g.closePath();
  g.fill();
  g.restore();

  // A ring that opens at the feet once, then a soft glow.
  const ring = clamp01(age / 0.7);
  b.ring(feet, 20 + 70 * ring, GOLD, 4 * (1 - ring) + 1, (1 - ring) * k, 0.32);
  b.glow(feet, 70, "255,217,130", 0.35 * k);

  // Sparks drift up the column.
  for (let i = 0; i < 8; i++) {
    const phase = calm ? i / 8 : (age * 0.7 + i / 8) % 1;
    const x = feet.x + Math.sin(i * 2.4 + (calm ? 0 : clock * 1.5)) * half * 0.8;
    const y = feet.y - phase * 180;
    b.star(x, y, 4 + 3 * (1 - phase), WARM, k * (1 - phase), i, 4);
  }

  // The words pop in above the head and float up a little.
  const pop = calm ? 1 : age < 0.3 ? 0.6 + 0.6 * ease(age / 0.3) : 1.2 - 0.2 * ease((age - 0.3) / 0.3);
  const rise = calm ? 0 : 14 * ease(age / 1.2);
  g.save();
  g.globalAlpha = k;
  g.translate(feet.x, top - 6 - rise);
  g.scale(pop, pop);
  g.font = "800 26px 'Alegreya Sans', sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = 6;
  g.strokeStyle = "rgba(60,30,0,0.9)";
  g.strokeText(label, 0, 0);
  const fill = g.createLinearGradient(0, -14, 0, 14);
  fill.addColorStop(0, "#fff6c8");
  fill.addColorStop(1, "#f2b33a");
  g.fillStyle = fill;
  g.fillText(label, 0, 0);
  g.restore();
}
