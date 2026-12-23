import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { SoundBoard } from './audio';
import { GameEngine, type EngineEvent } from './game/engine';
import { attachHoldButton, attachTapButton } from './input/buttons';
import { attachKeyboard, type HeldState } from './input/keyboard';
import { attachBoardGestures } from './input/touch';
import { Renderer } from './render/renderer';
import { loadBest, loadSettings, saveBest, saveSettings } from './storage';

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Element #${id} fehlt`);
  return node as T;
}

const canvas = el<HTMLCanvasElement>('board');
const holdCanvas = el<HTMLCanvasElement>('hold-canvas');
const nextCanvas = el<HTMLCanvasElement>('next-canvas');
const boardWrap = document.querySelector<HTMLElement>('.board-wrap')!;
const overlay = el<HTMLDivElement>('overlay');
const announce = el<HTMLDivElement>('announce');
const scoreEl = el<HTMLElement>('score');
const levelEl = el<HTMLElement>('level');
const linesEl = el<HTMLElement>('lines');
const pauseBtn = el<HTMLButtonElement>('btn-pause');
const soundBtn = el<HTMLButtonElement>('btn-sound');

const settings = loadSettings();
let best = loadBest();
let newBest = false;

const sound = new SoundBoard();
sound.enabled = settings.sound;

const kbHeld: HeldState = { left: false, right: false, softDrop: false };
const btnHeld: HeldState = { left: false, right: false, softDrop: false };

const renderer = new Renderer(canvas, holdCanvas, nextCanvas);
const engine = new GameEngine(onEngineEvent);

let lastMoveSound = 0;
let levelAnnounceTimer: number | undefined;

// ------------------------------------------------------------------- Helfer

function vibrate(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* Haptik nicht verfügbar */
  }
}

function syncHeld(): void {
  engine.setInput({
    left: kbHeld.left || btnHeld.left,
    right: kbHeld.right || btnHeld.right,
    softDrop: kbHeld.softDrop || btnHeld.softDrop,
  });
}

function resetHeld(): void {
  kbHeld.left = kbHeld.right = kbHeld.softDrop = false;
  btnHeld.left = btnHeld.right = btnHeld.softDrop = false;
  document.querySelectorAll('.btn.is-active').forEach((b) => b.classList.remove('is-active'));
  syncHeld();
}

function showAnnounce(text: string): void {
  announce.textContent = text;
  announce.classList.remove('show');
  void announce.offsetWidth;
  announce.classList.add('show');
}

/** Passt das Spielfeld-Canvas (Seitenverhältnis 1:2) in den verfügbaren Platz ein. */
function fitBoard(): void {
  const availW = boardWrap.clientWidth;
  const availH = boardWrap.clientHeight;
  if (availW < 4 || availH < 4) return;
  const w = Math.max(72, Math.floor(Math.min(availW, availH / 2)));
  canvas.style.width = `${w}px`;
  canvas.style.height = `${w * 2}px`;
}

// ------------------------------------------------------------------ Overlays

function setOverlay(html: string | null): void {
  if (html === null) {
    overlay.classList.add('is-hidden');
    overlay.innerHTML = '';
    return;
  }
  overlay.innerHTML = html;
  overlay.classList.remove('is-hidden');
  overlay.scrollTop = 0;
}

function showIdleOverlay(): void {
  setOverlay(`
    <div class="overlay-inner">
      <div class="overlay-shapes" aria-hidden="true"><i></i><i></i><i></i></div>
      <p class="overlay-kicker">Bauhaus · 1920</p>
      <h2>Tetris</h2>
      <p>Form folgt Funktion. Wischen, tippen, stapeln.</p>
      <button class="btn-primary" type="button" data-overlay-action="start">Spielen</button>
      <p class="overlay-best">Best ${best}</p>
      <p class="overlay-hint">Tippen: drehen · Wischen: bewegen<br />Flick ↓: Hard Drop · ↑: Hold<span class="hint-keys"><br />Tastatur: ← → ↑ ↓, Leertaste, C</span></p>
    </div>
  `);
}

