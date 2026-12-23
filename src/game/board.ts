import type { Cell, PieceType } from './pieces';

export const COLS = 10;
export const HIDDEN_ROWS = 2;
export const VISIBLE_ROWS = 20;
export const ROWS = HIDDEN_ROWS + VISIBLE_ROWS;

export type Board = (PieceType | null)[][];

export function createBoard(): Board {
  return Array.from({ length: ROWS }, () => Array<PieceType | null>(COLS).fill(null));
}

/** Prüft, ob die Zellen an Position (px, py) im Feld frei sind. */
export function collides(board: Board, cells: readonly Cell[], px: number, py: number): boolean {
  for (const [cx, cy] of cells) {
    const x = px + cx;
    const y = py + cy;
    if (x < 0 || x >= COLS || y >= ROWS || y < 0) return true;
    if (board[y][x] !== null) return true;
  }
  return false;
}

/** Entfernt volle Reihen und liefert die Anzahl. */
export function clearRows(board: Board, rows: number[]): number {
  const unique = [...new Set(rows)].sort((a, b) => a - b);
  for (const r of unique) {
    board.splice(r, 1);
    board.unshift(Array<PieceType | null>(COLS).fill(null));
  }
  return unique.length;
}

export function fullRows(board: Board): number[] {
  const rows: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    if (board[y].every((c) => c !== null)) rows.push(y);
  }
  return rows;
}
