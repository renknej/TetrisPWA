import { clearRows, collides, createBoard, fullRows, COLS, HIDDEN_ROWS, ROWS, type Board } from './board';
import { mulberry32, shuffledBag } from './bag';
import { kicksFor, shapeCells, spawnX, spawnY, type Cell, type PieceType, type Rotation } from './pieces';
import {
  CLEAR_DELAY,
  LOCK_DELAY,
  MAX_LOCK_RESETS,
  SOFT_DROP_FACTOR,
  computeScore,
  gravityInterval,
  levelForLines,
  type TSpin,
} from './scoring';

export type Phase = 'idle' | 'playing' | 'paused' | 'clearing' | 'over';

export interface ActivePiece {
  type: PieceType;
  rotation: Rotation;
  x: number;
  y: number;
}

export interface PlacedPiece {
  type: PieceType;
  rotation: Rotation;
  /** Ursprung (linke obere Ecke der Bounding-Box) in Board-Koordinaten. */
  x: number;
  y: number;
  /** Absolute Board-Zellen, die noch zum Stein gehören. */
  cells: Cell[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  softDrop: boolean;
}

export type EngineEvent =
  | { type: 'start' }
  | { type: 'spawn'; piece: PieceType }
  | { type: 'move' }
  | { type: 'rotate'; kick: boolean }
  | { type: 'hold' }
  | { type: 'lock' }
  | { type: 'harddrop'; dist: number }
  | {
      type: 'clear';
      lines: number;
      rows: number[];
      tspin: TSpin;
      combo: number;
      b2b: boolean;
      points: number;
      label: string;
      levelUp: boolean;
    }
  | { type: 'levelup'; level: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'gameover'; score: number; lines: number; level: number };

const DAS = 0.17;
const ARR = 0.04;
const NEXT_COUNT = 5;

export class GameEngine {
  board: Board = createBoard();
  placedPieces: PlacedPiece[] = [];
  current: ActivePiece | null = null;
  queue: PieceType[] = [];
  hold: PieceType | null = null;
  canHold = true;
  score = 0;
  lines = 0;
  level = 1;
  combo = -1;
  b2b = false;
  phase: Phase = 'idle';
  clearingRows: number[] = [];

  private clearingTimer = 0;
  private rng: () => number = mulberry32(1);
  private dropTimer = 0;
  private lockTimer = 0;
  private lockResets = 0;
  private lastActionRotate = false;
  private dasDir = -1 | 0 | 1;
  private dasTimer = 0;
  private input: InputState = { left: false, right: false, softDrop: false };
  private pendingTSpin: TSpin = 'none';

  constructor(private readonly emit: (e: EngineEvent) => void = () => {}) {
    this.dasDir = 0;
  }

  // ---------------------------------------------------------------- Steuerung

  start(seed: number = Date.now()): void {
    this.rng = mulberry32(seed);
    this.board = createBoard();
    this.placedPieces = [];
    this.queue = [];
    this.fillQueue();
    this.hold = null;
    this.canHold = true;
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = -1;
    this.b2b = false;
    this.clearingRows = [];
    this.clearingTimer = 0;
    this.pendingTSpin = 'none';
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lastActionRotate = false;
    this.dasDir = 0;
    this.input = { left: false, right: false, softDrop: false };
    this.current = null;
    this.phase = 'playing';
    this.emit({ type: 'start' });
    this.spawnNext();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.input = { left: false, right: false, softDrop: false };
      this.dasDir = 0;
      this.emit({ type: 'pause' });
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emit({ type: 'resume' });
    }
  }

  setInput(partial: Partial<InputState>): void {
    this.input = { ...this.input, ...partial };
  }

  move(dx: -1 | 1): boolean {
    const cur = this.current;
    if (this.phase !== 'playing' || !cur) return false;
    const ok = this.tryTransform(cur.x + dx, cur.y, cur.rotation, false);
    if (ok) this.emit({ type: 'move' });
    return ok;
  }

  rotate(dir: 1 | -1): boolean {
    const cur = this.current;
    if (this.phase !== 'playing' || !cur) return false;
    const to = ((cur.rotation + dir + 4) % 4) as Rotation;
    const kicks = kicksFor(cur.type, cur.rotation, to);
    for (const [dx, dy] of kicks) {
      if (!this.canPlace(cur.x + dx, cur.y + dy, to, cur.type)) continue;
      this.tryTransform(cur.x + dx, cur.y + dy, to, true);
      this.emit({ type: 'rotate', kick: dx !== 0 || dy !== 0 });
      return true;
    }
    return false;
  }