function showPauseOverlay(): void {
  setOverlay(`
    <div class="overlay-inner">
      <p class="overlay-kicker">Unterbrochen</p>
      <h2>Pause</h2>
      <div class="overlay-row">
        <button class="btn-primary" type="button" data-overlay-action="resume">Weiter</button>
        <button class="btn-ghost" type="button" data-overlay-action="restart">Neustart</button>
      </div>
      <div class="overlay-toggles">
        <label><input type="checkbox" data-toggle="sound" ${settings.sound ? 'checked' : ''} /> Klang</label>
        <label><input type="checkbox" data-toggle="gestures" ${settings.gestures ? 'checked' : ''} /> Gesten</label>
      </div>
    </div>
  `);
}

function showGameOverOverlay(score: number): void {
  setOverlay(`
    <div class="overlay-inner">
      <p class="overlay-kicker">Spiel beendet</p>
      <h2>Game Over</h2>
      <div class="overlay-score"><span>Score</span><strong>${score}</strong></div>
      <p class="overlay-best">Best ${best}${newBest ? '<span class="badge-new">Neu</span>' : ''}</p>
      <button class="btn-primary" type="button" data-overlay-action="restart">Nochmal</button>
      <p class="overlay-hint">${engine.lines} Linien · Level ${engine.level}</p>
    </div>
  `);
}

// ------------------------------------------------------------------- Ablauf

function startGame(): void {
  sound.unlock();
  if (levelAnnounceTimer) window.clearTimeout(levelAnnounceTimer);
  resetHeld();
  newBest = false;
  setOverlay(null);
  announce.classList.remove('show');
  engine.start();
}

function setSound(enabled: boolean): void {
  settings.sound = enabled;
  sound.enabled = enabled;
  saveSettings(settings);
  soundBtn.setAttribute('aria-pressed', String(enabled));
  soundBtn.textContent = enabled ? 'Klang an' : 'Klang aus';
}

function onEngineEvent(e: EngineEvent): void {
  switch (e.type) {
    case 'start':
      sound.unlock();
      sound.start();
      break;
    case 'move': {
      const now = performance.now();
      if (now - lastMoveSound > 45) {
        lastMoveSound = now;
        sound.move();
      }
      break;
    }
    case 'rotate':
      sound.rotate();
      vibrate(4);
      break;
    case 'hold':
      sound.hold();
      vibrate(4);
      break;
    case 'harddrop':
      sound.hardDrop();
      vibrate(10);
      break;
    case 'lock':
      sound.lock();
      break;
    case 'clear':
      sound.clear(e.lines, e.levelUp);
      vibrate(e.lines >= 4 ? [14, 30, 22] : 9);
      if (e.label) {
        showAnnounce(e.label);
        if (e.levelUp) {
          if (levelAnnounceTimer) window.clearTimeout(levelAnnounceTimer);
          levelAnnounceTimer = window.setTimeout(() => {
            if (engine.phase !== 'over') showAnnounce(`Level ${engine.level}`);
          }, 950);
        }
      }
      break;
    case 'levelup':
      break;
    case 'pause':
      resetHeld();
      vibrate(5);
      showPauseOverlay();
      break;
    case 'resume':
      setOverlay(null);
      break;
    case 'gameover':
      sound.gameOver();
      vibrate([18, 40, 18]);
      newBest = e.score > best && e.score > 0;
      if (newBest) {
        best = e.score;
        saveBest(best);
      }
      showGameOverOverlay(e.score);
      break;
  }
}

// -------------------------------------------------------------------- Input

attachKeyboard(kbHeld, {
  rotateCW: () => {
    sound.unlock();
    engine.rotate(1);
  },
  rotateCCW: () => {
    sound.unlock();
    engine.rotate(-1);
  },
  hardDrop: () => {
    sound.unlock();
    engine.hardDrop();
  },
  hold: () => {
    sound.unlock();
    engine.holdPiece();
  },
  togglePause: () => {
    if (engine.phase === 'playing' || engine.phase === 'paused') engine.togglePause();
  },
  primary: () => {
    if (engine.phase === 'idle' || engine.phase === 'over') startGame();
    else if (engine.phase === 'paused') engine.togglePause();
  },
});

