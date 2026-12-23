import type { PieceType } from '../game/pieces';
import iUrl from '../assets/pieces/i.svg';
import oUrl from '../assets/pieces/o.svg';
import tUrl from '../assets/pieces/t.svg';
import sUrl from '../assets/pieces/s.svg';
import zUrl from '../assets/pieces/z.svg';
import jUrl from '../assets/pieces/j.svg';
import lUrl from '../assets/pieces/l.svg';

export interface PieceArt {
  url: string;
  /** Breite/Höhe der Figur in Zellen (Ausgangsorientierung). */
  w: number;
  h: number;
}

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

/** Lädt die Figuren-SVGs einmalig und liefert das Bild, sobald es bereit ist. */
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
