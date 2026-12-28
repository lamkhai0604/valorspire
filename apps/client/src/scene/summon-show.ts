import type { Rarity } from "@valorspire/sim";
import type { Sound } from "../ui/sound.ts";
import type { Point } from "../world/geometry.ts";

/** Same colours as `--common`, `--rare` and `--epic` in style.css. The light behind the glass, `r,g,b`. It climbs through the rarities, so an Epic keeps the player guessing. */
export const RARITY_LIGHT: Record<Rarity, string> = { common: "143,208,255", rare: "190,140,255", epic: "255,205,90" };
const ORDER: readonly Rarity[] = ["common", "rare", "epic"];
const rank = (rarity: Rarity): number => ORDER.indexOf(rarity);
const POWER: Record<Rarity, number> = { common: 0.35, rare: 0.62, epic: 1 };
const PALE = [205, 218, 240];

const TAU = Math.PI * 2;
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const ease = (x: number): number => clamp01(x) ** 2 * (3 - 2 * clamp01(x));
/** Repeatable scatter. */
const scatter = (i: number, salt = 0): number => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** The painting is 1600 x 900. The circle and the bell house in it: */
const SCENE = { width: 1600, height: 900 } as const;
const CIRCLE: Point = { x: 802, y: 565 };
const BELL: Point = { x: 1310, y: 378 };
const LAMPS: readonly Point[] = [{ x: 1507, y: 578 }, { x: 1265, y: 720 }, { x: 880, y: 866 }, { x: 392, y: 866 }, { x: 108, y: 866 }, { x: 667, y: 58 }, { x: 905, y: 116 }];

