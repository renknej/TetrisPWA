import { describe, expect, it } from 'vitest';
import { GameEngine, type EngineEvent } from '../src/game/engine';
import { COLS, ROWS } from '../src/game/board';
import { PIECE_TYPES } from '../src/game/pieces';
import { computeScore, gravityInterval, levelForLines } from '../src/game/scoring';

function collect() {
  const events: EngineEvent[] = [];
  const engine = new GameEngine((e) => events.push(e));
  return { engine, events };
}

/** Simuliert Zeit in kleinen Schritten (der Engine klemmt große dt auf 0.1 s). */
function advance(engine: GameEngine, seconds: number, step = 0.01) {
  let t = 0;
  while (t < seconds) {
    engine.update(Math.min(step, seconds - t));
    t += step;
  }
}

function fillRow(engine: GameEngine, row: number, except: number[] = [], type: 'T' = 'T') {
  for (let x = 0; x < COLS; x++) {
    if (!except.includes(x)) engine.board[row][x] = type;
  }
}

describe('7-Bag', () => {
  it('enthält in jedem Beutel alle 7 Teile genau einmal', () => {
    for (const seed of [1, 42, 123456, 999]) {
      const { engine } = collect();
      engine.start(seed);
      const firstBag = [engine.current!.type, ...engine.nextPieces, engine.queue[5]];
      expect([...firstBag].sort()).toEqual([...PIECE_TYPES].sort());
    }
  });

  it('gleiche Seeds erzeugen gleiche Reihenfolge', () => {
    const a = collect().engine;
    const b = collect().engine;
    a.start(777);
    b.start(777);
    expect(a.nextPieces).toEqual(b.nextPieces);
    expect(a.current!.type).toBe(b.current!.type);
  });
});

describe('Bewegung & Rotation', () => {
  it('verschiebt und dreht mit SRS-Wall-Kick an der linken Wand', () => {
    const { engine } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    // I vertikal an der linken Wand (Zellen in Spalte 0)
    engine.current = { type: 'I', rotation: 1, x: -2, y: 5 };
    expect(engine.rotate(1)).toBe(true);
    expect(engine.current!.rotation).toBe(2);
    expect(engine.current!.x).toBe(0);
  });

  it('verhindert Bewegung durch Wände', () => {
    const { engine } = collect();
    engine.start(1);
    for (let i = 0; i < 20; i++) engine.move(-1);
    const x = engine.current!.x;
    expect(engine.move(-1)).toBe(false);
    expect(engine.current!.x).toBe(x);
  });

  it('Soft Drop erhöht den Score um 1 pro Reihe', () => {
    const { engine } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    const y0 = engine.current!.y;
    expect(engine.softDropStep()).toBe(true);
    expect(engine.current!.y).toBe(y0 + 1);
    expect(engine.score).toBe(1);
  });

  it('Hard Drop setzt sofort ab und gibt 2 Punkte pro Reihe', () => {
    const { engine, events } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    const dist = engine.hardDrop();
    expect(dist).toBeGreaterThan(0);
    expect(engine.score).toBe(dist * 2);
    expect(events.some((e) => e.type === 'harddrop')).toBe(true);
    expect(events.some((e) => e.type === 'lock')).toBe(true);
  });
});

describe('Lock Delay', () => {
  it('setzt ein liegendes Teil nach 0.5 s fest', () => {
    const { engine } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    engine.current = { type: 'O', rotation: 0, x: 4, y: ROWS - 2 };
    const before = engine.current;
    advance(engine, 0.4);
    expect(engine.current).toBe(before);
    advance(engine, 0.15);
    expect(engine.current).not.toBe(before);
  });

  it('Gravitation lässt das Teil fallen', () => {
    const { engine } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    engine.current = { type: 'O', rotation: 0, x: 4, y: 2 };
    advance(engine, gravityInterval(1) + 0.01);
    expect(engine.current!.y).toBe(3);
  });
});

