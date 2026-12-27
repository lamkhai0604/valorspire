import type { Point } from "../world/geometry.ts";

export const TAU = Math.PI * 2;
export const GOLD = "#ffd982";
export const WARM = "#ffe9a8";
export const TEAL = "#7ff0e4";
export const VIOLET = "#a97bff";
export const GREEN = "#a8f0a0";
export const RED = "#ff7a62";
export const CYAN = "#78f5ff";

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const ease = (x: number): number => clamp01(x) ** 2 * (3 - 2 * clamp01(x));

/** Shapes shared by the skill effects and the moving heroes, drawn on a 2D canvas. */
export class Brush {
  readonly g: CanvasRenderingContext2D;

  constructor(g: CanvasRenderingContext2D) {
    this.g = g;
  }

  ring(p: Point, r: number, colour: string, width: number, alpha: number, squash = 1): void {
    if (width <= 0 || r <= 0) return;
    const { g } = this;
    g.globalAlpha = Math.max(0, alpha);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(p.x, p.y, r, r * squash, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }

  glow(p: Point, r: number, rgb: string, alpha: number): void {
    if (r <= 0 || alpha <= 0) return;
    const { g } = this;
    const fill = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    fill.addColorStop(0, `rgba(${rgb},${alpha})`);
    fill.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = fill;
    g.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
  }

  line(p: Point, q: Point, colour: string, width: number, alpha: number): void {
    if (width <= 0) return;
    const { g } = this;
    g.globalAlpha = Math.max(0, alpha);
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(q.x, q.y);
    g.stroke();
    g.globalAlpha = 1;
  }

  star(x: number, y: number, r: number, colour: string, alpha: number, turn = 0, points = 4): void {
    const { g } = this;
    if (r <= 0) return;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.globalAlpha = Math.max(0, alpha);
    g.fillStyle = colour;
    g.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const size = i % 2 ? r * 0.3 : r;
      const angle = (i / (points * 2)) * TAU - Math.PI / 2;
      g.lineTo(Math.cos(angle) * size, Math.sin(angle) * size);
    }
    g.fill();
    g.restore();
  }

  /** Short rays flying out from a hit. `k` runs 0..1. */
  burst(p: Point, colour: string, rays: number, k: number, turn: number): void {
    for (let i = 0; i < rays; i++) {
      const a = turn + (i / rays) * TAU;
      const r = 16 + 58 * Math.sqrt(k);
      const far = r + 20 * (1 - k);
      this.line({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.8 }, { x: p.x + Math.cos(a) * far, y: p.y + Math.sin(a) * far * 0.8 }, colour, 5 * (1 - k), 1 - k);
    }
  }

  crest(p: Point, size: number, alpha: number, fill: string): void {
    const { g } = this;
    g.save();
    g.translate(p.x, p.y);
    g.scale(size, size);
    g.globalAlpha = Math.max(0, alpha);
    g.beginPath();
    g.moveTo(0, -50);
    g.lineTo(42, -36);
    g.bezierCurveTo(44, 10, 26, 40, 0, 56);
    g.bezierCurveTo(-26, 40, -44, 10, -42, -36);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = "#fff6d8";
    g.stroke();
    g.beginPath();
    g.moveTo(0, -34);
    g.lineTo(0, 38);
    g.moveTo(-26, -8);
    g.lineTo(26, -8);
    g.lineWidth = 5;
    g.stroke();
    g.restore();
  }

  arrow(p: Point, angle: number, size: number, head: string): void {
    const { g } = this;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(angle);
    g.scale(size, size);
    g.lineCap = "round";
    g.strokeStyle = "#4a3426";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(-44, 0);
    g.lineTo(0, 0);
    g.stroke();
    g.fillStyle = head;
    g.beginPath();
    g.moveTo(14, 0);
    g.lineTo(-6, -8);
    g.lineTo(-6, 8);
    g.fill();
    g.restore();
  }

  /** Column of light on a healed ally. */
  column(p: Point, width: number, rgb: string, alpha: number): void {
    const { g } = this;
    const fill = g.createLinearGradient(0, p.y - 230, 0, p.y);
    fill.addColorStop(0, `rgba(${rgb},0)`);
    fill.addColorStop(1, `rgba(${rgb},${alpha})`);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(p.x - width / 2, p.y - 230);
    g.lineTo(p.x + width / 2, p.y - 230);
    g.lineTo(p.x + width, p.y);
    g.ellipse(p.x, p.y, width, width * 0.3, 0, 0, Math.PI);
    g.fill();
  }

  plus(x: number, y: number, size: number, alpha: number): void {
    this.line({ x: x - size, y }, { x: x + size, y }, "#d9ffd0", 4, alpha);
    this.line({ x, y: y - size }, { x, y: y + size }, "#d9ffd0", 4, alpha);
  }

