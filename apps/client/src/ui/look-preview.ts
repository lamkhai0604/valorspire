import { appearanceOf, heroAppearance, type GearDrop } from "@valorspire/game-data";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { Brush } from "../scene/brush.ts";
import { RIG, RIG_FEET, drawRig } from "../scene/hero-rig.ts";
import { paintShields, shieldTier, type ShieldLooks } from "../scene/shield-looks.ts";
import { el } from "./dom.ts";
import { STRINGS } from "./strings.ts";

let parts: Promise<{ image: HTMLImageElement; shields: ShieldLooks }> | null = null;
/** Loads once. A failure is not kept, so the next preview tries again. */
const loadParts = (url: string) =>
  (parts ??= new Promise<{ image: HTMLImageElement; shields: ShieldLooks }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        resolve({ image, shields: paintShields(image) });
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = () => reject(new Error(`could not load ${url}`));
    image.src = url;
  }).catch((error: unknown) => {
    parts = null;
    throw error;
  }));

/** Heroes whose battle look this piece would change. */
export const changesLook = (templateId: string, item: GearDrop): boolean => appearanceOf(item) !== null && heroAppearance(templateId, [item]).length > 0;

/** The standing battle pose, cropped to the hero, `height` CSS pixels tall. */
function pose(look: { image: HTMLImageElement; shields: ShieldLooks }, worn: readonly GearDrop[], templateId: string, height: number): HTMLCanvasElement {
  // Room above the hair and below the boots.
  const crop = { x: RIG.left + RIG_FEET.kaelen.x - 160, y: RIG.top + RIG_FEET.kaelen.y - 350, width: 320, height: 385 };
  const canvas = document.createElement("canvas");
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.style.height = `${height}px`;
  canvas.style.width = `${(height * crop.width) / crop.height}px`;
  canvas.height = Math.round(height * ratio);
  canvas.width = Math.round((height * crop.width * ratio) / crop.height);
  const g = canvas.getContext("2d")!;
  const scale = canvas.height / crop.height;
  g.setTransform(scale, 0, 0, scale, -crop.x * scale, -crop.y * scale);
  const tier = shieldTier(heroAppearance(templateId, worn));
  drawRig(new Brush(g), HERO_FOR_TEMPLATE[templateId]!, look.image, null, 0, 0, tier ? (look.shields[tier] ?? null) : null);
  return canvas;
}

/** Two looks side by side, a little larger than in battle: what the hero wears now, and the change the piece would make. */
export function lookPreview(templateId: string, now: { label: string; worn: readonly GearDrop[] }, then: { label: string; worn: readonly GearDrop[] }, artUrl: (file: string) => string): HTMLElement {
  const box = el("div", "look-preview");
  box.append(el("p", "panel-note", STRINGS.lookLoading));
  loadParts(artUrl("kaelen-parts.webp"))
    .then((look) => {
      const pair = (label: string, worn: readonly GearDrop[]) => {
        const column = el("figure", "look-column");
        column.append(pose(look, worn, templateId, 118), el("figcaption", "", label));
        return column;
      };
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", STRINGS.lookTitle);
      box.replaceChildren(pair(now.label, now.worn), pair(then.label, then.worn));
    })
    // A failed load, or a pose that throws while it is drawn, leaves a note in place of the picture.
    // The preview only shows; nothing a player owns or wears depends on it.
    .catch(() => box.replaceChildren(el("p", "panel-note", STRINGS.lookMissing)));
  return box;
}