  softDropStep(): boolean {
    const cur = this.current;
    if (this.phase !== 'playing' || !cur) return false;
    if (!this.canPlace(cur.x, cur.y + 1, cur.rotation, cur.type)) return false;
    cur.y += 1;
    this.lastActionRotate = false;
    this.lockTimer = 0;
    this.dropTimer = 0;
    this.score += 1;
    return true;
  }

  hardDrop(): number {
    const cur = this.current;
    if (this.phase !== 'playing' || !cur) return 0;
    let dist = 0;
    while (this.canPlace(cur.x, cur.y + 1, cur.rotation, cur.type)) {
      cur.y += 1;
      dist += 1;
    }
    if (dist > 0) this.lastActionRotate = false;
    this.score += dist * 2;
    this.emit({ type: 'harddrop', dist });
    this.lockPiece();
    return dist;
  }

  holdPiece(): void {
    const cur = this.current;
    if (this.phase !== 'playing' || !cur || !this.canHold) return;
    this.canHold = false;
    const held = this.hold;
    this.hold = cur.type;
    this.emit({ type: 'hold' });
    if (held === null) {
      this.spawnNext();
      this.canHold = false;
    } else {
      this.spawnPiece(held);
    }
  }

  // ------------------------------------------------------------------ Abfragen

  get nextPieces(): PieceType[] {
    return this.queue.slice(0, NEXT_COUNT);
  }

  get ghostY(): number {
    const cur = this.current;
    if (!cur) return 0;
    let y = cur.y;
    while (this.canPlace(cur.x, y + 1, cur.rotation, cur.type)) y += 1;
    return y;
  }

  get activeCells(): Cell[] {
    const cur = this.current;
    if (!cur) return [];
    return shapeCells(cur.type, cur.rotation).map(([x, y]) => [cur.x + x, cur.y + y] as const);
  }

  // ------------------------------------------------------------------ Simulation