type Pair = readonly [number, number];
type Triangle = readonly [Pair, Pair, Pair];
/** Cracks and shards share the same pieces, so the glass breaks exactly along its cracks. Places are -1..1 within the mirror. */
const PIECES: readonly Triangle[] = (() => {
  const rays = 11;
  const rings = [0, 0.34, 0.7, 1.06];
  const at = (i: number, j: number): Pair => {
    if (j === 0) return [0, 0];
    const n = i % rays;
    const angle = ((n + (j % 2 ? 0.5 : 0) + (scatter(n, j) - 0.5) * 0.95) / rays) * TAU - 1.2;
    const r = rings[j]! * (1 + (scatter(n, j + 7) - 0.5) * (j < 3 ? 0.42 : 0));
    return [Math.cos(angle) * r, Math.sin(angle) * r];
  };
  const list: Triangle[] = [];
  for (let i = 0; i < rays; i++) {
    list.push([[0, 0], at(i, 1), at(i + 1, 1)]);
    for (const j of [1, 2]) list.push([at(i, j), at(i + 1, j), at(i, j + 1)], [at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
  }
  return list;
})();
const EDGES: ReadonlyArray<readonly [Pair, Pair]> = PIECES.flatMap(([a, b, c]) => [[a, b], [b, c], [c, a]] as const);
const SPLINTERS: readonly Triangle[] = PIECES.flatMap((p, n) => {
  const middle: Pair = [(p[0][0] + p[1][0] + p[2][0]) / 3 + (scatter(n) - 0.5) * 0.08, (p[0][1] + p[1][1] + p[2][1]) / 3];
  return [[p[0], p[1], middle], [p[1], p[2], middle], [p[2], p[0], middle]] as Triangle[];
});

interface Glass extends Point {
  /** Half sizes. */
  w: number;
  h: number;
}

export interface SummonArt {
  scene: HTMLImageElement;
  /** Full figures without paper, by hero id. */
  figures: Record<string, HTMLImageElement>;
  faces: Record<string, HTMLImageElement>;
}

export interface Called {
  heroId: string;
  rarity: Rarity;
}

/** Bell tolls: each one cracks the glass further. */
const toll = (i: number): number => 0.95 + i * (0.74 - i * 0.035);
const tollsOf = (rarity: Rarity): number => 3 + rank(rarity);
/** When the glass breaks. */
const breakAt = (rarity: Rarity): number => toll(tollsOf(rarity) - 1) + (rarity === "epic" ? 1.15 : 0.75);
/** Seconds until the card may appear. */
const singleLength = (rarity: Rarity): number => breakAt(rarity) + (rarity === "epic" ? 1.9 : 1.4);
/** Within ten calls the big scene starts just before the last toll but one. */
const EPIC_ENTRY = toll(2) - 0.55;

/**
 * Draws the summoning circle and the breaking mirrors on a 2D canvas. The
 * result is known before the first frame; this only shows it, and never tells
 * who comes before the glass breaks.
 */
export class SummonShow {
  private readonly canvas: HTMLCanvasElement;
  private readonly g: CanvasRenderingContext2D;
  private readonly art: SummonArt;
  private readonly sound: Sound;
  private readonly calm: boolean;
  private readonly tint = document.createElement("canvas");
  private width = 1;
  private height = 1;
  private density = 1;
  private clock = 0;
  private swing = 0;
  private shake: Point = { x: 0, y: 0 };
  private heard = new Set<string>();
  private scale = 1;
  private origin: Point = { x: 0, y: 0 };
  private playing: { calls: readonly Called[]; stage: "one" | "ten"; hero: Called; t: number; last: boolean; done(): void } | null = null;

  constructor(canvas: HTMLCanvasElement, art: SummonArt, sound: Sound, calm: boolean) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d")!;
    this.art = art;
    this.sound = sound;
    this.calm = calm;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.density = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = width * this.density;
    this.canvas.height = height * this.density;
  }

  /** `done` runs once, when the result may be shown. */
  play(calls: readonly Called[], done: () => void): void {
    this.heard.clear();
    this.playing = { calls, stage: calls.length > 1 ? "ten" : "one", hero: calls[0]!, t: 0, last: calls.length === 1, done };
  }

  /** Straight to the result. */
  skip(): void {
    const p = this.playing;
    if (!p) return;
    if (p.calls.length > 1) this.finish();
    else {
      for (let i = 0; i < 6; i++) this.heard.add(`toll${i}`);
      for (const sound of ["inhale", "break", "second", "chord"]) this.heard.add(sound);
      p.t = Math.max(p.t, singleLength(p.hero.rarity) + 1);
    }
  }

  /** Back to the quiet circle. */
  rest(): void {
    this.playing = null;
  }

  private finish(): void {
    const done = this.playing?.done;
    if (!this.playing) return;
    this.playing.done = () => undefined;
    done?.();
  }

  private once(key: string, action: () => void): void {
    if (this.heard.has(key)) return;
    this.heard.add(key);
    action();
  }

  update(seconds: number): void {
    if (!this.calm) this.clock += seconds;
    this.swing *= Math.exp(-seconds * 2.2);
    this.g.setTransform(this.density, 0, 0, this.density, 0, 0);
    const p = this.playing;
    if (!p) {
      this.quake(0, 0);
      this.scenery(0, 0, 0.12, "110,200,255");
      return;
    }
    p.t += seconds;
    if (p.stage === "ten") this.ten(p.calls, p.t);
    else this.one(p.hero, p.t, !p.last);
  }

  // Layout

  /** Wide enough to put the hero on the left and the card on the right. */
  private get wide(): boolean {
    return this.width > 900 || this.height < 560;
  }

  private get span(): number {
    return Math.max(this.width, this.height);
  }

  private quake(power: number, t: number): void {
    const p = this.calm ? 0 : power;
    this.shake = { x: Math.sin(t * 83) * p, y: Math.sin(t * 97 + 1) * p * 0.8 };
  }

  private place(p: Point): Point {
    return { x: p.x * this.scale + this.origin.x, y: p.y * this.scale + this.origin.y };
  }

  // Scenery

  /** The night scene. `zoom` 0..1 moves in on the circle, whose place on screen is returned. */
  private scenery(zoom: number, dark: number, power: number, light: string): Point {
    const { g, width, height, wide } = this;
    const s = Math.max(width / SCENE.width, height / SCENE.height) * (1 + 0.42 * zoom);
    const x = width * (0.5 + (wide ? -0.14 : 0) * zoom) - CIRCLE.x * s + this.shake.x;
    const y = height * (0.6 + (wide ? 0.2 : 0.02) * zoom) - CIRCLE.y * s + this.shake.y;
    this.scale = s;
    this.origin = { x: Math.min(0, Math.max(width - SCENE.width * s, x)), y: Math.min(0, Math.max(height - SCENE.height * s, y)) };
    g.drawImage(this.art.scene, this.origin.x, this.origin.y, SCENE.width * s, SCENE.height * s);

    g.globalCompositeOperation = "lighter";
    LAMPS.forEach((lamp, i) => {
      const at = this.place(lamp);
      this.glow(at.x, at.y, (70 + 5 * Math.sin(this.clock * 3 + i * 2)) * s, "255,170,70", 0.42);
    });
    const bell = this.place(BELL);
    this.glow(bell.x, bell.y, 95 * s, "255,190,90", 0.12 + 0.5 * this.swing);
    g.globalCompositeOperation = "source-over";
    for (let i = 0; i < 26; i++) {
      const k = (scatter(i) + this.clock * 0.03 * (1 + scatter(i, 2))) % 1;
      const at = this.place({ x: 560 + scatter(i, 1) * 500 + Math.sin(this.clock + i) * 16, y: 640 - k * 360 });
      this.glow(at.x, at.y, 5 * s, "190,235,255", 0.75 * Math.sin(k * Math.PI));
    }
    if (dark > 0) {
      g.fillStyle = `rgba(7,10,28,${dark})`;
      g.fillRect(0, 0, width, height);
    }
    const at = this.place(CIRCLE);
    g.globalCompositeOperation = "lighter";
    this.glow(at.x, at.y, (150 + 130 * power) * s, light, 0.28 + 0.45 * power + 0.06 * Math.sin(this.clock * 2));
    for (const [r, speed, dots] of [[92, 0.35, 12], [118, -0.22, 20]] as const) {
      this.ring(at, r * s, `rgb(${light})`, 1.6 * s, 0.35 + 0.5 * power);
      g.fillStyle = `rgb(${light})`;
      g.globalAlpha = 0.4 + 0.6 * power;
      for (let i = 0; i < dots; i++) {
        const a = (i / dots) * TAU + this.clock * speed * (1 + 3 * power);
        g.beginPath();
        g.arc(at.x + Math.cos(a) * r * s, at.y + Math.sin(a) * r * 0.52 * s, 2.1 * s, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = "source-over";
    return at;
  }

  private glow(x: number, y: number, r: number, rgb: string, alpha: number): void {
    if (r <= 0 || alpha <= 0) return;
    const { g } = this;
    const fill = g.createRadialGradient(x, y, 0, x, y, r);
    fill.addColorStop(0, `rgba(${rgb},${Math.min(1, alpha)})`);
    fill.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = fill;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  private ring(p: Point, r: number, colour: string, width: number, alpha: number): void {
    if (alpha <= 0 || width <= 0) return;
    const { g } = this;
    g.globalAlpha = Math.min(1, alpha);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(p.x, p.y, r, r * 0.52, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }

  /** Name Shards fly from the button into the circle. */
  private offering(t: number, to: Point, count: number): void {
    const { g, width, height } = this;
    for (let i = 0; i < count; i++) {
      const k = ease((t - i * 0.05) / 0.75);
      if (k >= 1) continue;
      const x = width / 2 + (to.x - width / 2) * k + Math.sin(k * Math.PI) * (i - (count - 1) / 2) * 22;
      const y = height - 60 + (to.y - height + 60) * k - Math.sin(k * Math.PI) * height * 0.16;
      g.save();
      g.translate(x, y);
      g.rotate(t * 5 + i);
      this.glow(0, 0, 34, "120,215,255", 0.8);
      g.fillStyle = "#dff8ff";
      g.beginPath();
      for (const [px, py] of [[0, -15], [8, -4], [3, 14], [-6, 10], [-8, -6]] as const) g.lineTo(px, py);
      g.fill();
      g.restore();
    }
  }

  private bellWaves(t: number): void {
    const at = this.place(BELL);
    for (const start of [0, 0.95]) {
      for (let i = 0; i < 2; i++) {
        const k = (t - start - i * 0.16) / 1.3;
        if (k > 0 && k < 1) this.ring(at, (30 + 620 * k) * this.scale, "#ffdf9a", 4 * (1 - k), (1 - k) * 0.7);
      }
    }
  }

  private toll(i: number): void {
    this.swing = 1;
    this.sound.crack(i);
  }

  /** The colour behind the glass at `t`: pale at first, then one rarity after another up to the real one. */
  private light(t: number, rarity: Rarity, from: number, step: number): string {
    let colour = PALE;
    for (let i = 0; i <= rank(rarity); i++) {
      const next = RARITY_LIGHT[ORDER[i]!].split(",").map(Number);
      const k = ease((t - from - i * step) / 0.25);
      colour = colour.map((v, n) => Math.round(v + (next[n]! - v) * k));
    }
    return colour.join(",");
  }

  // Glass

  private arch(m: Glass, k: number): void {
    const { g } = this;
    g.beginPath();
    g.moveTo(m.x - m.w * k, m.y + m.h);
    g.lineTo(m.x - m.w * k, m.y - m.h * 0.45);
    g.bezierCurveTo(m.x - m.w * k, m.y - m.h * 1.12 * k, m.x + m.w * k, m.y - m.h * 1.12 * k, m.x + m.w * k, m.y - m.h * 0.45);
    g.lineTo(m.x + m.w * k, m.y + m.h);
    g.closePath();
  }

  /** A mirror, cracked by `cracked` 0..1. `hot` is the strain just before it breaks. */
  private mirror(m: Glass, cracked: number, light: string, line: number, t: number, hot: number, small: boolean): void {
    const { g } = this;
    const frame = small ? 1.1 : 1.07;
    g.save();
    if (!small) {
      g.shadowColor = `rgba(${light},.9)`;
      g.shadowBlur = 18 + 44 * cracked + 30 * hot;
    }
    this.arch(m, frame);
    g.fillStyle = "#28335c";
    g.fill();
    g.restore();
    this.arch(m, frame);
    g.strokeStyle = small && cracked > 0.02 ? `rgb(${light})` : "#e9b949";
    g.lineWidth = 3 * line;
    g.stroke();

    g.save();
    this.arch(m, 1);
    g.clip();
    const dark = g.createLinearGradient(m.x - m.w, m.y - m.h, m.x + m.w, m.y + m.h);
    for (const [at, colour] of [[0, "#1b2244"], [0.45, "#070918"], [0.55, "#141a3a"], [1, "#05060f"]] as const) dark.addColorStop(at, colour);
    g.fillStyle = dark;
    g.fillRect(m.x - m.w * 1.1, m.y - m.h * 1.1, m.w * 2.2, m.h * 2.2);
    // Something moves on the other side.
    if (!small) for (let i = 0; i < 5; i++) this.glow(m.x + Math.sin(t * 1.4 + i * 2) * m.w * 0.6, m.y - m.h + ((t * 0.16 + i * 0.2) % 1) * 2 * m.h, m.w * 0.6, "70,90,170", 0.22);
    g.globalCompositeOperation = "lighter";
    this.glow(m.x, m.y, m.h * 1.1, light, 0.6 * cracked + 0.4 * hot);
    g.lineCap = "round";
    const strokes = small
      ? ([[2.4, 0.8, `rgb(${light})`], [1, 1, "#fff"]] as const)
      : ([[8, 0.2, `rgb(${light})`], [2.6 + 5 * hot, 0.75, `rgb(${light})`], [1.2 + 2.4 * hot, 1, "#fff"]] as const);
    EDGES.forEach(([a, b], i) => {
      if (small && i % 2) return;
      const reach = Math.max(Math.hypot(...a), Math.hypot(...b));
      const k = clamp01((cracked * 1.3 - reach * 0.72 - scatter(i, 3) * 0.3) / 0.12);
      if (k <= 0) return;
      const x = m.x + a[0] * m.w;
      const y = m.y + a[1] * m.h;
      for (const [w, alpha, colour] of strokes) {
        g.globalAlpha = alpha;
        g.strokeStyle = colour;
        g.lineWidth = w * line;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (b[0] - a[0]) * m.w * k, y + (b[1] - a[1]) * m.h * k);
        g.stroke();
      }
    });
    g.restore();
  }

  /** The blast: a hard kick, then the pieces hang in the air and fall. */
  private shards(m: Glass, e: number, light: string, power: number, small: boolean): void {
    const life = small ? 0.75 : 2.3;
    if (e < 0 || e > life) return;
    const { g } = this;
    const held = small ? 0 : 0.07;
    const k = e < held ? 0.02 : 1 - Math.exp(-(e - held) * (small ? 6 : 4.2));
    const fall = Math.max(0, e - (small ? 0.1 : 0.5)) ** 2 * (small ? 420 : 760);
    const fade = 1 - clamp01((e - life * 0.55) / (life * 0.45));
    (small ? PIECES : SPLINTERS).forEach((piece, i) => {
      if (small && i % 2) return;
      const cx = (piece[0][0] + piece[1][0] + piece[2][0]) / 3;
      const cy = (piece[0][1] + piece[1][1] + piece[2][1]) / 3;
      const a = Math.atan2(cy * m.h, cx * m.w) + (scatter(i, 4) - 0.5) * 0.5;
      const v = (0.25 + scatter(i) * 0.95) * (small ? m.h * 1.6 : this.span * (0.34 + 0.34 * power));
      // A few pieces fly past the camera.
      const near = !small && scatter(i, 9) > 0.9;
      const y = m.y + cy * m.h + Math.sin(a) * v * k * 0.85 + fall * (0.6 + 0.6 * scatter(i, 6));
      if (y > this.height + 140) return;
      const flat = Math.cos(e * 10 * (scatter(i, 7) - 0.5) + k * 4 * scatter(i, 8));
      const size = 1 + k * scatter(i, 2) * 1.3 * (near ? 2.6 : 1);
      const lit = Math.abs(flat) > 0.86;
      g.save();
      g.translate(m.x + cx * m.w + Math.cos(a) * v * k, y);
      g.rotate((scatter(i, 1) - 0.5) * (5 * k + e * 3.4));
      g.scale(size * (Math.abs(flat) < 0.08 ? 0.08 : flat), size);
      g.globalAlpha = fade * (near ? 0.55 : 1);
      g.beginPath();
      for (const [px, py] of piece) g.lineTo((px - cx) * m.w, (py - cy) * m.h);
      g.closePath();
      g.fillStyle = lit ? `rgb(${light})` : i % 3 ? "#121838" : "#35437f";
      g.fill();
      g.strokeStyle = lit ? "#fff" : `rgb(${light})`;
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();
    });
  }

  private sparks(x: number, y: number, e: number, light: string, count: number, reach: number, salt: number): void {
    if (e < 0 || e > 1.5) return;
    const { g } = this;
    const k = 1 - Math.exp(-e * 4.6);
    const tail = 1 - Math.exp(-Math.max(0, e - 0.05) * 4.6);
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const alpha = 1 - e / (0.6 + 0.9 * scatter(i, salt + 13));
      if (alpha <= 0) continue;
      const a = scatter(i, salt + 11) * TAU;
      const v = reach * (0.25 + scatter(i, salt + 12) * 0.95);
      const fall = e * e * 170 * (0.4 + scatter(i, 3));
      g.globalAlpha = alpha;
      g.strokeStyle = i % 3 ? `rgb(${light})` : "#fff";
      g.lineWidth = 1.2 + 2.4 * scatter(i, 14);
      g.beginPath();
      g.moveTo(x + Math.cos(a) * v * tail, y + Math.sin(a) * v * tail * 0.9 + fall);
      g.lineTo(x + Math.cos(a) * v * k + 0.5, y + Math.sin(a) * v * k * 0.9 + fall);
      g.stroke();
    }
    g.restore();
  }

  private shock(x: number, y: number, e: number, light: string, reach: number, flat: number, width: number): void {
    const k = e / 0.75;
    if (k < 0 || k >= 1) return;
    const { g } = this;
    const r = reach * (1 - (1 - k) ** 3);
    g.save();
    g.globalCompositeOperation = "lighter";
    for (const [w, alpha, colour] of [[width * 3, 0.16, `rgb(${light})`], [width, 0.55, `rgb(${light})`], [width * 0.25, 1, "#fff"]] as const) {
      g.globalAlpha = alpha * (1 - k);
      g.strokeStyle = colour;
      g.lineWidth = w * (1 - k) + 0.5;
      g.beginPath();
      g.ellipse(x, y, r, r * flat, 0, 0, TAU);
      g.stroke();
    }
    g.restore();
  }

  /** Light forced out through the cracks before the glass gives way. */
  private beams(x: number, y: number, light: string, strength: number, t: number): void {
    if (strength <= 0) return;
    const { g } = this;
    const reach = this.span * (0.35 + 0.6 * strength);
    g.save();
    g.translate(x, y);
    g.globalCompositeOperation = "lighter";
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * TAU + scatter(i) * 0.4 + Math.sin(t * 2 + i) * 0.05;
      const w = 0.015 + 0.05 * scatter(i, 2) * strength;
      const fill = g.createRadialGradient(0, 0, 10, 0, 0, reach * (0.6 + 0.4 * scatter(i, 5)));
      fill.addColorStop(0, `rgba(${light},${Math.min(1, 0.85 * strength)})`);
      fill.addColorStop(1, `rgba(${light},0)`);
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, reach, a - w, a + w);
      g.fill();
    }
    g.restore();
  }

  private rays(x: number, y: number, light: string, alpha: number): void {
    const { g } = this;
    const reach = this.span * 0.62;
    g.save();
    g.translate(x, y);
    g.rotate(this.clock * 0.08);
    g.globalCompositeOperation = "lighter";
    const fill = g.createRadialGradient(0, 0, 30, 0, 0, reach);
    fill.addColorStop(0, `rgba(${light},${alpha * 0.55})`);
    fill.addColorStop(1, `rgba(${light},0)`);
    g.fillStyle = fill;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, reach, a, a + 0.14 + 0.06 * (i % 3));
      g.fill();
    }
    g.restore();
  }

  private pillar(p: Point, width: number, height: number, light: string, alpha: number): void {
    if (alpha <= 0) return;
    const { g } = this;
    const w = Math.min(width, this.width * 0.2);
    const fill = g.createLinearGradient(0, p.y, 0, p.y - height);
    fill.addColorStop(0, `rgba(${light},${Math.min(1, this.width < 640 ? alpha * 0.6 : alpha)})`);
    fill.addColorStop(1, `rgba(${light},0)`);
    g.globalCompositeOperation = "lighter";
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(p.x - w, p.y);
    g.lineTo(p.x - w * 0.8, p.y - height);
    g.lineTo(p.x + w * 0.8, p.y - height);
    g.lineTo(p.x + w, p.y);
    g.ellipse(p.x, p.y, w, w * 0.52, 0, 0, Math.PI);
    g.fill();
    g.globalCompositeOperation = "source-over";
  }

  /** The hero with feet at `p`, first as pure light (`white` 1), then in colour. */
  private figure(heroId: string, p: Point, height: number, white: number): void {
    const { g, tint } = this;
    const image = this.art.figures[heroId]!;
    const w = (image.width * height) / image.height;
    const x = p.x - w / 2;
    const y = p.y - height * 0.965;
    g.drawImage(image, x, y, w, height);
    if (white <= 0) return;
    tint.width = Math.ceil(w * this.density);
    tint.height = Math.ceil(height * this.density);
    const t = tint.getContext("2d")!;
    t.drawImage(image, 0, 0, tint.width, tint.height);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = "#fffdf2";
    t.fillRect(0, 0, tint.width, tint.height);
    g.globalAlpha = Math.min(1, white);
    g.drawImage(tint, x, y, w, height);
    g.globalAlpha = 1;
  }

  // The two scenes

  /** One mirror. `within` is set for the Epic of a group of ten, which joins late and hands over to the cards. */
  private one({ heroId, rarity }: Called, t: number, within: boolean): void {
    const { g, width, height, wide, sound } = this;
    const tolls = tollsOf(rarity);
    const lastToll = toll(tolls - 1);
    const broken = breakAt(rarity);
    const e = t - broken;
    const power = POWER[rarity];
    const epic = rarity === "epic";
    const light = this.light(t, rarity, toll(1) + 0.05, toll(2) - toll(1));

    for (let i = 0; i < tolls; i++) if (t > toll(i)) this.once(`toll${i}`, () => this.toll(i));
    if (t > lastToll + 0.2) this.once("inhale", () => sound.inhale(broken - lastToll - 0.2));
    if (e > 0) this.once("break", () => sound.shatter(power));
    if (e > 0.25) this.once("chord", () => sound.chord(3 + rank(rarity) + (epic ? 1 : 0)));
    if (epic && e > 0.62) this.once("second", () => sound.shatter(0.6));

    let cracked = 0;
    let hit = 0;
    for (let i = 0; i < tolls; i++) {
      cracked += ease((t - toll(i)) / 0.14) / tolls;
      if (t > toll(i)) hit = Math.max(hit, 1 - (t - toll(i)) / 0.28);
    }
    const before = e < 0 ? 1 : 0;
    const charge = ease((t - lastToll - 0.15) / (broken - lastToll - 0.25));
    /** The held breath just before it breaks. */
    const hush = clamp01((t - broken + 0.13) / 0.06) * before;
    const second = epic && e > 0.62 ? 16 * Math.exp(-(e - 0.62) * 5) : 0;
    this.quake(before ? 9 * hit + 5 * charge * power : 34 * power * Math.exp(-e * 4.5) + second, t);
    const zoom = this.calm ? 1 : ease((t - 0.3) / 2) + 0.1 * charge * before + (before ? 0 : 0.32 * power * Math.exp(-e * 5));
    const dark = 0.5 * ease((t - 0.4) / 1.2) + 0.3 * charge * before + (before ? 0 : 0.2 * Math.exp(-e * 1.2));
    const p = this.scenery(zoom, dark, before ? ease((t - 0.5) / 1.8) * (1 - 0.8 * hush) : 1, t > toll(1) ? light : "110,200,255");
    const s = this.scale;
    if (!within) this.offering(t, p, 1);
    this.bellWaves(t);
    const tall = Math.min(height * (wide ? 0.8 : 0.52), 900);
    const m: Glass = { x: p.x, y: p.y - tall * 0.47, w: tall * 0.285, h: tall * 0.49 };

    if (before) {
      const up = ease((t - 0.35) / 0.6);
      if (up <= 0) return;
      this.beams(m.x, m.y, light, (0.25 * cracked * cracked + 0.75 * charge * power) * (1 - hush), t);
      g.save();
      g.beginPath();
      g.rect(-99, -99, width + 198, p.y + 22 * s + 99);
      g.clip();
      const breath = 1 - 0.035 * hush;
      g.translate(m.x + (this.calm ? 0 : Math.sin(t * 90) * (7 * hit + 5 * charge)), m.y + (1 - up) * m.h * 2.1);
      g.scale(breath, breath);
      g.translate(-m.x, -m.y);
      this.mirror(m, cracked, light, s, t, charge * (1 - 0.7 * hush), false);
      g.restore();
      if (charge > 0 && !this.calm) this.drawnIn(m, t, light, charge * (1 - hush), Math.round(70 * power + 20));
      return;
    }

    this.pillar(p, (80 + 70 * Math.exp(-e * 3)) * s, height * 1.3, light, (0.2 + 0.5 * power * Math.exp(-e * 2.2)) * (1 - 0.6 * ease(e - 1.5)));
    if (rarity !== "common") this.rays(m.x, m.y, light, clamp01(e * 5) * (epic ? 0.62 : 0.3));
    this.beams(m.x, m.y, light, power * Math.exp(-e * 2.4), t);
    this.shock(p.x, p.y, e, light, this.span * (0.4 + 0.4 * power), 0.42, 22 * power + 6);
    this.figure(heroId, { x: p.x, y: p.y + 16 * s }, tall * (1 + 0.16 * power * Math.exp(-e * 7)), 1 - ease((e - 0.1) / 0.55));
    g.globalCompositeOperation = "lighter";
    this.glow(m.x, m.y, this.span * 0.6, light, 0.75 * power * Math.exp(-e * 4));
    g.globalCompositeOperation = "source-over";
    this.shock(m.x, m.y, e - 0.04, light, this.span * (0.3 + 0.42 * power), 1, 14 * power + 4);
    this.sparks(m.x, m.y, e - 0.05, light, Math.round(150 * power + 20), this.span * (0.35 + 0.3 * power), 0);
    this.shards(m, e, light, power, false);
    if (epic) this.embers(p, e - 0.62, light);
    if (e < 0.3 && !this.calm) {
      g.fillStyle = `rgba(255,250,236,${(0.25 + 0.32 * power) * (1 - e / 0.3) ** 1.5})`;
      g.fillRect(0, 0, width, height);
    }
    if (t > singleLength(rarity) + (within ? 0.3 : 0)) this.finish();
  }

  /** Everything nearby is pulled towards the glass. */
  private drawnIn(m: Glass, t: number, light: string, alpha: number, count: number): void {
    const { g } = this;
    g.save();
    g.globalCompositeOperation = "lighter";
    g.lineCap = "round";
    g.lineWidth = 1.8;
    for (let i = 0; i < count; i++) {
      const k = (t * 1.5 + scatter(i)) % 1;
      const a = scatter(i, 1) * TAU;
      const r = this.span * 0.6 * (1 - k) ** 1.6 + m.w * 0.5;
      const far = r + 26 * (1 - k) + 4;
      g.globalAlpha = alpha * k;
      g.strokeStyle = i % 4 ? `rgb(${light})` : "#fff";
      g.beginPath();
      g.moveTo(m.x + Math.cos(a) * r, m.y + Math.sin(a) * r);
      g.lineTo(m.x + Math.cos(a) * far, m.y + Math.sin(a) * far);
      g.stroke();
    }
    g.restore();
  }

  /** An Epic's second burst, at the feet, and the sparks that keep rising. */
  private embers(p: Point, e: number, light: string): void {
    if (e < 0) return;
    const { g, width, height } = this;
    this.shock(p.x, p.y, e, light, this.span * 0.7, 0.42, 18);
    this.sparks(p.x, p.y - 20, e, "255,235,170", 90, this.span * 0.5, 20);
    for (let i = 0; i < 34; i++) {
      const k = (e * 0.32 + scatter(i, 30)) % 1;
      g.globalAlpha = Math.sin(k * Math.PI) * 0.9 * clamp01(e);
      g.fillStyle = i % 3 ? "#ffd15c" : "#fff4cf";
      g.beginPath();
      g.arc(p.x + (scatter(i, 31) - 0.5) * width * 0.75 + Math.sin(e * 2 + i) * 18, height * (1.02 - k * 1.05), 1.4 + 2.4 * scatter(i, 32), 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** Ten mirrors crack to their own colours, then break in a chain. An Epic holds until last and gets the full scene. */
  private ten(calls: readonly Called[], t: number): void {
    const { g, width, height, sound } = this;
    const epic = calls.find((c) => c.rarity === "epic");
    const chain = calls.flatMap((c, i) => (c.rarity === "epic" ? [] : [i]));
    const breaks = calls.map((_, i) => (chain.includes(i) ? 4.25 + chain.indexOf(i) * 0.17 : Infinity));
    const end = 4.25 + chain.length * 0.17 + 0.75;
    const kick = Math.max(0, ...breaks.map((b) => (t > b ? 1 - (t - b) / 0.2 : 0)));
    this.quake(9 * kick + (epic ? 5 * ease((t - end + 0.6) / 0.6) : 0), t);
    const awake = ease((t - 0.4) / 1.6);
    const p = this.scenery(this.calm ? 0.4 : 0.4 * ease(t / 2), 0.6 * awake, awake * 0.8, epic && t > 4 ? RARITY_LIGHT.epic : "150,205,255");
    this.offering(t, p, 10);
    this.bellWaves(t);

    const two = width > 560;
    const across = Math.min(width * (two ? 0.165 : 0.19), height * 0.27);
    const down = Math.min(height * 0.4, across * 1.75);
    calls.forEach(({ heroId, rarity }, i) => {
      const k = ease((t - 0.9 - i * 0.07) / 0.75);
      if (k <= 0) return;
      const x = width / 2 + ((i % 5) - 2) * across;
      const y = height * (two ? 0.27 : 0.34) + Math.floor(i / 5) * down;
      const m: Glass = { x: p.x + (x - p.x) * k, y: p.y + (y - p.y) * k, w: across * 0.32 * k, h: down * 0.42 * k };
      const from = 2.1 + i * 0.05;
      const tolls = tollsOf(rarity);
      let cracked = 0;
      for (let j = 0; j < tolls; j++) {
        cracked += ease((t - from - j * 0.42) / 0.14) / tolls;
        if (i === 0 && t > from + j * 0.42) this.once(`toll${j}`, () => this.toll(j));
      }
      const light = this.light(t, rarity, from + 0.45, 0.42);
      const e = t - breaks[i]!;
      if (e <= 0) {
        const hot = rarity === "epic" ? ease((t - 4) / 1.2) : 0;
        this.beams(m.x, m.y, light, 0.16 * hot, t);
        this.mirror({ ...m, x: m.x + (this.calm ? 0 : Math.sin(t * 80 + i) * 2.5 * hot) }, cracked, light, Math.max(0.55, this.scale * 0.6), t, hot * 0.5, true);
        return;
      }
      this.once(`chime${i}`, () => sound.chime(i, rarity === "rare"));
      g.globalCompositeOperation = "lighter";
      this.glow(m.x, m.y, m.h * 1.7, light, 0.8 * Math.exp(-e * 2) + 0.16);
      g.globalCompositeOperation = "source-over";
      const size = m.w * 2.15;
      const frame = () => {
        g.beginPath();
        g.roundRect(m.x - size / 2, m.y - size / 2, size, size, 8);
      };
      g.save();
      frame();
      g.clip();
      g.drawImage(this.art.faces[heroId]!, m.x - size / 2, m.y - size / 2, size, size);
      g.fillStyle = `rgba(255,253,242,${1 - ease(e / 0.35)})`;
      g.fillRect(m.x - size / 2, m.y - size / 2, size, size);
      g.restore();
      g.strokeStyle = `rgb(${light})`;
      g.lineWidth = 3;
      frame();
      g.stroke();
      this.shock(m.x, m.y, e, light, m.h * (1.5 + 0.7 * rank(rarity)), 1, 8);
      this.sparks(m.x, m.y, e, light, 16 + 16 * rank(rarity), m.h * 2, i);
      this.shards(m, e, light, POWER[rarity], true);
    });
    if (t > 4.3 + chain.length * 0.17) this.once("chord", () => sound.chord(4));
    if (t <= end) return;
    if (!epic) return this.finish();
    // Its own mirror takes over, already cracked twice.
    this.heard = new Set(["toll0", "toll1"]);
    Object.assign(this.playing!, { stage: "one", hero: epic, t: EPIC_ENTRY });
  }
}
