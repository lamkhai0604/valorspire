import { formationRanks, type FormationId } from "@valorspire/sim";

export interface Cell {
  /** 0 = rear, 2 = front, as the board is drawn with the enemy on the right. */
  column: number;
  row: number;
}

const COLUMNS = { 2: [2, 0], 3: [2, 1, 0] } as Record<number, readonly number[]>;
const ROWS = { 1: [1], 2: [0, 2], 3: [0, 1, 2] } as Record<number, readonly number[]>;

/** The square of each hero slot on the 3 by 3 board. */
export function formationCells(id: FormationId): Cell[] {
  const ranks = formationRanks(id);
  const cells: Cell[] = [];
  ranks.forEach((slots, rank) => slots.forEach((slot, i) => (cells[slot] = { column: COLUMNS[ranks.length]![rank]!, row: ROWS[slots.length]![i]! })));
  return cells;
}
