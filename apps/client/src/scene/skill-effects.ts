import type { UnitInfo } from "../battle/setup.ts";
import { MONSTERS } from "../battle/monsters.ts";
import { isInPlace, type Cue, type Timeline } from "../battle/timeline.ts";
import type { Point } from "../world/geometry.ts";
import { blade, chips, clock, fissures, flare, gather, leaves, rose, scatter, shaft, shock, smoke, sparks, streak, type Blade, type Spray } from "./fx.ts";
import { CYAN, GOLD, GREEN, RED, TAU, TEAL, VIOLET, WARM, clamp01, type Brush } from "./brush.ts";

/**
 * Skill effects, from the approved sample (ai-workspace, Skill-Effects-v0.1).
 * They are worked out once from the timeline, and each can be drawn at any
 * moment, so skipping and live battles need no special care. Sizes are in the
 * sample's units, where a hero is 138 tall.
 */
export interface Effect {
  from: number;
  length: number;
  /** On the ground behind the units, over them, or as light added on top of everything. */
  layer: "under" | "over" | "shine";
  /** The ultimate it belongs to. In a spotlight it follows that hero's own time. */
  act: Cue | null;
  draw(brush: Brush, k: number): void;
}

export interface Places {
  /** Feet of a unit where it stands right now. */
  feet(uid: string): Point;
  body(uid: string): Point;
  /** Where a unit stands during the fight, for things that must not move with it. */
  post(uid: string): Point;
}

const SLASH = new Path2D("M-130 -155 Q236 -96 110 118 Q190 -68 -130 -155");
const SLASH_EDGE = new Path2D("M-130 -155 Q236 -96 110 118");

const BRONZE = "#f0b768";
/** Colours of light, as the glow needs them: Rhea's hours, Elyra's stars, her vines and her great arrow. */
const AMBER = "255,186,92";
const STARLIGHT = "110,236,222";
const LEAF = "150,232,112";
const GOLDEN = "255,214,120";
const MOTH = "#8fe9ee";
const NIGHT = "#6d4fc4";
const ICE = "#c9f4ff";

/** A night moth, Sylas's sign. `open` 0..1 spreads its wings. */
function moth({ g }: Brush, p: Point, size: number, alpha: number, open: number): void {
  if (alpha <= 0) return;
  g.save();
  g.translate(p.x, p.y);
  g.scale(size, size);
  g.globalAlpha = Math.min(1, alpha);
  g.lineWidth = 2.5;
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side * (0.35 + 0.65 * open), 1);
    g.fillStyle = "#3a2a6e";
    g.strokeStyle = MOTH;
    g.beginPath();
    g.moveTo(0, -4);
    g.bezierCurveTo(8, -26, 34, -30, 40, -20);
    g.bezierCurveTo(40, -4, 24, 6, 6, 4);
    g.bezierCurveTo(22, 8, 24, 24, 15, 32);
    g.bezierCurveTo(6, 28, 1, 16, 0, 6);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(25, -14, 4, 0, TAU);
    g.stroke();
    g.restore();
  }
  g.fillStyle = "#efe6ff";
  g.beginPath();
  g.ellipse(0, 2, 2.6, 11, 0, 0, TAU);
  g.fill();
  g.restore();
}

/** One crystal standing on `p`, leaning by `lean`. */
function crystal({ g }: Brush, p: Point, width: number, height: number, lean: number, alpha: number): void {
  if (height <= 1 || alpha <= 0) return;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(lean);
  g.globalAlpha = alpha;
  const shape = (points: ReadonlyArray<readonly [number, number]>, fill: string) => {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x * width, -y * height);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  };
  shape([[-0.5, 0], [-0.42, 0.68], [0, 1], [0.42, 0.68], [0.5, 0]], "#7cc8ee");
  shape([[-0.5, 0], [-0.42, 0.68], [0, 1], [-0.08, 0.6], [-0.1, 0]], "#e6fbff");
  shape([[0.2, 0], [0.16, 0.6], [0, 1], [0.42, 0.68], [0.5, 0]], "#4f98d8");
  g.strokeStyle = "#2f6fae";
  g.lineWidth = 2;
  g.lineJoin = "round";
  g.beginPath();
  for (const [x, y] of [[-0.5, 0], [-0.42, 0.68], [0, 1], [0.42, 0.68], [0.5, 0]] as const) g.lineTo(x * width, -y * height);
  g.stroke();
  g.restore();
}

/** Six arms with small branches. */
function flake({ g }: Brush, x: number, y: number, r: number, colour: string, alpha: number, turn: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  g.strokeStyle = colour;
  g.lineWidth = Math.max(1.4, r * 0.16);
  g.lineCap = "round";
  g.beginPath();
  for (let i = 0; i < 6; i++) {
    g.rotate(TAU / 6);
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    g.moveTo(-r * 0.3, -r * 0.85);
    g.lineTo(0, -r * 0.55);
    g.lineTo(r * 0.3, -r * 0.85);
  }
  g.stroke();
  g.restore();
}
const ROSE = "#ff9fc4";
const TUNES = [GOLD, "#b9a2ff", MOTH] as const;

/** A music note, Lyra's sign, with a dark edge so it reads on grass. */
function note({ g }: Brush, p: Point, size: number, colour: string, alpha: number, lean = 0): void {
  if (alpha <= 0) return;
  g.save();
  g.translate(p.x, p.y);
  g.rotate(lean);
  g.scale(size, size);
  g.globalAlpha = Math.min(1, alpha);
  g.lineCap = "round";
  for (const [paint, grow] of [["#2b2350", 4], [colour, 0]] as const) {
    g.strokeStyle = paint;
    g.fillStyle = paint;
    g.lineWidth = 3.4 + grow;
    g.beginPath();
    g.moveTo(6, 6);
    g.lineTo(6, -19);
    g.quadraticCurveTo(17, -15, 14, -4);
    g.stroke();
    g.beginPath();
    g.ellipse(0, 7, 7.5 + grow / 2, 5.4 + grow / 2, -0.35, 0, TAU);
    g.fill();
  }
  g.restore();
}
/** Aurel's sign, from the hem of his coat: a little sun lying on the ground. */
function sunMark(b: Brush, p: Point, size: number, alpha: number, turn: number): void {
  if (alpha <= 0) return;
  b.glow(p, size, "255,214,120", 0.45 * alpha);
  b.ring(p, size * 0.62, "#ffd982", 4, alpha, 0.4);
  const { g } = b;
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = "#ffe7a6";
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU + turn;
    const at = (angle: number, r: number) => g.lineTo(p.x + Math.cos(angle) * r, p.y + Math.sin(angle) * r * 0.4);
    g.beginPath();
    at(a - 0.13, size * 0.74);
    at(a, size * (i % 2 ? 0.98 : 1.2));
    at(a + 0.13, size * 0.74);
    g.fill();
  }
  g.restore();
}
const ease01 = (k: number): number => k * k * (3 - 2 * k);

const along = (p: Point, q: Point, k: number, arc = 0): Point => ({ x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k - Math.sin(k * Math.PI) * arc });
const middle = (points: Point[]): Point => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, y: points.reduce((s, p) => s + p.y, 0) / points.length });

export interface Shake {
  at: number;
  power: number;
}

