import type { PieceType } from '../game/pieces';

/** Bauhaus-Palette: warmes Papier, Tinte und die Primärfarben Rot/Gelb/Blau. */
export const PALETTE = {
  paper: '#F2EBDD',
  paperLight: '#F8F3E8',
  paperDeep: '#E5DAC4',
  ink: '#161616',
  inkSoft: 'rgba(22, 22, 22, 0.14)',
  red: '#D62828',
  yellow: '#F2B705',
  blue: '#1D4E89',
  teal: '#2E7D6F',
  orange: '#E36414',
  indigo: '#2B2D5B',
  violet: '#7A4E9E',
} as const;

/** Farbige Kacheln der Figuren – angelehnt an die Bildtafel (Pastelltöne). */
export const PIECE_COLORS: Record<PieceType, string> = {
  I: '#5FA8D3',
  O: '#F2C230',
  T: '#E15B4E',
  S: '#8FBF6A',
  Z: '#E88C3A',
  J: '#3D6FB5',
  L: '#A974C4',
};

export function isLightColor(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}
