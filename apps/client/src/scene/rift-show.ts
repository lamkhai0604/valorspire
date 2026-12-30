import type { Rift } from "../battle/rift.ts";
import type { Point } from "../world/geometry.ts";
import { TAU, clamp01, ease, type Brush } from "./brush.ts";

/**
 * PLACEHOLDER drawing of floor 5's shadow and rift (owner decision 2026-12-27).
 * There is no art for either yet; this keeps the scene readable until the art team
 * delivers it. Everything is drawn on the effects canvas, in arena pixels divided by `unit`.
 */
export interface RiftMoment {
  /** Seconds since the intro began, while it plays; otherwise null. */
  intro: number | null;
  /** Battle seconds once the fight has begun; otherwise null. */
  t: number | null;
  /** When each wave came, in battle seconds. */
  waves: readonly number[];
  /** Seconds since a won fight ended, for the shadow's farewell; otherwise null. */
  farewell: number | null;
  /** A lost fight leaves the rift open. */
  lost: boolean;
  /** Real seconds, for things that drift. */
  clock: number;
  line: string;
}

const ARENA_WIDTH = 1672;
const RIFT_HEIGHT = 340;
const SHADOW_HEIGHT = 290;

/** How far open the rift is, 0..1. */
export function riftOpening(rift: Rift, m: RiftMoment): number {
  if (m.intro !== null) return ease((m.intro - 1.3) / 1.0);
  if (m.t !== null) {
    const closes = (m.waves.at(-1) ?? 0) + 3;
    return 1 - ease(m.t - closes);
  }
  return m.lost ? 1 : 0;
}

/** How much of the shadow shows, 0..1. */
export function shadowShown(rift: Rift, m: RiftMoment): number {
  if (m.intro !== null) return Math.min(ease((m.intro - 0.2) / 0.7), 1 - ease((m.intro - (rift.intro - 1.1)) / 0.7));
  if (m.farewell !== null) return Math.min(ease((m.farewell - 0.2) / 0.6), 1 - ease((m.farewell - (rift.farewell - 0.9)) / 0.8));
  return 0;
}

/** The rift and the shadow go under the units, so anyone in front of them covers them. What it says goes on `over`. */
export function drawRift(b: Brush, over: Brush, rift: Rift, m: RiftMoment, unit: number): void {
  const at = (p: Point): Point => ({ x: p.x / unit, y: p.y / unit });
  const open = riftOpening(rift, m);
  const flare = m.t === null ? 0 : Math.max(0, ...m.waves.map((w) => (m.t! >= w - 0.4 && m.t! < w + 0.9 ? Math.sin(((m.t! - w + 0.4) / 1.3) * Math.PI) : 0)));
  if (open > 0.01) tear(b, at(rift.centre), RIFT_HEIGHT / unit, open, flare, m.clock);
  const shown = shadowShown(rift, m);
  if (shown > 0.01) {
    const raise = m.intro !== null && m.intro > 1.1 && m.intro < 2.3 ? Math.sin(((m.intro - 1.1) / 1.2) * Math.PI) : 0;
    shadow(b, at(rift.shadow), SHADOW_HEIGHT / unit, shown, raise, m.clock);
  }
  if (m.farewell !== null) {
    const k = Math.min(ease((m.farewell - 0.9) / 0.3), 1 - ease((m.farewell - (rift.farewell - 1.1)) / 0.3));
    if (k > 0.01) speech(over, at(rift.shadow), SHADOW_HEIGHT / unit, m.line, k, ARENA_WIDTH / unit);
  }
}

/** A tall, jagged tear in the air, dark at its heart and purple at its edges. */
function tear(b: Brush, c: Point, height: number, open: number, flare: number, clock: number): void {
  const { g } = b;
  const half = height / 2;
  const width = (38 + 22 * flare) * open;
  b.glow(c, height * (0.55 + 0.25 * flare) * open, "150,80,255", 0.5 * open + 0.3 * flare);
  const edge = (side: 1 | -1): Point[] =>
    Array.from({ length: 13 }, (_, i) => {
      const k = i / 12;
      const bulge = Math.sin(k * Math.PI);
      const jag = ((i * 37) % 7) / 7 - 0.5;
      return { x: c.x + side * (bulge * width + jag * 10 * open) + Math.sin(clock * 3 + i) * 2, y: c.y - half * open + k * height * open };
    });
  const left = edge(-1);
  const right = edge(1);
  g.save();
  g.beginPath();
  g.moveTo(left[0]!.x, left[0]!.y);
  for (const p of left) g.lineTo(p.x, p.y);
  for (const p of [...right].reverse()) g.lineTo(p.x, p.y);
  g.closePath();
  const fill = g.createLinearGradient(c.x - width, c.y, c.x + width, c.y);
  fill.addColorStop(0, "rgba(190,120,255,0.95)");
  fill.addColorStop(0.35, "rgba(30,0,50,0.98)");
  fill.addColorStop(0.65, "rgba(30,0,50,0.98)");
  fill.addColorStop(1, "rgba(190,120,255,0.95)");
  g.fillStyle = fill;
  g.shadowColor = "rgba(180,110,255,0.9)";
  g.shadowBlur = 24;
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = 3;
  g.strokeStyle = `rgba(235,210,255,${0.8 * open})`;
  g.stroke();
  g.restore();
  // Motes drawn into the tear.
  for (let i = 0; i < 14; i++) {
    const k = (clock * 0.35 + i / 14) % 1;
    const a = (i / 14) * TAU;
    const r = height * 0.42 * (1 - k);
    b.glow({ x: c.x + Math.cos(a) * r * 0.6, y: c.y + Math.sin(a) * r }, 6 + 5 * flare, "210,170,255", 0.8 * open * k);
  }
}