  update(dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0), 0.1);

    if (this.phase === 'clearing') {
      this.clearingTimer -= dt;
      if (this.clearingTimer <= 0) this.finalizeClear();
      return;
    }

    if (this.phase !== 'playing' || !this.current) return;

    this.handleHorizontal(dt);

    const cur = this.current;
    if (!cur) return;

    if (this.isGrounded()) {
      this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY) this.lockPiece();
      return;
    }

    this.lockTimer = 0;
    this.dropTimer += dt;
    const interval = gravityInterval(this.level) / (this.input.softDrop ? SOFT_DROP_FACTOR : 1);
    while (this.dropTimer >= interval) {
      this.dropTimer -= interval;
      if (this.canPlace(cur.x, cur.y + 1, cur.rotation, cur.type)) {
        cur.y += 1;
        this.lastActionRotate = false;
        if (this.input.softDrop) this.score += 1;
      } else {
        break;
      }
    }
  }

  // ------------------------------------------------------------------ Intern

  private handleHorizontal(dt: number): void {
    const { left, right } = this.input;
    const dir: -1 | 0 | 1 = left && !right ? -1 : right && !left ? 1 : 0;
    if (dir === 0) {
      this.dasDir = 0;
      return;
    }
    if (dir !== this.dasDir) {
      this.dasDir = dir;
      this.dasTimer = DAS;
      this.move(dir);
      return;
    }
    this.dasTimer -= dt;
    while (this.dasTimer <= 0) {
      if (!this.move(dir)) {
        this.dasTimer = ARR;
        break;
      }
      this.dasTimer += ARR;
    }
  }

  private fillQueue(): void {
    while (this.queue.length < NEXT_COUNT + 2) this.queue.push(...shuffledBag(this.rng));
  }

  private canPlace(x: number, y: number, rotation: Rotation, type: PieceType): boolean {
    return !collides(this.board, shapeCells(type, rotation), x, y);
  }

  private isGrounded(): boolean {
    const cur = this.current;
    if (!cur) return false;
    return !this.canPlace(cur.x, cur.y + 1, cur.rotation, cur.type);
  }

  private tryTransform(x: number, y: number, rotation: Rotation, rotated: boolean): boolean {
    const cur = this.current;
    if (!cur || !this.canPlace(x, y, rotation, cur.type)) return false;
    const wasGrounded = this.isGrounded();
    cur.x = x;
    cur.y = y;
    cur.rotation = rotation;
    this.lastActionRotate = rotated;
    if (this.isGrounded()) {
      if (wasGrounded && this.lockResets < MAX_LOCK_RESETS) {
        this.lockResets += 1;
        this.lockTimer = 0;
      }
    } else {
      this.lockTimer = 0;
    }
    return true;
  }

  private spawnNext(): void {
    const type = this.queue.shift();
    this.fillQueue();
    if (!type) return;
    this.canHold = true;
    this.spawnPiece(type);
  }

  private spawnPiece(type: PieceType): void {
    this.current = { type, rotation: 0, x: spawnX(type), y: spawnY(type) };
    this.dropTimer = 0;
    this.lockTimer = 0;
    this.lockResets = 0;
    this.lastActionRotate = false;

    if (!this.canPlace(this.current.x, this.current.y, 0, type)) {
      this.gameOver();
      return;
    }
    this.emit({ type: 'spawn', piece: type });
  }

  private detectTSpin(): TSpin {
    const cur = this.current;
    if (!cur || cur.type !== 'T' || !this.lastActionRotate) return 'none';
    const corners: [number, number][] = [
      [cur.x, cur.y],
      [cur.x + 2, cur.y],
      [cur.x, cur.y + 2],
      [cur.x + 2, cur.y + 2],
    ];
    const blocked = corners.map(([x, y]) => {
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return true;
      return this.board[y][x] !== null;
    });
    if (blocked.filter(Boolean).length < 3) return 'none';
    const front: Record<Rotation, [number, number]> = {
      0: [0, 1],
      1: [1, 3],
      2: [2, 3],
      3: [0, 2],
    };
    const [a, b] = front[cur.rotation];
    return blocked[a] && blocked[b] ? 'full' : 'mini';
  }

  private lockPiece(): void {
    const cur = this.current;
    if (!cur) return;
    const cells = shapeCells(cur.type, cur.rotation);
    const tspin = this.detectTSpin();
    let lockedAboveField = true;
    const absCells: Cell[] = cells.map(([cx, cy]) => [cur.x + cx, cur.y + cy] as const);

    for (const [cx, cy] of cells) {
      const x = cur.x + cx;
      const y = cur.y + cy;
      if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
      this.board[y][x] = cur.type;
      if (y >= HIDDEN_ROWS) lockedAboveField = false;
    }

    this.placedPieces.push({
      type: cur.type,
      rotation: cur.rotation,
      x: cur.x,
      y: cur.y,
      cells: absCells,
    });

    this.current = null;
    this.lastActionRotate = false;
    this.input = { left: false, right: false, softDrop: false };
    this.dasDir = 0;
    this.emit({ type: 'lock' });

    if (lockedAboveField) {
      this.gameOver();
      return;
    }

    const rows = fullRows(this.board);
    if (rows.length > 0) {
      this.pendingTSpin = tspin;
      this.clearingRows = rows;
      this.clearingTimer = CLEAR_DELAY;
      this.phase = 'clearing';
      return;
    }

    this.combo = -1;
    this.spawnNext();
  }

  private finalizeClear(): void {
    const cleared = this.clearingRows.length;
    const rows = [...this.clearingRows];
    const tspin = this.pendingTSpin;
    clearRows(this.board, rows);

    // Gesetzte Steine mitreißen: volle Reihen entfernen, Rest nach unten schieben
    const clearedRows = [...rows].sort((a, b) => a - b);
    const shiftFor = (y: number) => clearedRows.filter((r) => r > y).length;
    this.placedPieces = this.placedPieces
      .map((piece) => {
        const remaining = piece.cells
          .filter(([, y]) => !clearedRows.includes(y))
          .map(([x, y]) => [x, y + shiftFor(y)] as const);
        return { ...piece, y: piece.y + shiftFor(piece.y), cells: remaining };
      })
      .filter((piece) => piece.cells.length > 0);

    this.pendingTSpin = 'none';
    this.clearingRows = [];
    this.phase = 'playing';

    if (cleared > 0) this.combo += 1;
    else this.combo = -1;

    const result = computeScore(cleared, this.level, tspin, this.combo, this.b2b);
    this.b2b = result.b2b;
    this.score += result.points;
    this.lines += cleared;

    const newLevel = levelForLines(this.lines);
    const levelUp = newLevel > this.level;
    if (levelUp) this.level = newLevel;

    this.emit({
      type: 'clear',
      lines: cleared,
      rows,
      tspin,
      combo: this.combo,
      b2b: result.b2b,
      points: result.points,
      label: result.label,
      levelUp,
    });
    if (levelUp) this.emit({ type: 'levelup', level: this.level });
    this.spawnNext();
  }

  private gameOver(): void {
    this.phase = 'over';
    this.current = null;
    this.input = { left: false, right: false, softDrop: false };
    this.dasDir = 0;
    this.emit({ type: 'gameover', score: this.score, lines: this.lines, level: this.level });
  }
}