attachBoardGestures(canvas, {
  moveHorizontal: (dir) => {
    if (!settings.gestures) return;
    sound.unlock();
    engine.move(dir);
  },
  softDropStep: () => {
    if (!settings.gestures) return false;
    return engine.softDropStep();
  },
  rotateCW: () => {
    if (!settings.gestures) return;
    sound.unlock();
    engine.rotate(1);
  },
  hardDrop: () => {
    if (!settings.gestures) return;
    sound.unlock();
    engine.hardDrop();
  },
  hold: () => {
    if (!settings.gestures) return;
    sound.unlock();
    engine.holdPiece();
  },
  getThreshold: () => Math.max(20, renderer.cellSize * 0.72),
});

const qBtn = (action: string) => document.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);

const leftBtn = qBtn('left')!;
attachHoldButton(
  leftBtn,
  () => {
    sound.unlock();
    btnHeld.left = true;
    syncHeld();
  },
  () => {
    btnHeld.left = false;
    syncHeld();
  },
);

const rightBtn = qBtn('right')!;
attachHoldButton(
  rightBtn,
  () => {
    sound.unlock();
    btnHeld.right = true;
    syncHeld();
  },
  () => {
    btnHeld.right = false;
    syncHeld();
  },
);

const softBtn = qBtn('soft-drop')!;
attachHoldButton(
  softBtn,
  () => {
    sound.unlock();
    btnHeld.softDrop = true;
    syncHeld();
  },
  () => {
    btnHeld.softDrop = false;
    syncHeld();
  },
);

attachTapButton(qBtn('rotate-cw')!, () => {
  sound.unlock();
  engine.rotate(1);
});
attachTapButton(qBtn('rotate-ccw')!, () => {
  sound.unlock();
  engine.rotate(-1);
});
attachTapButton(qBtn('hard-drop')!, () => {
  sound.unlock();
  engine.hardDrop();
});
attachTapButton(qBtn('hold')!, () => {
  sound.unlock();
  engine.holdPiece();
});

// ------------------------------------------------------------------ Buttons

pauseBtn.addEventListener('click', () => {
  if (engine.phase === 'playing' || engine.phase === 'paused') engine.togglePause();
});

soundBtn.addEventListener('click', () => {
  sound.unlock();
  setSound(!settings.sound);
  if (settings.sound) sound.rotate();
});

overlay.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLElement>('[data-overlay-action]');
  if (!target) return;
  const action = target.dataset.overlayAction;
  if (action === 'start' || action === 'restart') startGame();
  else if (action === 'resume') engine.togglePause();
});

overlay.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  const key = input.dataset.toggle;
  if (key === 'sound') {
    sound.unlock();
    setSound(input.checked);
  } else if (key === 'gestures') {
    settings.gestures = input.checked;
    saveSettings(settings);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resetHeld();
    if (engine.phase === 'playing') engine.togglePause();
  }
});

// -------------------------------------------------------------------- Render

let lastHud = '';
function updateHud(): void {
  const sig = `${engine.score}|${engine.level}|${engine.lines}|${engine.phase}|${best}`;
  if (sig === lastHud) return;
  lastHud = sig;
  scoreEl.textContent = String(engine.score);
  levelEl.textContent = String(engine.level);
  linesEl.textContent = String(engine.lines);
  pauseBtn.disabled = !(engine.phase === 'playing' || engine.phase === 'paused');
  pauseBtn.textContent = engine.phase === 'paused' ? 'Weiter' : 'Pause';
}

const wrapObserver = new ResizeObserver(() => fitBoard());
wrapObserver.observe(boardWrap);
window.addEventListener('resize', fitBoard);
window.addEventListener('orientationchange', () => window.setTimeout(fitBoard, 120));

let lastFrame = performance.now();
function frame(now: number): void {
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  engine.update(dt);
  renderer.draw(engine, now);
  updateHud();
  requestAnimationFrame(frame);
}

// --------------------------------------------------------------------- Start

fitBoard();
renderer.resize();
setSound(settings.sound);
showIdleOverlay();
updateHud();
requestAnimationFrame(frame);

registerSW({ immediate: true });
