export type TSpin = 'none' | 'mini' | 'full';

export const LOCK_DELAY = 0.5;
export const MAX_LOCK_RESETS = 15;
export const CLEAR_DELAY = 0.16;
export const SOFT_DROP_FACTOR = 20;

/** Sekunden pro Reihe nach Tetris-Guideline-Formel. */
export function gravityInterval(level: number): number {
  const l = Math.max(1, Math.min(level, 20));
  return Math.max(0.016, Math.pow(0.8 - (l - 1) * 0.007, l - 1));
}

export function levelForLines(lines: number): number {
  return Math.min(20, 1 + Math.floor(lines / 10));
}

const BASE_SCORE: Record<TSpin, number[]> = {
  none: [0, 100, 300, 500, 800],
  mini: [0, 200, 400, 600, 800],
  full: [0, 800, 1200, 1600, 1600],
};

export interface ScoreResult {
  base: number;
  points: number;
  b2b: boolean;
  difficult: boolean;
  label: string;
}

const LABELS = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];

export function computeScore(
  lines: number,
  level: number,
  tspin: TSpin,
  combo: number,
  b2bActive: boolean,
): ScoreResult {
  const base = BASE_SCORE[tspin][Math.min(lines, 4)] ?? 0;
  const difficult = lines === 4 || tspin !== 'none';
  const b2b = lines > 0 && difficult && b2bActive;
  const multiplied = b2b ? Math.floor(base * 1.5) : base;
  const comboBonus = combo > 0 ? 50 * combo * level : 0;
  const points = lines > 0 ? (multiplied + comboBonus) * level : 0;

  let label = LABELS[lines] ?? '';
  if (tspin === 'full') label = lines > 0 ? `T-SPIN ${LABELS[lines]}` : 'T-SPIN';
  if (tspin === 'mini') label = lines > 0 ? `T-SPIN MINI ${LABELS[lines]}` : 'T-SPIN MINI';
  if (b2b && lines > 0) label = `B2B ${label}`;

  return { base, points, b2b: lines > 0 ? difficult : b2bActive, difficult, label };
}