export function buildEffects(timeline: Timeline, units: readonly UnitInfo[], places: Places): { effects: Effect[]; shakes: Shake[] } {
  const effects: Effect[] = [];
  const shakes: Shake[] = [];
  const { feet, body } = places;
  const allies = units.filter((u) => u.side === "ally").map((u) => u.uid);
  let act: Cue | null = null;
  const add = (from: number, length: number, draw: Effect["draw"], layer: boolean | "shine" = false) => effects.push({ from, length, draw, layer: layer === "shine" ? "shine" : layer ? "under" : "over", act });
  const shake = (at: number, power: number) => shakes.push({ at, power });
  const burst = (at: number, where: () => Point, colour: string, rays: number) => {
    const turn = scatter(effects.length) * 6;
    add(at, 0.45, (b, k) => b.burst(where(), colour, rays, k, turn));
  };
  const hand = (uid: string, dx: number, dy: number) => (): Point => {
    const p = feet(uid);
    return { x: p.x + dx, y: p.y + dy };
  };

  const swing = (from: number, length: number, of: () => Blade, quick?: number) => add(from, length, (b, k) => blade(b, of(), k, quick), "shine");
  const spray = (from: number, where: () => Point, look: Spray) => add(from, 0.55, (b, k) => sparks(b, where(), look, k), "shine");
  /** The light of a blow: a flash, its rays, and a ring that runs out. */
  const strikeLight = (from: number, where: () => Point, rgb: string, size: number) => {
    const turn = scatter(effects.length) * 0.9 - 0.45;
    add(from, 0.3, (b, k) => {
      flare(b, where(), size * (0.75 + 0.5 * k), rgb, (1 - k) ** 1.4, turn);
      shock(b, where(), size * (0.25 + 1.05 * k), size * 0.3, rgb, 0.7 * (1 - k), 0.9);
    }, "shine");
  };
  /** The whole field lights up for a moment. */
  const flash = (from: number, strength: number, rgb: string) =>
    add(from, 0.2, ({ g }, k) => {
      g.fillStyle = `rgba(${rgb},${strength * (1 - k) ** 2})`;
      g.fillRect(-100, -100, 4000, 3000);
    }, "shine");
  const bowOf = (cue: Cue) => hand(cue.unit, 48, cue.move === "attack" ? -66 : -50);
  /** An arrow with a tail of light. `tail` is how much of the way it covers. */
  const shot = (cue: Cue, { rgb, width, tail }: { rgb: string; width: number; tail: number }) => {
    const fly = (k: number) => ({ p: bowOf(cue)(), q: body(cue.target), k });
    add(cue.release, cue.impact - cue.release, (b, at) => {
      const { p, q, k } = fly(at);
      b.arrow(along(p, q, k), Math.atan2(q.y - p.y, q.x - p.x), 0.9, "#eafffb");
    });
    add(cue.release, cue.impact - cue.release + 0.1, (b, at) => {
      const { p, q, k } = fly(Math.min(1, at * (1 + 0.1 / (cue.impact - cue.release))));
      streak(b, along(p, q, Math.max(0, k - tail)), along(p, q, k), width, rgb, 1);
      b.glow(along(p, q, k), width * 3, rgb, 0.7);
    }, "shine");
  };

  const flyingArrow = (cue: Cue, look: { size?: number; head?: string; trail?: { colour: string; width: number; rgb: string } }) => {
    const bow = hand(cue.unit, 46, -62);
    add(cue.release, cue.impact - cue.release, (b, k) => {
      const p = bow();
      const q = body(cue.target);
      const now = along(p, q, k);
      if (look.trail) {
        b.line(along(p, q, Math.max(0, k - 0.35)), now, look.trail.colour, look.trail.width, 0.75);
        b.glow(now, look.trail.width * 5, look.trail.rgb, 0.8);
      }
      b.arrow(now, Math.atan2(q.y - p.y, q.x - p.x), look.size ?? 0.8, look.head ?? "#d6d9e4");
    });
  };
  const orb = (cue: Cue, target: string, rgb: string, size: number, from = cue.release) => {
    const start = hand(cue.unit, 30, -72);
    add(from, cue.impact - from, (b, k) => {
      for (let i = 4; i >= 0; i--) {
        const now = along(start(), body(target), Math.max(0, k - i * 0.07), 36);
        b.glow(now, size * (2.2 - i * 0.3), rgb, 0.55);
        if (i > 0) continue;
        b.g.fillStyle = "#ffffff";
        b.g.beginPath();
        b.g.arc(now.x, now.y, size * 0.4, 0, TAU);
        b.g.fill();
      }
    });
  };

  /** A crescent on the target, turned and sized for the blow. */
  const crescent = (cue: Cue, target: string, colour: string, size: number, turn: number, length = 0.34) =>
    add(cue.impact, length, ({ g }, k) => {
      const p = body(target);
      g.save();
      g.translate(p.x - 26, p.y);
      g.rotate(turn + k * 0.9);
      g.scale(size, size);
      g.globalAlpha = 1 - k;
      g.fillStyle = colour;
      g.fill(SLASH);
      g.strokeStyle = "#ffffff";
      g.lineWidth = 5;
      g.stroke(SLASH_EDGE);
      g.restore();
    });
  /** Broken ground around a point: jagged lines that open and fade. */
  const cracks = (at: number, where: () => Point, size: number, length: number) =>
    add(at, length, ({ g }, k) => {
      const p = where();
      g.save();
      g.globalAlpha = 1 - k ** 3;
      g.fillStyle = "#5b4634";
      const reach = Math.min(1, k * 7) * size;
      const at = (a: number, r: number) => ({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.4 });
      // Wedges, wide in the middle and thin at the end, so they read as splits in the ground.
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * TAU + scatter(i) * 0.4;
        const far = reach * (0.45 + 0.55 * scatter(i, 5));
        const bend = a + (scatter(i, 6) - 0.5) * 0.5;
        const points = [at(a - 0.16, size * 0.12), at(bend - 0.035, far * 0.55), at(a, far), at(bend + 0.05, far * 0.52), at(a + 0.16, size * 0.12)];
        g.beginPath();
        for (const q of points) g.lineTo(q.x, q.y);
        g.fill();
      }
      g.beginPath();
      g.ellipse(p.x, p.y, size * 0.16, size * 0.07, 0, 0, TAU);
      g.fill();
      g.restore();
    }, true);
  /** Rock that bursts out of the ground and drops back. */
  const rocks = (at: number, where: () => Point, height: number) =>
    add(at, 0.75, ({ g }, k) => {
      const p = where();
      const up = Math.min(1, k * 6) * (1 - Math.max(0, (k - 0.6) / 0.4));
      for (let i = 0; i < 5; i++) {
        const x = p.x + (i - 2) * 22;
        const h = height * up * (1 - Math.abs(i - 2) * 0.24);
        const y = p.y + 6 + (i % 2) * 8;
        g.fillStyle = i % 2 ? "#7a6a58" : "#978470";
        g.beginPath();
        g.moveTo(x - 15, y);
        g.lineTo(x - 4 + (i - 2) * 5, y - h);
        g.lineTo(x + 15, y);
        g.fill();
        g.strokeStyle = "#3a2e24";
        g.lineWidth = 2.5;
        g.stroke();
      }
    });
  const dust = (at: number, where: () => Point, size: number) =>
    add(at, 0.7, (b, k) => {
      const p = where();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        b.glow({ x: p.x + Math.cos(a) * size * Math.sqrt(k), y: p.y + Math.sin(a) * size * 0.35 * Math.sqrt(k) - 12 * k }, 26 * (1 - k * 0.5), "214,190,150", 0.6 * (1 - k));
      }
    });

  /** Two thin crescent cuts that cross. */
  const crossCut = (at: number, target: string, size: number, turn: number, length = 0.32) => {
    for (const [i, side] of [1, -1].entries()) {
      add(at + i * 0.05, length, ({ g }, k) => {
        const p = body(target);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(turn * side);
        g.scale(size * side, size);
        g.lineCap = "round";
        const swept = Math.min(1, k * 3);
        for (const [w, colour, alpha] of [[26, NIGHT, 0.55], [12, MOTH, 0.9], [4, "#ffffff", 1]] as const) {
          g.globalAlpha = alpha * (1 - k);
          g.strokeStyle = colour;
          g.lineWidth = w * (1 - k * 0.7);
          g.beginPath();
          g.arc(-70, 0, 120, -0.95, -0.95 + 1.9 * swept);
          g.stroke();
        }
        g.restore();
      });
    }
  };
  /** Shadows he leaves on his way in. */
  const afterimages = (cue: Cue) => {
    const post = places.post(cue.unit);
    for (let i = 0; i < 4; i++) {
      add(cue.start + (cue.release - cue.start) * (0.42 + i * 0.12), 0.34, (b, k) => {
        const p = along(post, places.post(cue.target), 0.08 + i * 0.22);
        b.glow({ x: p.x, y: p.y - 56 }, 58 * (1 - k * 0.4), "72,48,140", 0.6 * (1 - k));
        moth(b, { x: p.x, y: p.y - 60 - 26 * k }, 0.42, 1 - k, Math.abs(Math.cos(k * 9 + i)));
      });
    }
  };
  /** Crystals that shoot out of the ground, stand a moment and sink. */
  const spikes = (at: number, where: () => Point, size: number, count: number, length: number) =>
    add(at, length, (b, k) => {
      const p = where();
      const up = Math.min(1, k * length * 9);
      const alpha = 0.88 * (1 - clamp01((k - 0.6) / 0.4));
      for (const i of Array.from({ length: count }, (_, n) => n).sort((x, y) => scatter(x, 8) - scatter(y, 8))) {
        const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
        const tall = size * (1 - Math.abs(side) * 0.45) * (0.8 + 0.35 * scatter(i, 4));
        crystal(b, { x: p.x + side * size * 0.52, y: p.y + 10 * scatter(i, 8) }, size * 0.3, tall * up, side * 0.42, alpha);
      }
    });
  const frostBurst = (at: number, target: string, size = 1) =>
    add(at, 0.55, (b, k) => {
      const p = body(target);
      b.glow(p, 90 * size * (1 - k) + 20, "150,225,255", 0.85 * (1 - k));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.3;
        const r = (18 + 74 * Math.sqrt(k)) * size;
        flake(b, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r * 0.8 + 24 * k * k, 9 * size, i % 2 ? "#ffffff" : ICE, 1 - k, a + k * 3);
      }
    });
  /** A crystal splinter with a cold tail. */
  const splinter = (cue: Cue, target: string, size: number, late = 0) => {
    const palm = hand(cue.unit, 62, -74);
    add(cue.release + late, cue.impact - cue.release - late, (b, k) => {
      const p = palm();
      const q = body(target);
      const now = along(p, q, k);
      b.line(along(p, q, Math.max(0, k - 0.4)), now, ICE, 9 * size, 0.55);
      b.glow(now, 34 * size, "150,225,255", 0.8);
      b.g.save();
      b.g.translate(now.x, now.y);
      b.g.rotate(Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2);
      crystal(b, { x: 0, y: 18 * size }, 17 * size, 42 * size, 0, 1);
      b.g.restore();
    });
  };

  const show: Record<string, (cue: Cue) => void> = {
    "sylas.attack": (cue) => {
      crossCut(cue.impact, cue.target, 0.5, 0.5);
      burst(cue.impact, () => body(cue.target), "#ffffff", 7);
    },
    "sylas.a": (cue) => {
      afterimages(cue);
      shake(cue.impact, 4);
      crossCut(cue.impact, cue.target, 0.66, 0.35);
      add(cue.impact, 0.7, (b, k) => {
        const p = body(cue.target);
        moth(b, { x: p.x, y: p.y - 10 * k }, 1.9 - 0.9 * ease01(k), 0.9 * (1 - k * k), 0.6 + 0.4 * Math.cos(k * 16));
        b.ring(p, 90 - 54 * k, MOTH, 5, 1 - k, 0.8);
      });
    },
    "sylas.b": (cue) => {
      afterimages(cue);
      shake(cue.impact, 6);
      crossCut(cue.impact, cue.target, 0.86, 0.75, 0.38);
      burst(cue.impact, () => body(cue.target), MOTH, 11);
    },
    "sylas.ultimate": (cue) => {
      afterimages(cue);
      add(cue.start, cue.impact - cue.start + 0.75, (b, k) => {
        const p = feet(cue.target);
        const alpha = Math.sin(Math.min(1, k * 1.05) * Math.PI);
        b.glow(p, 190, "40,22,92", 0.95 * alpha);
        b.ring(p, 150, NIGHT, 6, alpha, 0.4);
        b.ring(p, 132, MOTH, 2, alpha * 0.8, 0.4);
      }, true);
      for (let i = 0; i < 6; i++) {
        const at = cue.impact - 0.05 + i * 0.055;
        add(at, 0.26, (b, k) => {
          const p = body(cue.target);
          const a = scatter(i, 21) * TAU;
          const r = 190 * Math.min(1, k * 3);
          const from = { x: p.x - Math.cos(a) * 170, y: p.y - Math.sin(a) * 110 };
          const to = { x: from.x + Math.cos(a) * r * 1.8, y: from.y + Math.sin(a) * r * 1.16 };
          b.line(from, to, NIGHT, 16 * (1 - k), 0.7 * (1 - k));
          b.line(from, to, i % 2 ? MOTH : "#ffffff", 6 * (1 - k), 1 - k);
        });
      }
      shake(cue.impact, 13);
      add(cue.impact, 1, (b, k) => {
        const p = body(cue.target);
        b.glow(p, 170 * (1 - k) + 10, "120,80,220", 0.8 * (1 - k));
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU;
          const r = 30 + 170 * Math.sqrt(k);
          moth(b, { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r * 0.6 - 70 * k }, 0.4 + 0.25 * scatter(i, 3), 1 - k, Math.abs(Math.cos(k * 14 + i)));
        }
      });
      burst(cue.impact + 0.2, () => body(cue.target), MOTH, 16);
    },
    "seraphine.attack": (cue) => {
      const prism = hand(cue.unit, 52, -86);
      add(cue.release, cue.impact - cue.release + 0.16, (b, k) => {
        const p = prism();
        const q = body(cue.target);
        const now = along(p, q, Math.min(1, k * 1.7));
        for (const [i, colour] of ["#b8a4ff", "#7fe3ff", "#ffffff"].entries()) b.line({ x: p.x, y: p.y + (1 - i) * 3 }, { x: now.x, y: now.y + (1 - i) * 7 }, colour, 7 - i * 2, 0.85 * (1 - clamp01((k - 0.6) / 0.4)));
        b.star(p.x, p.y, 16, "#ffffff", 1 - k, k * 2);
      });
      burst(cue.impact, () => body(cue.target), ICE, 7);
    },
    "seraphine.a": (cue) => {
      shake(cue.impact, 5);
      cue.targets.forEach((uid) => {
        for (let i = 0; i < 2; i++) splinter(cue, uid, 1.1 - i * 0.35, i * 0.05);
        frostBurst(cue.impact, uid);
        spikes(cue.impact, () => feet(uid), 62, 4, 0.8);
      });
    },
    "seraphine.b": (cue) => {
      add(cue.start, cue.impact - cue.start + 0.5, (b, k) => {
        const p = feet(cue.target);
        const alpha = Math.min(1, k * 4, (1 - k) * 4);
        const { g } = b;
        b.glow(p, 110, "120,210,255", 0.5 * alpha);
        b.ring(p, 96, "#ffffff", 3, alpha, 0.4);
        b.ring(p, 82, "#7fd0ff", 6, alpha, 0.4);
        g.save();
        g.translate(p.x, p.y);
        g.scale(1, 0.4);
        flake(b, 0, 0, 78, "#e9fbff", alpha, k * 1.6);
        g.restore();
      }, true);
      shake(cue.impact, 7);
      spikes(cue.impact - 0.03, () => feet(cue.target), 104, 5, 0.8);
      frostBurst(cue.impact, cue.target, 1.25);
    },
    "lyra.attack": (cue) => {
      const start = hand(cue.unit, 34, -84);
      add(cue.release, cue.impact - cue.release, (b, k) => {
        const q = body(cue.target);
        for (let i = 3; i >= 0; i--) {
          const at = Math.max(0, k - i * 0.09);
          const now = along(start(), q, at, 30);
          if (i > 0) b.glow(now, 20 - i * 3, "200,180,255", 0.5);
          else note(b, now, 1.05, GOLD, 1, Math.sin(k * 9) * 0.3);
        }
      });
      add(cue.impact, 0.4, (b, k) => b.ring(body(cue.target), 14 + 56 * k, TUNES[1], 6 * (1 - k), 1 - k));
      burst(cue.impact, () => body(cue.target), GOLD, 8);
    },
    "lyra.a": (cue) => {
      add(cue.impact - 0.05, 0.75, (b, k) => b.ring(feet(cue.unit), 30 + 300 * k, GOLD, 9 * (1 - k), 1 - k, 0.4), true);
      for (const uid of cue.targets) {
        add(cue.impact, 0.95, (b, k) => {
          const p = feet(uid);
          const alpha = Math.sin(k * Math.PI);
          b.column(p, 54, "255,214,120", alpha * 0.35);
          for (let i = 0; i < 3; i++) note(b, { x: p.x + Math.sin(i * 2.1 + k * 4) * 38, y: p.y - 30 - ((k + i / 3) % 1) * 120 }, 0.7, TUNES[i]!, alpha, Math.sin(k * 6 + i) * 0.3);
        });
      }
    },
    "lyra.b": (cue) => {
      add(cue.release, 0.5, (b, k) => {
        const p = hand(cue.unit, 34, -84)();
        const q = body(cue.target);
        for (let i = 0; i < 4; i++) {
          const at = k * 1.5 - i * 0.14;
          if (at > 0 && at < 1) note(b, along(p, q, at, 70), 0.8, TUNES[i % 3]!, 1, Math.sin(at * 8) * 0.3);
        }
      });
      add(cue.impact + 0.12, 0.85, (b, k) => {
        const p = feet(cue.target);
        // Two bands of time turn around the ally.
        for (const [i, up] of [18, 78].entries()) b.ring({ x: p.x, y: p.y - up - 30 * k }, 44, i ? MOTH : TEAL, 6 * (1 - k * 0.6), 1 - k, 0.34);
        b.burst({ x: p.x, y: p.y - 70 }, MOTH, 8, k, 0.4);
      });
    },
    "lyra.ultimate": (cue) => {
      const squad = () => middle(allies.map(places.post));
      // Five lines of music run through the whole squad, then a note settles on each ally.
      add(cue.impact - 0.3, 1.7, (b, k) => {
        const p = squad();
        const alpha = Math.sin(Math.min(1, k * 1.05) * Math.PI);
        const wave = (x: number, line: number) => p.y - 150 + line * 17 + Math.sin(x / 95 + k * 7) * 24;
        b.glow({ x: p.x, y: p.y - 110 }, 280, "196,176,255", 0.45 * alpha);
        const { g } = b;
        const reach = 330 * Math.min(1, k * 2.6);
        for (let line = 0; line < 5; line++) {
          for (const [colour, width] of [["#3a2f73", 5], ["#fff3cf", 2.4]] as const) {
            g.globalAlpha = alpha * 0.9;
            g.strokeStyle = colour;
            g.lineWidth = width;
            g.beginPath();
            for (let x = -reach; x <= reach; x += 15) g.lineTo(p.x + x, wave(x, line));
            g.stroke();
          }
        }
        g.globalAlpha = 1;
        for (let i = 0; i < 9; i++) {
          const x = (((i / 9 + k * 0.35) % 1) * 2 - 1) * reach;
          note(b, { x: p.x + x, y: wave(x, (i * 2) % 5) }, 1.05, i % 4 === 3 ? ROSE : TUNES[i % 3]!, alpha, Math.sin(k * 8 + i) * 0.2);
        }
      });
      shake(cue.impact, 4);
      for (let i = 0; i < 3; i++) add(cue.impact + i * 0.2, 1, (b, k) => b.ring(squad(), 40 + 400 * k, TUNES[i]!, 11 * (1 - k), (1 - k) * 0.9, 0.4), true);
      for (const uid of cue.targets) burst(cue.impact + 0.35, () => body(uid), GOLD, 10);
    },
    "seraphine.ultimate": (cue) => {
      const post = () => feet(cue.unit);
      add(cue.release, 1.5, (b, k) => {
        const p = post();
        b.ring(p, 40 + 760 * Math.sqrt(k), "#ffffff", 14 * (1 - k), 1 - k, 0.38);
        b.glow(p, 520 * Math.sqrt(k), "150,215,255", 0.42 * (1 - k));
      }, true);
      shake(cue.impact, 14);
      cue.targets.forEach((uid, i) => {
        const at = cue.impact - 0.03 + i * 0.035;
        spikes(at, () => feet(uid), 108, 5, 1.1);
        frostBurst(at, uid, 1.35);
        add(at, 1.4, (b, k) => b.glow(feet(uid), 120, "190,240,255", 0.55 * (1 - k)), true);
      });
      // Snow over the enemy's half of the field.
      add(cue.release, 2.2, (b, k) => {
        const spot = middle(cue.targets.map(places.post));
        const alpha = Math.min(1, k * 6, (1 - k) * 3);
        for (let i = 0; i < 34; i++) {
          const fall = (scatter(i, 31) + k * (0.7 + 0.5 * scatter(i, 32))) % 1;
          flake(b, spot.x + (scatter(i, 33) - 0.5) * 620 - 60 * fall, spot.y - 330 + 420 * fall, 5 + 7 * scatter(i, 34), "#ffffff", alpha * Math.sin(fall * Math.PI), k * 4 + i);
        }
      });
    },
    "rhea.attack": (cue) => {
      const at = () => body(cue.target);
      swing(cue.impact - 0.03, 0.4, () => ({ centre: { x: at().x - 46, y: at().y + 4 }, rx: 96, ry: 104, tilt: -0.3, from: 1.5, to: -1.2, width: 0.34, rgb: AMBER }));
      strikeLight(cue.impact, at, AMBER, 58);
      spray(cue.impact, at, { count: 12, rgb: AMBER, dir: -0.5, spread: 2, far: 120 });
    },
    "rhea.a": (cue) => {
      shake(cue.impact, 7);
      // One turn around herself, long enough to reach the whole rank.
      const ring = (): Blade => {
        const all = cue.targets.map(feet);
        const p = feet(cue.unit);
        const c = middle([p, ...all]);
        const ry = Math.max(54, ...all.map((q) => Math.abs(q.y - c.y) + 26));
        return { centre: { x: p.x + 6, y: c.y - 62 }, rx: Math.max(120, ...all.map((q) => Math.abs(q.x - p.x) + 44)), ry, from: -2.7, to: 3.2, width: 0.26, rgb: AMBER };
      };
      swing(cue.impact - 0.12, 0.62, ring, 0.55);
      add(cue.impact - 0.04, 0.5, (b, k) => smoke(b, feet(cue.unit), 110, "206,180,136", k, 12, 4));
      for (const uid of cue.targets) {
        strikeLight(cue.impact, () => body(uid), AMBER, 52);
        spray(cue.impact, () => body(uid), { count: 11, rgb: AMBER, dir: 0.1, spread: 1.7, far: 130, salt: 7 });
      }
    },
    "rhea.b": (cue) => {
      shake(cue.impact, 10);
      const at = () => body(cue.target);
      const ground = () => feet(cue.target);
      swing(cue.impact - 0.05, 0.44, () => ({ centre: { x: at().x - 60, y: at().y - 6 }, rx: 104, ry: 138, tilt: 0.1, from: -2, to: 1.1, width: 0.36, rgb: AMBER }));
      add(cue.impact, 1.3, (b, k) => fissures(b, ground(), 120, 8, Math.min(1, k * 9), Math.min(1, (1 - k) * 3), 1 - clamp01(k * 1.8), AMBER), true);
      add(cue.impact, 0.8, (b, k) => smoke(b, ground(), 105, "206,180,136", k));
      add(cue.impact, 0.6, (b, k) => chips(b, ground(), 9, 105, 74, k));
      strikeLight(cue.impact, at, AMBER, 74);
      spray(cue.impact, at, { count: 16, rgb: AMBER, dir: -0.9, spread: 2.4, far: 150, drop: 90 });
      // She sets herself behind the blade: that is the guard.
      add(cue.impact + 0.24, 0.7, (b, k) => {
        const p = feet(cue.unit);
        const alpha = Math.sin(Math.min(1, k * 1.1) * Math.PI);
        b.g.save();
        b.g.translate(p.x + 26, p.y - 64);
        b.g.scale(0.5, 1);
        clock(b, 58 + 6 * k, AMBER, alpha * 0.8, [], true);
        b.g.restore();
      }, "shine");
    },
    "rhea.ultimate": (cue) => {
      const post = places.post(cue.unit);
      const field = middle([post, ...cue.targets.map(places.post)]);
      const wind = cue.impact - cue.start;
      const tick = (u: number) => cue.impact + u * wind;
      // Her sword points at nine, twelve and three, and a clock of light behind her keeps the count.
      const stops: ReadonlyArray<readonly [at: number, hour: number]> = [[-0.86, -TAU / 4], [-0.7, 0], [-0.54, TAU / 4], [-0.38, TAU / 2]];
      const behind = () => {
        const p = feet(cue.unit);
        return { x: p.x + 4, y: p.y - 84 };
      };
      add(cue.start - 0.3, wind + 0.3, (b, k) => {
        const now = cue.start - 0.3 + k * (wind + 0.3);
        const grown = ease01(clamp01((now - cue.start + 0.3) / 0.3));
        const gone = clamp01((now - tick(-0.16)) / (0.16 * wind));
        let hour = -TAU / 2;
        for (const [u, next] of stops) {
          const q = clamp01((now - tick(u) + 0.03) / 0.07);
          // Overshoots a little and springs back, like a real hand.
          hour += (next - hour) * (q < 1 ? q * (1.25 - 0.25 * q) : 1);
        }
        const rush = clamp01((now - tick(-0.3)) / (0.3 * wind));
        const p = behind();
        b.glow(p, 190 * grown, AMBER, 0.28 * (1 - gone));
        b.g.save();
        b.g.translate(p.x, p.y);
        clock(b, 118 * (0.6 + 0.4 * grown) * (1 + gone * 0.9), AMBER, grown * (1 - gone), [[hour + rush * rush * TAU * 1.5, 0.88], [hour / 12 + rush * 0.5, 0.5]]);
        b.g.restore();
      }, true);
      for (const [i, [u, hour]] of stops.entries()) {
        const tip = (): Point => {
          const p = behind();
          return { x: p.x + Math.sin(hour) * 92, y: p.y - Math.cos(hour) * 92 };
        };
        add(tick(u), 0.3, (b, k) => {
          flare(b, tip(), 42 * (1 - k * 0.5), AMBER, 1 - k);
          shock(b, behind(), 118 + 46 * k, 20, AMBER, 0.6 * (1 - k), 1);
        }, "shine");
        spray(tick(u), tip, { count: 6, rgb: AMBER, far: 50, drop: 30, salt: i, size: 2.6 });
      }
      // The leap pulls light up after her.
      add(tick(-0.3), 0.3 * wind, (b, k) => {
        const p = feet(cue.unit);
        for (let i = 0; i < 9; i++) {
          const x = p.x + (scatter(i, 31) - 0.5) * 110;
          const y = p.y - 190 * k * (0.5 + scatter(i, 32));
          streak(b, { x, y: y + 70 }, { x, y }, 5, AMBER, Math.sin(k * Math.PI));
        }
      }, "shine");
      flash(cue.impact, 0.3, "255,238,200");
      shake(cue.impact, 17);
      shake(cue.impact + 0.22, 7);
      swing(cue.impact - 0.06, 0.55, () => ({ centre: { x: feet(cue.unit).x - 26, y: feet(cue.unit).y - 84 }, rx: 138, ry: 176, tilt: 0.15, from: -2.2, to: 1.15, width: 0.34, rgb: AMBER }));
      const ground = () => ({ x: feet(cue.unit).x + 52, y: feet(cue.unit).y + 4 });
      add(cue.impact, 2.2, (b, k) => fissures(b, ground(), 260, 13, Math.min(1, k * 14), Math.min(1, (1 - k) * 2.5), 1 - clamp01(k * 1.6), AMBER, 9), true);
      add(cue.impact, 1, (b, k) => smoke(b, ground(), 210, "212,186,142", k, 16, 2));
      add(cue.impact, 0.75, (b, k) => chips(b, ground(), 16, 210, 130, k, 5));
      for (let i = 0; i < 3; i++) add(cue.impact + i * 0.1, 0.75, (b, k) => shock(b, ground(), 50 + 620 * (1 - (1 - k) ** 2), 70 * (1 - k * 0.5), AMBER, (0.95 - i * 0.25) * (1 - k)), true);
      spray(cue.impact, ground, { count: 26, rgb: AMBER, dir: -Math.PI / 2, spread: 2.9, far: 290, drop: 190, size: 4.4 });
      // The same hour strikes everyone, one after the other.
      cue.targets.forEach((uid, i) => {
        const at = cue.impact + 0.03 + i * 0.06;
        const way = i % 2 ? 1 : -1;
        swing(at, 0.42, () => ({ centre: { x: body(uid).x - 44, y: body(uid).y }, rx: 104, ry: 96, tilt: way * 0.5, from: -1.7 * way, to: 1.4 * way, width: 0.32, rgb: AMBER }));
        strikeLight(at, () => body(uid), AMBER, 86);
        spray(at, () => body(uid), { count: 13, rgb: AMBER, far: 140, salt: i });
      });
      // It stays on the ground while time runs unevenly, one tick after another.
      add(cue.impact + 0.1, 4.9, (b, k) => {
        const beat = k * 9.8;
        const since = beat % 1;
        const alpha = 0.8 * Math.min(1, k * 14, (1 - k) * 7) * (0.72 + 0.28 * (1 - since));
        b.g.save();
        b.g.translate(field.x, field.y);
        b.g.scale(1, 0.4);
        clock(b, 300, AMBER, alpha, [[((Math.floor(beat) + ease01(clamp01(since * 8))) / 12) * TAU, 0.8]], true);
        b.g.restore();
      }, true);
    },
    "garrick.attack": (cue) => {
      shake(cue.impact, 4);
      add(cue.impact, 0.34, (b, k) => b.ring(body(cue.target), 18 + 66 * k, "#ffe9c4", 12 * (1 - k), 1 - k, 0.85));
      burst(cue.impact, () => body(cue.target), "#ffffff", 9);
    },
    "garrick.a": (cue) => {
      add(cue.impact, 0.6, (b, k) => {
        const p = feet(cue.unit);
        b.crest({ x: p.x + 20, y: p.y - 66 }, 0.9 + 0.5 * k, 1 - k, "rgba(96,122,74,.75)");
        b.ring(p, 30 + 70 * k, "#a9c77c", 8 * (1 - k), 1 - k, 0.4);
      });
    },
    "garrick.b": (cue) => {
      shake(cue.impact, 8);
      cracks(cue.impact, () => feet(cue.target), 110, 1.3);
      rocks(cue.impact, () => feet(cue.target), 58);
      dust(cue.impact, () => feet(cue.target), 90);
      burst(cue.impact, () => body(cue.target), WARM, 12);
    },
    "garrick.ultimate": (cue) => {
      shake(cue.impact, 16);
      const ground = () => {
        const p = feet(cue.unit);
        return { x: p.x + 14, y: p.y + 4 };
      };
      cracks(cue.impact, ground, 230, 2.2);
      dust(cue.impact, ground, 170);
      for (let i = 0; i < 3; i++) add(cue.impact + i * 0.09, 0.8, (b, k) => b.ring(ground(), 40 + 620 * k, i % 2 ? "#ffe9c4" : "#c8a878", 18 * (1 - k), 1 - k, 0.38), true);
      add(cue.impact, 0.3, (b, k) => b.glow(ground(), 220 * (1 - k), "255,232,190", 0.9 * (1 - k)));
      cue.targets.forEach((uid, i) => {
        const at = cue.impact + 0.05 + i * 0.05;
        rocks(at, () => feet(uid), 118);
        cracks(at, () => feet(uid), 100, 1.6);
        dust(at, () => feet(uid), 100);
        burst(at, () => body(uid), WARM, 13);
      });
    },
    "kaelen.attack": (cue) => {
      add(cue.impact, 0.37, ({ g }, k) => {
        const p = feet(cue.unit);
        g.save();
        g.translate(p.x + 14, p.y - 74);
        g.rotate(k * 1.03);
        g.scale(0.645, 0.645);
        g.globalAlpha = 1 - k;
        g.fillStyle = GOLD;
        g.fill(SLASH);
        g.strokeStyle = "#ffffff";
        g.lineWidth = 5;
        g.stroke(SLASH_EDGE);
        g.restore();
      });
      burst(cue.impact, () => body(cue.target), "#ffffff", 8);
    },
    "kaelen.a": (cue) => {
      shake(cue.impact, 7);
      add(cue.impact, 0.55, (b, k) => {
        const p = body(cue.target);
        b.crest({ x: p.x - 20 + k * 46, y: p.y }, 0.75 + k * 0.7, 1 - k, "rgba(233,185,73,.75)");
        b.ring(p, 30 + 110 * k, GOLD, 12 * (1 - k), 1 - k, 0.8);
        b.ring(p, 20 + 70 * k, "#ffffff", 6 * (1 - k), 1 - k, 0.8);
      });
      burst(cue.impact, () => body(cue.target), WARM, 12);
    },
    "kaelen.b": (cue) => {
      shake(cue.impact, 4);
      const shield = hand(cue.unit, 22, -46);
      burst(cue.impact, shield, WARM, 14);
      add(cue.impact, 0.22, (b, k) => b.glow(shield(), 70 * (1 - k) + 20, "255,254,224", 1 - k));
      add(cue.impact, 1, (b, k) => {
        b.ring(feet(cue.unit), 60 + 620 * k, RED, 12 * (1 - k), (1 - k) * 0.9, 0.36);
        b.ring(feet(cue.unit), 30 + 480 * k, GOLD, 7 * (1 - k), 1 - k, 0.36);
      }, true);
      add(cue.impact, 0.8, (b, k) => {
        const p = feet(cue.unit);
        b.crest({ x: p.x, y: p.y - 172 - 20 * k }, 0.55 + 0.15 * k, 1 - k * k, "rgba(200,60,44,.9)");
      });
    },
    "kaelen.ultimate": (cue) => {
      shake(cue.impact, 10);
      // The ring lasts as long as the shields do.
      const length = Math.max(1, (timeline.statusAt(cue.targets.find((t) => t !== cue.unit) ?? cue.unit, "guard", cue.impact)?.until ?? cue.impact + 6) - cue.start);
      add(cue.start, length, ({ g }, k) => {
        const p = feet(cue.unit);
        g.save();
        g.translate(p.x, p.y + 2);
        g.scale(0.62, 0.2);
        g.globalAlpha = Math.min(1, k * 8, (1 - k) * 8);
        g.strokeStyle = GOLD;
        g.lineWidth = 5;
        for (const r of [118, 129, 175]) {
          g.beginPath();
          g.arc(0, 0, r, 0, TAU);
          g.stroke();
        }
        g.fillStyle = "#fffee0";
        for (let i = 0; i < 12; i++) {
          g.save();
          g.rotate(((k * length * 40 + i * 30) * Math.PI) / 180);
          g.beginPath();
          g.moveTo(-10, 146);
          g.lineTo(0, 130);
          g.lineTo(10, 146);
          g.lineTo(0, 173);
          g.fill();
          g.restore();
        }
        g.restore();
      }, true);
      add(cue.impact, 1.5, (b, k) => {
        const p = feet(cue.unit);
        b.ring(p, 40 + 440 * k, GOLD, 16 * (1 - k), 1 - k, 0.36);
        b.glow({ x: p.x, y: p.y - 50 }, 300 * (1 - k) + 60, "255,217,130", 0.5 * (1 - k));
      }, true);
      // Gone quickly, so it does not hide the squad.
      add(cue.impact, 0.75, (b, k) => {
        const p = middle(allies.map(feet));
        b.crest({ x: p.x, y: p.y - 50 }, 1.6 + 1.5 * Math.min(1, k * 2), Math.sin(k * Math.PI) * 0.5, "rgba(233,185,73,.55)");
      });
      add(cue.impact, 1.3, (b, k) => {
        const p = feet(cue.unit);
        for (let i = 0; i < 24; i++) {
          const x = p.x - 330 + ((i * 127) % 470);
          b.line({ x, y: p.y + 40 - ((i * 37) % 90) }, { x, y: p.y - 60 - ((i * 61) % 150) }, GOLD, 2.5 * (1 - k), (1 - k) * 0.75);
        }
      });
      cue.targets.forEach((uid, i) => burst(cue.impact + i * 0.1, () => body(uid), GOLD, 9));
    },
    "elyra.attack": (cue) => {
      shot(cue, { rgb: STARLIGHT, width: 7, tail: 0.5 });
      strikeLight(cue.impact, () => body(cue.target), STARLIGHT, 46);
      spray(cue.impact, () => body(cue.target), { count: 9, rgb: STARLIGHT, dir: 0, spread: 2, far: 95 });
    },
    "elyra.a": (cue) => {
      const draw = cue.release - cue.start;
      add(cue.start + draw * 0.3, draw * 0.7, (b, k) => {
        const p = bowOf(cue)();
        const q = body(cue.target);
        gather(b, p, 14, 78, STARLIGHT, k);
        flare(b, p, 16 + 26 * k, STARLIGHT, 0.25 + 0.65 * k, k * 0.6);
        // A thread of light finds the weak spot.
        streak(b, p, along(p, q, ease01(k)), 2 + 2 * k, STARLIGHT, 0.5 * k);
        shock(b, q, 64 - 36 * k, 9, STARLIGHT, 0.7 * k, 1);
      }, "shine");
      add(cue.release, 0.26, (b, k) => {
        const p = bowOf(cue)();
        flare(b, p, 62 * (1 - k * 0.4), STARLIGHT, 1 - k);
        b.g.save();
        b.g.translate(p.x + 30 * k, p.y);
        b.g.scale(0.4, 1);
        shock(b, { x: 0, y: 0 }, 20 + 60 * k, 22, STARLIGHT, 1 - k, 1);
        b.g.restore();
      }, "shine");
      shot(cue, { rgb: STARLIGHT, width: 15, tail: 1 });
      shake(cue.impact, 8);
      // It goes straight through.
      add(cue.impact, 0.4, (b, k) => {
        const p = places.post(cue.unit);
        const q = body(cue.target);
        const a = Math.atan2(q.y - (p.y - 62), q.x - p.x);
        const far = { x: q.x + Math.cos(a) * 230 * Math.min(1, k * 4), y: q.y + Math.sin(a) * 230 * Math.min(1, k * 4) };
        streak(b, { x: q.x - Math.cos(a) * 150, y: q.y - Math.sin(a) * 150 }, far, 15 * (1 - k), STARLIGHT, 1 - k);
        shock(b, q, 20 + 92 * k, 30 * (1 - k * 0.5), STARLIGHT, 1 - k, 1);
      }, "shine");
      strikeLight(cue.impact, () => body(cue.target), STARLIGHT, 96);
      spray(cue.impact, () => body(cue.target), { count: 20, rgb: STARLIGHT, dir: 0, spread: 1.3, far: 210, drop: 50 });
    },
    "elyra.b": (cue) => {
      const draw = cue.release - cue.start;
      add(cue.release - draw * 0.4, draw * 0.4, (b, k) => gather(b, bowOf(cue)(), 10, 60, LEAF, k, 3), "shine");
      shot(cue, { rgb: LEAF, width: 10, tail: 0.7 });
      add(cue.release, cue.impact - cue.release + 0.25, (b, k) => leaves(b, along(places.post(cue.unit), feet(cue.target), 0.35 + 0.5 * k), 7, 70, k, 2));
      strikeLight(cue.impact, () => body(cue.target), LEAF, 62);
      add(cue.impact, 0.85, (b, k) => leaves(b, body(cue.target), 14, 105, k));
      add(cue.impact, 0.6, (b, k) => shock(b, feet(cue.target), 24 + 78 * k, 26, LEAF, 1 - k), true);
      add(cue.impact, 0.5, (b, k) => smoke(b, feet(cue.target), 66, "190,186,130", k, 7));
    },
    "elyra.ultimate": (cue) => {
      const draw = cue.release - cue.start;
      const bow = (): Point => {
        const p = feet(cue.unit);
        return { x: p.x + 50, y: p.y - 112 };
      };
      // A compass opens under her and lifts her into the jump.
      add(cue.start - 0.3, draw + 0.5, (b, k) => {
        const p = feet(cue.unit);
        const alpha = Math.min(1, k * 4, (1 - k) * 4);
        b.glow(p, 150, GOLDEN, 0.35 * alpha);
        b.g.save();
        b.g.translate(p.x, p.y);
        b.g.scale(1, 0.4);
        rose(b, 112, GOLDEN, alpha, -Math.PI / 2 + (1 - ease01(Math.min(1, k * 1.6))) * 2.2, ease01(Math.min(1, k * 2.2)));
        b.g.restore();
      }, true);
      add(cue.start + draw * 0.35, draw * 0.65, (b, k) => {
        const p = bow();
        gather(b, p, 18, 100, GOLDEN, k, 5);
        flare(b, p, 20 + 40 * k, GOLDEN, 0.3 + 0.7 * k, k);
        for (let i = 0; i < 8; i++) {
          const x = feet(cue.unit).x + (scatter(i, 41) - 0.5) * 100;
          const y = feet(cue.unit).y - 150 * ((k + scatter(i, 42)) % 1);
          streak(b, { x, y: y + 34 }, { x, y }, 3, GOLDEN, 0.7 * Math.sin(k * Math.PI));
        }
      }, "shine");
      // The arrow leaves the field altogether.
      const sky = (k: number): Point => ({ x: bow().x + 430 * k, y: bow().y - 400 * k });
      add(cue.release, 0.3, (b, k) => {
        flare(b, bow(), 96 * (1 - k * 0.5), GOLDEN, 1 - k);
        streak(b, sky(Math.max(0, k * 2.4 - 0.7)), sky(Math.min(2, k * 2.4)), 17, GOLDEN, 1);
      }, "shine");
      const flight = cue.impact - cue.release;
      add(cue.release, flight + 1.1, (b, k) => {
        const p = feet(cue.target);
        const now = k * (flight + 1.1);
        const alpha = Math.min(1, now * 9, (1 - k) * 4);
        b.g.save();
        b.g.translate(p.x, p.y);
        b.g.scale(1, 0.4);
        rose(b, 128 + 90 * (1 - ease01(Math.min(1, now / flight))), GOLDEN, alpha, now * 1.1, ease01(Math.min(1, (now / flight) * 1.5)));
        b.g.restore();
      }, true);
      // Stars answer and come down on that one spot.
      for (let i = 0; i < 11; i++) {
        const land = cue.impact - 0.14 + i * 0.05;
        const spot = (): Point => {
          const p = feet(cue.target);
          const r = i === 3 ? 0 : 30 + 72 * scatter(i, 2);
          return { x: p.x + Math.cos(i * 2.4) * r, y: p.y + Math.sin(i * 2.4) * r * 0.4 - (i % 3 === 0 ? 46 : 0) };
        };
        add(land - 0.2, 0.2, (b, k) => {
          const q = spot();
          const now = { x: q.x - 210 * (1 - k), y: q.y - 520 * (1 - k) };
          streak(b, { x: now.x - 66, y: now.y - 164 }, now, 11, GOLDEN, 1);
          flare(b, now, 20, GOLDEN, 0.9);
        }, "shine");
        add(land, 0.34, (b, k) => {
          flare(b, spot(), 40 * (1 - k * 0.5), GOLDEN, 1 - k);
          shock(b, spot(), 10 + 46 * k, 16, GOLDEN, 0.8 * (1 - k));
        }, "shine");
      }
      flash(cue.impact, 0.22, "255,244,210");
      shake(cue.impact, 13);
      shake(cue.impact + 0.25, 6);
      add(cue.impact - 0.03, 0.62, (b, k) => shaft(b, feet(cue.target), 84 * (1 - k) + 6, 560, GOLDEN, (1 - k) ** 1.3), "shine");
      add(cue.impact, 0.75, (b, k) => shock(b, feet(cue.target), 40 + 330 * (1 - (1 - k) ** 2), 70 * (1 - k * 0.6), GOLDEN, 1 - k), true);
      add(cue.impact, 1.2, (b, k) => fissures(b, feet(cue.target), 130, 9, Math.min(1, k * 10), Math.min(1, (1 - k) * 3), 1 - clamp01(k * 1.5), GOLDEN, 3), true);
      add(cue.impact, 0.8, (b, k) => smoke(b, feet(cue.target), 120, "214,200,150", k));
      spray(cue.impact, () => body(cue.target), { count: 26, rgb: GOLDEN, dir: -Math.PI / 2, spread: 3.6, far: 230, drop: 130, size: 4 });
    },
    "corin.attack": (cue) => {
      orb(cue, cue.target, "143,92,240", 15);
      burst(cue.impact, () => body(cue.target), VIOLET, 7);
    },
    "corin.a": (cue) => {
      const palm = hand(cue.unit, 40, -78);
      add(cue.start, cue.release - cue.start, (b, k) => b.glow(palm(), 30 + 50 * k, "255,150,60", 0.8 * k));
      shake(cue.impact, 7);
      cue.targets.forEach((uid, i) => {
        orb(cue, uid, "255,150,60", 18);
        add(cue.impact, 0.6, (b, k) => {
          const p = body(uid);
          b.glow({ x: p.x, y: p.y - 16 * k }, 36 + 100 * Math.sqrt(k), "255,120,40", 0.95 * (1 - k));
          b.glow(p, 60 * (1 - k) + 10, "255,240,190", 1 - k);
          b.ring(p, 24 + 86 * k, "#ffb04a", 9 * (1 - k), 1 - k, 0.7);
          for (let j = 0; j < 8; j++) {
            const a = j * 0.8 + i;
            b.glow({ x: p.x + Math.cos(a) * 70 * k, y: p.y + Math.sin(a) * 40 * k - 60 * k }, 13 * (1 - k), "255,170,70", 1 - k);
          }
        });
      });
    },
    "corin.b": (cue) => {
      add(cue.release, cue.impact - cue.release, (b, k) => {
        const p = body(cue.target);
        b.waxSeal({ x: p.x, y: p.y - 150 * (1 - k) }, 46 * (1 + 2.4 * (1 - k) ** 2), Math.min(1, k * 2));
      });
      shake(cue.impact, 7);
      add(cue.impact, 0.7, (b, k) => {
        const p = body(cue.target);
        b.waxSeal(p, 46, 1 - k);
        b.ring(p, 46 + 70 * k, "#d0503c", 8 * (1 - k), 1 - k);
      });
      burst(cue.impact, () => body(cue.target), VIOLET, 10);
    },
    "corin.ultimate": (cue) => {
      const over = hand(cue.unit, 20, -196);
      const length = cue.impact - cue.start + 0.55;
      add(cue.start, length, (b, k) => {
        const { g } = b;
        const { x, y } = over();
        const alpha = Math.sin(Math.min(1, k * 1.1) * Math.PI);
        b.glow({ x, y }, 120, "169,123,255", 0.7 * alpha);
        for (const side of [-1, 1]) {
          g.save();
          g.translate(x, y);
          g.globalAlpha = Math.max(0, alpha);
          g.fillStyle = "#fbf3dc";
          g.strokeStyle = "#5a3fa0";
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(0, -26);
          g.quadraticCurveTo(side * 34, -46, side * 66, -30);
          g.lineTo(side * 66, 28);
          g.quadraticCurveTo(side * 34, 12, 0, 32);
          g.closePath();
          g.fill();
          g.stroke();
          g.lineWidth = 2;
          for (let i = 0; i < 4; i++) {
            g.beginPath();
            g.moveTo(side * 10, -16 + i * 11);
            g.lineTo(side * 54, -22 + i * 11);
            g.stroke();
          }
          g.restore();
        }
        for (let i = 0; i < 34; i++) {
          const q = k * 1.5 - 0.15 - i * 0.018;
          if (q <= 0 || q >= 1) continue;
          const to = body(cue.targets[i % cue.targets.length] ?? cue.target);
          const now = along({ x, y }, { x: to.x + (scatter(i, 2) - 0.5) * 120, y: to.y + (scatter(i, 3) - 0.5) * 90 }, q, 70 + i * 3);
          b.rune(now.x, now.y, i, 9, Math.sin(q * Math.PI));
        }
      });
      shake(cue.impact, 13);
      add(cue.impact - 0.08, 0.7, ({ g }, k) => {
        const spots = cue.targets.map(feet);
        const centre = middle(spots.length > 0 ? spots : [feet(cue.unit)]);
        const reach = Math.min(1, k * 2.6);
        for (let i = 0; i < 3; i++) {
          const x = centre.x - 230;
          const y = centre.y - 120 + i * 80;
          g.globalAlpha = 1 - k;
          g.fillStyle = i % 2 ? "#5a2fb8" : "#2a1a5e";
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + 220 * reach, y - 52, x + 440 * reach, y + 8);
          g.quadraticCurveTo(x + 220 * reach, y - 14, x, y);
          g.fill();
          g.globalAlpha = 1;
        }
      });
      cue.targets.forEach((uid, i) => {
        add(cue.impact, 0.7, (b, k) => {
          const p = body(uid);
          b.glow(p, 150 * (1 - k) + 20, "143,92,240", 0.9 * (1 - k));
          b.ring(p, 24 + 130 * k, VIOLET, 13 * (1 - k), 1 - k, 0.7);
          for (let j = 0; j < 6; j++) b.rune(p.x + Math.cos(j * 1.05) * 100 * k, p.y + Math.sin(j * 1.05) * 70 * k, j + i, 9, 1 - k);
        });
        burst(cue.impact, () => body(uid), "#e2d0ff", 12);
      });
    },
    "aurel.attack": (cue) => {
      orb(cue, cue.target, "255,206,110", 14);
      add(cue.impact, 0.45, (b, k) => {
        b.glow(body(cue.target), 80 * (1 - k) + 14, "255,216,130", 0.8 * (1 - k));
        b.ring(body(cue.target), 14 + 58 * k, WARM, 6 * (1 - k), 1 - k);
      });
    },
    "aurel.a": (cue) => {
      const palm = hand(cue.unit, 44, -92);
      add(cue.impact - 0.1, 0.5, (b, k) => {
        const p = palm();
        b.glow(p, 46 * Math.sin(k * Math.PI), "255,226,150", 0.9);
        for (const uid of cue.targets) if (uid !== cue.unit) b.glow(along(p, body(uid), Math.min(1, k * 2), 60), 20, "190,240,160", 0.9 * (1 - k));
      });
      for (const uid of cue.targets) add(cue.impact, 0.7, (b, k) => b.ring(feet(uid), 22 + 64 * k, GREEN, 6 * (1 - k), 1 - k, 0.4), true);
    },
    "aurel.b": (cue) => {
      const lamp = hand(cue.unit, 16, -150);
      add(cue.impact - 0.2, 0.9, (b, k) => {
        const alpha = Math.sin(k * Math.PI);
        b.glow(lamp(), 110 * alpha, "255,214,120", 0.85 * alpha);
        for (const uid of cue.targets) {
          const q = body(uid);
          for (let i = 0; i < 7; i++) {
            const at = k * 1.6 - i * 0.09;
            if (at > 0 && at < 1) b.star(along(lamp(), q, at, 50).x, along(lamp(), q, at, 50).y, 9, "#fff1c4", 1 - at * 0.4, k * 5 + i);
          }
        }
      });
      // A small sun turns at the ally's feet for as long as the light heals.
      const ticks = timeline.hits.filter((h) => h.kind === "heal" && cue.targets.includes(h.target) && h.at > cue.impact && h.at <= cue.impact + 4.05).map((h) => h.at);
      const last = Math.max(cue.impact + 1, ...ticks) + 0.3;
      for (const uid of cue.targets) add(cue.impact + 0.2, last - cue.impact - 0.2, (b, k) => sunMark(b, feet(uid), 58, Math.min(1, k * 8, (1 - k) * 8) * 0.85, k * 3), true);
    },
    "aurel.ultimate": (cue) => {
      const squad = () => middle(allies.map(places.post));
      // The sun comes up behind the squad: a half disc with rays, then its light runs along the ground.
      add(cue.impact - 0.25, 1.9, (b, k) => {
        const p = squad();
        const alpha = Math.sin(Math.min(1, k * 1.04) * Math.PI);
        const rise = Math.min(1, k * 2.4);
        const { g } = b;
        const y = p.y + 24 - 34 * rise;
        b.glow({ x: p.x, y: y - 40 }, 360, "255,214,130", 0.55 * alpha);
        g.save();
        g.translate(p.x, y);
        g.globalAlpha = 0.5 * alpha;
        for (let i = 0; i < 11; i++) {
          const a = Math.PI + ((i + 0.5) / 11) * Math.PI;
          const far = (i % 2 ? 300 : 370) * rise;
          g.fillStyle = i % 2 ? "#ffe9b0" : "#ffcf6e";
          g.beginPath();
          g.moveTo(Math.cos(a - 0.05) * 140, Math.sin(a - 0.05) * 118);
          g.lineTo(Math.cos(a) * far, Math.sin(a) * far * 0.84);
          g.lineTo(Math.cos(a + 0.05) * 140, Math.sin(a + 0.05) * 118);
          g.fill();
        }
        g.globalAlpha = 0.6 * alpha;
        g.fillStyle = "#fff0bf";
        g.beginPath();
        g.ellipse(0, 0, 122 * rise, 104 * rise, 0, Math.PI, TAU);
        g.fill();
        g.restore();
      }, true);
      shake(cue.impact, 4);
      for (let i = 0; i < 3; i++) add(cue.impact + i * 0.2, 1.1, (b, k) => b.ring(squad(), 40 + 400 * k, i % 2 ? GREEN : GOLD, 11 * (1 - k), (1 - k) * 0.9, 0.4), true);
      for (const uid of cue.targets) add(cue.impact + 0.2, 3.1, (b, k) => sunMark(b, feet(uid), 54, Math.min(1, k * 8, (1 - k) * 8) * 0.8, k * 2.4), true);
    },
    "mira.attack": (cue) => {
      orb(cue, cue.target, "255,217,130", 13);
      add(cue.impact, 0.4, (b, k) => b.ring(body(cue.target), 16 + 60 * k, GOLD, 6 * (1 - k), 1 - k));
    },
    "mira.a": (cue) => {
      for (const uid of cue.targets) {
        add(cue.impact, 0.7, (b, k) => {
          for (const q of [k, k - 0.18]) if (q > 0) b.ring(feet(uid), 22 + 70 * q, GREEN, 6 * (1 - q), 1 - q, 0.4);
        }, true);
      }
    },
    "mira.b": (cue) => {
      add(cue.impact, 0.8, (b, k) => {
        const p = feet(cue.target);
        b.bell(p.x, p.y - 190 - 14 * k, 0.62, 1 - k * k, Math.sin(k * 18) * 0.25);
        b.ring(p, 30 + 90 * k, GOLD, 7 * (1 - k), 1 - k, 0.4);
      });
    },
    "mira.ultimate": (cue) => {
      const squad = () => middle(allies.map(places.post));
      add(cue.release, cue.impact - cue.release + 1.1, (b, k) => {
        const p = squad();
        const alpha = Math.sin(Math.min(1, k * 1.05) * Math.PI);
        b.glow({ x: p.x, y: p.y - 170 }, 260, "255,226,150", 0.55 * alpha);
        b.bell(p.x, p.y - 200, 1.6, alpha, Math.sin(k * 13) * 0.2 * (1 - k * 0.5));
      });
      for (let i = 0; i < 4; i++) {
        const from = cue.impact - 0.1 + i * 0.22;
        shake(from, 3);
        add(from, 1.1, (b, k) => b.ring(squad(), 40 + 420 * k, i % 2 ? GREEN : GOLD, 12 * (1 - k), (1 - k) * 0.9, 0.4), true);
      }
    },
  };

  /** Goblin Archer: a level shot, or a Volley that falls on a whole rank. The rank is marked while the bow is drawn. */
  const bowShot = (cue: Cue) => {
    const bow = hand(cue.unit, -44, -66);
    if (cue.skill === null) {
      add(cue.release, cue.impact - cue.release, (b, k) => {
        const p = bow();
        const q = body(cue.target);
        b.line(along(p, q, Math.max(0, k - 0.25)), along(p, q, k), "#ffffff", 3, 0.4);
        b.arrow(along(p, q, k), Math.atan2(q.y - p.y, q.x - p.x), 0.8, "#8d8f98");
      });
      burst(cue.impact, () => body(cue.target), "#ffffff", 6);
      return;
    }
    for (const uid of cue.targets) {
      add(cue.start, cue.impact - cue.start, (b, k) => {
        const p = feet(uid);
        const alpha = Math.min(1, k * 4);
        b.glow(p, 74, "200,30,20", 0.55 * alpha);
        b.ring(p, 72 - 18 * k, "#c8281c", 7, alpha, 0.38);
        b.ring(p, 72 - 18 * k, "#ffd9cf", 2, alpha, 0.38);
        b.ring(p, 34, "#c8281c", 3, alpha * 0.8, 0.38);
      }, true);
      for (let i = 0; i < 5; i++) {
        const dx = (scatter(i, uid.charCodeAt(1)) - 0.5) * 90;
        const late = i * 0.025;
        add(cue.impact - 0.24 + late, 0.24, (b, k) => {
          const p = body(uid);
          const from = { x: p.x + dx + 190, y: p.y - 400 };
          const to = { x: p.x + dx, y: p.y + 30 };
          const now = along(from, to, k);
          b.line(along(from, to, Math.max(0, k - 0.3)), now, "#ffb09c", 3, 0.6);
          b.arrow(now, Math.atan2(to.y - from.y, to.x - from.x), 0.75, "#8d8f98");
        });
      }
      burst(cue.impact, () => body(uid), RED, 8);
    }
    // The arrows leave upwards before they fall.
    add(cue.release, 0.22, (b, k) => {
      const p = bow();
      for (let i = 0; i < 4; i++) b.arrow({ x: p.x - (60 + i * 22) * k * 2, y: p.y - 330 * k }, -Math.PI / 2 - 0.35 - i * 0.06, 0.7, "#8d8f98");
    });
    shake(cue.impact, 5);
  };

  /** Goblin Shaman: an amber spark at a hero, or a pod of amber light thrown to the most hurt goblin. The heal itself shows on the goblin. */
  const shamanCast = (cue: Cue) => {
    const staff = hand(cue.unit, -58, -118);
    add(cue.start, cue.release - cue.start, (b, k) => {
      const p = staff();
      b.glow(p, 18 + 34 * k, "255,196,90", 0.8 * k);
      b.glow(p, 10 + 12 * k, "170,230,110", 0.7 * k);
    });
    if (cue.skill === null) {
      orb(cue, cue.target, "255,190,90", 12);
      burst(cue.impact, () => body(cue.target), "#ffd27a", 6);
      return;
    }
    for (const uid of cue.targets) {
      add(cue.release, cue.impact - cue.release, (b, k) => {
        const p = staff();
        const q = body(uid);
        const now = along(p, q, k, 70);
        b.line(along(p, q, Math.max(0, k - 0.3), 70), now, "#b6e07a", 5, 0.7);
        b.glow(now, 34, "255,200,90", 0.85);
      });
      add(cue.impact, 0.4, (b, k) => b.ring(feet(uid), 30 + 70 * k, "#b6e07a", 8 * (1 - k), 1 - k, 0.4), true);
    }
  };

  /** Goblin Chieftain's War Horn: the call rolls over the front rank of heroes. */
  const hornCall = (cue: Cue) => {
    const horn = hand(cue.unit, -112, -168);
    add(cue.start, cue.release - cue.start, (b, k) => b.glow(horn(), 20 + 40 * k, "255,224,170", 0.6 * k));
    for (let i = 0; i < 3; i++) {
      add(cue.release + i * 0.08, cue.impact - cue.release + 0.35, (b, k) => {
        const p = horn();
        b.ring({ x: p.x - 40 - 260 * k, y: p.y + 70 * k }, 30 + 150 * k, i % 2 ? "#ffe9c4" : "#c8a878", 12 * (1 - k), (1 - k) * 0.85, 0.7);
      });
    }
    for (const uid of cue.targets) burst(cue.impact, () => body(uid), "#ffe9c4", 7);
    shake(cue.impact, 6);
  };

  for (const cue of timeline.cues) {
    const fallen = timeline.deaths.get(cue.unit) ?? Infinity;
    if (fallen < cue.impact) continue;
    if (cue.hero && cue.move !== "strike") {
      act = cue.move === "ultimate" ? cue : null;
      show[`${cue.hero}.${cue.move}`]!(cue);
      act = null;
      continue;
    }
    const monster = units.find((u) => u.uid === cue.unit)!;
    const look = monster.look.type === "monster" ? monster.look.monster : null;
    if (look === "goblinShaman") {
      shamanCast(cue);
      continue;
    }
    if (isInPlace(cue)) {
      hornCall(cue);
      continue;
    }
    if (!monster.melee) {
      bowShot(cue);
      continue;
    }
    burst(cue.impact, () => body(cue.target), "#ffffff", 6);
    const mark = monster.look.type === "monster" ? MONSTERS[monster.look.monster].mark : "none";
    if (mark === "slash") {
      add(cue.impact, 0.28, ({ g }, k) => {
        const p = body(cue.target);
        g.save();
        g.translate(p.x + 10, p.y);
        g.scale(-0.44, 0.44);
        g.rotate(k * 0.9);
        g.globalAlpha = 1 - k;
        g.fillStyle = "#ffe2c4";
        g.fill(SLASH);
        g.restore();
      });
    }
    if (mark === "claws") {
      add(cue.impact, 0.25, (b, k) => {
        const p = body(cue.target);
        const drop = 60 * Math.min(1, k * 2.5);
        for (let i = -1; i <= 1; i++) b.line({ x: p.x + i * 16 + 14, y: p.y - 30 }, { x: p.x + i * 16 + 14 - drop / 2, y: p.y - 30 + drop }, TEAL, 7 * (1 - k), 1 - k);
      });
    }
  }
  for (const hit of timeline.hits) {
    if (hit.kind !== "heal") continue;
    add(hit.at, 0.9, (b, k) => {
      const p = feet(hit.target);
      const alpha = Math.sin(k * Math.PI);
      b.column(p, 64, "255,226,150", alpha * 0.75);
      for (let i = 0; i < 7; i++) b.plus(p.x + Math.sin(i * 2.4) * 40, p.y - 10 - ((k + i / 7) % 1) * 130, 6, alpha);
    });
  }
  for (const { at, from, to } of timeline.transfers) add(at, 0.35, (b, k) => b.line(body(from), body(to), GOLD, 5 * (1 - k), 1 - k));
  for (const { at, to } of timeline.cuts) {
    // A moment after the first cut, so the eye can count two.
    crossCut(at + 0.13, to, 0.6, 1.2);
    burst(at + 0.15, () => body(to), "#ffffff", 8);
  }
  for (const { at, to } of timeline.echoes) {
    // Lyra's answer: a chord on the enemy an ally just struck.
    add(at + 0.12, 0.6, (b, k) => {
      const p = body(to);
      b.ring(p, 18 + 74 * k, TUNES[1], 8 * (1 - k), 1 - k);
      for (let i = 0; i < 3; i++) note(b, { x: p.x + (i - 1) * (18 + 34 * k), y: p.y - 14 - 62 * k - (i === 1 ? 14 : 0) }, 0.85, TUNES[i]!, 1 - k * k, (i - 1) * 0.3);
    });
    burst(at + 0.12, () => body(to), GOLD, 9);
  }
  for (const { at, from, to } of timeline.counters) {
    add(at, 0.3, (b, k) => {
      const p = body(from);
      b.crest({ x: p.x + 40, y: p.y }, 0.4 + 0.3 * k, 1 - k, "rgba(96,122,74,.8)");
      b.ring(body(to), 16 + 50 * k, WARM, 9 * (1 - k), 1 - k, 0.85);
    });
    burst(at, () => body(to), WARM, 9);
  }
  for (const { at, from, to } of timeline.rescues) {
    if (from === to) {
      // A last stand: the light closes around the hero.
      add(at, 0.6, (b, k) => b.ring(body(to), 130 - 80 * k, BRONZE, 4 + 10 * k, 1 - k));
      burst(at, () => body(to), BRONZE, 12);
      continue;
    }
    add(at, 0.65, ({ g }, k) => {
      const p = body(from);
      const q = body(to);
      g.globalAlpha = 1 - k;
      g.strokeStyle = CYAN;
      g.lineWidth = 6;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(p.x, p.y);
      g.quadraticCurveTo((p.x + q.x) / 2, Math.min(p.y, q.y) - 120, q.x, q.y);
      g.stroke();
      g.globalAlpha = 1;
    });
    burst(at, () => body(to), CYAN, 12);
  }
  return { effects, shakes };
}