describe('Line Clears & Scoring', () => {
  it('räumt eine volle Reihe ab und vergibt Single-Punkte', () => {
    const { engine, events } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    fillRow(engine, ROWS - 1, [8]);
    engine.current = { type: 'I', rotation: 1, x: 6, y: ROWS - 4 };
    engine.hardDrop();
    expect(engine.phase).toBe('clearing');
    advance(engine, 0.2);
    expect(engine.phase).toBe('playing');
    expect(engine.lines).toBe(1);
    expect(engine.score).toBe(100);
    // Die volle Reihe verschwindet, die I-Säule darüber rutscht nach unten
    expect(engine.board[ROWS - 1].filter((c) => c !== null)).toHaveLength(1);
    expect(engine.board[ROWS - 1][8]).toBe('I');
    expect(engine.board[ROWS - 2][8]).toBe('I');
    const clear = events.find((e) => e.type === 'clear');
    expect(clear).toMatchObject({ type: 'clear', lines: 1, label: 'SINGLE', points: 100 });
  });

  it('Tetris gibt 800 Punkte auf Level 1', () => {
    const { engine } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    for (let y = ROWS - 4; y < ROWS; y++) fillRow(engine, y, [8]);
    engine.current = { type: 'I', rotation: 1, x: 6, y: ROWS - 4 };
    engine.hardDrop();
    advance(engine, 0.2);
    expect(engine.lines).toBe(4);
    expect(engine.score).toBe(800);
    expect(engine.board.every((r) => r.every((c) => c === null))).toBe(true);
  });

  it('führt gesetzte Steine beim Zeilen-Clear korrekt mit', () => {
    const { engine } = collect();
    engine.start(1);
    engine.board = engine.board.map((r) => r.map(() => null));
    fillRow(engine, ROWS - 1, [8]);
    engine.current = { type: 'I', rotation: 1, x: 6, y: ROWS - 4 };
    engine.hardDrop();
    expect(engine.placedPieces).toHaveLength(1);
    advance(engine, 0.2);
    expect(engine.placedPieces).toHaveLength(1);
    const piece = engine.placedPieces[0];
    expect(piece.type).toBe('I');
    expect(piece.rotation).toBe(1);
    expect(piece.cells).toEqual([
      [8, ROWS - 3],
      [8, ROWS - 2],
      [8, ROWS - 1],
    ]);
    expect(piece.y).toBe(ROWS - 3);
  });

  it('Level steigt alle 10 Reihen', () => {
    expect(levelForLines(0)).toBe(1);
    expect(levelForLines(9)).toBe(1);
    expect(levelForLines(10)).toBe(2);
    expect(levelForLines(100)).toBe(11);
    expect(levelForLines(1000)).toBe(20);
  });

  it('B2B-Tetris und Combo werden multipliziert', () => {
    // Single, Combo 0
    expect(computeScore(1, 1, 'none', 0, false).points).toBe(100);
    // Tetris mit B2B: 800 * 1.5 = 1200
    const b2b = computeScore(4, 1, 'none', 0, true);
    expect(b2b.points).toBe(1200);
    expect(b2b.b2b).toBe(true);
    expect(b2b.label).toBe('B2B TETRIS');
    // Combo 2 auf Level 2: (100 + 50*2*2) * 2 = 600
    expect(computeScore(1, 2, 'none', 2, false).points).toBe(600);
    // T-Spin Double auf Level 1
    expect(computeScore(2, 1, 'full', 0, false).points).toBe(1200);
    // Einfaches Clear bricht B2B-Serie
    expect(computeScore(1, 1, 'none', 0, true).b2b).toBe(false);
  });
});

describe('Hold & Game Over', () => {
  it('Hold tauscht das aktuelle Teil und ist nur einmal erlaubt', () => {
    const { engine } = collect();
    engine.start(5);
    const first = engine.current!.type;
    const upcoming = engine.nextPieces[0];
    engine.holdPiece();
    expect(engine.hold).toBe(first);
    expect(engine.current!.type).toBe(upcoming);
    expect(engine.canHold).toBe(false);
    engine.holdPiece();
    expect(engine.hold).toBe(first);
  });

  it('Spiel endet, wenn oben kein Platz mehr ist', () => {
    const { engine, events } = collect();
    engine.start(1);
    engine.board = engine.board.map((r, y) => r.map(() => (y >= 2 ? ('T' as const) : null)));
    engine.hardDrop();
    expect(engine.phase).toBe('over');
    expect(events.some((e) => e.type === 'gameover')).toBe(true);
  });

  it('Pause friert die Simulation ein', () => {
    const { engine } = collect();
    engine.start(1);
    const y = engine.current!.y;
    engine.togglePause();
    expect(engine.phase).toBe('paused');
    engine.update(5);
    expect(engine.current!.y).toBe(y);
    engine.togglePause();
    expect(engine.phase).toBe('playing');
  });
});
