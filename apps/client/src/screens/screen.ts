import type { Application } from "pixi.js";
import type { BaseArt } from "../scene/base-scene.ts";

/** What every screen gets to work with. */
export interface Stage {
  app: Application;
  hudRoot: HTMLElement;
  artUrl: (file: string) => string;
  /** Hero and map textures, loaded once and shared. */
  art: BaseArt;
  /** The player asked the system for less motion. */
  calm: boolean;
}

export interface Screen {
  update(seconds: number): void;
  resize(width: number, height: number): void;
  destroy(): void;
}
