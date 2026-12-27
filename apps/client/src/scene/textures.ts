import { ImageSource, Rectangle, Texture } from "pixi.js";
import { FACINGS, type Facing } from "../world/facing.ts";
import { CELL, WALK_CELL, WALK_FRAMES } from "../world/heroes.ts";

/**
 * Loads through an <img> element. PixiJS's own loader fetches the file, which
 * the single-file build cannot do where a page may not make requests, such as
 * a file preview.
 */
export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error("image did not load"));
    image.src = url;
  });
  return image;
}

export async function loadTexture(url: string): Promise<Texture> {
  const image = await loadImage(url);
  // Mipmaps keep the large frames clean when they are drawn much smaller.
  return new Texture({ source: new ImageSource({ resource: image, autoGenerateMipmaps: true }) });
}

export const cutFrame = (sheet: Texture, x: number, y: number, width: number, height: number): Texture =>
  new Texture({ source: sheet.source, frame: new Rectangle(x, y, width, height) });

export const cutIdle = (sheet: Texture): Record<Facing, Texture> =>
  Object.fromEntries(FACINGS.map((f, i) => [f, cutFrame(sheet, (i % 4) * CELL, Math.floor(i / 4) * CELL, CELL, CELL)])) as Record<Facing, Texture>;

export const cutWalk = (sheet: Texture): Record<Facing, Texture[]> =>
  Object.fromEntries(
    FACINGS.map((f, row) => [f, Array.from({ length: WALK_FRAMES }, (_, i) => cutFrame(sheet, i * WALK_CELL, row * WALK_CELL, WALK_CELL, WALK_CELL))]),
  ) as Record<Facing, Texture[]>;
