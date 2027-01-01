import type { Point } from "../world/geometry.ts";
import { TAU, clamp01, ease, type Brush } from "./brush.ts";

/**
 * Light, sparks, smoke and broken ground for the skills. Light goes on the shine layer, which adds to the picture below,
 * so it brightens a hero instead of covering it. `k` is 0..1 over an effect, and everything can be drawn at any moment.
 */

/** Repeatable scatter, so a paused or reloaded battle looks the same. */
export const scatter = (i: number, salt = 0): number => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const between = (a: number, b: number, k: number): number => a + (b - a) * k;

/** A point of light with thin rays. */
export function flare(b: Brush, p: Point, size: number, rgb: string, alpha: number, turn = 0): void {
  if (size <= 0 || alpha <= 0) return;
  const { g } = b;
  b.glow(p, size, rgb, alpha * 0.55);
  b.glow(p, size * 0.34, "255,255,255", alpha);
  for (const [angle, long] of [[turn, 2], [turn + Math.PI / 2, 1.2]] as const) {
    g.save();
    g.translate(p.x, p.y);
    g.rotate(angle);
    g.scale(long, 0.07);
    b.glow({ x: 0, y: 0 }, size, rgb, alpha);
    b.glow({ x: 0, y: 0 }, size * 0.6, "255,255,255", alpha);
    g.restore();
  }
}

export interface Blade {
  centre: Point;
  /** Half width and half height of the swing. */
  rx: number;
  ry: number;
  /** Tilt of the whole swing. */
  tilt?: number;
  from: number;
  to: number;
  /** Thickest part, as a share of the radius. */
  width: number;
  rgb: string;
}

/** The light a blade leaves: the head runs ahead, the tail catches up. Drawn with a taper and no outline. */
export function blade(b: Brush, { centre, rx, ry, tilt = 0, from, to, width, rgb }: Blade, k: number, quick = 0.32): void {
  const head = 1 - (1 - clamp01(k / quick)) ** 3;
  const tail = ease((k - 0.12) / 0.88);
  const alpha = 1 - k ** 2.4;
  if (head - tail < 0.02 || alpha <= 0) return;
  const { g } = b;
  const way = Math.sign(to - from);
  const span = Math.abs(to - from);
  g.save();
  g.translate(centre.x, centre.y);
  g.rotate(tilt);
  g.scale(rx, ry * way);
  const start = from * way + span * tail;
  const length = span * (head - tail);
  for (const [wide, out, colour, strength] of [[width * 1.7, 1.07, rgb, 0.4], [width, 1, rgb, 0.85], [width * 0.45, 0.985, "255,255,255", 1]] as const) {
    const fill = g.createConicGradient(start, 0, 0);
    const end = Math.min(0.999, length / TAU);
    fill.addColorStop(0, `rgba(${colour},0)`);
    fill.addColorStop(end * 0.6, `rgba(${colour},${alpha * strength * 0.55})`);
    fill.addColorStop(end, `rgba(${colour},${alpha * strength})`);
    g.fillStyle = fill;
    g.beginPath();
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      const a = start + (length * i) / steps;
      g.lineTo(Math.cos(a) * out, Math.sin(a) * out);
    }
    for (let i = steps; i >= 0; i--) {
      const s = i / steps;
      const a = start + length * s;
      // Thickest close to the head, a point at both ends.
      const r = out - wide * s ** 1.3 * Math.min(1, (1 - s) * 7) ** 0.7;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
  }
  g.restore();
}

export interface Spray {
  count: number;
  rgb: string;
  /** Middle of the spray and how wide it is, in radians. */
  dir?: number;
  spread?: number;
  far: number;
  drop?: number;
  salt?: number;
  size?: number;
}

/** Sparks that fly out, slow down and fall. */
export function sparks(b: Brush, p: Point, { count, rgb, dir = 0, spread = TAU, far, drop = 60, salt = 0, size = 3.4 }: Spray, k: number): void {
  const { g } = b;
  const at = (i: number, q: number): Point => {
    const a = dir + (scatter(i, salt) - 0.5) * spread;
    const r = far * (0.35 + 0.65 * scatter(i, salt + 1)) * (1 - (1 - q) ** 2.6);
    return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.85 + drop * q * q };
  };
  g.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const own = clamp01(k * (1 + 0.7 * scatter(i, salt + 2)));
    if (own >= 1) continue;
    const head = at(i, own);
    const back = at(i, Math.max(0, own - 0.09));
    const alpha = (1 - own) ** 0.8;
    b.line(back, head, `rgb(${rgb})`, size * (1 - own * 0.7), alpha * 0.8);
    b.line({ x: (back.x + head.x) / 2, y: (back.y + head.y) / 2 }, head, "#ffffff", size * 0.45 * (1 - own), alpha);
  }
}

