import type { FormationId } from "@valorspire/sim";
import type { Point } from "../world/geometry.ts";

/** Arena places by slot. A rank of three stands in a zigzag, so no health bar covers a face. */
export const ALLY_HOMES: Record<FormationId, readonly Point[]> = {
  "3-1": [{ x: 540, y: 400 }, { x: 445, y: 545 }, { x: 520, y: 690 }, { x: 285, y: 555 }],
  "1-2-1": [{ x: 530, y: 550 }, { x: 410, y: 425 }, { x: 385, y: 685 }, { x: 260, y: 555 }],
  "1-3": [{ x: 530, y: 550 }, { x: 340, y: 400 }, { x: 240, y: 545 }, { x: 310, y: 690 }],
  "2-2": [{ x: 520, y: 450 }, { x: 490, y: 650 }, { x: 325, y: 400 }, { x: 290, y: 690 }],
};
export const ENEMY_HOMES: readonly Point[] = [{ x: 1150, y: 460 }, { x: 1180, y: 650 }, { x: 1130, y: 555 }, { x: 1350, y: 430 }, { x: 1370, y: 670 }, { x: 1360, y: 550 }];