  bell(x: number, y: number, size: number, alpha: number, swing: number): void {
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.rotate(swing);
    g.scale(size, size);
    g.globalAlpha = Math.max(0, alpha);
    g.fillStyle = "#e9b949";
    g.strokeStyle = "#fff3cf";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(-40, 34);
    g.bezierCurveTo(-26, 20, -30, -34, 0, -38);
    g.bezierCurveTo(30, -34, 26, 20, 40, 34);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(0, 42, 8, 0, TAU);
    g.fill();
    // Mira's bell is cracked.
    g.beginPath();
    g.moveTo(8, -22);
    g.lineTo(2, -4);
    g.lineTo(12, 8);
    g.lineTo(6, 24);
    g.strokeStyle = "#7a5310";
    g.lineWidth = 3;
    g.stroke();
    g.restore();
  }

  compass(p: Point, r: number, alpha: number, turn: number): void {
    const { g } = this;
    g.save();
    g.translate(p.x, p.y);
    g.scale(1, 0.4);
    g.globalAlpha = alpha;
    g.strokeStyle = GOLD;
    for (const [size, width] of [[1, 5], [0.84, 2], [0.5, 2]] as const) {
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r * size, 0, TAU);
      g.stroke();
    }
    g.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + turn;
      const far = r * (i % 6 ? 0.92 : 1.1);
      g.beginPath();
      g.moveTo(Math.cos(a) * r * 0.84, Math.sin(a) * r * 0.84);
      g.lineTo(Math.cos(a) * far, Math.sin(a) * far);
      g.stroke();
    }
    this.star(0, 0, r * 0.8, "#fff1c4", alpha * 0.75, turn);
    this.star(0, 0, r * 0.5, GOLD, alpha * 0.7, turn + Math.PI / 4);
    g.restore();
  }

  waxSeal(p: Point, r: number, alpha: number): void {
    const { g } = this;
    g.save();
    g.translate(p.x, p.y);
    g.globalAlpha = Math.max(0, alpha);
    g.fillStyle = "#a8301f";
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * TAU;
      const edge = r * (1 + 0.07 * Math.sin(a * 7));
      g.lineTo(Math.cos(a) * edge, Math.sin(a) * edge);
    }
    g.fill();
    g.strokeStyle = "#ffb8a6";
    g.lineWidth = r * 0.07;
    g.beginPath();
    g.arc(0, 0, r * 0.7, 0, TAU);
    g.stroke();
    g.beginPath();
    g.moveTo(-r * 0.3, r * 0.34);
    g.quadraticCurveTo(r * 0.1, -r * 0.1, r * 0.34, -r * 0.42);
    g.moveTo(-r * 0.3, r * 0.34);
    g.lineTo(-r * 0.05, r * 0.18);
    g.stroke();
    g.restore();
  }

  /** A stroke of ink that looks like a letter. */
  rune(x: number, y: number, kind: number, size: number, alpha: number): void {
    const shapes = [[0, -1, 0, 1, 0.8, -0.3], [-0.7, -1, 0.7, 1, -0.7, 1], [-0.8, 0, 0.8, 0, 0, -1], [-0.6, 1, 0, -1, 0.6, 1], [-0.7, -0.8, 0.7, -0.8, 0, 1]] as const;
    const s = shapes[kind % shapes.length]!;
    const { g } = this;
    g.save();
    g.translate(x, y);
    g.rotate(kind);
    g.globalAlpha = Math.max(0, alpha);
    g.strokeStyle = kind % 3 ? "#e2d0ff" : "#7a4be0";
    g.lineWidth = 3;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(s[0] * size, s[1] * size);
    g.lineTo(s[2] * size, s[3] * size);
    g.lineTo(s[4] * size, s[5] * size);
    g.stroke();
    g.restore();
  }

  /** Shield around a hero standing at `p`. */
  bubble(p: Point, rgb: string, alpha: number, bellShaped: boolean): void {
    const { g } = this;
    g.save();
    if (bellShaped) {
      g.beginPath();
      g.moveTo(p.x - 66, p.y + 8);
      g.bezierCurveTo(p.x - 48, p.y - 40, p.x - 56, p.y - 146, p.x, p.y - 152);
      g.bezierCurveTo(p.x + 56, p.y - 146, p.x + 48, p.y - 40, p.x + 66, p.y + 8);
      g.closePath();
      const fill = g.createLinearGradient(0, p.y - 150, 0, p.y);
      fill.addColorStop(0, `rgba(${rgb},${alpha * 0.5})`);
      fill.addColorStop(1, `rgba(${rgb},${alpha * 0.18})`);
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = `rgba(255,246,216,${alpha})`;
      g.lineWidth = 3;
      g.stroke();
    } else {
      const y = p.y - 62;
      const fill = g.createRadialGradient(p.x - 20, y - 30, 10, p.x, y, 78);
      fill.addColorStop(0, `rgba(${rgb},${alpha * 0.1})`);
      fill.addColorStop(0.78, `rgba(${rgb},${alpha * 0.22})`);
      fill.addColorStop(1, `rgba(${rgb},${alpha * 0.75})`);
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(p.x, y, 64, 78, 0, 0, TAU);
      g.fill();
      g.strokeStyle = `rgba(255,246,216,${alpha})`;
      g.lineWidth = 2.5;
      g.stroke();
      g.beginPath();
      g.ellipse(p.x - 24, y - 34, 13, 24, 0.5, Math.PI, TAU * 0.8);
      g.stroke();
      this.crest({ x: p.x, y: p.y - 8 }, 0.25, alpha, "#184268");
    }
    g.restore();
  }
}