/** A ring of light lying on the ground, or standing when `squash` is 1. */
export function shock(b: Brush, p: Point, r: number, thick: number, rgb: string, alpha: number, squash = 0.4): void {
  if (r <= 0 || alpha <= 0) return;
  const { g } = b;
  const inner = Math.max(0, r - thick);
  const outer = r + thick * 0.35;
  g.save();
  g.translate(p.x, p.y);
  g.scale(1, squash);
  const fill = g.createRadialGradient(0, 0, inner, 0, 0, outer);
  fill.addColorStop(0, `rgba(${rgb},0)`);
  fill.addColorStop(0.68, `rgba(${rgb},${alpha * 0.75})`);
  fill.addColorStop(0.76, `rgba(255,255,255,${alpha})`);
  fill.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = fill;
  g.beginPath();
  g.arc(0, 0, outer, 0, TAU);
  g.arc(0, 0, inner, 0, TAU, true);
  g.fill();
  g.restore();
}

/** Soft clouds of dust that roll outwards along the ground. */
export function smoke(b: Brush, p: Point, size: number, rgb: string, k: number, count = 10, salt = 0): void {
  for (let i = 0; i < count; i++) {
    const a = ((i + scatter(i, salt) * 0.7) / count) * TAU;
    const r = size * (0.25 + 0.75 * (1 - (1 - k) ** 2)) * (0.6 + 0.4 * scatter(i, salt + 3));
    const puff = size * (0.2 + 0.22 * k) * (0.7 + 0.6 * scatter(i, salt + 4));
    b.glow({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.34 - size * 0.3 * k * scatter(i, salt + 5) }, puff, rgb, 0.5 * (1 - k) ** 1.4 * Math.min(1, k * 12));
  }
}

/** Chips of stone thrown up by a blow. */
export function chips(b: Brush, p: Point, count: number, far: number, high: number, k: number, salt = 0): void {
  const { g } = b;
  for (let i = 0; i < count; i++) {
    const side = scatter(i, salt) * 2 - 1;
    const up = high * (0.4 + 0.6 * scatter(i, salt + 1));
    const size = 4 + 7 * scatter(i, salt + 2);
    g.save();
    g.translate(p.x + side * far * k, p.y - up * 4 * k * (1 - k) + 10 * scatter(i, salt + 3));
    g.rotate(side * 9 * k + i);
    g.globalAlpha = Math.min(1, (1 - k) * 4);
    g.fillStyle = i % 2 ? "#6f6152" : "#9a8a74";
    g.strokeStyle = "#332820";
    g.lineWidth = 1.6;
    g.beginPath();
    for (let c = 0; c < 5; c++) {
      const a = (c / 5) * TAU;
      const r = size * (0.7 + 0.5 * scatter(i * 7 + c, salt));
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8);
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }
}

