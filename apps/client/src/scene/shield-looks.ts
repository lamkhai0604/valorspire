import type { AppearanceId } from "@valorspire/game-data";

/**
 * PLACEHOLDER LOOKS drawn in code on top of Kaelen's painted shield part, until painted tiers arrive.
 * Each tier changes the outline, not only the colour: an iron boss, then a wide bronze rim with
 * engraved rings, then a star crest whose points reach past the rim. Coordinates are in the shield's
 * cell of kaelen-parts.webp (490 x 440); the shield is seen from the side, so circles are squashed.
 */
export const SHIELD_CELL = { index: 4, width: 490, height: 440 } as const;
const FACE = { x: 401, y: 268, rx: 62, ry: 70 } as const;
const CREST = { x: 432, y: 266 } as const;
const INK = "#1d1512";

type Tier = "common" | "rare" | "epic";
const TIER: Record<AppearanceId, Tier> = { "shield-common": "common", "shield-rare": "rare", "shield-epic": "epic" };

export const shieldTier = (wears: readonly AppearanceId[]): Tier | null => {
  const id = wears.find((w) => w.startsWith("shield-"));
  return id ? TIER[id] : null;
};

/** The right half of the shield's rim, where the painted rim is. */
function rim(g: CanvasRenderingContext2D, grow = 0): void {
  g.beginPath();
  g.ellipse(FACE.x, FACE.y, FACE.rx + grow, FACE.ry + grow, 0, -Math.PI / 2 - 0.12, Math.PI / 2 + 0.12);
}

function boss(g: CanvasRenderingContext2D, rx: number, ry: number, light: string, mid: string, dark: string): void {
  const grad = g.createRadialGradient(CREST.x - rx * 0.35, CREST.y - ry * 0.4, 1, CREST.x, CREST.y, Math.max(rx, ry));
  grad.addColorStop(0, light);
  grad.addColorStop(0.55, mid);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(CREST.x, CREST.y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
}

function star(g: CanvasRenderingContext2D, long: number, wide: number, short: number): void {
  // Four points, tall ones up and down past the rim, short ones across the face.
  g.beginPath();
  g.moveTo(CREST.x, CREST.y - long);
  g.lineTo(CREST.x + wide, CREST.y - wide * 1.6);
  g.lineTo(CREST.x + short, CREST.y);
  g.lineTo(CREST.x + wide, CREST.y + wide * 1.6);
  g.lineTo(CREST.x, CREST.y + long);
  g.lineTo(CREST.x - wide, CREST.y + wide * 1.6);
  g.lineTo(CREST.x - short * 0.7, CREST.y);
  g.lineTo(CREST.x - wide, CREST.y - wide * 1.6);
  g.closePath();
}

/** One shield cell with the tier's look painted on. Built once per battle art load. */
export function paintShield(parts: CanvasImageSource, tier: Tier): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = SHIELD_CELL.width;
  c.height = SHIELD_CELL.height;
  const g = c.getContext("2d")!;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.drawImage(parts, SHIELD_CELL.index * SHIELD_CELL.width, 0, SHIELD_CELL.width, SHIELD_CELL.height, 0, 0, SHIELD_CELL.width, SHIELD_CELL.height);
  if (tier === "common") {
    // Militia Shield: an iron boss and two rivets on the plain round.
    boss(g, 9, 15, "#f3f5f8", "#9aa6b5", "#4c5562");
    return c;
  }
  const metal = tier === "rare" ? (["#ffe2a8", "#c98a3c", "#6e4317"] as const) : (["#fff6c9", "#f0c24b", "#9a6512"] as const);
  // A wider rim, drawn behind the painted one, so the outline grows.
  g.save();
  g.globalCompositeOperation = "destination-over";
  rim(g, 5);
  g.strokeStyle = INK;
  g.lineWidth = 16;
  g.stroke();
  rim(g, 5);
  g.strokeStyle = metal[1];
  g.lineWidth = 10;
  g.stroke();
  g.restore();
  // The painted rim takes the new metal.
  g.save();
  g.globalCompositeOperation = "source-atop";
  rim(g, -3);
  g.strokeStyle = metal[1];
  g.globalAlpha = 0.75;
  g.lineWidth = 12;
  g.stroke();
  rim(g, -1);
  g.strokeStyle = metal[0];
  g.globalAlpha = 0.6;
  g.lineWidth = 3;
  g.stroke();
  g.globalAlpha = 1;
  if (tier === "rare") {
    // Oathkeeper: engraved rings around the boss.
    for (const [rx, ry] of [[22, 40], [32, 56]] as const) {
      g.beginPath();
      g.ellipse(CREST.x, CREST.y, rx, ry, 0, 0, Math.PI * 2);
      g.strokeStyle = metal[2];
      g.lineWidth = 2.5;
      g.stroke();
    }
  }
  g.restore();
  if (tier === "rare") {
    boss(g, 12, 20, metal[0], metal[1], metal[2]);
    return c;
  }
  // Bulwark of Names: a glowing star crest that reaches past the rim at top and bottom.
  g.save();
  g.globalCompositeOperation = "destination-over";
  const glow = g.createRadialGradient(CREST.x, CREST.y, 4, CREST.x, CREST.y, 95);
  glow.addColorStop(0, "rgba(255,236,160,0.75)");
  glow.addColorStop(1, "rgba(255,236,160,0)");
  g.fillStyle = glow;
  g.fillRect(CREST.x - 100, CREST.y - 100, 200, 200);
  g.restore();
  star(g, 92, 9, 26);
  g.fillStyle = INK;
  g.fill();
  star(g, 86, 6.5, 22);
  const grad = g.createLinearGradient(CREST.x, CREST.y - 86, CREST.x, CREST.y + 86);
  grad.addColorStop(0, metal[0]);
  grad.addColorStop(0.5, metal[1]);
  grad.addColorStop(1, metal[2]);
  g.fillStyle = grad;
  g.fill();
  boss(g, 10, 16, "#ffffff", "#bfe9ff", "#4f8fbf");
  return c;
}

export type ShieldLooks = Partial<Record<Tier, HTMLCanvasElement>>;
/**
 * The three tiers, each drawn on its own canvas. A tier that fails to draw is left out, and Kaelen then
 * carries the painted shield for it. Looks are only shown: a failure here never stops a battle or changes it.
 */
export const paintShields = (parts: CanvasImageSource): ShieldLooks => {
  const looks: ShieldLooks = {};
  for (const tier of ["common", "rare", "epic"] as const) {
    try {
      looks[tier] = paintShield(parts, tier);
    } catch (error) {
      console.warn(`shield look ${tier} could not be drawn`, error);
    }
  }
  return looks;
};
