import { COLS, HIDDEN_ROWS, ROWS, VISIBLE_ROWS } from '../game/board';
import type { GameEngine } from '../game/engine';
import { shapeCells, type PieceType } from '../game/pieces';
import { PALETTE, PIECE_COLORS } from './theme';

interface CtxInfo {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

/** Zeichnet Spielfeld, Vorschau (Hold/Next) im Bauhaus-Stil auf Canvas. */
export class Renderer {
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private width = 0;
  private height = 0;
  private offsetX = 0;
  private offsetY = 0;

  /** Kantenlänge einer Zelle in CSS-Pixeln (für Gesten-Schwellen). */
  cellSize = 24;

  private readonly desktopQuery = window.matchMedia('(orientation: landscape) and (min-width: 640px)');

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly holdCanvas: HTMLCanvasElement,
    private readonly nextCanvas: HTMLCanvasElement,
  ) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D wird nicht unterstützt');
    this.ctx = ctx;

    new ResizeObserver(() => this.resize()).observe(canvas);
    new ResizeObserver(() => this.drawPreviews(this.lastEngine)).observe(holdCanvas);
    new ResizeObserver(() => this.drawPreviews(this.lastEngine)).observe(nextCanvas);
    window.addEventListener('resize', () => this.resize());
    this.desktopQuery.addEventListener('change', () => this.drawPreviews(this.lastEngine));
  }

  private lastEngine: GameEngine | null = null;
  private lastHold: PieceType | null = null;
  private lastNext: string = '';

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

    // Gesetzte Blöcke
    for (let y = HIDDEN_ROWS; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const type = engine.board[y][x];
        if (type) this.drawBlock(ctx, bx + x * cell, by + (y - HIDDEN_ROWS) * cell, cell, PIECE_COLORS[type]);
      }
    }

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
      const cells = shapeCells(cur.type, cur.rotation);
      const color = PIECE_COLORS[cur.type];

      // Ghost-Teil
      const gy = engine.ghostY;
      if (gy !== cur.y) {
        ctx.save();
        for (const [cx, cy] of cells) {
          const y = gy + cy - HIDDEN_ROWS;
          if (y < 0) continue;
          this.drawBlock(ctx, bx + (cur.x + cx) * cell, by + y * cell, cell, color, true);
        }
        ctx.restore();
      }

      // Aktives Teil
      for (const [cx, cy] of cells) {
        const y = cur.y + cy - HIDDEN_ROWS;
        if (y < 0) continue;
        this.drawBlock(ctx, bx + (cur.x + cx) * cell, by + y * cell, cell, color);
      }
    }

    // Rahmen
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    ctx.strokeRect(bx + ctx.lineWidth / 2, by + ctx.lineWidth / 2, bw - ctx.lineWidth, bh - ctx.lineWidth);

    this.drawPreviews(engine);
  }

  /** Zeichnet Hold- und Next-Vorschau (nur neu, wenn sich etwas geändert hat). */
  drawPreviews(engine: GameEngine | null): void {
    if (!engine) return;
    const layout: 'row' | 'col' = this.desktopQuery.matches ? 'col' : 'row';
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

  private drawPieceCentered(ctx: CanvasRenderingContext2D, type: PieceType, x: number, y: number, w: number, h: number): void {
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
    const pad = Math.max(3, Math.min(w, h) * 0.12);
    const cell = Math.min((w - pad * 2) / (cols + 0.35), (h - pad * 2) / (rows + 0.35));
    const ox = x + (w - cols * cell) / 2 - minX * cell;
    const oy = y + (h - rows * cell) / 2 - minY * cell;
    for (const [cx, cy] of cells) {
      this.drawBlock(ctx, ox + cx * cell, oy + cy * cell, cell, PIECE_COLORS[type], false, 0.18);
    }
  }

  private drawBlock(ctx: CanvasRenderingContext2D, px: number, py: number, size: number, color: string, outlineOnly = false, gapRatio = 0.055): void {
    const gap = Math.max(1, size * gapRatio);
    const x = px + gap / 2;
    const y = py + gap / 2;
    const s = size - gap;
    const lw = Math.max(1.2, size * 0.07);

    if (outlineOnly) {
      const lwG = Math.max(1.2, size * 0.055);
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, s, s);
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = PALETTE.ink;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = lwG;
      ctx.setLineDash([Math.max(2, size * 0.16), Math.max(2, size * 0.16)]);
      ctx.strokeRect(x + lwG / 2, y + lwG / 2, s - lwG, s - lwG);
      ctx.restore();
      return;
    }

    ctx.fillStyle = color;
    ctx.fillRect(x, y, s, s);

    // Feine Papier-"Schnittkante" oben/links für den Druck-Look
    ctx.fillStyle = 'rgba(248, 243, 232, 0.28)';
    ctx.fillRect(x + lw, y + lw, s - lw * 2, Math.max(1, lw * 0.7));

    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = lw;
    ctx.strokeRect(x + lw / 2, y + lw / 2, s - lw, s - lw);
  }
}
