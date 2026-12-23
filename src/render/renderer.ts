import { COLS, HIDDEN_ROWS, VISIBLE_ROWS } from '../game/board';
import type { GameEngine, PlacedPiece } from '../game/engine';
import { PIECE_TYPES, shapeCells, type PieceType, type Rotation } from '../game/pieces';
import { getPieceImage, PIECE_ART } from './pieceArt';
import { PALETTE } from './theme';

interface CtxInfo {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

/** Zeichnet Spielfeld, Vorschau (Hold/Next) mit den Original-Steinen aus der Bildtafel. */
export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private offsetX = 0;
  private offsetY = 0;

  /** Kantenlänge einer Zelle in CSS-Pixeln (für Gesten-Schwellen). */
  cellSize = 24;

  private readonly landscapeQuery = window.matchMedia('(orientation: landscape) and (min-width: 640px)');
  private lastHold: PieceType | null = null;
  private lastNext = '';

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly holdCanvas: HTMLCanvasElement,
    private readonly nextCanvas: HTMLCanvasElement,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D wird nicht unterstützt');
    this.ctx = ctx;

    // Sprites vorab anfordern, damit sie beim ersten Zeichnen bereit sind
    for (const type of PIECE_TYPES) getPieceImage(type);

    new ResizeObserver(() => this.resize()).observe(canvas);
    new ResizeObserver(() => this.drawPreviews(this.lastEngine)).observe(holdCanvas);
    new ResizeObserver(() => this.drawPreviews(this.lastEngine)).observe(nextCanvas);
    window.addEventListener('resize', () => this.resize());
    this.landscapeQuery.addEventListener('change', () => this.drawPreviews(this.lastEngine));
  }

  private lastEngine: GameEngine | null = null;

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.dpr = dpr;
    this.width = rect.width;
    this.height = rect.height;
    const pw = Math.round(rect.width * dpr);
    const ph = Math.round(rect.height * dpr);
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.cellSize = Math.min(this.width / COLS, this.height / VISIBLE_ROWS);
    this.offsetX = (this.width - this.cellSize * COLS) / 2;
    this.offsetY = (this.height - this.cellSize * VISIBLE_ROWS) / 2;
  }

  draw(engine: GameEngine, now: number): void {
    if (this.width === 0) this.resize();
    if (this.width === 0) return;
    this.lastEngine = engine;

    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const cell = this.cellSize;
    const bx = this.offsetX;
    const by = this.offsetY;
    const bw = cell * COLS;
    const bh = cell * VISIBLE_ROWS;

    // Feldfläche & Konstruktionsraster
    ctx.fillStyle = PALETTE.paperLight;
    ctx.fillRect(bx, by, bw, bh);

    ctx.strokeStyle = 'rgba(22, 22, 22, 0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 1; x < COLS; x++) {
      const px = Math.round(bx + x * cell) + 0.5;
      ctx.moveTo(px, by);
      ctx.lineTo(px, by + bh);
    }
    for (let y = 1; y < VISIBLE_ROWS; y++) {
      const py = Math.round(by + y * cell) + 0.5;
      ctx.moveTo(bx, py);
      ctx.lineTo(bx + bw, py);
    }
    ctx.stroke();

    // Gesetzte Steine (Figur über die verbliebenen Kacheln geclippt)
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    for (const piece of engine.placedPieces) {
      this.drawPlacedPiece(piece, bx, by, cell);
    }
    ctx.restore();

    // Aufblitzen voller Reihen während der Clear-Animation
    if (engine.phase === 'clearing' && engine.clearingRows.length > 0) {
      const pulse = 0.55 + 0.35 * Math.sin(now / 28);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.fillStyle = PALETTE.paperLight;
      for (const row of engine.clearingRows) {
        const vy = row - HIDDEN_ROWS;
        if (vy >= 0) ctx.fillRect(bx, by + vy * cell, bw, cell);
      }
      ctx.restore();
    }

    const cur = engine.current;
    if (cur) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.clip();

      // Ghost-Teil (Vorschau der Fallposition)
      const gy = engine.ghostY;
      if (gy !== cur.y) {
        this.drawSprite(
          ctx,
          cur.type,
          cur.rotation,
          bx + cur.x * cell,
          by + (gy - HIDDEN_ROWS) * cell,
          cell,
          0.32,
        );
      }

      // Aktives Teil
      this.drawSprite(
        ctx,
        cur.type,
        cur.rotation,
        bx + cur.x * cell,
        by + (cur.y - HIDDEN_ROWS) * cell,
        cell,
        1,
      );
      ctx.restore();
    }

    // Rahmen
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.strokeRect(bx + ctx.lineWidth / 2, by + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth);

    this.drawPreviews(engine);
  }

  // ------------------------------------------------------------ Steine zeichnen

  /** Zeichnet einen Stein an Pixel-Ursprung (linke obere Ecke der Bounding-Box). */
  private drawPieceAt(
    ctx: CanvasRenderingContext2D,
    type: PieceType,
    rotation: Rotation,
    originPx: number,
    originPy: number,
    cell: number,
    alpha = 1,
  ): void {
    this.drawSprite(ctx, type, rotation, originPx, originPy, cell, alpha);
  }

  private drawPlacedPiece(piece: PlacedPiece, bx: number, by: number, cell: number): void {
    const ctx = this.ctx;
    const originPx = bx + piece.x * cell;
    const originPy = by + (piece.y - HIDDEN_ROWS) * cell;

    // Figur nur innerhalb der noch vorhandenen Kacheln dieses Steins zeigen
    ctx.save();
    ctx.beginPath();
    for (const [cx, cy] of piece.cells) {
      const px = bx + cx * cell;
      const py = by + (cy - HIDDEN_ROWS) * cell;
      ctx.roundRect(px, py, cell, cell, cell * 0.14);
    }
    ctx.clip();
    this.drawSprite(ctx, piece.type, piece.rotation, originPx, originPy, cell, 1);
    ctx.restore();
  }

  /** Zeichnet das Original-Sprite passend zu Stein, Rotation und Ursprung. */
  private drawSprite(
    ctx: CanvasRenderingContext2D,
    type: PieceType,
    rotation: Rotation,
    originPx: number,
    originPy: number,
    cell: number,
    alpha = 1,
  ): void {
    const img = getPieceImage(type);
    if (!img) return;
    const art = PIECE_ART[type];

    const cells = shapeCells(type, rotation);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of cells) {
      minX = Math.min(minX, cx);
      maxX = Math.max(maxX, cx);
      minY = Math.min(minY, cy);
      maxY = Math.max(maxY, cy);
    }
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const cx = originPx + (minX + w / 2) * cell;
    const cy = originPy + (minY + h / 2) * cell;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 2);
    ctx.drawImage(img, -(art.w * cell) / 2, -(art.h * cell) / 2, art.w * cell, art.h * cell);
    ctx.restore();
  }

  // ----------------------------------------------------------------- Vorschau

  /** Zeichnet Hold- und Next-Vorschau (nur neu, wenn sich etwas geändert hat). */
  drawPreviews(engine: GameEngine | null): void {
    if (!engine) return;
    const layout: 'row' | 'col' = this.landscapeQuery.matches ? 'col' : 'row';
    const nextKey = `${engine.nextPieces.join('')}|${layout}`;
    if (engine.hold !== this.lastHold) {
      this.lastHold = engine.hold;
      this.drawPieceCanvas(this.holdCanvas, engine.hold ? [engine.hold] : [], 'single');
    }
    if (nextKey !== this.lastNext) {
      this.lastNext = nextKey;
      this.drawPieceCanvas(this.nextCanvas, engine.nextPieces, layout);
    }
  }

  private makeCtx(canvas: HTMLCanvasElement): CtxInfo | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    return { ctx, w: rect.width, h: rect.height };
  }

  private drawPieceCanvas(canvas: HTMLCanvasElement, pieces: PieceType[], layout: 'single' | 'row' | 'col'): void {
    const info = this.makeCtx(canvas);
    if (!info) return;
    const { ctx, w, h } = info;

    if (pieces.length === 0) {
      // Platzhalter: kleiner Kreis als Bauhaus-Signet
      ctx.strokeStyle = 'rgba(22, 22, 22, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.18, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    const slots = pieces.length;
    pieces.forEach((type, i) => {
      let sx = 0;
      let sy = 0;
      let sw = w;
      let sh = h;
      if (layout === 'row') {
        sw = w / slots;
        sx = sw * i;
      } else if (layout === 'col') {
        sh = h / slots;
        sy = sh * i;
      }
      this.drawPieceCentered(ctx, type, sx, sy, sw, sh);
    });
  }

  private drawPieceCentered(
    ctx: CanvasRenderingContext2D,
    type: PieceType,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const cells = shapeCells(type, 0);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [cx, cy] of cells) {
      minX = Math.min(minX, cx);
      maxX = Math.max(maxX, cx);
      minY = Math.min(minY, cy);
      maxY = Math.max(maxY, cy);
    }
    const cols = maxX - minX + 1;
    const rows = maxY - minY + 1;
    const pad = Math.max(2, Math.min(w, h) * 0.08);
    const cell = Math.min((w - pad * 2) / cols, (h - pad * 2) / rows);
    const ox = x + (w - cols * cell) / 2;
    const oy = y + (h - rows * cell) / 2;

    // Ursprung ist die linke obere Ecke der Bounding-Box; drawSprite berücksichtigt minX/minY
    this.drawPieceAt(ctx, type, 0, ox, oy, cell, 1);
  }
}
