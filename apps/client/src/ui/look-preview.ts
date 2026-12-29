import { appearanceOf, heroAppearance, type GearDrop } from "@valorspire/game-data";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { Brush } from "../scene/brush.ts";
import { RIG, RIG_FEET, drawRig } from "../scene/hero-rig.ts";
import { paintShields, shieldTier, type ShieldLooks } from "../scene/shield-looks.ts";
import { el } from "./dom.ts";
import { STRINGS } from "./strings.ts";

let parts: Promise<{ image: HTMLImageElement; shields: ShieldLooks }> | null = null;
const loadParts = (url: string) =>
  (parts ??= new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ image, shields: paintShields(image) });
    image.onerror = reject;
    image.src = url;
  }));

/** Heroes whose battle look this piece would change. */
export const changesLook = (templateId: string, item: GearDrop): boolean => appearanceOf(item) !== null && heroAppearance(templateId, [item]).length > 0;

/** The standing battle pose, cropped to the hero, `height` CSS pixels tall. */
function pose(look: { image: HTMLImageElement; shields: ShieldLooks }, worn: readonly GearDrop[], templateId: string, height: number): HTMLCanvasElement {
  const crop = { x: RIG.left + RIG_FEET.kaelen.x - 150, y: RIG.top + RIG_FEET.kaelen.y - 300, width: 300, height: 330 };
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
  drawRig(new Brush(g), HERO_FOR_TEMPLATE[templateId]!, look.image, null, 0, 0, tier ? look.shields[tier] : null);
  return canvas;
}

/** Without and with the chosen piece, side by side: large, and at battle size. */
export function lookPreview(templateId: string, without: readonly GearDrop[], next: readonly GearDrop[], artUrl: (file: string) => string): HTMLElement {
  const box = el("div", "look-preview");
  box.append(el("p", "panel-note", STRINGS.lookLoading));
  loadParts(artUrl("kaelen-parts.webp")).then(
    (look) => {
      const pair = (label: string, worn: readonly GearDrop[]) => {
        const column = el("figure", "look-column");
        column.append(pose(look, worn, templateId, 150), pose(look, worn, templateId, 85), el("figcaption", "", label));
        return column;
      };
      box.replaceChildren(el("h3", "rewards-title", STRINGS.lookTitle), pair(STRINGS.lookNow, without), pair(STRINGS.lookWith, next));
    },
    () => box.replaceChildren(el("p", "panel-note", STRINGS.lookMissing)),
  );
  return box;
}
