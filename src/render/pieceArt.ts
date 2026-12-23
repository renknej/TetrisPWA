import type { PieceType } from '../game/pieces';
import iUrl from '../assets/pieces/i.webp';
import oUrl from '../assets/pieces/o.webp';
import tUrl from '../assets/pieces/t.webp';
import sUrl from '../assets/pieces/s.webp';
import zUrl from '../assets/pieces/z.webp';
import jUrl from '../assets/pieces/j.webp';
import lUrl from '../assets/pieces/l.webp';

export interface PieceArt {
  url: string;
  /** Breite/Höhe des Sprites in Zellen (Ausgangsorientierung). */
  w: number;
  h: number;
}

/**
 * Sprites direkt aus der Referenz-Bildtafel extrahiert:
 * I, O, T, Z, L exakt aus dem Bild; S = gespiegeltes Z, J = gespiegeltes L
 * (die Vorlage enthält nur je eine der beiden Spiegelformen als 4-Zeller).
 */
export const PIECE_ART: Record<PieceType, PieceArt> = {
  I: { url: iUrl, w: 4, h: 1 },
  O: { url: oUrl, w: 2, h: 2 },
  T: { url: tUrl, w: 3, h: 2 },
  S: { url: sUrl, w: 3, h: 2 },
  Z: { url: zUrl, w: 3, h: 2 },
  J: { url: jUrl, w: 3, h: 2 },
  L: { url: lUrl, w: 3, h: 2 },
};

const cache: Partial<Record<PieceType, HTMLImageElement>> = {};

/** Lädt die Steuer-Sprites einmalig und liefert das Bild, sobald es bereit ist. */
export function getPieceImage(type: PieceType): HTMLImageElement | null {
  let img = cache[type];
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = PIECE_ART[type].url;
    cache[type] = img;
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}