/** Marks that stay on a unit while an effect holds. `top` is the height of its health bar above the feet. */
export function drawStatuses(b: Brush, timeline: Timeline, places: Places, unit: UnitInfo, top: number, t: number, clock: number): void {
  const { uid } = unit;
  const { g } = b;
  const p = places.feet(uid);
  const bar = p.y - top;
  const shield = timeline.shieldAt(uid, t);
  if (shield) {
    const alpha = Math.min(1, (shield.until - t) * 2) * (0.75 + 0.12 * Math.sin(clock * 5));
    const passive = shield.skill.endsWith("-P");
    const ward = shield.skill === "H03-B";
    b.bubble(p, passive ? "120,245,255" : ward ? "255,217,130" : "255,205,96", alpha, ward);
  }
  const guard = timeline.statusAt(uid, "guard", t);
  if (guard && guard.src !== uid) {
    g.setLineDash([7, 9]);
    g.lineDashOffset = -clock * 40;
    b.line(places.body(uid), places.body(guard.src), GOLD, 2.5, 0.55);
    g.setLineDash([]);
  }
  const stunned = timeline.statusAt(uid, "stun", t);
  const taunt = timeline.statusAt(uid, "taunt", t);
  if (taunt && !stunned) {
    const from = places.body(uid);
    const to = places.body(taunt.src);
    b.line({ x: from.x - 30, y: from.y }, { x: to.x + 44, y: to.y }, RED, 2, 0.35 + 0.2 * Math.sin(clock * 8));
  }
  let x = p.x - 30;
  const badge = (colour: string, sign: string) => {
    g.fillStyle = colour;
    g.beginPath();
    g.arc(x, bar + 24, 10, 0, TAU);
    g.fill();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = "#ffffff";
    g.font = '700 15px "Alegreya Sans", sans-serif';
    g.textAlign = "center";
    g.fillText(sign, x, bar + 29);
    x += 24;
  };
  if (taunt) badge("#c23a2a", "!");
  const weakAtk = timeline.statusAt(uid, "weakenAtk", t);
  if (weakAtk) badge("#3f8a3a", "↓");
  if (timeline.statusAt(uid, "weakenMdef", t)) badge("#6a3fc0", "↓");
  if (timeline.statusAt(uid, "haste", t)) badge("#1f8f7a", "»");
  if (timeline.statusAt(uid, "empower", t)) badge("#c98a1e", "↑");
  if (timeline.statusAt(uid, "slow", t)) badge("#56627f", "«");
  if (timeline.statusAt(uid, "fortify", t)) badge("#9a6a2c", "◆");
  // The charge from her ultimate waits beside the hero until the next blow spends it.
  if (timeline.statusAt(uid, "echo", t)) note(b, { x: p.x + Math.cos(clock * 2.4) * 46, y: p.y - 78 + Math.sin(clock * 2.4) * 12 }, 0.75, GOLD, 0.95, Math.sin(clock * 3) * 0.2);
  if (timeline.statusAt(uid, "quarry", t)) moth(b, { x: p.x, y: bar - 26 + Math.sin(clock * 3) * 4 }, 0.62, 1, 0.7 + 0.3 * Math.cos(clock * 7));
  if (timeline.statusAt(uid, "chill", t)) {
    flake(b, x, bar + 24, 11, "#2f7fb8", 1, 0);
    flake(b, x, bar + 24, 9, "#e9fbff", 1, 0);
    x += 24;
    b.glow({ x: p.x, y: p.y - 6 }, 46, "140,215,255", 0.45);
  }
  if (stunned?.skill === "H09-P") {
    // Frozen in a block of ice.
    const tall = Math.min(top - 14, 190);
    const wide = Math.min(74, tall * 0.5);
    const block = () => {
      g.beginPath();
      for (const [dx, dy] of [[-1, 0.04], [-0.9, -0.72], [-0.45, -1], [0.4, -0.96], [0.95, -0.66], [1, 0.04]] as const) g.lineTo(p.x + dx * wide, p.y + dy * tall);
      g.closePath();
    };
    g.globalAlpha = 0.5;
    g.fillStyle = "#a8e4ff";
    block();
    g.fill();
    g.globalAlpha = 0.9;
    g.strokeStyle = "#f2fdff";
    g.lineWidth = 3;
    block();
    g.stroke();
    g.lineWidth = 2;
    g.globalAlpha = 0.6;
    g.beginPath();
    g.moveTo(p.x - wide * 0.45, p.y - tall);
    g.lineTo(p.x - wide * 0.3, p.y);
    g.moveTo(p.x + wide * 0.4, p.y - tall * 0.96);
    g.lineTo(p.x + wide * 0.2, p.y - tall * 0.3);
    g.stroke();
    g.globalAlpha = 1;
  } else if (stunned) {
    for (let i = 0; i < 4; i++) {
      const a = clock * 5 + (i * TAU) / 4;
      b.star(p.x + Math.cos(a) * 34, bar - 4 + Math.sin(a) * 9, 9, "#ffe27a", 1, a, 5);
    }
  }
  if (weakAtk) {
    // Vines from the pinning arrow: a dark edge, a lit stem and a few leaves.
    const grown = clamp01((t - weakAtk.from) * 3);
    g.lineCap = "round";
    for (const [colour, width] of [["#24431f", 8], ["#5fa548", 4.6], ["#a9dc78", 1.6]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(p.x + side * 44, p.y + 6);
        g.bezierCurveTo(p.x + side * 48, p.y - 24 * grown, p.x - side * 6, p.y - 6 * grown, p.x - side * 26, p.y - 30 * grown);
        g.stroke();
      }
    }
    for (const [dx, dy, lean] of [[-40, -8, -0.8], [34, -12, 0.5], [-20, -30, 0.9], [24, -32, -0.6]] as const) {
      g.save();
      g.translate(p.x + dx, p.y + dy * grown);
      g.rotate(lean + Math.sin(clock * 2 + dx) * 0.12);
      g.fillStyle = "#8ed062";
      g.strokeStyle = "#24431f";
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(-9 * grown, 0);
      g.quadraticCurveTo(0, -8 * grown, 9 * grown, 0);
      g.quadraticCurveTo(0, 8 * grown, -9 * grown, 0);
      g.fill();
      g.stroke();
      g.restore();
    }
  }
  const mark = timeline.statusAt(uid, "mark", t);
  if (mark) {
    const y = bar - 32 + Math.sin(clock * 4) * 5;
    b.star(p.x, y, 20, GOLD, 1, clock * 1.5);
    b.star(p.x, y, 11, "#ffffff", 1, clock * 1.5 + 0.78);
  }
}

/** Ground marks under a unit. */
export function drawGroundMarks(b: Brush, timeline: Timeline, places: Places, unit: UnitInfo, t: number, turn: number): void {
  const mark = timeline.statusAt(unit.uid, "mark", t);
  if (!mark) return;
  const p = places.feet(unit.uid);
  b.g.save();
  b.g.translate(p.x, p.y);
  b.g.scale(1, 0.4);
  rose(b, 86, GOLDEN, clamp01(mark.until - t) * 0.8, turn * 0.9);
  b.g.restore();
}