/** Splits that run out through the ground. `heat` 1..0 is how much light still comes out of them. */
export function fissures(b: Brush, p: Point, size: number, count: number, grown: number, alpha: number, heat: number, rgb: string, salt = 0): void {
  if (alpha <= 0) return;
  const { g } = b;
  const paths: Point[][] = [];
  for (let i = 0; i < count; i++) {
    let a = ((i + 0.6 * scatter(i, salt)) / count) * TAU;
    const far = size * (0.55 + 0.45 * scatter(i, salt + 1)) * grown;
    const path: Point[] = [{ x: 0, y: 0 }];
    for (let s = 1; s <= 5; s++) {
      a += (scatter(i * 9 + s, salt + 2) - 0.5) * 1.15;
      const last = path.at(-1)!;
      path.push({ x: last.x + Math.cos(a) * (far / 5), y: last.y + Math.sin(a) * (far / 5) });
    }
    paths.push(path);
  }
  g.save();
  g.translate(p.x, p.y);
  g.scale(1, 0.42);
  g.globalAlpha = alpha;
  // Each split is a long wedge: wide where the blow fell, a hair at the end.
  const wedge = (path: Point[], width: number) => {
    const side = (way: number) => path.map((q, i) => {
      const next = path[Math.min(path.length - 1, i + 1)]!;
      const prev = path[Math.max(0, i - 1)]!;
      const a = Math.atan2(next.y - prev.y, next.x - prev.x) + Math.PI / 2;
      const w = width * (1 - i / (path.length - 1)) * way;
      return { x: q.x + Math.cos(a) * w, y: q.y + Math.sin(a) * w };
    });
    g.beginPath();
    for (const q of [...side(1), ...side(-1).reverse()]) g.lineTo(q.x, q.y);
    g.fill();
  };
  // A lit edge below the dark makes it read as depth.
  g.fillStyle = "rgba(255,240,205,0.45)";
  g.translate(0, 3);
  for (const path of paths) wedge(path, size * 0.022);
  g.translate(0, -3);
  g.fillStyle = "#3b2c20";
  for (const path of paths) wedge(path, size * 0.021);
  if (heat > 0) {
    g.fillStyle = `rgba(${rgb},${heat})`;
    for (const path of paths) wedge(path, size * 0.026);
    g.fillStyle = `rgba(255,255,255,${heat * heat})`;
    for (const path of paths) wedge(path, size * 0.014);
  }
  g.restore();
}

/** A shaft of light standing on `p`. */
export function shaft(b: Brush, p: Point, width: number, height: number, rgb: string, alpha: number): void {
  if (width <= 0 || alpha <= 0) return;
  const { g } = b;
  g.save();
  g.translate(p.x, p.y);
  g.beginPath();
  g.rect(-width * 2, -height, width * 4, height + width * 0.3);
  g.clip();
  g.scale(1, height / width);
  b.glow({ x: 0, y: 0 }, width, rgb, alpha);
  b.glow({ x: 0, y: 0 }, width * 0.42, "255,255,255", alpha);
  g.restore();
}

/** A streak of light with its head at `q`, thinning out back to `p`. */
export function streak(b: Brush, p: Point, q: Point, width: number, rgb: string, alpha: number): void {
  const { g } = b;
  const long = Math.hypot(q.x - p.x, q.y - p.y);
  if (long < 1 || alpha <= 0) return;
  g.save();
  g.translate(q.x, q.y);
  g.rotate(Math.atan2(q.y - p.y, q.x - p.x));
  for (const [w, colour, strength] of [[width * 2.2, rgb, 0.35], [width, rgb, 0.9], [width * 0.4, "255,255,255", 1]] as const) {
    const fill = g.createLinearGradient(-long, 0, 0, 0);
    fill.addColorStop(0, `rgba(${colour},0)`);
    fill.addColorStop(1, `rgba(${colour},${alpha * strength})`);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(-long, 0);
    g.lineTo(-w, -w / 2);
    g.quadraticCurveTo(w * 0.6, -w / 2, w * 0.8, 0);
    g.quadraticCurveTo(w * 0.6, w / 2, -w, w / 2);
    g.fill();
  }
  g.restore();
}

/** Motes that are drawn in to `p`. */
export function gather(b: Brush, p: Point, count: number, far: number, rgb: string, k: number, salt = 0): void {
  for (let i = 0; i < count; i++) {
    const own = (k * 1.6 + scatter(i, salt)) % 1;
    const a = scatter(i, salt + 1) * TAU + own * 1.4;
    const r = far * (1 - own) ** 1.3;
    const q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.85 };
    const back = { x: p.x + Math.cos(a - 0.16) * (r + 15), y: p.y + Math.sin(a - 0.16) * (r + 15) * 0.85 };
    const alpha = Math.sin(own * Math.PI) * Math.min(1, k * 4);
    b.line(back, q, `rgb(${rgb})`, 3, alpha * 0.7);
    b.glow(q, 9, "255,255,255", alpha);
  }
}

/** Strokes a path as a line of light: a soft edge, the colour, a white core. */
export function lightLine(b: Brush, rgb: string, width: number, alpha: number, path: () => void): void {
  const { g } = b;
  for (const [w, colour, strength] of [[width * 3.4, rgb, 0.16], [width * 1.5, rgb, 0.6], [width * 0.55, "255,255,255", 0.9]] as const) {
    g.strokeStyle = `rgba(${colour},${clamp01(alpha * strength)})`;
    g.lineWidth = w;
    g.beginPath();
    path();
    g.stroke();
  }
}