/** A hooded shape of smoke with two purple eyes. `raise` lifts its arm toward the rift. */
function shadow(b: Brush, feet: Point, height: number, shown: number, raise: number, clock: number): void {
  const { g } = b;
  const w = height * 0.36;
  const top = feet.y - height;
  const sway = Math.sin(clock * 1.3) * 4;
  g.save();
  g.globalAlpha = shown;
  b.glow({ x: feet.x, y: feet.y - height * 0.5 }, height * 0.75, "70,20,110", 0.55);
  g.beginPath();
  g.moveTo(feet.x - w, feet.y);
  // A ragged hem.
  for (let i = 0; i <= 8; i++) {
    const x = feet.x - w + (2 * w * i) / 8;
    g.lineTo(x, feet.y - (i % 2 ? 18 : 0) + Math.sin(clock * 4 + i) * 4);
  }
  g.quadraticCurveTo(feet.x + w * 0.95, top + height * 0.35, feet.x + w * 0.42 + sway, top + height * 0.12);
  g.quadraticCurveTo(feet.x + sway, top - 12, feet.x - w * 0.42 + sway, top + height * 0.12);
  g.quadraticCurveTo(feet.x - w * 0.95, top + height * 0.35, feet.x - w, feet.y);
  g.closePath();
  const body = g.createLinearGradient(feet.x, top, feet.x, feet.y);
  body.addColorStop(0, "rgba(10,4,20,0.98)");
  body.addColorStop(0.7, "rgba(24,8,44,0.95)");
  body.addColorStop(1, "rgba(60,20,100,0.4)");
  g.fillStyle = body;
  g.fill();
  // The arm that opens the rift.
  if (raise > 0) {
    const shoulder = { x: feet.x - w * 0.55 + sway, y: top + height * 0.33 };
    const hand = { x: shoulder.x - 70 * raise, y: shoulder.y - 50 * raise };
    g.lineCap = "round";
    g.lineWidth = 16;
    g.strokeStyle = "rgba(16,6,30,0.96)";
    g.beginPath();
    g.moveTo(shoulder.x, shoulder.y);
    g.lineTo(hand.x, hand.y);
    g.stroke();
    b.glow(hand, 30 * raise, "190,120,255", 0.9 * raise);
  }
  // Two eyes, and the smoke it sheds.
  const eyeY = top + height * 0.2;
  const blink = Math.sin(clock * 0.7) > 0.985 ? 0.2 : 1;
  for (const side of [-1, 1]) {
    const eye = { x: feet.x + sway + side * w * 0.17, y: eyeY };
    b.glow(eye, 26, "200,120,255", 0.9);
    g.fillStyle = "#f2dcff";
    g.beginPath();
    g.ellipse(eye.x, eye.y, 7, 3.5 * blink, side * -0.25, 0, TAU);
    g.fill();
  }
  for (let i = 0; i < 6; i++) {
    const k = (clock * 0.4 + i / 6) % 1;
    b.glow({ x: feet.x + Math.sin(i * 2.1 + clock) * w * 0.8, y: feet.y - 20 - k * height * 0.9 }, 18 * (1 - k) + 6, "40,10,70", 0.5 * (1 - k));
  }
  g.restore();
}

/** What the shadow says, in a dark bubble above it. */
function speech(b: Brush, feet: Point, height: number, line: string, k: number, right: number): void {
  const { g } = b;
  g.save();
  g.globalAlpha = clamp01(k);
  g.font = "italic 700 24px 'Alegreya Sans', sans-serif";
  const width = g.measureText(line).width + 40;
  const box = { x: Math.min(feet.x - width / 2, right - width - 16), y: feet.y - height - 92, w: width, h: 52 };
  g.fillStyle = "rgba(16,6,30,0.92)";
  g.strokeStyle = "rgba(200,140,255,0.9)";
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(box.x, box.y, box.w, box.h, 10);
  g.moveTo(feet.x - 10, box.y + box.h);
  g.lineTo(feet.x, box.y + box.h + 18);
  g.lineTo(feet.x + 10, box.y + box.h);
  g.fill();
  g.stroke();
  g.fillStyle = "#f0e2ff";
  // Other drawing on this canvas centres its text, so the line sets its own alignment.
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.fillText(line, box.x + 20, box.y + box.h / 2 + 1);
  g.restore();
}