/** A clock of light, Rhea's sign. Each of `hands` is an angle from twelve and a length. Drawn round; squash it with `g.scale`. */
export function clock(b: Brush, r: number, rgb: string, alpha: number, hands: ReadonlyArray<readonly [turn: number, long: number]>, fine = false): void {
  if (alpha <= 0) return;
  const { g } = b;
  lightLine(b, rgb, fine ? 2 : 3.4, alpha, () => g.arc(0, 0, r, 0, TAU));
  lightLine(b, rgb, 1.3, alpha * 0.8, () => g.arc(0, 0, r * 0.9, 0, TAU));
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU;
    const big = i % 5 === 0;
    if (!big && fine) continue;
    const inner = big ? (i % 15 ? 0.78 : 0.72) : 0.86;
    lightLine(b, rgb, big ? (i % 15 ? 2.6 : 4.4) : 0.9, alpha * (big ? 1 : 0.5), () => {
      g.moveTo(Math.sin(a) * r * inner, -Math.cos(a) * r * inner);
      g.lineTo(Math.sin(a) * r * 0.89, -Math.cos(a) * r * 0.89);
    });
  }
  for (const [turn, long] of hands) {
    g.save();
    g.rotate(turn);
    const fill = g.createLinearGradient(0, r * 0.1, 0, -r * long);
    fill.addColorStop(0, `rgba(${rgb},${alpha * 0.25})`);
    fill.addColorStop(1, `rgba(255,255,255,${alpha})`);
    g.fillStyle = fill;
    const w = r * 0.036;
    g.beginPath();
    g.moveTo(0, r * 0.13);
    g.lineTo(w, 0);
    g.lineTo(w * 0.5, -r * long * 0.8);
    g.lineTo(0, -r * long);
    g.lineTo(-w * 0.5, -r * long * 0.8);
    g.lineTo(-w, 0);
    g.closePath();
    g.fill();
    g.restore();
  }
}

/** A compass rose of light, Elyra's sign. */
export function rose(b: Brush, r: number, rgb: string, alpha: number, turn: number, open = 1): void {
  if (alpha <= 0 || open <= 0) return;
  const { g } = b;
  g.save();
  g.rotate(turn);
  lightLine(b, rgb, 3, alpha, () => g.arc(0, 0, r, 0, TAU * open));
  lightLine(b, rgb, 1.2, alpha * 0.8, () => g.arc(0, 0, r * 0.82, 0, TAU * open));
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    lightLine(b, rgb, 0.8, alpha * 0.6, () => {
      g.moveTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
      g.lineTo(Math.cos(a) * r * (i % 4 ? 0.9 : 0.98), Math.sin(a) * r * (i % 4 ? 0.9 : 0.98));
    });
  }
  // Long and short points, each split into a light and a dark half, as on a map.
  for (const [offset, long, strength] of [[Math.PI / 4, 0.5, 0.5], [0, 0.94, 1]] as const) {
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate(offset + (i / 4) * TAU);
      const far = r * long * open;
      for (const [side, tone] of [[1, 0.75], [-1, 0.28]] as const) {
        const fill = g.createLinearGradient(0, 0, far, 0);
        fill.addColorStop(0, `rgba(${rgb},${alpha * strength * tone * 0.25})`);
        fill.addColorStop(1, `rgba(255,255,255,${alpha * strength * tone})`);
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(r * 0.1, r * 0.1 * side);
        g.lineTo(far, 0);
        g.fill();
      }
      g.restore();
    }
  }
  g.restore();
}

/** Leaves that whirl out of a hit. */
export function leaves(b: Brush, p: Point, count: number, far: number, k: number, salt = 0): void {
  const { g } = b;
  for (let i = 0; i < count; i++) {
    const a = scatter(i, salt) * TAU + k * 2.2;
    const r = far * (0.3 + 0.7 * scatter(i, salt + 1)) * (1 - (1 - k) ** 2);
    const size = between(6, 12, scatter(i, salt + 2));
    g.save();
    g.translate(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.7 + 50 * k * k);
    g.rotate(a * 2 + k * 7);
    g.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(k * 9 + i)));
    g.globalAlpha = Math.min(1, (1 - k) * 2.5);
    g.fillStyle = i % 3 ? "#7cc95a" : "#c9ec8a";
    g.strokeStyle = "#2f5a2a";
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(-size, 0);
    g.quadraticCurveTo(0, -size * 0.8, size, 0);
    g.quadraticCurveTo(0, size * 0.8, -size, 0);
    g.fill();
    g.stroke();
    g.restore();
  }
}

/** Light that rises off someone: thin streaks and a few slow motes. */
export function rising(b: Brush, p: Point, count: number, width: number, height: number, rgb: string, k: number, salt = 0): void {
  for (let i = 0; i < count; i++) {
    const own = (k * 1.35 - 0.35 * scatter(i, salt));
    if (own <= 0 || own >= 1) continue;
    const x = p.x + (scatter(i, salt + 1) - 0.5) * width;
    const y = p.y - height * (0.25 + 0.75 * scatter(i, salt + 2)) * ease(own);
    const alpha = Math.sin(own * Math.PI);
    if (i % 3 === 0) b.glow({ x: x + Math.sin(own * 7 + i) * 7, y }, 11, rgb, alpha);
    else streak(b, { x, y: y + 30 }, { x, y }, 3, rgb, alpha * 0.8);
  }
}

/** A snow crystal of light lying on the ground. */
export function frostRune(b: Brush, p: Point, r: number, rgb: string, alpha: number, turn: number, open = 1): void {
  if (alpha <= 0 || open <= 0) return;
  const { g } = b;
  g.save();
  g.translate(p.x, p.y);
  g.scale(1, 0.4);
  g.rotate(turn);
  lightLine(b, rgb, 3, alpha, () => g.arc(0, 0, r, 0, TAU * open));
  lightLine(b, rgb, 1.2, alpha * 0.7, () => g.arc(0, 0, r * 0.88, 0, TAU * open));
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    const far = r * 0.84 * open;
    lightLine(b, rgb, 3, alpha * 0.9, () => {
      g.moveTo(0, 0);
      g.lineTo(0, -far);
      for (const [at, long] of [[0.45, 0.2], [0.72, 0.24]] as const) {
        g.moveTo(-far * long, -far * (at + long));
        g.lineTo(0, -far * at);
        g.lineTo(far * long, -far * (at + long));
      }
    });
  }
  g.restore();
}

/** A shield of light standing upright. */
export function lightShield(b: Brush, p: Point, size: number, rgb: string, alpha: number): void {
  if (alpha <= 0) return;
  const { g } = b;
  const shape = (s: number) => () => {
    g.moveTo(0, -s);
    g.quadraticCurveTo(s * 0.45, -s * 0.72, s * 0.8, -s * 0.72);
    g.quadraticCurveTo(s * 0.86, s * 0.35, 0, s);
    g.quadraticCurveTo(-s * 0.86, s * 0.35, -s * 0.8, -s * 0.72);
    g.quadraticCurveTo(-s * 0.45, -s * 0.72, 0, -s);
  };
  g.save();
  g.translate(p.x, p.y);
  const fill = g.createRadialGradient(0, 0, size * 0.1, 0, 0, size);
  fill.addColorStop(0, `rgba(${rgb},0)`);
  fill.addColorStop(1, `rgba(${rgb},${alpha * 0.45})`);
  g.fillStyle = fill;
  g.beginPath();
  shape(size)();
  g.fill();
  lightLine(b, rgb, 4, alpha, shape(size));
  lightLine(b, rgb, 1.6, alpha * 0.8, shape(size * 0.82));
  lightLine(b, rgb, 1.6, alpha * 0.6, () => {
    g.moveTo(0, -size * 0.8);
    g.lineTo(0, size * 0.8);
    g.moveTo(-size * 0.62, -size * 0.2);
    g.lineTo(size * 0.62, -size * 0.2);
  });
  g.restore();
}

/** A ball of fire that swells, breaks up and leaves dark smoke. Draw it under its own light. */
export function fireball(b: Brush, p: Point, size: number, k: number, salt = 0): void {
  for (let i = 0; i < 9; i++) {
    const a = scatter(i, salt) * TAU;
    const r = size * 0.75 * (1 - (1 - k) ** 3) * scatter(i, salt + 1);
    const q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.8 - size * 0.75 * k * k };
    b.glow({ x: q.x, y: q.y - size * 0.3 * k }, size * (0.34 + 0.3 * k), "96,84,82", 0.3 * Math.sin(Math.min(1, k * 1.1) * Math.PI));
    b.glow(q, size * (0.5 - 0.34 * k), k < 0.4 ? "255,176,74" : "255,138,52", (1 - k) ** 2.2);
  }
}
